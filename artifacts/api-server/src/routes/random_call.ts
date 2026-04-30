import { Router, type IRouter } from "express";
import { and, eq, ne, sql } from "drizzle-orm";
import { RtcTokenBuilder, RtcRole } from "agora-token";
import { db, usersTable, callRecordsTable } from "@workspace/db";
import { FindRandomCallMatchBody } from "@workspace/api-zod";
import { broadcastIncomingCall } from "../lib/signaling";

const router: IRouter = Router();

const RANDOM_CALL_DURATION_SECONDS = 30;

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

function todayUtc(): string {
  return new Date().toISOString().slice(0, 10);
}

router.post("/random-call/match", async (req, res): Promise<void> => {
  const parsed = FindRandomCallMatchBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }

  const appId = process.env.AGORA_APP_ID;
  const appCertificate = process.env.AGORA_APP_CERTIFICATE;
  if (!appId || !appCertificate) {
    res.status(500).json({ error: "Agora not configured" });
    return;
  }

  const [me] = await db
    .select()
    .from(usersTable)
    .where(eq(usersTable.firebaseUid, parsed.data.firebaseUid));

  if (!me) {
    res.status(404).json({ error: "User not found" });
    return;
  }

  // Determine if a free random call card is available today
  const today = todayUtc();
  const usedFreeToday = me.lastClaimDate === `random-${today}`;
  let cardUsed: "randomCallCard" | "videoCallCard";

  if (!usedFreeToday && me.randomCallCards <= 0) {
    // Auto-grant 1 free random card per day
    await db
      .update(usersTable)
      .set({ randomCallCards: 1 })
      .where(eq(usersTable.firebaseUid, parsed.data.firebaseUid));
    me.randomCallCards = 1;
  }

  if (me.randomCallCards > 0) {
    cardUsed = "randomCallCard";
  } else if (me.videoCallCards > 0) {
    cardUsed = "videoCallCard";
  } else {
    res.status(402).json({ error: "No calling cards available" });
    return;
  }

  const oppositeGender = me.gender === "female" ? "male" : "female";

  const candidates = await db
    .select()
    .from(usersTable)
    .where(
      and(
        eq(usersTable.gender, oppositeGender),
        eq(usersTable.isOnline, true),
        ne(usersTable.firebaseUid, parsed.data.firebaseUid)
      )
    )
    .orderBy(sql`random()`)
    .limit(1);

  const peer = candidates[0];
  if (!peer) {
    res.status(404).json({ error: "No online users available right now" });
    return;
  }

  // Decrement card count
  if (cardUsed === "randomCallCard") {
    await db
      .update(usersTable)
      .set({ randomCallCards: me.randomCallCards - 1 })
      .where(eq(usersTable.firebaseUid, parsed.data.firebaseUid));
  } else {
    await db
      .update(usersTable)
      .set({ videoCallCards: me.videoCallCards - 1 })
      .where(eq(usersTable.firebaseUid, parsed.data.firebaseUid));
  }

  const channelName = `random-${parsed.data.firebaseUid.slice(0, 6)}-${Date.now()}`;
  const callerAgoraUid = Math.floor(Math.random() * 90000) + 10000;
  const calleeAgoraUid = Math.floor(Math.random() * 90000) + 100000;
  const callerToken = buildAgoraToken(appId, appCertificate, channelName, callerAgoraUid, 600);
  const calleeToken = buildAgoraToken(appId, appCertificate, channelName, calleeAgoraUid, 600);
  req.log.info({ channelName, callerAgoraUid, calleeAgoraUid, peerUid: peer.firebaseUid }, "Random match: tokens generated");

  const [callRecord] = await db
    .insert(callRecordsTable)
    .values({
      callerUid: parsed.data.firebaseUid,
      calleeUid: peer.firebaseUid,
      callerName: me.displayName,
      calleeName: peer.displayName,
      callerPhoto: me.photoUrl,
      calleePhoto: peer.photoUrl,
      channelName,
      durationSeconds: 0,
      coinsSpent: 0,
      coinsEarned: 0,
      status: "active",
      startedAt: new Date(),
    })
    .returning();

  // Notify the peer via Supabase Realtime broadcast
  await broadcastIncomingCall(peer.firebaseUid, {
    callId: String(callRecord.id),
    channelName,
    appId,
    agoraToken: calleeToken,
    agoraUid: calleeAgoraUid,
    callerUid: parsed.data.firebaseUid,
    callerName: me.displayName,
    callerPhoto: me.photoUrl,
    isRandom: true,
    maxDurationSeconds: RANDOM_CALL_DURATION_SECONDS,
  });

  res.json({
    token: callerToken,
    channelName,
    appId,
    callId: String(callRecord.id),
    agoraUid: callerAgoraUid,
    peerUid: peer.firebaseUid,
    peerName: peer.displayName,
    peerPhoto: peer.photoUrl,
    durationSeconds: RANDOM_CALL_DURATION_SECONDS,
    cardUsed,
  });
});

export default router;
