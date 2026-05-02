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

const router: IRouter = Router();

const COIN_PACKAGES = [
  { id: "pack_50",   name: "Starter Pack",  coins: 50,   priceInr: 49,  bonusCoins: 0,   popular: false },
  { id: "pack_150",  name: "Value Pack",    coins: 150,  priceInr: 129, bonusCoins: 10,  popular: false },
  { id: "pack_350",  name: "Popular Pack",  coins: 350,  priceInr: 299, bonusCoins: 30,  popular: true  },
  { id: "pack_700",  name: "Premium Pack",  coins: 700,  priceInr: 549, bonusCoins: 100, popular: false },
  { id: "pack_1500", name: "Ultimate Pack", coins: 1500, priceInr: 999, bonusCoins: 250, popular: false },
];

const MAX_PAID_REFERRALS     = 50;                   // cap per inviter
const MIN_ACCOUNT_AGE_MS     = 24 * 60 * 60 * 1000; // 24 hours in milliseconds

const getRazorpay = () => {
  const keyId     = process.env.RAZORPAY_KEY_ID;
  const keySecret = process.env.RAZORPAY_KEY_SECRET;
  if (!keyId || !keySecret) throw new Error("Razorpay keys not configured");
  return new Razorpay({ key_id: keyId, key_secret: keySecret });
};

router.get("/coins/packages", async (_req, res): Promise<void> => {
  res.json(COIN_PACKAGES);
});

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
    firebaseUid: parsed.data.firebaseUid,
    balance:     user.coinBalance,
    transactions: transactions.map((t) => ({
      ...t,
      id:        String(t.id),
      createdAt: t.createdAt.toISOString(),
    })),
  });
});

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
    res.status(403).json({
      error: "Coin purchases are not available for this account type",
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

router.post("/coins/verify", async (req, res): Promise<void> => {
  const parsed = VerifyCoinPaymentBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }

  const {
    firebaseUid,
    razorpayOrderId,
    razorpayPaymentId,
    razorpaySignature,
    packageId,
  } = parsed.data;

  // ── 1. Verify Razorpay signature ──────────────────────────────────────────
  const keySecret         = process.env.RAZORPAY_KEY_SECRET || "";
  const expectedSignature = crypto
    .createHmac("sha256", keySecret)
    .update(`${razorpayOrderId}|${razorpayPaymentId}`)
    .digest("hex");

  if (expectedSignature !== razorpaySignature) {
    res.status(400).json({ error: "Invalid payment signature" });
    return;
  }

  const pkg = COIN_PACKAGES.find((p) => p.id === packageId);
  if (!pkg) {
    res.status(404).json({ error: "Package not found" });
    return;
  }

  const totalCoins = pkg.coins + pkg.bonusCoins;

  const [user] = await db
    .select()
    .from(usersTable)
    .where(eq(usersTable.firebaseUid, firebaseUid));

  if (!user) {
    res.status(404).json({ error: "User not found" });
    return;
  }

  if (user.gender === "female") {
    res.status(403).json({
      error: "Coin purchases are not available for this account type",
    });
    return;
  }

  // ── 2. Credit purchase coins ───────────────────────────────────────────────
  await db
    .update(usersTable)
    .set({ coinBalance: sql`${usersTable.coinBalance} + ${totalCoins}` })
    .where(eq(usersTable.firebaseUid, firebaseUid));

  await db.insert(coinTransactionsTable).values({
    firebaseUid,
    type:             "purchase",
    amount:           totalCoins,
    description:      `Purchased ${pkg.name} (${totalCoins} coins)`,
    razorpayOrderId,
    razorpayPaymentId,
  });

  // ── 3. Referral bonus — only on the very first successful purchase ─────────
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

    const isFirstPurchase = allPurchases.length === 1; // only the one just inserted

    if (isFirstPurchase && user.referredBy) {
      const now            = new Date();
      const accountAgeMs   = now.getTime() - user.createdAt.getTime();
      const accountOldEnough = accountAgeMs >= MIN_ACCOUNT_AGE_MS;

      if (!accountOldEnough) {
        req.log.info(
          { firebaseUid, accountAgeMs },
          "Referral bonus skipped: account younger than 24 h"
        );
      } else if (!user.emailVerified) {
        req.log.info(
          { firebaseUid },
          "Referral bonus skipped: email not verified"
        );
      } else {
        // Find the pending redemption row created at signup.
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
          // Verify the inviter has not already reached the 50-referral cap.
          const paidReferralCount = await db
            .select()
            .from(referralRedemptionsTable)
            .where(
              and(
                eq(referralRedemptionsTable.referrerUid, user.referredBy),
                eq(referralRedemptionsTable.rewardPaid,  true)
              )
            );

          if (paidReferralCount.length >= MAX_PAID_REFERRALS) {
            req.log.info(
              { inviterUid: user.referredBy },
              "Referral bonus skipped: inviter has reached the 50-referral cap"
            );
          } else {
            const nowIso = now.toISOString();

            // Credit 20 coins to the invitee.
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

            // Credit 50 coins to the inviter.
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

            // Mark the redemption as paid.
            await db
              .update(referralRedemptionsTable)
              .set({ rewardPaid: true, paidAt: now })
              .where(eq(referralRedemptionsTable.id, redemption.id));

            // ── Firestore mirrors ────────────────────────────────────────────
            // 1. Update referral tracking doc.
            markReferralBonusPaid(user.referredBy, firebaseUid, nowIso).catch(
              () => {}
            );

            // 2. Log both bonus transactions to Firestore transaction_history.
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

            req.log.info(
              { inviteeUid: firebaseUid, inviterUid: user.referredBy },
              "Referral bonuses paid"
            );
          }
        }
      }
    }
  } catch (err) {
    // Referral bonus failure must never break the payment confirmation response.
    req.log.error({ err, firebaseUid }, "Referral bonus processing error");
  }

  // ── 4. Return updated wallet ───────────────────────────────────────────────
  const [updatedUser] = await db
    .select()
    .from(usersTable)
    .where(eq(usersTable.firebaseUid, firebaseUid));

  const transactions = await db
    .select()
    .from(coinTransactionsTable)
    .where(eq(coinTransactionsTable.firebaseUid, firebaseUid))
    .orderBy(desc(coinTransactionsTable.createdAt))
    .limit(50);

  res.json({
    firebaseUid,
    balance:      updatedUser.coinBalance,
    transactions: transactions.map((t) => ({
      ...t,
      id:        String(t.id),
      createdAt: t.createdAt.toISOString(),
    })),
  });
});

export default router;
