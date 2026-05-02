import { Router, type IRouter } from "express";
import { and, eq, desc, inArray, lt } from "drizzle-orm";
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

// ── Conversion + withdrawal rules ─────────────────────────────────────────────
const COIN_TO_INR                    = 0.78;
const FIRST_WITHDRAWAL_MIN_COINS     = 500;   // ₹390 payout
const SUBSEQUENT_WITHDRAWAL_MIN_COINS = 200;   // ₹156 payout
const WITHDRAWAL_COOLDOWN_MS         = 7 * 24 * 60 * 60 * 1000; // 7 days

function minimumCoinsFor(firstWithdrawalCompleted: boolean): number {
  return firstWithdrawalCompleted
    ? SUBSEQUENT_WITHDRAWAL_MIN_COINS
    : FIRST_WITHDRAWAL_MIN_COINS;
}

// ── Firestore helpers (non-fatal mirrors) ─────────────────────────────────────
const FS_PROJECT = process.env.FIREBASE_PROJECT_ID;
const FS_KEY     = process.env.FIREBASE_API_KEY;
const FS_BASE    = FS_PROJECT
  ? `https://firestore.googleapis.com/v1/projects/${FS_PROJECT}/databases/(default)/documents`
  : null;

function fsStr(v: string)  { return { stringValue: v }; }
function fsInt(v: number)  { return { integerValue: String(v) }; }
function fsDbl(v: number)  { return { doubleValue: v }; }
function fsTs(v: string)   { return { timestampValue: v }; }

/**
 * Mirror a withdrawal request to Firestore `withdrawal_requests/{id}`.
 * Contains all fields required by the spec: uid, amount_coins, amount_inr,
 * bank_details, pan, status, timestamp.
 */
async function mirrorWithdrawalToFirestore(opts: {
  id: string;
  uid: string;
  coins: number;
  amountInr: number;
  pan: string | null;
  bankDetails: string | null;
  timestamp: string;
}): Promise<void> {
  if (!FS_BASE || !FS_KEY) return;
  await fetch(`${FS_BASE}/withdrawal_requests/${opts.id}?key=${FS_KEY}`, {
    method:  "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      fields: {
        uid:          fsStr(opts.uid),
        amount_coins: fsInt(opts.coins),
        amount_inr:   fsDbl(opts.amountInr),
        pan:          fsStr(opts.pan ?? ""),
        bank_details: fsStr(opts.bankDetails ?? ""),
        status:       fsStr("pending"),
        timestamp:    fsTs(opts.timestamp),
      },
    }),
  }).catch(() => {}); // non-fatal
}

// ── GET /earnings/summary ─────────────────────────────────────────────────────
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

  const creditTxns = await db
    .select()
    .from(coinTransactionsTable)
    .where(eq(coinTransactionsTable.firebaseUid, firebaseUid))
    .orderBy(desc(coinTransactionsTable.createdAt));

  const totalCoinsEarned = creditTxns
    .filter((t) => t.type === "credit")
    .reduce((sum, t) => sum + t.amount, 0);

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

  const pendingWithdrawal = withdrawals
    .filter((w) => w.status === "pending" || w.status === "processing")
    .reduce((sum, w) => sum + w.coins, 0);

  const firstWithdrawalCompleted = withdrawals.some((w) => w.status === "completed");

  // 7-day cooldown: expose when the next request is allowed
  const mostRecent = withdrawals[0];
  const withdrawalCooldownUntil =
    mostRecent &&
    Date.now() - mostRecent.createdAt.getTime() < WITHDRAWAL_COOLDOWN_MS
      ? new Date(mostRecent.createdAt.getTime() + WITHDRAWAL_COOLDOWN_MS).toISOString()
      : null;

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
    withdrawalCooldownUntil,
    withdrawalHistory: withdrawals.map((w) => ({
      ...w,
      id: String(w.id),
      amountInr: Number(w.amountInr),
      createdAt: w.createdAt.toISOString(),
    })),
  });
});

// ── POST /earnings/withdraw ───────────────────────────────────────────────────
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

  if (user.gender !== "female") {
    res.status(403).json({ error: "Withdrawals are only available for host accounts" });
    return;
  }

  // ── KYC gate ──────────────────────────────────────────────────────────────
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

  // ── Block stacked in-flight requests ─────────────────────────────────────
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

  // ── 7-day cooldown: max one withdrawal per 7 days ─────────────────────────
  const sevenDaysAgo = new Date(Date.now() - WITHDRAWAL_COOLDOWN_MS);
  const recentWithdrawals = await db
    .select()
    .from(withdrawalRequestsTable)
    .where(
      and(
        eq(withdrawalRequestsTable.firebaseUid, firebaseUid),
        // createdAt > sevenDaysAgo — using gt on timestamp col
        lt(sevenDaysAgo, withdrawalRequestsTable.createdAt)
      )
    )
    .orderBy(desc(withdrawalRequestsTable.createdAt))
    .limit(1);

  if (recentWithdrawals.length > 0) {
    const lastAt = recentWithdrawals[0].createdAt;
    const nextAllowed = new Date(lastAt.getTime() + WITHDRAWAL_COOLDOWN_MS);
    res.status(429).json({
      error: `You can only request one withdrawal per 7 days. Next allowed: ${nextAllowed.toISOString()}`,
      nextWithdrawalAllowedAt: nextAllowed.toISOString(),
    });
    return;
  }

  // ── Minimum coins check ───────────────────────────────────────────────────
  const allCompleted = await db
    .select()
    .from(withdrawalRequestsTable)
    .where(
      and(
        eq(withdrawalRequestsTable.firebaseUid, firebaseUid),
        eq(withdrawalRequestsTable.status, "completed")
      )
    );

  const firstWithdrawalCompleted = allCompleted.length > 0;
  const minCoins = minimumCoinsFor(firstWithdrawalCompleted);

  if (coins < minCoins) {
    const minInr = (minCoins * COIN_TO_INR).toFixed(2);
    res.status(400).json({
      error: firstWithdrawalCompleted
        ? `Minimum withdrawal is ${minCoins} coins (~₹${minInr}).`
        : `First withdrawal requires at least ${minCoins} coins (~₹${minInr}).`,
    });
    return;
  }

  if (user.coinBalance < coins) {
    res.status(400).json({ error: "Insufficient coins" });
    return;
  }

  const amountInr = coins * COIN_TO_INR;
  const now = new Date();

  // Coins are only deducted after admin approval (status → completed).
  const [withdrawal] = await db
    .insert(withdrawalRequestsTable)
    .values({
      firebaseUid,
      coins,
      amountInr: String(amountInr),
      upiId:       upiId       ?? undefined,
      bankAccount: bankAccount ?? undefined,
      status: "pending",
    })
    .returning();

  // Mirror to Firestore withdrawal_requests collection (non-fatal)
  mirrorWithdrawalToFirestore({
    id:          String(withdrawal.id),
    uid:         firebaseUid,
    coins,
    amountInr,
    pan:         kyc.panNumber,
    bankDetails: [kyc.bankAccountNumber, kyc.ifscCode].filter(Boolean).join(" / "),
    timestamp:   now.toISOString(),
  });

  res.json({
    ...withdrawal,
    id: String(withdrawal.id),
    amountInr: Number(withdrawal.amountInr),
    createdAt: withdrawal.createdAt.toISOString(),
  });
});

export default router;
