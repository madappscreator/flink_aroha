import { Router, type IRouter } from "express";
import { eq, desc, sql } from "drizzle-orm";
import { db, usersTable, coinTransactionsTable, callRecordsTable, withdrawalRequestsTable } from "@workspace/db";
import {
  GetEarningsSummaryQueryParams,
  RequestWithdrawalBody,
} from "@workspace/api-zod";

const router: IRouter = Router();

router.get("/earnings/summary", async (req, res): Promise<void> => {
  const parsed = GetEarningsSummaryQueryParams.safeParse(req.query);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }

  const { firebaseUid } = parsed.data;

  const [user] = await db
    .select()
    .from(usersTable)
    .where(eq(usersTable.firebaseUid, firebaseUid));

  if (!user) {
    res.status(404).json({ error: "User not found" });
    return;
  }

  // Get all credit transactions for this user
  const creditTxns = await db
    .select()
    .from(coinTransactionsTable)
    .where(eq(coinTransactionsTable.firebaseUid, firebaseUid))
    .orderBy(desc(coinTransactionsTable.createdAt));

  const totalCoinsEarned = creditTxns
    .filter((t) => t.type === "credit")
    .reduce((sum, t) => sum + t.amount, 0);

  // Call stats from callee perspective
  const callsAsCallee = await db
    .select()
    .from(callRecordsTable)
    .where(eq(callRecordsTable.calleeUid, firebaseUid));

  const totalCallMinutes = callsAsCallee.reduce(
    (sum, c) => sum + Math.ceil(c.durationSeconds / 60),
    0
  );
  const totalCalls = callsAsCallee.length;

  // Weekly earnings (last 7 days)
  const oneWeekAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);
  const weeklyEarnings = creditTxns
    .filter((t) => t.type === "credit" && t.createdAt >= oneWeekAgo)
    .reduce((sum, t) => sum + t.amount, 0);

  // Withdrawal history
  const withdrawals = await db
    .select()
    .from(withdrawalRequestsTable)
    .where(eq(withdrawalRequestsTable.firebaseUid, firebaseUid))
    .orderBy(desc(withdrawalRequestsTable.createdAt));

  const pendingWithdrawal = withdrawals
    .filter((w) => w.status === "pending" || w.status === "processing")
    .reduce((sum, w) => sum + w.coins, 0);

  res.json({
    firebaseUid,
    totalCoinsEarned,
    availableCoins: user.coinBalance,
    totalCallMinutes,
    totalCalls,
    weeklyEarnings,
    pendingWithdrawal,
    withdrawalHistory: withdrawals.map((w) => ({
      ...w,
      id: String(w.id),
      amountInr: Number(w.amountInr),
      createdAt: w.createdAt.toISOString(),
    })),
  });
});

router.post("/earnings/withdraw", async (req, res): Promise<void> => {
  const parsed = RequestWithdrawalBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }

  const { firebaseUid, coins, upiId, bankAccount } = parsed.data;

  const [user] = await db
    .select()
    .from(usersTable)
    .where(eq(usersTable.firebaseUid, firebaseUid));

  if (!user) {
    res.status(404).json({ error: "User not found" });
    return;
  }

  if (user.coinBalance < coins) {
    res.status(400).json({ error: "Insufficient coins" });
    return;
  }

  // 1 coin = ₹0.78 INR
  const amountInr = coins * 0.78;

  const [withdrawal] = await db
    .insert(withdrawalRequestsTable)
    .values({
      firebaseUid,
      coins,
      amountInr: String(amountInr),
      upiId: upiId ?? undefined,
      bankAccount: bankAccount ?? undefined,
      status: "pending",
    })
    .returning();

  // Deduct coins
  await db
    .update(usersTable)
    .set({ coinBalance: user.coinBalance - coins })
    .where(eq(usersTable.firebaseUid, firebaseUid));

  await db.insert(coinTransactionsTable).values({
    firebaseUid,
    type: "debit",
    amount: coins,
    description: `Withdrawal request - ₹${amountInr.toFixed(2)}`,
  });

  res.json({
    ...withdrawal,
    id: String(withdrawal.id),
    amountInr: Number(withdrawal.amountInr),
    createdAt: withdrawal.createdAt.toISOString(),
  });
});

export default router;
