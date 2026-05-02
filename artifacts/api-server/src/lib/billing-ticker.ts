/**
 * Server-side per-minute billing ticker for active video calls.
 *
 * Design goals:
 *  - Never trust the client for duration or billing amounts.
 *  - All coin deductions are atomic Postgres UPDATEs that only succeed
 *    when the caller has sufficient balance (no overdraft possible).
 *  - The ticker is idempotent: it computes how many full minutes of the
 *    call have elapsed vs how many have already been billed, and charges
 *    only the unbilled whole minutes. This means a server restart or a
 *    slow tick simply catches up on the next run.
 *  - When balance is insufficient for the next minute, the Firestore call
 *    doc status is set to 'ended_insufficient_balance'. The client watches
 *    this field via onSnapshot and disconnects immediately.
 */

import { sql } from "drizzle-orm";
import { db, coinTransactionsTable } from "@workspace/db";
import { logger } from "./logger";
import {
  getActiveCallSessions,
  incrementCoinsDeducted,
  setCallStatus,
  type CallSession,
} from "./firestore-calls";

const TICK_INTERVAL_MS = 60_000; // 60 seconds

let handle: ReturnType<typeof setInterval> | null = null;

// ── Core deduction logic ──────────────────────────────────────────────────────

async function processCall(session: CallSession): Promise<void> {
  const { callId, callerUid, ratePerMin, startTime, coinsDeductedSoFar } = session;

  if (!callId || !callerUid || ratePerMin <= 0) return;

  // How many whole minutes of the call have elapsed (server-authoritative)?
  const elapsedMs      = Date.now() - new Date(startTime).getTime();
  const minutesElapsed = Math.floor(elapsedMs / 60_000);

  // How many minutes have already been billed?
  const minutesBilled  = Math.floor(coinsDeductedSoFar / ratePerMin);

  if (minutesBilled >= minutesElapsed) {
    // Nothing to do this tick — already up to date.
    return;
  }

  const minutesToCharge = minutesElapsed - minutesBilled;
  const coinsToCharge   = minutesToCharge * ratePerMin;

  // Check whether the NEXT minute will be affordable (look-ahead to trigger
  // disconnect before the call goes into debt).
  const nextMinuteCost = ratePerMin;

  // Atomic Postgres deduction: the UPDATE only succeeds (returns a row) when
  // coin_balance >= coinsToCharge. This prevents any overdraft.
  const deductResult = await db.execute(
    sql`UPDATE users
           SET coin_balance = coin_balance - ${coinsToCharge}
         WHERE firebase_uid  = ${callerUid}
           AND coin_balance  >= ${coinsToCharge}
         RETURNING coin_balance`
  );

  if ((deductResult.rows as unknown[]).length === 0) {
    // Insufficient balance → signal client to disconnect.
    logger.info({ callId, callerUid, coinsToCharge }, "Billing tick: insufficient balance — ending call");
    await setCallStatus(callId, "ended_insufficient_balance");
    return;
  }

  // Deduction succeeded — record it.
  await incrementCoinsDeducted(callId, coinsToCharge);

  await db.insert(coinTransactionsTable).values({
    firebaseUid: callerUid,
    type:        "debit",
    amount:      coinsToCharge,
    description: `Per-minute call billing — call ${callId} (${minutesToCharge} min @ ${ratePerMin}/min)`,
  });

  // Remaining balance after deduction (from the UPDATE's RETURNING clause)
  const remainingBalance = Number(
    (deductResult.rows as Array<{ coin_balance: string | number }>)[0]?.coin_balance ?? 0
  );

  logger.info(
    { callId, callerUid, coinsToCharge, remainingBalance },
    "Billing tick: deduction applied"
  );

  // Look-ahead: if the remaining balance can't cover the next minute, proactively
  // signal the client to show the low-balance warning / initiate top-up flow.
  if (remainingBalance < nextMinuteCost) {
    logger.info({ callId, callerUid, remainingBalance, nextMinuteCost }, "Billing tick: balance too low for next minute — ending call");
    await setCallStatus(callId, "ended_insufficient_balance");
  }
}

// ── Tick ──────────────────────────────────────────────────────────────────────

async function tick(): Promise<void> {
  const activeSessions = await getActiveCallSessions();

  if (activeSessions.length === 0) return;

  logger.info({ count: activeSessions.length }, "Billing tick: processing active calls");

  await Promise.allSettled(
    activeSessions
      .filter((s) => s.callId && s.callerUid)
      .map((s) =>
        processCall(s).catch((err: unknown) =>
          logger.error(
            { callId: s.callId, err: err instanceof Error ? err.message : String(err) },
            "Billing tick: error processing call"
          )
        )
      )
  );
}

// ── Lifecycle ─────────────────────────────────────────────────────────────────

export function startBillingTicker(): void {
  if (handle) return; // already running
  handle = setInterval(() => {
    tick().catch((err: unknown) =>
      logger.error(
        { err: err instanceof Error ? err.message : String(err) },
        "Billing ticker error"
      )
    );
  }, TICK_INTERVAL_MS);

  logger.info({ intervalMs: TICK_INTERVAL_MS }, "Billing ticker started");
}

export function stopBillingTicker(): void {
  if (!handle) return;
  clearInterval(handle);
  handle = null;
  logger.info("Billing ticker stopped");
}
