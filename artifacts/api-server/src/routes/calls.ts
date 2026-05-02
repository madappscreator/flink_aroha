import { Router, type IRouter } from "express";
import { eq, or, desc, sql } from "drizzle-orm";
import { RtcTokenBuilder, RtcRole } from "agora-token";
import {
  db,
  usersTable,
  callRecordsTable,
  coinTransactionsTable,
  effectiveCallRate,
} from "@workspace/db";
import {
  GetCallHistoryQueryParams,
  GetCallTokenBody,
  EndCallBody,
} from "@workspace/api-zod";
import { broadcastIncomingCall } from "../lib/signaling";
import {
  createCallSession,
  getCallSession,
  setCallStatus,
  incrementCoinsDeducted,
} from "../lib/firestore-calls";

const router: IRouter = Router();

// Y earns 40 %, platform keeps 60 %
const HOST_EARNING_SHARE = 0.4;

// Reconciliation threshold: if the ticker tally and the server-computed charge
// differ by more than this many coins, we adjust and record a correcting tx.
const RECONCILIATION_THRESHOLD = 5;

function buildAgoraToken(
  appId: string,
  cert: string,
  channel: string,
  uid: number,
  ttlSeconds: number
): string {
  const now = Math.floor(Date.now() / 1000);
  const exp = now + ttlSeconds;
  return RtcTokenBuilder.buildTokenWithUid(appId, cert, channel, uid, RtcRole.PUBLISHER, exp, exp);
}

// ── POST /calls/token ─────────────────────────────────────────────────────────
// Creates the Postgres call record AND the Firestore call session (server
// timestamp). The Firestore session is what the client and billing ticker
// use for authoritative start time and status.
router.post("/calls/token", async (req, res): Promise<void> => {
  const parsed = GetCallTokenBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }

  const { callerFirebaseUid, calleeFirebaseUid, channelName } = parsed.data;
  req.log.info({ callerFirebaseUid, calleeFirebaseUid, channelName }, "Call initiated");

  const appId = process.env.AGORA_APP_ID;
  const appCertificate = process.env.AGORA_APP_CERTIFICATE;
  if (!appId || !appCertificate) {
    res.status(500).json({ error: "Agora not configured" });
    return;
  }

  const [[caller], [callee]] = await Promise.all([
    db.select().from(usersTable).where(eq(usersTable.firebaseUid, callerFirebaseUid)).limit(1),
    db.select().from(usersTable).where(eq(usersTable.firebaseUid, calleeFirebaseUid)).limit(1),
  ]);

  if (!caller || !callee) {
    res.status(404).json({ error: "User not found" });
    return;
  }

  const ratePerMinute = effectiveCallRate(callee.level);

  if (caller.coinBalance < ratePerMinute) {
    res.status(402).json({ error: "Insufficient coins" });
    return;
  }

  const callerAgoraUid = Math.floor(Math.random() * 90_000) + 10_000;
  const calleeAgoraUid = Math.floor(Math.random() * 90_000) + 100_000;

  const callerToken = buildAgoraToken(appId, appCertificate, channelName, callerAgoraUid, 3600);
  const calleeToken = buildAgoraToken(appId, appCertificate, channelName, calleeAgoraUid, 3600);

  // ── Create Postgres record (server timestamp via defaultNow()) ────────────
  const [callRecord] = await db
    .insert(callRecordsTable)
    .values({
      callerUid:       callerFirebaseUid,
      calleeUid:       calleeFirebaseUid,
      callerName:      caller.displayName,
      calleeName:      callee.displayName,
      callerPhoto:     caller.photoUrl,
      calleePhoto:     callee.photoUrl,
      channelName,
      durationSeconds: 0,
      coinsSpent:      0,
      coinsEarned:     0,
      status:          "active",
      startedAt:       new Date(),
    })
    .returning();

  const callId = String(callRecord.id);

  // ── Create Firestore call session (server timestamp, never from client) ───
  // Fire-and-forget: if Firestore is unavailable the call still proceeds;
  // billing will fall back to Postgres startedAt for duration calculation.
  createCallSession({
    callId,
    callerUid:    callerFirebaseUid,
    receiverUid:  calleeFirebaseUid,
    callerName:   caller.displayName,
    receiverName: callee.displayName,
    ratePerMin:   ratePerMinute,
  }).catch((err: unknown) =>
    req.log.warn({ err: String(err) }, "Firestore call session creation failed — billing falls back to Postgres")
  );

  // ── Notify receiver via Supabase Realtime broadcast ───────────────────────
  await broadcastIncomingCall(calleeFirebaseUid, {
    callId,
    channelName,
    appId,
    agoraToken:         calleeToken,
    agoraUid:           calleeAgoraUid,
    callerUid:          callerFirebaseUid,
    callerName:         caller.displayName,
    callerPhoto:        caller.photoUrl,
    isRandom:           false,
    maxDurationSeconds: null,
  });

  res.json({
    token:     callerToken,
    channelName,
    appId,
    callId,
    agoraUid:  callerAgoraUid,
    peerName:  callee.displayName,
    peerPhoto: callee.photoUrl,
  });
});

// ── GET /calls/history ────────────────────────────────────────────────────────
router.get("/calls/history", async (req, res): Promise<void> => {
  const parsed = GetCallHistoryQueryParams.safeParse(req.query);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }

  const records = await db
    .select()
    .from(callRecordsTable)
    .where(
      or(
        eq(callRecordsTable.callerUid, parsed.data.firebaseUid),
        eq(callRecordsTable.calleeUid, parsed.data.firebaseUid)
      )
    )
    .orderBy(desc(callRecordsTable.startedAt))
    .limit(50);

  res.json(
    records.map((r) => ({
      ...r,
      id:        String(r.id),
      startedAt: r.startedAt.toISOString(),
      endedAt:   r.endedAt ? r.endedAt.toISOString() : null,
    }))
  );
});

// ── POST /calls/end ───────────────────────────────────────────────────────────
// The `durationSeconds` sent by the client is ACCEPTED for logging/comparison
// but is NEVER used for billing. Duration is always computed from server
// timestamps (Postgres startedAt → now).
router.post("/calls/end", async (req, res): Promise<void> => {
  const parsed = EndCallBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }

  const { callId, durationSeconds: clientDuration } = parsed.data;
  const rawId = typeof callId === "string" ? parseInt(callId, 10) : callId;

  // ── Fetch Postgres call record ────────────────────────────────────────────
  const [call] = await db
    .select()
    .from(callRecordsTable)
    .where(eq(callRecordsTable.id, rawId))
    .limit(1);

  if (!call) {
    res.status(404).json({ error: "Call not found" });
    return;
  }

  // Idempotency: if already ended, return the stored record.
  if (call.status !== "active") {
    res.json({
      ...call,
      id:        String(call.id),
      startedAt: call.startedAt.toISOString(),
      endedAt:   call.endedAt ? call.endedAt.toISOString() : null,
    });
    return;
  }

  // ── Server-authoritative duration ─────────────────────────────────────────
  // Use Postgres startedAt (set by server when call record was created).
  // The client-supplied durationSeconds is logged only for diagnostic purposes.
  const endTime          = new Date();
  const serverDurationMs = endTime.getTime() - call.startedAt.getTime();
  const serverDuration   = Math.max(0, Math.round(serverDurationMs / 1_000));

  req.log.info(
    { callId, serverDuration, clientDuration, delta: serverDuration - (clientDuration ?? 0) },
    "Call ended — using server duration for billing"
  );

  // ── Random call (free 30 s) — no coin charge ──────────────────────────────
  const isRandom = call.channelName.startsWith("random-");
  if (isRandom) {
    const [updated] = await db
      .update(callRecordsTable)
      .set({ durationSeconds: serverDuration, coinsSpent: 0, coinsEarned: 0, status: "ended", endedAt: endTime })
      .where(eq(callRecordsTable.id, rawId))
      .returning();

    await setCallStatus(callId, "ended", { totalDurationSeconds: serverDuration, totalCoinsCharged: 0 });

    res.json({
      ...updated,
      id:        String(updated.id),
      startedAt: updated.startedAt.toISOString(),
      endedAt:   updated.endedAt ? updated.endedAt.toISOString() : null,
    });
    return;
  }

  // ── Fetch callee for rate info ─────────────────────────────────────────────
  const [[callee], [caller]] = await Promise.all([
    db.select().from(usersTable).where(eq(usersTable.firebaseUid, call.calleeUid)).limit(1),
    db.select().from(usersTable).where(eq(usersTable.firebaseUid, call.callerUid)).limit(1),
  ]);

  if (!callee || !caller) {
    res.status(404).json({ error: "User not found" });
    return;
  }

  const ratePerMinute = effectiveCallRate(callee.level);

  // Expected total charge based on server-authoritative duration.
  // Billed in whole minutes, rounding up (Math.ceil).
  const expectedTotalCharge = Math.ceil(serverDuration / 60) * ratePerMinute;

  // ── Reconciliation against ticker tally ───────────────────────────────────
  // Fetch how many coins the billing ticker has already deducted during the
  // call (from Firestore). Compare against the expected total.
  let coinsDeductedByTicker = 0;
  try {
    const session = await getCallSession(callId);
    coinsDeductedByTicker = session?.coinsDeductedSoFar ?? 0;
  } catch {
    // Firestore unavailable — treat as 0 deducted; full charge applied below.
  }

  const discrepancy = expectedTotalCharge - coinsDeductedByTicker;
  req.log.info(
    { callId, expectedTotalCharge, coinsDeductedByTicker, discrepancy, ratePerMinute, serverDuration },
    "Call billing reconciliation"
  );

  let reconciliationDelta = 0;
  if (Math.abs(discrepancy) > RECONCILIATION_THRESHOLD) {
    reconciliationDelta = discrepancy; // positive = charge more, negative = refund
  }

  let finalCoinsCharged = coinsDeductedByTicker;

  if (reconciliationDelta > 0) {
    // Charge the remaining amount atomically (only if balance permits).
    const result = await db.execute(
      sql`UPDATE users
             SET coin_balance = coin_balance - ${reconciliationDelta}
           WHERE firebase_uid  = ${call.callerUid}
             AND coin_balance  >= ${reconciliationDelta}
           RETURNING coin_balance`
    );

    if ((result.rows as unknown[]).length > 0) {
      finalCoinsCharged += reconciliationDelta;
      // Mirror to Firestore tally so the doc stays consistent.
      await incrementCoinsDeducted(callId, reconciliationDelta);

      await db.insert(coinTransactionsTable).values({
        firebaseUid: call.callerUid,
        type:        "debit",
        amount:      reconciliationDelta,
        description: `Call reconciliation — call ${callId} (+${reconciliationDelta} coins adjustment)`,
      });

      req.log.info({ callId, reconciliationDelta }, "Reconciliation: additional charge applied");
    } else {
      // Not enough balance to cover the delta — charge whatever remains.
      const updated = await db
        .select({ coinBalance: usersTable.coinBalance })
        .from(usersTable)
        .where(eq(usersTable.firebaseUid, call.callerUid))
        .limit(1);

      const remaining = updated[0]?.coinBalance ?? 0;
      if (remaining > 0) {
        await db
          .update(usersTable)
          .set({ coinBalance: 0 })
          .where(eq(usersTable.firebaseUid, call.callerUid));

        finalCoinsCharged += remaining;
        await db.insert(coinTransactionsTable).values({
          firebaseUid: call.callerUid,
          type:        "debit",
          amount:      remaining,
          description: `Call reconciliation (partial) — call ${callId}`,
        });
      }
      req.log.info({ callId, reconciliationDelta, remaining }, "Reconciliation: balance exhausted, partial charge");
    }
  } else if (reconciliationDelta < 0) {
    // Refund over-deducted amount.
    const refundAmount = Math.abs(reconciliationDelta);
    await db
      .update(usersTable)
      .set({ coinBalance: sql`coin_balance + ${refundAmount}` })
      .where(eq(usersTable.firebaseUid, call.callerUid));

    finalCoinsCharged -= refundAmount;
    await db.insert(coinTransactionsTable).values({
      firebaseUid: call.callerUid,
      type:        "credit",
      amount:      refundAmount,
      description: `Call reconciliation refund — call ${callId} (${refundAmount} coins returned)`,
    });

    req.log.info({ callId, refundAmount }, "Reconciliation: refund issued");
  }

  // ── Update caller profile stats ───────────────────────────────────────────
  await db
    .update(usersTable)
    .set({ totalCalls: caller.totalCalls + 1, hasCompletedFirstAction: true })
    .where(eq(usersTable.firebaseUid, call.callerUid));

  // ── Host earnings (40 % of finalCoinsCharged) ────────────────────────────
  const coinsEarned = Math.floor(finalCoinsCharged * HOST_EARNING_SHARE);
  if (coinsEarned > 0) {
    await db
      .update(usersTable)
      .set({ coinBalance: callee.coinBalance + coinsEarned, totalCalls: callee.totalCalls + 1 })
      .where(eq(usersTable.firebaseUid, call.calleeUid));

    await db.insert(coinTransactionsTable).values({
      firebaseUid: call.calleeUid,
      type:        "credit",
      amount:      coinsEarned,
      description: `Video call earnings from ${call.callerName} (${Math.ceil(serverDuration / 60)} min)`,
    });
  }

  // ── Finalise Postgres call record ─────────────────────────────────────────
  const [updated] = await db
    .update(callRecordsTable)
    .set({
      durationSeconds: serverDuration,
      coinsSpent:      finalCoinsCharged,
      coinsEarned,
      status:          "ended",
      endedAt:         endTime,
    })
    .where(eq(callRecordsTable.id, rawId))
    .returning();

  // ── Update Firestore call session status ──────────────────────────────────
  await setCallStatus(callId, "ended", {
    totalDurationSeconds: serverDuration,
    totalCoinsCharged:    finalCoinsCharged,
  });

  res.json({
    ...updated,
    id:        String(updated.id),
    startedAt: updated.startedAt.toISOString(),
    endedAt:   updated.endedAt ? updated.endedAt.toISOString() : null,
  });
});

export default router;
