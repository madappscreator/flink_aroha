import crypto from "crypto";
import { Router, type IRouter } from "express";
import { eq, and, desc, sql } from "drizzle-orm";
import {
  db,
  usersTable,
  coinTransactionsTable,
  referralRedemptionsTable,
  pendingCoinOrdersTable,
  kycSubmissionsTable,
  userKycTable,
} from "@workspace/db";
import { GetCoinWalletQueryParams, CreateCoinOrderBody, VerifyPaymentBody } from "@workspace/api-zod";
import { COIN_PACKAGES } from "../lib/coin-packages";
import { getRazorpay } from "../lib/razorpay";
import { markReferralBonusPaid, logReferralTransactionToFirestore } from "../lib/firestore-referrals";
import {
  isPaymentProcessed,
  markPaymentProcessed,
  logPaymentIssue,
  getProcessedPaymentUid,
} from "../lib/firestore-payments";

const router: IRouter = Router();

const MAX_PAID_REFERRALS   = 50;
const MIN_ACCOUNT_AGE_MS   = 24 * 60 * 60 * 1000;

// ── Shared coin crediting helper ─────────────────────────────────────────────
async function creditCoinsForRazorpay(
  log:              { info: (...a: any[]) => void; warn: (...a: any[]) => void; error: (...a: any[]) => void },
  razorpayOrderId:  string,
  razorpayPaymentId: string
): Promise<{ alreadyProcessed: boolean; coinsAdded: number; newBalance: number }> {
  // 1. Idempotency guard
  const alreadyProcessed = await isPaymentProcessed(razorpayPaymentId);
  if (alreadyProcessed) {
    log.info({ razorpayPaymentId }, "Payment already processed — skipping");
    return { alreadyProcessed: true, coinsAdded: 0, newBalance: 0 };
  }

  // 2. Fetch pending order
  const [pending] = await db
    .select()
    .from(pendingCoinOrdersTable)
    .where(eq(pendingCoinOrdersTable.razorpayOrderId, razorpayOrderId));

  if (!pending || pending.status !== "pending") {
    throw new Error(`Pending order not found or not in pending state: ${razorpayOrderId}`);
  }

  const { firebaseUid, coinsToCredit, packageId, isFirstPurchase: isFirstPurchaseStr } = pending;
  const isFirstPurchase = isFirstPurchaseStr === "true";

  // 3. Fetch user
  const [user] = await db.select().from(usersTable).where(eq(usersTable.firebaseUid, firebaseUid));
  if (!user) throw new Error(`User not found: ${firebaseUid}`);

  const pkg = COIN_PACKAGES.find((p) => p.id === packageId);
  const label = pkg?.label ?? packageId;

  // 4. Credit coins + update pending order
  await db
    .update(usersTable)
    .set({ coinBalance: sql`${usersTable.coinBalance} + ${coinsToCredit}` })
    .where(eq(usersTable.firebaseUid, firebaseUid));

  await db.insert(coinTransactionsTable).values({
    firebaseUid,
    type:            "purchase",
    amount:          coinsToCredit,
    description:     `Purchased ${label} pack (${coinsToCredit} coins)`,
    stripeSessionId: razorpayOrderId,
    stripePaymentId: razorpayPaymentId,
  });

  await db
    .update(pendingCoinOrdersTable)
    .set({ status: "completed", updatedAt: new Date() })
    .where(eq(pendingCoinOrdersTable.razorpayOrderId, razorpayOrderId));

  // 5. Mark payment processed (Firestore idempotency)
  await markPaymentProcessed(razorpayPaymentId, { firebaseUid, coins: coinsToCredit, orderId: razorpayOrderId });

  // 6. First-purchase flag + streak discount reset
  const updates: Partial<typeof usersTable.$inferInsert> = {};
  if (isFirstPurchase) updates.hasEverPurchased = true;
  if (user.streakDiscountPct > 0) updates.streakDiscountPct = 0;
  if (Object.keys(updates).length > 0) {
    await db.update(usersTable).set(updates).where(eq(usersTable.firebaseUid, firebaseUid));
  }

  // 7. Get updated balance
  const [updated] = await db.select({ coinBalance: usersTable.coinBalance })
    .from(usersTable).where(eq(usersTable.firebaseUid, firebaseUid));
  const newBalance = updated?.coinBalance ?? 0;

  // 8. Referral bonus (fire-and-forget, non-fatal)
  if (isFirstPurchase && user.referredBy) {
    try {
      const accountAgeMs = Date.now() - user.createdAt.getTime();
      if (accountAgeMs < MIN_ACCOUNT_AGE_MS || !user.emailVerified) {
        log.info({ firebaseUid }, "Referral bonus skipped: age/email check");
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
            const now = new Date();
            const nowIso = now.toISOString();

            await db.update(usersTable)
              .set({ coinBalance: sql`${usersTable.coinBalance} + 20` })
              .where(eq(usersTable.firebaseUid, firebaseUid));
            await db.insert(coinTransactionsTable).values({
              firebaseUid, type: "credit", amount: 20,
              description: "Referral bonus — first purchase reward",
            });

            await db.update(usersTable)
              .set({ coinBalance: sql`${usersTable.coinBalance} + 50` })
              .where(eq(usersTable.firebaseUid, user.referredBy));
            await db.insert(coinTransactionsTable).values({
              firebaseUid: user.referredBy, type: "credit", amount: 50,
              description: `Referral bonus — ${user.displayName} made their first purchase`,
            });

            await db.update(referralRedemptionsTable)
              .set({ rewardPaid: true, paidAt: now })
              .where(eq(referralRedemptionsTable.id, redemption.id));

            markReferralBonusPaid(user.referredBy, firebaseUid, nowIso).catch(() => {});
            logReferralTransactionToFirestore({ uid: firebaseUid, amount: 20, description: "Referral bonus", timestamp: nowIso }).catch(() => {});
            logReferralTransactionToFirestore({ uid: user.referredBy, amount: 50, description: `Referral — ${user.displayName} first purchase`, timestamp: nowIso }).catch(() => {});
            log.info({ firebaseUid, referrerUid: user.referredBy }, "Referral bonuses paid");
          }
        }
      }
    } catch (err) {
      log.error({ err, firebaseUid }, "Referral bonus error (non-fatal)");
    }
  }

  log.info({ firebaseUid, coinsAdded: coinsToCredit, newBalance }, "Coins credited");
  return { alreadyProcessed: false, coinsAdded: coinsToCredit, newBalance };
}

// ── GET /coins/packages ───────────────────────────────────────────────────────
router.get("/coins/packages", (_req, res): void => {
  res.json(COIN_PACKAGES);
});

// ── GET /coins/wallet ─────────────────────────────────────────────────────────
router.get("/coins/wallet", async (req, res): Promise<void> => {
  const parsed = GetCoinWalletQueryParams.safeParse(req.query);
  if (!parsed.success) { res.status(400).json({ error: parsed.error.message }); return; }

  const [user] = await db.select().from(usersTable)
    .where(eq(usersTable.firebaseUid, parsed.data.firebaseUid));
  if (!user) { res.status(404).json({ error: "User not found" }); return; }

  const transactions = await db.select().from(coinTransactionsTable)
    .where(eq(coinTransactionsTable.firebaseUid, parsed.data.firebaseUid))
    .orderBy(desc(coinTransactionsTable.createdAt))
    .limit(50);

  res.json({
    firebaseUid:  parsed.data.firebaseUid,
    balance:      user.coinBalance,
    walletFrozen: user.walletFrozen,
    transactions: transactions.map((t) => ({
      ...t, id: String(t.id), createdAt: t.createdAt.toISOString(),
    })),
  });
});

// ── POST /coins/order — create Razorpay order ─────────────────────────────────
router.post("/coins/order", async (req, res): Promise<void> => {
  const parsed = CreateCoinOrderBody.safeParse(req.body);
  if (!parsed.success) { res.status(400).json({ error: parsed.error.message }); return; }

  const { firebaseUid, packageId } = parsed.data;

  const pkg = COIN_PACKAGES.find((p) => p.id === packageId);
  if (!pkg) { res.status(400).json({ error: "Package not found" }); return; }

  const [user] = await db.select().from(usersTable)
    .where(eq(usersTable.firebaseUid, firebaseUid));
  if (!user) { res.status(404).json({ error: "User not found" }); return; }
  if (user.gender === "female") { res.status(403).json({ error: "Only male accounts can purchase coins" }); return; }
  if (user.walletFrozen) { res.status(403).json({ error: "Your wallet has been frozen. Contact support." }); return; }

  const keyId = process.env.RAZORPAY_KEY_ID;
  if (!keyId) { res.status(503).json({ error: "Payment gateway not configured" }); return; }

  // Apply streak discount — use pre-calculated paise when no discount
  const discountPct  = user.streakDiscountPct ?? 0;
  const finalPaise   = discountPct > 0
    ? Math.round(pkg.inr * (1 - discountPct / 100)) * 100
    : pkg.paise;

  // Calculate coins: base + bonusPct%
  let totalCoins = Math.floor(pkg.coins * (1 + pkg.bonusPct / 100));

  // First-purchase 30% bonus
  const isFirstPurchase = !user.hasEverPurchased;
  if (isFirstPurchase) totalCoins = Math.floor(totalCoins * 1.30);

  // Create Razorpay order (amount in paise)
  let order: any;
  try {
    order = await getRazorpay().orders.create({
      amount:   finalPaise,
      currency: "INR",
      receipt:  `r_${firebaseUid.slice(0, 16)}_${Date.now().toString(36)}`,
      notes:    { firebaseUid, packageId, totalCoins: String(totalCoins) },
    });
  } catch (err) {
    req.log.error({ err }, "Razorpay order creation failed");
    res.status(502).json({ error: "Failed to create payment order. Please try again." });
    return;
  }

  // Store pending order in Postgres
  await db.insert(pendingCoinOrdersTable).values({
    razorpayOrderId:  order.id,
    firebaseUid,
    packageId,
    amountCents:      finalPaise,
    coinsToCredit:    totalCoins,
    isFirstPurchase:  isFirstPurchase ? "true" : "false",
  });

  req.log.info({ firebaseUid, packageId, totalCoins, orderId: order.id }, "Razorpay order created");

  res.json({
    orderId:     order.id,
    amount:      order.amount,
    currency:    "INR",
    keyId,
    totalCoins,
    inrAmount:   pkg.inr,
  });
});

// ── POST /coins/verify — verify Razorpay payment + credit coins ───────────────
router.post("/coins/verify", async (req, res): Promise<void> => {
  const parsed = VerifyPaymentBody.safeParse(req.body);
  if (!parsed.success) { res.status(400).json({ error: parsed.error.message }); return; }

  const { razorpay_order_id, razorpay_payment_id, razorpay_signature, firebaseUid } = parsed.data;

  // Verify Razorpay signature
  const keySecret = process.env.RAZORPAY_KEY_SECRET;
  if (!keySecret) { res.status(503).json({ error: "Payment gateway not configured" }); return; }

  const bodyStr     = `${razorpay_order_id}|${razorpay_payment_id}`;
  const expectedSig = crypto.createHmac("sha256", keySecret).update(bodyStr).digest("hex");
  if (expectedSig !== razorpay_signature) {
    req.log.warn({ razorpay_order_id }, "Invalid Razorpay signature on verify");
    res.status(400).json({ error: "Invalid payment signature" });
    return;
  }

  try {
    const result = await creditCoinsForRazorpay(req.log, razorpay_order_id, razorpay_payment_id);
    if (result.alreadyProcessed) {
      res.json({ success: true, coinsAdded: 0, newBalance: result.newBalance });
      return;
    }
    res.json({ success: true, coinsAdded: result.coinsAdded, newBalance: result.newBalance });
  } catch (err) {
    req.log.error({ err, razorpay_order_id }, "Coin credit failed during verify");
    res.status(500).json({ error: "Failed to credit coins. Contact support with your payment ID." });
  }
});

// ── POST /coins/webhook — Razorpay webhook (raw body, idempotent backup) ──────
router.post("/coins/webhook", async (req, res): Promise<void> => {
  // express.raw() in app.ts gives us a Buffer here
  const rawBody  = Buffer.isBuffer(req.body) ? req.body.toString("utf8") : JSON.stringify(req.body);
  const signature = req.headers["x-razorpay-signature"] as string | undefined;

  const webhookSecret = process.env.RAZORPAY_WEBHOOK_SECRET;
  if (webhookSecret && signature) {
    const expected = crypto.createHmac("sha256", webhookSecret).update(rawBody).digest("hex");
    if (expected !== signature) {
      req.log.warn("Invalid Razorpay webhook signature — ignoring");
      res.status(200).send("OK");
      return;
    }
  }

  let payload: any;
  try { payload = JSON.parse(rawBody); }
  catch { res.status(200).send("OK"); return; }

  const event = payload?.event as string | undefined;
  req.log.info({ event }, "Razorpay webhook received");

  try {
    if (event === "payment.captured") {
      const payment = payload?.payload?.payment?.entity;
      if (payment?.order_id && payment?.id) {
        await creditCoinsForRazorpay(req.log, payment.order_id, payment.id);
      }
    } else if (event === "payment.failed") {
      const payment = payload?.payload?.payment?.entity;
      await logPaymentIssue({
        eventType: "payment.failed",
        paymentId: payment?.id ?? "unknown",
        firebaseUid: payment?.notes?.firebaseUid,
        reason:    payment?.error_description ?? "unknown",
      });

    } else if (event === "payout.processed") {
      // ── Penny drop succeeded — mark KYC verified ────────────────────────
      const payoutId = payload?.payload?.payout?.entity?.id as string | undefined;
      if (payoutId) {
        const [sub] = await db
          .select()
          .from(kycSubmissionsTable)
          .where(eq(kycSubmissionsTable.pennyDropRef, payoutId));

        if (sub) {
          const now = new Date();
          await db
            .update(kycSubmissionsTable)
            .set({ status: "verified", verifiedAt: now, updatedAt: now })
            .where(eq(kycSubmissionsTable.id, sub.id));

          // Sync to user_kyc withdrawal gate
          const kycVals = {
            firebaseUid:       sub.userId,
            fullName:          sub.legalName,
            countryCode:       sub.panMasked,
            bankAccountNumber: sub.bankAccountMasked,
            payoutInfo:        sub.bankIfsc,
            payoutEmail:       null as string | null,
            status:            "verified" as const,
            rejectionReason:   null as string | null,
            updatedAt:         now,
          };
          const [existingKyc] = await db
            .select({ id: userKycTable.id })
            .from(userKycTable)
            .where(eq(userKycTable.firebaseUid, sub.userId));
          if (existingKyc) {
            await db.update(userKycTable).set(kycVals).where(eq(userKycTable.firebaseUid, sub.userId));
          } else {
            await db.insert(userKycTable).values(kycVals);
          }

          req.log.info({ submissionId: sub.id, payoutId }, "KYC penny drop verified — marked as verified");
        }
      }

    } else if (event === "payout.failed") {
      // ── Penny drop failed — mark KYC bank_failed ─────────────────────────
      const payout     = payload?.payload?.payout?.entity;
      const payoutId   = payout?.id as string | undefined;
      const failReason = (payout?.failure_reason ?? payout?.error_description ?? "Bank transfer failed") as string;

      if (payoutId) {
        const [sub] = await db
          .select()
          .from(kycSubmissionsTable)
          .where(eq(kycSubmissionsTable.pennyDropRef, payoutId));

        if (sub) {
          const now = new Date();
          await db
            .update(kycSubmissionsTable)
            .set({ status: "bank_failed", pennyDropError: failReason, updatedAt: now })
            .where(eq(kycSubmissionsTable.id, sub.id));

          // Sync to user_kyc
          const [existingKyc] = await db
            .select({ id: userKycTable.id })
            .from(userKycTable)
            .where(eq(userKycTable.firebaseUid, sub.userId));
          const failKycVals = {
            firebaseUid:       sub.userId,
            fullName:          sub.legalName,
            countryCode:       sub.panMasked,
            bankAccountNumber: "",
            payoutInfo:        "",
            payoutEmail:       null as string | null,
            status:            "rejected" as const,
            rejectionReason:   `Bank verification failed: ${failReason}`,
            updatedAt:         now,
          };
          if (existingKyc) {
            await db.update(userKycTable).set(failKycVals).where(eq(userKycTable.firebaseUid, sub.userId));
          } else {
            await db.insert(userKycTable).values(failKycVals);
          }

          req.log.info({ submissionId: sub.id, payoutId, failReason }, "KYC penny drop failed — marked as bank_failed");
        }
      }

    } else if (event === "refund.created") {
      const refund    = payload?.payload?.refund?.entity;
      const paymentId = refund?.payment_id ?? "unknown";
      const uid       = await getProcessedPaymentUid(paymentId).catch(() => null);

      await logPaymentIssue({ eventType: "refund.created", paymentId, firebaseUid: uid ?? undefined, amount: refund?.amount });
      if (uid) {
        await db.update(usersTable).set({ walletFrozen: true }).where(eq(usersTable.firebaseUid, uid));
        req.log.info({ uid }, "Wallet frozen due to refund");
      }
    } else if (event === "payment.dispute.created") {
      const dispute   = payload?.payload?.dispute?.entity;
      const paymentId = dispute?.payment_id ?? "unknown";
      const uid       = await getProcessedPaymentUid(paymentId).catch(() => null);

      await logPaymentIssue({ eventType: "payment.dispute.created", paymentId, firebaseUid: uid ?? undefined });
      if (uid) {
        await db.update(usersTable)
          .set({ walletFrozen: true, flagged: true })
          .where(eq(usersTable.firebaseUid, uid));
        req.log.info({ uid }, "Wallet frozen and account flagged due to dispute");
      }
    }
  } catch (err) {
    req.log.error({ err, event }, "Webhook handler error (non-fatal)");
  }

  // Always return 200 to prevent Razorpay retry floods
  res.status(200).send("OK");
});

export default router;
