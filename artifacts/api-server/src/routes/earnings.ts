import { Router, type IRouter } from "express";
import { and, eq, desc, inArray } from "drizzle-orm";
import {
  db,
  usersTable,
  coinTransactionsTable,
  callRecordsTable,
  withdrawalRequestsTable,
  userKycTable,
} from "@workspace/db";
import {
  GetEarningsSummaryQueryParams,
  RequestWithdrawalBody,
} from "@workspace/api-zod";

const router: IRouter = Router();

// Conversion + withdrawal rules.
const COIN_TO_INR = 0.78;
const FIRST_WITHDRAWAL_MIN_COINS = 1500;
const SUBSEQUENT_WITHDRAWAL_MIN_INR = 500;
const SUBSEQUENT_WITHDRAWAL_MIN_COINS = Math.ceil(
  SUBSEQUENT_WITHDRAWAL_MIN_INR / COIN_TO_INR
);

function minimumCoinsFor(firstWithdrawalCompleted: boolean): number {
  return firstWithdrawalCompleted
    ? SUBSEQUENT_WITHDRAWAL_MIN_COINS
    : FIRST_WITHDRAWAL_MIN_COINS;
}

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

  // All credit transactions for this user.
  const creditTxns = await db
    .select()
    .from(coinTransactionsTable)
    .where(eq(coinTransactionsTable.firebaseUid, firebaseUid))
    .orderBy(desc(coinTransactionsTable.createdAt));

  const totalCoinsEarned = creditTxns
    .filter((t) => t.type === "credit")
    .reduce((sum, t) => sum + t.amount, 0);

  // Call stats from the host (callee) perspective.
  const callsAsCallee = await db
    .select()
    .from(callRecordsTable)
    .where(eq(callRecordsTable.calleeUid, firebaseUid));

  const totalCallMinutes = callsAsCallee.reduce(
    (sum, c) => sum + Math.ceil(c.durationSeconds / 60),
    0
  );
  const totalCalls = callsAsCallee.length;

  const oneWeekAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);
  const weeklyEarnings = creditTxns
    .filter((t) => t.type === "credit" && t.createdAt >= oneWeekAgo)
    .reduce((sum, t) => sum + t.amount, 0);

  const withdrawals = await db
    .select()
    .from(withdrawalRequestsTable)
    .where(eq(withdrawalRequestsTable.firebaseUid, firebaseUid))
    .orderBy(desc(withdrawalRequestsTable.createdAt));

  // Pending = anything not yet completed/rejected. These do NOT deduct coins
  // from the wallet, but we surface them so the UI can prevent duplicates.
  const pendingWithdrawal = withdrawals
    .filter((w) => w.status === "pending" || w.status === "processing")
    .reduce((sum, w) => sum + w.coins, 0);

  const firstWithdrawalCompleted = withdrawals.some(
    (w) => w.status === "completed"
  );

  // KYC status (per-user uniqueness is enforced by schema).
  const [kyc] = await db
    .select()
    .from(userKycTable)
    .where(eq(userKycTable.firebaseUid, firebaseUid));

  res.json({
    firebaseUid,
    totalCoinsEarned,
    availableCoins: user.coinBalance,
    totalCallMinutes,
    totalCalls,
    weeklyEarnings,
    pendingWithdrawal,
    kycVerified: kyc?.status === "verified",
    kycStatus: kyc?.status ?? null,
    firstWithdrawalCompleted,
    minimumCoinsRequired: minimumCoinsFor(firstWithdrawalCompleted),
    coinToInrRate: COIN_TO_INR,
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

  // Withdrawals are a host-side feature.
  if (user.gender !== "female") {
    res.status(403).json({
      error: "Withdrawals are only available for host accounts",
    });
    return;
  }

  // KYC + bank verification must be approved before requesting payout.
  const [kyc] = await db
    .select()
    .from(userKycTable)
    .where(eq(userKycTable.firebaseUid, firebaseUid));

  if (!kyc || kyc.status !== "verified") {
    res.status(403).json({
      error:
        "KYC verification required before requesting a withdrawal. Please submit your KYC and wait for approval.",
    });
    return;
  }

  // Block stacking multiple in-flight requests.
  const inFlight = await db
    .select()
    .from(withdrawalRequestsTable)
    .where(
      and(
        eq(withdrawalRequestsTable.firebaseUid, firebaseUid),
        inArray(withdrawalRequestsTable.status, ["pending", "processing"])
      )
    );

  if (inFlight.length > 0) {
    res.status(409).json({
      error:
        "You already have a withdrawal request awaiting approval. Please wait for it to be processed.",
    });
    return;
  }

  // Determine the per-request minimum (first vs subsequent).
  const completed = await db
    .select()
    .from(withdrawalRequestsTable)
    .where(
      and(
        eq(withdrawalRequestsTable.firebaseUid, firebaseUid),
        eq(withdrawalRequestsTable.status, "completed")
      )
    );

  const firstWithdrawalCompleted = completed.length > 0;
  const minCoins = minimumCoinsFor(firstWithdrawalCompleted);

  if (coins < minCoins) {
    const minInr = (minCoins * COIN_TO_INR).toFixed(2);
    res.status(400).json({
      error: firstWithdrawalCompleted
        ? `Minimum withdrawal is ${minCoins} coins (~₹${minInr}).`
        : `First withdrawal requires at least ${minCoins} coins.`,
    });
    return;
  }

  if (user.coinBalance < coins) {
    res.status(400).json({ error: "Insufficient coins" });
    return;
  }

  const amountInr = coins * COIN_TO_INR;

  // IMPORTANT: do NOT deduct coins here. Coins are only deducted after an
  // admin approves the request (status -> completed). Until then the request
  // simply sits in `pending`.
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

  res.json({
    ...withdrawal,
    id: String(withdrawal.id),
    amountInr: Number(withdrawal.amountInr),
    createdAt: withdrawal.createdAt.toISOString(),
  });
});

export default router;
