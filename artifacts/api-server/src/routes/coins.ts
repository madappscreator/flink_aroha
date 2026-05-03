import { Router, type IRouter } from "express";
import { eq, and, desc, sql } from "drizzle-orm";
import Stripe from "stripe";
import {
  db,
  usersTable,
  coinTransactionsTable,
  referralRedemptionsTable,
} from "@workspace/db";
import {
  GetCoinWalletQueryParams,
  CreateCoinOrderBody,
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
import { getUncachableStripeClient, constructStripeEvent } from "../lib/stripeClient";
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

// ── Stripe webhook event handler (called from app.ts) ─────────────────────────
export async function handleStripeWebhookEvent(payload: Buffer, signature: string): Promise<void> {
  const event = await constructStripeEvent(payload, signature);
  if (!event) {
    logger.warn("Could not construct Stripe event — skipping custom handling");
    return;
  }

  if (event.type === "checkout.session.completed") {
    const session = event.data.object as Stripe.Checkout.Session;

    if (session.payment_status !== "paid") {
      logger.info({ sessionId: session.id }, "checkout.session.completed but not yet paid — skipping");
      return;
    }

    const { firebaseUid, packageId } = (session.metadata ?? {}) as {
      firebaseUid?: string;
      packageId?: string;
    };

    if (!firebaseUid || !packageId) {
      logger.warn({ sessionId: session.id }, "checkout.session.completed missing metadata");
      return;
    }

    logger.info({ sessionId: session.id, firebaseUid, packageId }, "checkout.session.completed — crediting coins");

    try {
      const { alreadyProcessed, totalCoins } = await creditCoinsForPayment(
        logger,
        firebaseUid,
        session.id,
        session.id,
        packageId
      );

      if (!alreadyProcessed) {
        logger.info({ sessionId: session.id, firebaseUid, totalCoins }, "Coins credited via Stripe webhook");
      }
    } catch (err) {
      logger.error({ err, sessionId: session.id, firebaseUid }, "Failed to credit coins from Stripe webhook");
      throw err;
    }
  }

  if (event.type === "payment_intent.payment_failed") {
    const pi = event.data.object as Stripe.PaymentIntent;
    await logPaymentIssue({
      eventType:   "payment.failed",
      paymentId:   pi.id,
      firebaseUid: undefined,
      amount:      pi.amount / 100,
      reason:      pi.last_payment_error?.message ?? "Payment failed",
    }).catch(() => {});
  }

  if (event.type === "charge.dispute.created") {
    const dispute = event.data.object as Stripe.Dispute;
    const paymentIntentId = typeof dispute.payment_intent === "string" ? dispute.payment_intent : "";
    const uid = paymentIntentId ? await getProcessedPaymentUid(paymentIntentId) : null;

    await logPaymentIssue({
      eventType:   "payment.dispute.created",
      paymentId:   paymentIntentId,
      firebaseUid: uid ?? undefined,
      amount:      dispute.amount / 100,
      reason:      dispute.reason ?? "Dispute raised",
    }).catch(() => {});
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
// Creates a Stripe Checkout Session for coin purchase.
// Returns {checkoutUrl, sessionId} for the client to redirect to.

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

  // Apply streak discount if the buyer has an active one
  const discountPct        = buyer.streakDiscountPct ?? 0;
  const originalPriceUsd   = pkg.priceUsd;
  const discountedPriceUsd = discountPct > 0
    ? Math.ceil(originalPriceUsd * (1 - discountPct / 100) * 100) / 100
    : originalPriceUsd;

  const amountCents = Math.round(discountedPriceUsd * 100);

  // Build base URL for success/cancel redirects
  const proto   = req.headers["x-forwarded-proto"] || req.protocol;
  const host    = req.headers["x-forwarded-host"]  || req.get("host") || "";
  const baseUrl = `${proto}://${host}`;

  let stripe: Stripe;
  try {
    stripe = await getUncachableStripeClient();
  } catch (err: any) {
    req.log.error({ err }, "Stripe not configured");
    res.status(503).json({ error: "Payment service temporarily unavailable. Please try again later." });
    return;
  }

  const session = await stripe.checkout.sessions.create({
    payment_method_types: ["card"],
    line_items: [{
      price_data: {
        currency:     "usd",
        unit_amount:  amountCents,
        product_data: {
          name:        pkg.name,
          description: `${pkg.coins + pkg.bonusCoins} Flink Aroha Coins`,
          images:      [],
        },
      },
      quantity: 1,
    }],
    mode:        "payment",
    success_url: `${baseUrl}/wallet?payment=success&sessionId={CHECKOUT_SESSION_ID}`,
    cancel_url:  `${baseUrl}/wallet?payment=cancelled`,
    metadata: {
      firebaseUid:       parsed.data.firebaseUid,
      packageId:         pkg.id,
      streakDiscountPct: String(discountPct),
    },
  });

  req.log.info({ sessionId: session.id, firebaseUid: parsed.data.firebaseUid, packageId: pkg.id }, "Stripe checkout session created");

  res.json({
    checkoutUrl:     session.url,
    sessionId:       session.id,
    amount:          discountedPriceUsd,
    originalAmount:  originalPriceUsd,
    discountApplied: discountPct,
    currency:        "USD",
    packageId:       pkg.id,
    coins:           pkg.coins + pkg.bonusCoins,
  });
});

export default router;
