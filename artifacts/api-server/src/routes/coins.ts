import { Router, type IRouter } from "express";
import { eq, and, desc, sql } from "drizzle-orm";
import crypto from "crypto";
import Razorpay from "razorpay";
import {
  db,
  usersTable,
  coinTransactionsTable,
  referralRedemptionsTable,
} from "@workspace/db";
import {
  GetCoinWalletQueryParams,
  CreateCoinOrderBody,
  VerifyCoinPaymentBody,
} from "@workspace/api-zod";
import {
  markReferralBonusPaid,
  logReferralTransactionToFirestore,
} from "../lib/firestore-referrals";
import {
  isPaymentProcessed,
  markPaymentProcessed,
  getProcessedPaymentUid,
  logPaymentIssue,
} from "../lib/firestore-payments";

const router: IRouter = Router();

const COIN_PACKAGES = [
  { id: "pack_50",   name: "Starter Pack",  coins: 50,   priceInr: 49,  bonusCoins: 0,   popular: false },
  { id: "pack_150",  name: "Value Pack",    coins: 150,  priceInr: 129, bonusCoins: 10,  popular: false },
  { id: "pack_350",  name: "Popular Pack",  coins: 350,  priceInr: 299, bonusCoins: 30,  popular: true  },
  { id: "pack_700",  name: "Premium Pack",  coins: 700,  priceInr: 549, bonusCoins: 100, popular: false },
  { id: "pack_1500", name: "Ultimate Pack", coins: 1500, priceInr: 999, bonusCoins: 250, popular: false },
];

const MAX_PAID_REFERRALS = 50;
const MIN_ACCOUNT_AGE_MS = 24 * 60 * 60 * 1000;

const getRazorpay = () => {
  const keyId     = process.env.RAZORPAY_KEY_ID;
  const keySecret = process.env.RAZORPAY_KEY_SECRET;
  if (!keyId || !keySecret) throw new Error("Razorpay keys not configured");
  return new Razorpay({ key_id: keyId, key_secret: keySecret });
};

// ── Shared: credit coins for a confirmed payment (idempotent) ─────────────────
// Called by the webhook handler. Guards against double-credit via Firestore
// processed_payments collection.
async function creditCoinsForPayment(
  log: { info: (...a: any[]) => void; warn: (...a: any[]) => void; error: (...a: any[]) => void },
  firebaseUid: string,
  paymentId:   string,
  orderId:     string,
  packageId:   string
): Promise<{ alreadyProcessed: boolean; totalCoins: number }> {
  // 1. Idempotency guard
  const alreadyProcessed = await isPaymentProcessed(paymentId);
  if (alreadyProcessed) {
    log.info({ paymentId }, "Payment already processed — skipping credit");
    return { alreadyProcessed: true, totalCoins: 0 };
  }

  const pkg = COIN_PACKAGES.find((p) => p.id === packageId);
  if (!pkg) throw new Error(`Package not found: ${packageId}`);

  const [user] = await db
    .select()
    .from(usersTable)
    .where(eq(usersTable.firebaseUid, firebaseUid));
  if (!user) throw new Error(`User not found: ${firebaseUid}`);
  if (user.gender === "female")
    throw new Error(`Female account ${firebaseUid} cannot purchase coins`);

  const totalCoins = pkg.coins + pkg.bonusCoins;

  // 2. Credit coins
  await db
    .update(usersTable)
    .set({ coinBalance: sql`${usersTable.coinBalance} + ${totalCoins}` })
    .where(eq(usersTable.firebaseUid, firebaseUid));

  await db.insert(coinTransactionsTable).values({
    firebaseUid,
    type:             "purchase",
    amount:           totalCoins,
    description:      `Purchased ${pkg.name} (${totalCoins} coins)`,
    razorpayOrderId:  orderId,
    razorpayPaymentId: paymentId,
  });

  // 3. Mark as processed in Firestore (idempotency record)
  await markPaymentProcessed(paymentId, { firebaseUid, coins: totalCoins, orderId });

  // 4. Referral bonus — only on the very first successful purchase
  try {
    const allPurchases = await db
      .select()
      .from(coinTransactionsTable)
      .where(
        and(
          eq(coinTransactionsTable.firebaseUid, firebaseUid),
          eq(coinTransactionsTable.type, "purchase")
        )
      );

    const isFirstPurchase = allPurchases.length === 1;

    if (isFirstPurchase && user.referredBy) {
      const now          = new Date();
      const accountAgeMs = now.getTime() - user.createdAt.getTime();

      if (accountAgeMs < MIN_ACCOUNT_AGE_MS) {
        log.info({ firebaseUid, accountAgeMs }, "Referral bonus skipped: account younger than 24 h");
      } else if (!user.emailVerified) {
        log.info({ firebaseUid }, "Referral bonus skipped: email not verified");
      } else {
        const [redemption] = await db
          .select()
          .from(referralRedemptionsTable)
          .where(
            and(
              eq(referralRedemptionsTable.referrerUid, user.referredBy),
              eq(referralRedemptionsTable.newUserUid,  firebaseUid),
              eq(referralRedemptionsTable.rewardPaid,  false)
            )
          )
          .limit(1);

        if (redemption) {
          const paidCount = await db
            .select()
            .from(referralRedemptionsTable)
            .where(
              and(
                eq(referralRedemptionsTable.referrerUid, user.referredBy),
                eq(referralRedemptionsTable.rewardPaid,  true)
              )
            );

          if (paidCount.length < MAX_PAID_REFERRALS) {
            const nowIso = now.toISOString();

            await db
              .update(usersTable)
              .set({ coinBalance: sql`${usersTable.coinBalance} + 20` })
              .where(eq(usersTable.firebaseUid, firebaseUid));

            await db.insert(coinTransactionsTable).values({
              firebaseUid,
              type:        "credit",
              amount:      20,
              description: "Referral bonus — first purchase reward",
            });

            await db
              .update(usersTable)
              .set({ coinBalance: sql`${usersTable.coinBalance} + 50` })
              .where(eq(usersTable.firebaseUid, user.referredBy));

            await db.insert(coinTransactionsTable).values({
              firebaseUid: user.referredBy,
              type:        "credit",
              amount:      50,
              description: `Referral bonus — ${user.displayName} made their first purchase`,
            });

            await db
              .update(referralRedemptionsTable)
              .set({ rewardPaid: true, paidAt: now })
              .where(eq(referralRedemptionsTable.id, redemption.id));

            markReferralBonusPaid(user.referredBy, firebaseUid, nowIso).catch(() => {});
            logReferralTransactionToFirestore({
              uid:         firebaseUid,
              amount:      20,
              description: "Referral bonus — first purchase reward",
              timestamp:   nowIso,
            }).catch(() => {});
            logReferralTransactionToFirestore({
              uid:         user.referredBy,
              amount:      50,
              description: `Referral bonus — ${user.displayName} made their first purchase`,
              timestamp:   nowIso,
            }).catch(() => {});

            log.info(
              { inviteeUid: firebaseUid, inviterUid: user.referredBy },
              "Referral bonuses paid"
            );
          }
        }
      }
    }
  } catch (err) {
    log.error({ err, firebaseUid }, "Referral bonus processing error");
  }

  return { alreadyProcessed: false, totalCoins };
}

// ── GET /coins/packages ───────────────────────────────────────────────────────

router.get("/coins/packages", async (_req, res): Promise<void> => {
  res.json(COIN_PACKAGES);
});

// ── GET /coins/wallet ─────────────────────────────────────────────────────────

router.get("/coins/wallet", async (req, res): Promise<void> => {
  const parsed = GetCoinWalletQueryParams.safeParse(req.query);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }

  const [user] = await db
    .select()
    .from(usersTable)
    .where(eq(usersTable.firebaseUid, parsed.data.firebaseUid));

  if (!user) {
    res.status(404).json({ error: "User not found" });
    return;
  }

  const transactions = await db
    .select()
    .from(coinTransactionsTable)
    .where(eq(coinTransactionsTable.firebaseUid, parsed.data.firebaseUid))
    .orderBy(desc(coinTransactionsTable.createdAt))
    .limit(50);

  res.json({
    firebaseUid:  parsed.data.firebaseUid,
    balance:      user.coinBalance,
    walletFrozen: user.walletFrozen,
    transactions: transactions.map((t) => ({
      ...t,
      id:        String(t.id),
      createdAt: t.createdAt.toISOString(),
    })),
  });
});

// ── POST /coins/order ─────────────────────────────────────────────────────────

router.post("/coins/order", async (req, res): Promise<void> => {
  const parsed = CreateCoinOrderBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }

  const [buyer] = await db
    .select()
    .from(usersTable)
    .where(eq(usersTable.firebaseUid, parsed.data.firebaseUid));

  if (!buyer) {
    res.status(404).json({ error: "User not found" });
    return;
  }
  if (buyer.gender === "female") {
    res.status(403).json({ error: "Coin purchases are not available for this account type" });
    return;
  }
  if (buyer.walletFrozen) {
    res.status(403).json({
      error: "Your wallet has been frozen due to chargeback activity. Please contact support.",
      code:  "WALLET_FROZEN",
    });
    return;
  }

  const pkg = COIN_PACKAGES.find((p) => p.id === parsed.data.packageId);
  if (!pkg) {
    res.status(404).json({ error: "Package not found" });
    return;
  }

  const razorpay = getRazorpay();
  const order    = await razorpay.orders.create({
    amount:   pkg.priceInr * 100,
    currency: "INR",
    receipt:  `receipt_${Date.now()}`,
    notes: {
      firebaseUid: parsed.data.firebaseUid,
      packageId:   pkg.id,
    },
  });

  res.json({
    orderId:   order.id,
    amount:    pkg.priceInr,
    currency:  "INR",
    keyId:     process.env.RAZORPAY_KEY_ID || "",
    packageId: pkg.id,
    coins:     pkg.coins + pkg.bonusCoins,
  });
});

// ── POST /coins/verify ────────────────────────────────────────────────────────
// Validates the client-side Razorpay signature. Does NOT credit coins.
// Coins are credited exclusively by the /coins/webhook handler on
// payment.captured events, ensuring server-to-server verification.

router.post("/coins/verify", async (req, res): Promise<void> => {
  const parsed = VerifyCoinPaymentBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }

  const { razorpayOrderId, razorpayPaymentId, razorpaySignature } = parsed.data;

  const keySecret         = process.env.RAZORPAY_KEY_SECRET || "";
  const expectedSignature = crypto
    .createHmac("sha256", keySecret)
    .update(`${razorpayOrderId}|${razorpayPaymentId}`)
    .digest("hex");

  if (expectedSignature !== razorpaySignature) {
    res.status(400).json({ error: "Invalid payment signature" });
    return;
  }

  req.log.info(
    { orderId: razorpayOrderId, paymentId: razorpayPaymentId },
    "Client payment signature verified — awaiting webhook credit"
  );

  res.json({ ok: true, status: "pending" });
});

// ── POST /coins/webhook ───────────────────────────────────────────────────────
// Sole source of coin credits. Razorpay calls this URL server-to-server.
// Configure in the Razorpay dashboard with RAZORPAY_WEBHOOK_SECRET.
// Subscribed events: payment.captured, payment.failed, refund.created,
//                    payment.dispute.created

router.post("/coins/webhook", async (req, res): Promise<void> => {
  const webhookSecret = process.env.RAZORPAY_WEBHOOK_SECRET;
  if (!webhookSecret) {
    req.log.warn("RAZORPAY_WEBHOOK_SECRET not configured — rejecting webhook");
    res.status(500).json({ error: "Webhook secret not configured" });
    return;
  }

  // ── 1. Verify webhook signature ────────────────────────────────────────────
  const sig     = req.headers["x-razorpay-signature"] as string | undefined;
  const rawBody = req.rawBody;

  if (!sig) {
    res.status(400).json({ error: "Missing X-Razorpay-Signature header" });
    return;
  }
  if (!rawBody || rawBody.length === 0) {
    res.status(400).json({ error: "Empty request body" });
    return;
  }

  const expectedSig = crypto
    .createHmac("sha256", webhookSecret)
    .update(rawBody)
    .digest("hex");

  const sigBuf      = Buffer.from(sig);
  const expectedBuf = Buffer.from(expectedSig);
  const sigValid =
    sigBuf.length === expectedBuf.length &&
    crypto.timingSafeEqual(sigBuf, expectedBuf);

  if (!sigValid) {
    req.log.warn({ sig }, "Webhook signature mismatch — request rejected");
    res.status(400).json({ error: "Invalid webhook signature" });
    return;
  }

  // ── 2. Route events ────────────────────────────────────────────────────────
  const event = req.body as { event: string; payload: Record<string, any> };
  req.log.info({ event: event.event }, "Razorpay webhook received");

  try {
    switch (event.event) {

      // ── payment.captured: credit coins (sole creditor) ──────────────────────
      case "payment.captured": {
        const payment    = (event.payload?.payment?.entity ?? {}) as Record<string, any>;
        const paymentId: string  = String(payment.id          ?? "");
        const orderId:   string  = String(payment.order_id    ?? "");
        const firebaseUid: string = String(payment.notes?.firebaseUid ?? "");
        const packageId:  string  = String(payment.notes?.packageId   ?? "");

        if (!paymentId || !firebaseUid || !packageId) {
          req.log.warn({ payment }, "payment.captured missing required fields in notes");
          break;
        }

        const { alreadyProcessed, totalCoins } = await creditCoinsForPayment(
          req.log,
          firebaseUid,
          paymentId,
          orderId,
          packageId
        );

        if (!alreadyProcessed) {
          req.log.info({ paymentId, firebaseUid, totalCoins }, "Coins credited via webhook");
        }
        break;
      }

      // ── payment.failed: log for admin review ────────────────────────────────
      case "payment.failed": {
        const payment     = (event.payload?.payment?.entity ?? {}) as Record<string, any>;
        const paymentId   = String(payment.id                        ?? "");
        const firebaseUid = String(payment.notes?.firebaseUid        ?? "");
        const amount      = Number(payment.amount ?? 0) / 100;
        const reason      = String(
          payment.error_description ?? payment.error_reason ?? "Payment failed"
        );

        await logPaymentIssue({
          eventType:   "payment.failed",
          paymentId,
          firebaseUid: firebaseUid || undefined,
          amount,
          reason,
        });
        req.log.info({ paymentId, firebaseUid }, "Logged payment.failed for admin review");
        break;
      }

      // ── refund.created: log for admin review, do NOT auto-deduct coins ───────
      case "refund.created": {
        const refund    = (event.payload?.refund?.entity ?? {}) as Record<string, any>;
        const paymentId = String(refund.payment_id ?? "");
        const amount    = Number(refund.amount ?? 0) / 100;
        const firebaseUid = await getProcessedPaymentUid(paymentId);

        await logPaymentIssue({
          eventType:   "refund.created",
          paymentId,
          firebaseUid: firebaseUid ?? undefined,
          amount,
          reason:      `Refund of ₹${amount} — pending admin review, coins not auto-deducted`,
        });
        req.log.info({ paymentId, firebaseUid }, "Logged refund.created for admin review");
        break;
      }

      // ── payment.dispute.created: chargeback — freeze wallet after 2 ─────────
      case "payment.dispute.created": {
        const dispute   = (event.payload?.dispute?.entity ?? {}) as Record<string, any>;
        const paymentId = String(dispute.payment_id ?? "");
        const amount    = Number(dispute.amount ?? 0) / 100;
        const reason    = String(
          dispute.reason_description ?? dispute.reason_code ?? "Chargeback dispute raised"
        );

        const firebaseUid = await getProcessedPaymentUid(paymentId);

        await logPaymentIssue({
          eventType:   "payment.dispute.created",
          paymentId,
          firebaseUid: firebaseUid ?? undefined,
          amount,
          reason,
        });

        if (firebaseUid) {
          await db
            .update(usersTable)
            .set({ chargebackCount: sql`${usersTable.chargebackCount} + 1` })
            .where(eq(usersTable.firebaseUid, firebaseUid));

          const [updated] = await db
            .select({
              chargebackCount: usersTable.chargebackCount,
              walletFrozen:    usersTable.walletFrozen,
            })
            .from(usersTable)
            .where(eq(usersTable.firebaseUid, firebaseUid));

          const count = updated?.chargebackCount ?? 0;

          if (count >= 2 && !updated?.walletFrozen) {
            await db
              .update(usersTable)
              .set({ walletFrozen: true })
              .where(eq(usersTable.firebaseUid, firebaseUid));

            req.log.warn(
              { firebaseUid, chargebackCount: count },
              "Wallet frozen: user reached chargeback threshold (≥2)"
            );
          } else {
            req.log.info(
              { paymentId, firebaseUid, chargebackCount: count },
              "Chargeback recorded"
            );
          }
        }
        break;
      }

      default:
        req.log.info({ event: event.event }, "Unhandled Razorpay webhook event — ignored");
    }
  } catch (err) {
    req.log.error({ err, event: event.event }, "Webhook processing error");
    // Return 200 to prevent Razorpay from retrying endlessly for processing errors.
    // Signature-invalid requests already return 400 above.
  }

  res.json({ ok: true });
});

export default router;
