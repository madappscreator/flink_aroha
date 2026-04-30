import { Router, type IRouter } from "express";
import { eq, or, desc } from "drizzle-orm";
import { RtcTokenBuilder, RtcRole } from "agora-token";
import { db, usersTable, callRecordsTable, coinTransactionsTable, effectiveCallRate } from "@workspace/db";
import {
  GetCallHistoryQueryParams,
  GetCallTokenBody,
  EndCallBody,
} from "@workspace/api-zod";
import { broadcastIncomingCall } from "../lib/signaling";

const router: IRouter = Router();

// Y earns 40%, platform keeps 60%
const HOST_EARNING_SHARE = 0.4;

function buildAgoraToken(
  appId: string,
  appCertificate: string,
  channelName: string,
  uid: number,
  ttlSeconds: number
): string {
  const currentTimestamp = Math.floor(Date.now() / 1000);
  const privilegeExpiredTs = currentTimestamp + ttlSeconds;
  return RtcTokenBuilder.buildTokenWithUid(
    appId,
    appCertificate,
    channelName,
    uid,
    RtcRole.PUBLISHER,
    privilegeExpiredTs,
    privilegeExpiredTs
  );
}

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

  const [caller] = await db
    .select()
    .from(usersTable)
    .where(eq(usersTable.firebaseUid, callerFirebaseUid));

  const [callee] = await db
    .select()
    .from(usersTable)
    .where(eq(usersTable.firebaseUid, calleeFirebaseUid));

  if (!caller || !callee) {
    res.status(404).json({ error: "User not found" });
    return;
  }

  const ratePerMinute = effectiveCallRate(callee.level);

  if (caller.coinBalance < ratePerMinute) {
    res.status(402).json({ error: "Insufficient coins" });
    return;
  }

  // Generate two distinct numeric Agora UIDs — one per participant.
  // Token MUST be built for the same uid that client.join() uses, otherwise
  // Agora rejects the join silently and no one connects.
  const callerAgoraUid = Math.floor(Math.random() * 90000) + 10000;
  const calleeAgoraUid = Math.floor(Math.random() * 90000) + 100000;

  const callerToken = buildAgoraToken(appId, appCertificate, channelName, callerAgoraUid, 3600);
  const calleeToken = buildAgoraToken(appId, appCertificate, channelName, calleeAgoraUid, 3600);
  req.log.info({ channelName, callerAgoraUid, calleeAgoraUid }, "Tokens generated");

  const [callRecord] = await db
    .insert(callRecordsTable)
    .values({
      callerUid: callerFirebaseUid,
      calleeUid: calleeFirebaseUid,
      callerName: caller.displayName,
      calleeName: callee.displayName,
      callerPhoto: caller.photoUrl,
      calleePhoto: callee.photoUrl,
      channelName,
      durationSeconds: 0,
      coinsSpent: 0,
      coinsEarned: 0,
      status: "active",
      startedAt: new Date(),
    })
    .returning();

  // Notify the receiver via Supabase Realtime broadcast on their user channel.
  // The IncomingCallProvider on the client must be subscribed to `user:{firebaseUid}`.
  await broadcastIncomingCall(calleeFirebaseUid, {
    callId: String(callRecord.id),
    channelName,
    appId,
    agoraToken: calleeToken,
    agoraUid: calleeAgoraUid,
    callerUid: callerFirebaseUid,
    callerName: caller.displayName,
    callerPhoto: caller.photoUrl,
    isRandom: false,
    maxDurationSeconds: null,
  });

  res.json({
    token: callerToken,
    channelName,
    appId,
    callId: String(callRecord.id),
    agoraUid: callerAgoraUid,
    peerName: callee.displayName,
    peerPhoto: callee.photoUrl,
  });
});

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
      id: String(r.id),
      startedAt: r.startedAt.toISOString(),
      endedAt: r.endedAt ? r.endedAt.toISOString() : null,
    }))
  );
});

router.post("/calls/end", async (req, res): Promise<void> => {
  const parsed = EndCallBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }

  const { callId, durationSeconds } = parsed.data;

  const rawId = typeof callId === "string" ? parseInt(callId, 10) : callId;
  const [call] = await db
    .select()
    .from(callRecordsTable)
    .where(eq(callRecordsTable.id, rawId));

  if (!call) {
    res.status(404).json({ error: "Call not found" });
    return;
  }

  const [callee] = await db
    .select()
    .from(usersTable)
    .where(eq(usersTable.firebaseUid, call.calleeUid));

  if (!callee) {
    res.status(404).json({ error: "Callee not found" });
    return;
  }

  // Random calls (free 30s) — channel name prefix indicates random match: do not charge or pay
  const isRandom = call.channelName.startsWith("random-");
  if (isRandom) {
    const [updated] = await db
      .update(callRecordsTable)
      .set({
        durationSeconds,
        coinsSpent: 0,
        coinsEarned: 0,
        status: "ended",
        endedAt: new Date(),
      })
      .where(eq(callRecordsTable.id, rawId))
      .returning();

    res.json({
      ...updated,
      id: String(updated.id),
      startedAt: updated.startedAt.toISOString(),
      endedAt: updated.endedAt ? updated.endedAt.toISOString() : null,
    });
    return;
  }

  const ratePerMinute = effectiveCallRate(callee.level);
  const minutes = Math.ceil(durationSeconds / 60);
  const coinsToCharge = minutes * ratePerMinute;

  const [caller] = await db
    .select()
    .from(usersTable)
    .where(eq(usersTable.firebaseUid, call.callerUid));

  const actualCharge = caller ? Math.min(coinsToCharge, caller.coinBalance) : 0;

  if (caller && actualCharge > 0) {
    await db
      .update(usersTable)
      .set({
        coinBalance: Math.max(0, caller.coinBalance - actualCharge),
        totalCalls: caller.totalCalls + 1,
        hasCompletedFirstAction: true,
      })
      .where(eq(usersTable.firebaseUid, call.callerUid));

    await db.insert(coinTransactionsTable).values({
      firebaseUid: call.callerUid,
      type: "debit",
      amount: actualCharge,
      description: `Video call with ${call.calleeName} (${minutes} min @ ${ratePerMinute}/min)`,
    });
  }

  // Host earnings share (platform retains the remainder).
  const coinsEarned = Math.floor(actualCharge * HOST_EARNING_SHARE);
  if (coinsEarned > 0) {
    await db
      .update(usersTable)
      .set({
        coinBalance: callee.coinBalance + coinsEarned,
        totalCalls: callee.totalCalls + 1,
      })
      .where(eq(usersTable.firebaseUid, call.calleeUid));

    await db.insert(coinTransactionsTable).values({
      firebaseUid: call.calleeUid,
      type: "credit",
      amount: coinsEarned,
      description: `Video call earnings from ${call.callerName} (${minutes} min)`,
    });
  }

  const [updated] = await db
    .update(callRecordsTable)
    .set({
      durationSeconds,
      coinsSpent: actualCharge,
      coinsEarned,
      status: "ended",
      endedAt: new Date(),
    })
    .where(eq(callRecordsTable.id, rawId))
    .returning();

  res.json({
    ...updated,
    id: String(updated.id),
    startedAt: updated.startedAt.toISOString(),
    endedAt: updated.endedAt ? updated.endedAt.toISOString() : null,
  });
});

export default router;
