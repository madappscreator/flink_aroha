import { Router, type IRouter } from "express";
import { and, eq, inArray, sql } from "drizzle-orm";
import { RtcTokenBuilder, RtcRole } from "agora-token";
import { db, usersTable, userKycTable } from "@workspace/db";
import { broadcastIncomingCall } from "../lib/signaling";

const router: IRouter = Router();

const GUEST_CALL_DURATION_SECONDS = 30;

// ── In-memory IP rate limit: 1 guest call per IP per 24 hours ────────────────
// Resets on server restart — acceptable for a marketing / trial feature.
const guestCallIpTimestamps = new Map<string, number>();

setInterval(() => {
  const cutoff = Date.now() - 24 * 60 * 60 * 1_000;
  for (const [ip, ts] of guestCallIpTimestamps.entries()) {
    if (ts < cutoff) guestCallIpTimestamps.delete(ip);
  }
}, 60 * 60 * 1_000);

function buildAgoraToken(
  appId: string,
  cert: string,
  channel: string,
  uid: number,
  ttlSeconds: number
): string {
  const now = Math.floor(Date.now() / 1_000);
  const exp = now + ttlSeconds;
  return RtcTokenBuilder.buildTokenWithUid(
    appId, cert, channel, uid, RtcRole.PUBLISHER, exp, exp
  );
}

// ── POST /guest-call/match ────────────────────────────────────────────────────
// No authentication required. Rate-limited to 1 call per IP per 24 hours.
// Finds a random KYC-verified online female host, generates tokens for both
// parties, and signals the host via Supabase realtime.
router.post("/guest-call/match", async (req, res): Promise<void> => {
  const appId          = process.env.AGORA_APP_ID;
  const appCertificate = process.env.AGORA_APP_CERTIFICATE;
  if (!appId || !appCertificate) {
    res.status(500).json({ error: "Video calling is not configured" });
    return;
  }

  // Determine caller IP (respects reverse-proxy X-Forwarded-For)
  const ip =
    (req.headers["x-forwarded-for"] as string | undefined)?.split(",")[0]?.trim() ||
    req.socket.remoteAddress ||
    "unknown";

  const lastTs = guestCallIpTimestamps.get(ip);
  if (lastTs && Date.now() - lastTs < 24 * 60 * 60 * 1_000) {
    res.status(429).json({
      error:       "You have already used your free call. Create an account for unlimited calls.",
      alreadyUsed: true,
    });
    return;
  }

  // Find KYC-verified online female hosts (subquery keeps return type as User[])
  const verifiedUids = db
    .select({ firebaseUid: userKycTable.firebaseUid })
    .from(userKycTable)
    .where(eq(userKycTable.status, "verified"));

  const candidates = await db
    .select()
    .from(usersTable)
    .where(
      and(
        eq(usersTable.gender, "female"),
        eq(usersTable.isOnline, true),
        inArray(usersTable.firebaseUid, verifiedUids)
      )
    )
    .orderBy(sql`random()`)
    .limit(5);

  if (candidates.length === 0) {
    res.status(404).json({ error: "No hosts are online right now. Please try again in a moment!" });
    return;
  }

  const host = candidates[0];

  // Record rate-limit BEFORE issuing tokens (prevents retry abuse on success)
  guestCallIpTimestamps.set(ip, Date.now());

  const ttl         = GUEST_CALL_DURATION_SECONDS + 60;
  const channelName = `guest-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
  const guestUid    = Math.floor(Math.random() * 90_000) + 10_000;
  const hostUid     = Math.floor(Math.random() * 90_000) + 100_000;

  const guestToken = buildAgoraToken(appId, appCertificate, channelName, guestUid, ttl);
  const hostToken  = buildAgoraToken(appId, appCertificate, channelName, hostUid, ttl);

  req.log.info({ ip, hostUid: host.firebaseUid, channelName }, "Guest call initiated");

  // Signal host — they see "Guest Caller" incoming random call
  broadcastIncomingCall(host.firebaseUid, {
    callId:             `guest-${Date.now()}`,
    channelName,
    appId,
    agoraToken:         hostToken,
    agoraUid:           hostUid,
    callerUid:          "guest",
    callerName:         "Guest Caller",
    callerPhoto:        null,
    isRandom:           true,
    maxDurationSeconds: GUEST_CALL_DURATION_SECONDS,
  }).catch(() => {});

  res.json({
    token:           guestToken,
    channelName,
    appId,
    agoraUid:        guestUid,
    hostName:        host.displayName,
    hostPhoto:       host.photoUrl,
    durationSeconds: GUEST_CALL_DURATION_SECONDS,
  });
});

export default router;
