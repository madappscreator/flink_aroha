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
} from "../lib/firestore-payments";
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
const FIRST_PURCHASE_BONUS = 0.3;

// ── Shared: credit coins for a confirmed payment (idempotent) ─────────────────
export async function creditCoinsForPayment(
  log:         { info: (...a: any[]) => void; warn: (...a: any[]) => void; error: (...a: any[]) => void },
  firebaseUid: string,
  paymentId:   string,
  sessionId:   string,
  packageId:   string
): Promise<{ alreadyProcessed: boolean; totalCoins: number }> {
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

  await markPaymentProcessed(paymentId, { firebaseUid, coins: baseCoins, orderId: sessionId });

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
// TODO: Razorpay order creation (see Prompt 2)

router.post("/coins/order", async (req, res): Promise<void> => {
  const parsed = CreateCoinOrderBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }

  req.log.info({ packageId: parsed.data.packageId }, "Coin order requested — payment gateway not yet configured");
  res.status(503).json({ error: "Payment gateway not yet configured. Please check back soon." });
});

// ── POST /coins/capture ───────────────────────────────────────────────────────
// TODO: Razorpay payment capture (see Prompt 2)

router.post("/coins/capture", async (req, res): Promise<void> => {
  const parsed = CaptureCoinOrderBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }

  req.log.info({ orderId: parsed.data.orderId }, "Coin capture requested — payment gateway not yet configured");
  res.status(503).json({ error: "Payment gateway not yet configured. Please check back soon." });
});

export default router;
