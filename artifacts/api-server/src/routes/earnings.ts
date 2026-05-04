import { Router, type IRouter } from "express";
import { and, eq, desc, inArray, gt } from "drizzle-orm";
import {
  db,
  usersTable,
  coinTransactionsTable,
  callRecordsTable,
  withdrawalRequestsTable,
  userKycTable,
  kycSubmissionsTable,
} from "@workspace/db";
import {
  GetEarningsSummaryQueryParams,
  RequestWithdrawalBody,
} from "@workspace/api-zod";
import { sendWithdrawalNotification } from "../lib/email";

const router: IRouter = Router();

// ── Conversion + withdrawal rules ─────────────────────────────────────────────
const COIN_TO_INR                     = 0.40;  // ₹0.40 per coin (host payout rate)
const FIRST_WITHDRAWAL_MIN_COINS      = 500;   // ₹200 payout (500 × ₹0.40)
const SUBSEQUENT_WITHDRAWAL_MIN_COINS = 200;   // ₹80 payout  (200 × ₹0.40)
const WITHDRAWAL_COOLDOWN_MS          = 7 * 24 * 60 * 60 * 1000; // 7 days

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

async function mirrorWithdrawalToFirestore(opts: {
  id: string;
  uid: string;
  coins: number;
  amountInr: number;
  payoutInfo: string | null;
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
        payout_info:  fsStr(opts.payoutInfo ?? ""),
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
      id:        String(w.id),
      amountInr: Number(w.amountUsd),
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

  const { firebaseUid, coins } = parsed.data;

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

  // ── 7-day cooldown ────────────────────────────────────────────────────────
  const sevenDaysAgo = new Date(Date.now() - WITHDRAWAL_COOLDOWN_MS);
  const recentWithdrawals = await db
    .select()
    .from(withdrawalRequestsTable)
    .where(
      and(
        eq(withdrawalRequestsTable.firebaseUid, firebaseUid),
        gt(withdrawalRequestsTable.createdAt, sevenDaysAgo)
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

  const [withdrawal] = await db
    .insert(withdrawalRequestsTable)
    .values({
      firebaseUid,
      coins,
      amountUsd:   String(amountInr),  // reusing column; stores INR value
      bankAccount: kyc.bankAccountNumber ?? undefined,
      status:      "pending",
    })
    .returning();

  // Mirror to Firestore (non-fatal)
  // NOTE: Hosts earning above ₹50,000/year are subject to 10% TDS (Section 194J).
  // Deduct TDS when approving if annual_earnings_inr > 50000.
  mirrorWithdrawalToFirestore({
    id:          String(withdrawal.id),
    uid:         firebaseUid,
    coins,
    amountInr,
    payoutInfo:  kyc.payoutInfo,
    bankDetails: kyc.bankAccountNumber,
    timestamp:   now.toISOString(),
  });

  // Send admin email notification (non-fatal — runs after response)
  const requestId = String(withdrawal.id);
  setImmediate(async () => {
    try {
      // Fetch full bank details from kyc_submissions for email body
      const [kycSub] = await db
        .select({
          bankName:          kycSubmissionsTable.bankName,
          bankBranch:        kycSubmissionsTable.bankBranch,
          bankCity:          kycSubmissionsTable.bankCity,
          bankIfsc:          kycSubmissionsTable.bankIfsc,
          bankAccountMasked: kycSubmissionsTable.bankAccountMasked,
          accountType:       kycSubmissionsTable.accountType,
          legalName:         kycSubmissionsTable.legalName,
        })
        .from(kycSubmissionsTable)
        .where(
          and(
            eq(kycSubmissionsTable.userId, firebaseUid),
            eq(kycSubmissionsTable.status, "verified")
          )
        )
        .orderBy(desc(kycSubmissionsTable.submittedAt))
        .limit(1);

      await sendWithdrawalNotification({
        requestId,
        requestedAt:       withdrawal.createdAt,
        displayName:       user.displayName,
        email:             user.email,
        firebaseUid,
        legalName:         kycSub?.legalName  ?? kyc.fullName,
        bankAccountMasked: kycSub?.bankAccountMasked ?? kyc.bankAccountNumber,
        bankIfsc:          kycSub?.bankIfsc   ?? kyc.payoutInfo,
        bankName:          kycSub?.bankName   ?? null,
        bankBranch:        kycSub?.bankBranch ?? null,
        bankCity:          kycSub?.bankCity   ?? null,
        accountType:       kycSub?.accountType ?? "savings",
        coins,
        amountInr,
      });
    } catch (err) {
      // eslint-disable-next-line no-console
      console.error("Withdrawal email error (non-fatal):", err);
    }
  });

  res.json({
    ...withdrawal,
    id:        String(withdrawal.id),
    amountInr: Number(withdrawal.amountUsd),
    createdAt: withdrawal.createdAt.toISOString(),
  });
});

export default router;
