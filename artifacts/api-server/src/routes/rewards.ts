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

function rewardForStreakDay(day: number): { coins: number; videoCards: number } {
  if (day === 7) return { coins: 5, videoCards: 3 };
  return { coins: Math.min(3, day), videoCards: 0 };
}

function computeNextStreakDay(user: { lastClaimDate: string | null; loginStreak: number }): number {
  const today = todayUtc();
  const yest = yesterdayUtc();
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

  const today = todayUtc();
  const canClaim = user.lastClaimDate !== today;
  const nextStreakDay = computeNextStreakDay(user);
  const { coins, videoCards } = rewardForStreakDay(nextStreakDay);

  res.json({
    canClaim,
    currentStreak: user.loginStreak,
    nextStreakDay,
    nextRewardCoins: coins,
    nextRewardVideoCards: videoCards,
    lastClaimDate: user.lastClaimDate,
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
  const { coins, videoCards } = rewardForStreakDay(newStreakDay);

  const newCoinBalance = user.coinBalance + coins;
  const newVideoCardCount = user.videoCallCards + videoCards;

  await db
    .update(usersTable)
    .set({
      coinBalance: newCoinBalance,
      videoCallCards: newVideoCardCount,
      loginStreak: newStreakDay,
      lastClaimDate: today,
    })
    .where(eq(usersTable.firebaseUid, parsed.data.firebaseUid));

  await db.insert(dailyRewardsLogTable).values({
    firebaseUid: parsed.data.firebaseUid,
    claimDate: today,
    streakDay: newStreakDay,
    coinsAwarded: coins,
    videoCardsAwarded: videoCards,
  });

  if (coins > 0) {
    await db.insert(coinTransactionsTable).values({
      firebaseUid: parsed.data.firebaseUid,
      type: "credit",
      amount: coins,
      description: `Daily login reward (Day ${newStreakDay})`,
    });
  }

  res.json({
    coinsAwarded: coins,
    videoCardsAwarded: videoCards,
    newStreakDay,
    newCoinBalance,
    newVideoCardCount,
  });
});

export default router;
