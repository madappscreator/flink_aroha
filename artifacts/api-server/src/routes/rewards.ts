import { Router, type IRouter } from "express";
import { eq } from "drizzle-orm";
import { db, usersTable, dailyRewardsLogTable, coinTransactionsTable } from "@workspace/db";
import { GetDailyRewardStatusQueryParams, ClaimDailyRewardBody } from "@workspace/api-zod";

const router: IRouter = Router();

function todayUtc(): string {
  return new Date().toISOString().slice(0, 10);
}

function yesterdayUtc(): string {
  const d = new Date();
  d.setUTCDate(d.getUTCDate() - 1);
  return d.toISOString().slice(0, 10);
}

/**
 * Gender-aware streak rewards:
 *  - Females: coin rewards (1–3 coins; Day 7 = 5 coins + 3 video cards). Coins motivate
 *    host activity without reducing their purchase behavior (they don't buy coins).
 *  - Males: no coin rewards (coins are a purchase item for men). Instead, grant a 5%
 *    discount on their next coin purchase — keeps the streak engagement without
 *    cannibalising paid coin sales. Day 7 still grants video cards as a non-monetary bonus.
 */
function rewardForStreakDay(
  day:    number,
  gender: string
): { coins: number; videoCards: number; discountPct: number } {
  if (gender !== "female") {
    return { coins: 0, videoCards: day === 7 ? 3 : 0, discountPct: 5 };
  }
  if (day === 7) return { coins: 5, videoCards: 3, discountPct: 0 };
  return { coins: Math.min(3, day), videoCards: 0, discountPct: 0 };
}

function computeNextStreakDay(user: { lastClaimDate: string | null; loginStreak: number }): number {
  const today = todayUtc();
  const yest  = yesterdayUtc();
  if (!user.lastClaimDate) return 1;
  if (user.lastClaimDate === today) return user.loginStreak;
  if (user.lastClaimDate === yest) {
    const next = user.loginStreak + 1;
    return next > 7 ? 1 : next;
  }
  return 1;
}

router.get("/rewards/daily/status", async (req, res): Promise<void> => {
  const parsed = GetDailyRewardStatusQueryParams.safeParse(req.query);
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

  const today          = todayUtc();
  const canClaim       = user.lastClaimDate !== today;
  const nextStreakDay   = computeNextStreakDay(user);
  const { coins, videoCards, discountPct } = rewardForStreakDay(nextStreakDay, user.gender);

  res.json({
    canClaim,
    currentStreak:       user.loginStreak,
    nextStreakDay,
    nextRewardCoins:     coins,
    nextRewardVideoCards: videoCards,
    isDiscountReward:    user.gender !== "female",
    nextDiscountPct:     discountPct,
    lastClaimDate:       user.lastClaimDate,
  });
});

router.post("/rewards/daily/claim", async (req, res): Promise<void> => {
  const parsed = ClaimDailyRewardBody.safeParse(req.body);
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

  const today = todayUtc();
  if (user.lastClaimDate === today) {
    res.status(400).json({ error: "Already claimed today" });
    return;
  }

  const newStreakDay = computeNextStreakDay(user);
  const { coins, videoCards, discountPct } = rewardForStreakDay(newStreakDay, user.gender);

  const newCoinBalance    = user.coinBalance + coins;
  const newVideoCardCount = user.videoCallCards + videoCards;

  await db
    .update(usersTable)
    .set({
      coinBalance:       newCoinBalance,
      videoCallCards:    newVideoCardCount,
      loginStreak:       newStreakDay,
      lastClaimDate:     today,
      // For males: set the discount flag. Overwrites any existing discount so
      // claiming again simply refreshes it (idempotent at 5%).
      ...(discountPct > 0 ? { streakDiscountPct: discountPct } : {}),
    })
    .where(eq(usersTable.firebaseUid, parsed.data.firebaseUid));

  await db.insert(dailyRewardsLogTable).values({
    firebaseUid:       parsed.data.firebaseUid,
    claimDate:         today,
    streakDay:         newStreakDay,
    coinsAwarded:      coins,
    videoCardsAwarded: videoCards,
  });

  // Only log a coin transaction for users who actually received coins (females).
  if (coins > 0) {
    await db.insert(coinTransactionsTable).values({
      firebaseUid: parsed.data.firebaseUid,
      type:        "credit",
      amount:      coins,
      description: `Daily login reward (Day ${newStreakDay})`,
    });
  }

  res.json({
    coinsAwarded:      coins,
    videoCardsAwarded: videoCards,
    newStreakDay,
    newCoinBalance,
    newVideoCardCount,
    discountGranted:   discountPct > 0,
    discountPct,
  });
});

export default router;
