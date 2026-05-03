import { Router, type IRouter } from "express";
import { eq, and, desc, sql } from "drizzle-orm";
import {
  db,
  usersTable,
  coinTransactionsTable,
  referralRedemptionsTable,
} from "@workspace/db";
import {
  GetCoinWalletQueryParams,
  CreateCoinOrderBody,
  CaptureCoinOrderBody,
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
import {
  createPayPalOrder,
  capturePayPalOrder,
  verifyPayPalWebhook,
  isPayPalConfigured,
} from "../lib/paypalClient";
import { logger } from "../lib/logger";

const router: IRouter = Router();

export const COIN_PACKAGES = [
  { id: "pack_50",   name: "Starter Pack",  coins: 50,   priceUsd: 0.99,  bonusCoins: 0,   popular: false },
  { id: "pack_150",  name: "Value Pack",    coins: 150,  priceUsd: 1.99,  bonusCoins: 10,  popular: false },
  { id: "pack_350",  name: "Popular Pack",  coins: 350,  priceUsd: 3.99,  bonusCoins: 30,  popular: true  },
  { id: "pack_700",  name: "Premium Pack",  coins: 700,  priceUsd: 6.99,  bonusCoins: 100, popular: false },
  { id: "pack_1500", name: "Ultimate Pack", coins: 1500, priceUsd: 12.99, bonusCoins: 250, popular: false },
];

const MAX_PAID_REFERRALS   = 50;
const MIN_ACCOUNT_AGE_MS   = 24 * 60 * 60 * 1000;
const FIRST_PURCHASE_BONUS = 0.3; // 30% extra coins on the very first purchase

// ── Shared: credit coins for a confirmed payment (idempotent) ─────────────────
export async function creditCoinsForPayment(
  log:         { info: (...a: any[]) => void; warn: (...a: any[]) => void; error: (...a: any[]) => void },
  firebaseUid: string,
  paymentId:   string,
  sessionId:   string,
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

  const baseCoins = pkg.coins + pkg.bonusCoins;

  // 2. Credit base coins
  await db
    .update(usersTable)
    .set({ coinBalance: sql`${usersTable.coinBalance} + ${baseCoins}` })
    .where(eq(usersTable.firebaseUid, firebaseUid));

  await db.insert(coinTransactionsTable).values({
    firebaseUid,
    type:            "purchase",
    amount:          baseCoins,
    description:     `Purchased ${pkg.name} (${baseCoins} coins)`,
    stripeSessionId: sessionId,
    stripePaymentId: paymentId,
  });

  // 3. Mark as processed in Firestore (idempotency record)
  await markPaymentProcessed(paymentId, { firebaseUid, coins: baseCoins, orderId: sessionId });

  // 4. First-purchase bonus + housekeeping flags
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

  let totalCoins = baseCoins;

  if (isFirstPurchase) {
    const bonusCoins = Math.round(baseCoins * FIRST_PURCHASE_BONUS);
    totalCoins += bonusCoins;

    await db
      .update(usersTable)
      .set({
        coinBalance:       sql`${usersTable.coinBalance} + ${bonusCoins}`,
        hasEverPurchased:  true,
        streakDiscountPct: 0,
      })
      .where(eq(usersTable.firebaseUid, firebaseUid));

    await db.insert(coinTransactionsTable).values({
      firebaseUid,
      type:        "credit",
      amount:      bonusCoins,
      description: `First purchase bonus (+30% — ${bonusCoins} extra coins)`,
    });

    log.info({ firebaseUid, bonusCoins }, "First purchase bonus applied");
  } else {
    await db
      .update(usersTable)
      .set({ hasEverPurchased: true, streakDiscountPct: 0 })
      .where(eq(usersTable.firebaseUid, firebaseUid));
  }

  // 5. Referral bonus — only on the very first successful purchase
  try {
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

// ── PayPal webhook event handler (called from app.ts) ─────────────────────────
export async function handlePayPalWebhookEvent(
  body:    unknown,
  headers: Record<string, string | undefined>
): Promise<void> {
  const webhookId = process.env.PAYPAL_WEBHOOK_ID ?? "";

  // Verify webhook signature when webhook ID is configured
  if (webhookId) {
    const verified = await verifyPayPalWebhook(
      {
        authAlgo:         headers["paypal-auth-algo"]         ?? "",
        certUrl:          headers["paypal-cert-url"]          ?? "",
        transmissionId:   headers["paypal-transmission-id"]   ?? "",
        transmissionSig:  headers["paypal-transmission-sig"]  ?? "",
        transmissionTime: headers["paypal-transmission-time"] ?? "",
      },
      webhookId,
      body
    );

    if (!verified) {
      logger.warn("PayPal webhook signature verification failed — rejecting");
      throw new Error("Invalid PayPal webhook signature");
    }
  } else {
    logger.warn("PAYPAL_WEBHOOK_ID not set — skipping webhook signature verification");
  }

  const event = body as { event_type: string; resource: Record<string, unknown> };
  logger.info({ eventType: event.event_type }, "PayPal webhook received");

  // ── PAYMENT.CAPTURE.COMPLETED — primary coin-crediting event ──────────────
  if (event.event_type === "PAYMENT.CAPTURE.COMPLETED") {
    const capture   = event.resource;
    const captureId = capture.id as string;
    const customId  = (capture.custom_id as string | undefined) ?? "";

    const [firebaseUid, packageId] = customId.split(":");

    if (!firebaseUid || !packageId) {
      logger.warn({ captureId, customId }, "PayPal webhook: missing or malformed custom_id metadata — skipping");
      return;
    }

    logger.info({ captureId, firebaseUid, packageId }, "PAYMENT.CAPTURE.COMPLETED — crediting coins");

    const { alreadyProcessed, totalCoins } = await creditCoinsForPayment(
      logger,
      firebaseUid,
      captureId,
      captureId,
      packageId
    );

    if (!alreadyProcessed) {
      logger.info({ captureId, firebaseUid, totalCoins }, "Coins credited via PayPal webhook");
    }
  }

  // ── PAYMENT.CAPTURE.REVERSED — chargeback / reversal ─────────────────────
  if (event.event_type === "PAYMENT.CAPTURE.REVERSED") {
    const capture   = event.resource;
    const captureId = capture.id as string;
    const customId  = (capture.custom_id as string | undefined) ?? "";
    const uid       = customId.split(":")?.[0] ?? undefined;
    const amount    = Number((capture.amount as any)?.value ?? 0);

    await logPaymentIssue({
      eventType:   "payment.dispute.created",
      paymentId:   captureId,
      firebaseUid: uid,
      amount,
      reason:      "PayPal payment reversed",
    }).catch(() => {});

    logger.warn({ captureId, uid, amount }, "PAYMENT.CAPTURE.REVERSED logged");
  }

  // ── CUSTOMER.DISPUTE.CREATED ──────────────────────────────────────────────
  if (event.event_type === "CUSTOMER.DISPUTE.CREATED") {
    const dispute   = event.resource;
    const captureId = (dispute.disputed_transactions as any)?.[0]?.seller_transaction_id ?? "";
    const uid       = captureId ? await getProcessedPaymentUid(captureId) : null;
    const amount    = Number((dispute.dispute_amount as any)?.value ?? 0);

    await logPaymentIssue({
      eventType:   "payment.dispute.created",
      paymentId:   captureId,
      firebaseUid: uid ?? undefined,
      amount,
      reason:      (dispute.reason as string) ?? "PayPal dispute raised",
    }).catch(() => {});

    logger.warn({ captureId, uid }, "CUSTOMER.DISPUTE.CREATED logged");
  }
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
// Creates a PayPal Order and returns the approval URL for the client to redirect to.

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

  if (!isPayPalConfigured()) {
    req.log.error("PayPal not configured — missing PAYPAL_CLIENT_ID or PAYPAL_CLIENT_SECRET");
    res.status(503).json({ error: "Payment service temporarily unavailable. Please try again later." });
    return;
  }

  // Apply streak discount
  const discountPct        = buyer.streakDiscountPct ?? 0;
  const originalPriceUsd   = pkg.priceUsd;
  const discountedPriceUsd = discountPct > 0
    ? Math.ceil(originalPriceUsd * (1 - discountPct / 100) * 100) / 100
    : originalPriceUsd;

  // Build base URL for return/cancel redirects
  const proto   = req.headers["x-forwarded-proto"] || req.protocol;
  const host    = req.headers["x-forwarded-host"]  || req.get("host") || "";
  const baseUrl = `${proto}://${host}`;

  try {
    const { orderId, approvalUrl } = await createPayPalOrder({
      amountUsd:   discountedPriceUsd.toFixed(2),
      description: `${pkg.coins + pkg.bonusCoins} Flink Aroha Coins`,
      customId:    `${parsed.data.firebaseUid}:${pkg.id}`,
      returnUrl:   `${baseUrl}/wallet?payment=success`,
      cancelUrl:   `${baseUrl}/wallet?payment=cancelled`,
    });

    req.log.info(
      { orderId, firebaseUid: parsed.data.firebaseUid, packageId: pkg.id },
      "PayPal order created"
    );

    res.json({
      checkoutUrl:     approvalUrl,
      sessionId:       orderId,
      amount:          discountedPriceUsd,
      originalAmount:  originalPriceUsd,
      discountApplied: discountPct,
      currency:        "USD",
      packageId:       pkg.id,
      coins:           pkg.coins + pkg.bonusCoins,
    });
  } catch (err: any) {
    req.log.error({ err }, "PayPal order creation failed");
    res.status(503).json({ error: "Payment service error. Please try again." });
  }
});

// ── POST /coins/capture ───────────────────────────────────────────────────────
// Called by the frontend after PayPal redirects back with ?token=ORDER_ID.
// Captures the PayPal order and credits coins synchronously.

router.post("/coins/capture", async (req, res): Promise<void> => {
  const parsed = CaptureCoinOrderBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }

  const { firebaseUid, orderId } = parsed.data;

  try {
    const { captureId, status, customId } = await capturePayPalOrder(orderId);

    if (status !== "COMPLETED") {
      req.log.warn({ orderId, status }, "PayPal capture status not COMPLETED");
      res.status(402).json({ error: `Payment not completed (status: ${status})` });
      return;
    }

    // Extract uid + packageId from customId ("firebaseUid:packageId")
    const [uidFromMeta, packageId] = customId.split(":");
    const resolvedUid = firebaseUid || uidFromMeta;

    if (!resolvedUid || !packageId) {
      req.log.warn({ orderId, customId }, "PayPal capture: invalid custom_id metadata");
      res.status(400).json({ error: "Invalid payment metadata — cannot credit coins" });
      return;
    }

    const { alreadyProcessed, totalCoins } = await creditCoinsForPayment(
      req.log,
      resolvedUid,
      captureId,
      orderId,
      packageId
    );

    req.log.info(
      { orderId, captureId, resolvedUid, totalCoins, alreadyProcessed },
      "PayPal order captured"
    );

    res.json({ success: true, alreadyProcessed, coins: totalCoins });
  } catch (err: any) {
    req.log.error({ err, orderId }, "PayPal capture failed");
    res.status(500).json({ error: err?.message || "Payment capture failed — contact support" });
  }
});

// ── GET /coins/paypal-client-id ───────────────────────────────────────────────
// Returns the PayPal client ID for the JS SDK. The client ID is a public key
// (safe to expose) — the secret never leaves the server.
router.get("/coins/paypal-client-id", (_req, res) => {
  res.json({
    clientId: process.env.PAYPAL_CLIENT_ID ?? null,
    mode:     process.env.PAYPAL_MODE ?? "live",
  });
});

export default router;
