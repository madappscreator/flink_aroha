import { Router, type IRouter } from "express";
import { and, eq, inArray, sql, gt, ne } from "drizzle-orm";
import { createHash } from "crypto";
import { RtcTokenBuilder, RtcRole } from "agora-token";
import { db, usersTable, userKycTable, guestCallAttemptsTable } from "@workspace/db";
import { broadcastIncomingCall } from "../lib/signaling";

const router: IRouter = Router();

const GUEST_CALL_DURATION_SECONDS = 30;
const RATE_LIMIT_WINDOW_MS        = 24 * 60 * 60 * 1_000;
const RATE_LIMIT_MESSAGE          = "You have already used your free call. Sign up for more.";

/** Hash User-Agent + Accept-Language into a short hex string. */
function buildFingerprint(userAgent: string, acceptLanguage: string): string {
  return createHash("sha256")
    .update(`${userAgent}|${acceptLanguage}`)
    .digest("hex")
    .slice(0, 32); // 32 hex chars (128 bits) is plenty
}

function buildAgoraToken(
  appId:      string,
  cert:       string,
  channel:    string,
  uid:        number,
  ttlSeconds: number
): string {
  const now = Math.floor(Date.now() / 1_000);
  const exp = now + ttlSeconds;
  return RtcTokenBuilder.buildTokenWithUid(
    appId, cert, channel, uid, RtcRole.PUBLISHER, exp, exp
  );
}

// ── POST /guest-call/match ─────────────────────────────────────────────────────
// No authentication required. Rate-limited to 1 call per IP AND per device
// fingerprint per 24 hours, enforced in PostgreSQL (survives server restarts).
router.post("/guest-call/match", async (req, res): Promise<void> => {
  const appId          = process.env.AGORA_APP_ID;
  const appCertificate = process.env.AGORA_APP_CERTIFICATE;
  if (!appId || !appCertificate) {
    res.status(500).json({ error: "Video calling is not configured" });
    return;
  }

  // ── Resolve caller IP ──────────────────────────────────────────────────────
  const ip =
    (req.headers["x-forwarded-for"] as string | undefined)?.split(",")[0]?.trim() ||
    req.socket.remoteAddress ||
    "unknown";

  // ── Build device fingerprint ───────────────────────────────────────────────
  const userAgent      = (req.headers["user-agent"]       as string | undefined) ?? "";
  const acceptLanguage = (req.headers["accept-language"]  as string | undefined) ?? "";
  const fingerprint    = buildFingerprint(userAgent, acceptLanguage);

  const windowStart = new Date(Date.now() - RATE_LIMIT_WINDOW_MS);

  // ── 1. IP-based check ─────────────────────────────────────────────────────
  const [ipRow] = await db
    .select()
    .from(guestCallAttemptsTable)
    .where(eq(guestCallAttemptsTable.ipAddress, ip))
    .limit(1);

  if (ipRow && ipRow.lastCallAt > windowStart && ipRow.callCount >= 1) {
    req.log.info({ ip }, "Guest call blocked: IP rate limit");
    res.status(429).json({ error: RATE_LIMIT_MESSAGE, alreadyUsed: true });
    return;
  }

  // ── 2. Device fingerprint check (catches incognito bypass) ────────────────
  const [fpRow] = await db
    .select()
    .from(guestCallAttemptsTable)
    .where(
      and(
        eq(guestCallAttemptsTable.fingerprintHash, fingerprint),
        gt(guestCallAttemptsTable.lastCallAt, windowStart)
      )
    )
    .limit(1);

  if (fpRow) {
    req.log.info({ ip, fingerprint }, "Guest call blocked: fingerprint rate limit");
    res.status(429).json({ error: RATE_LIMIT_MESSAGE, alreadyUsed: true });
    return;
  }

  // ── Find KYC-verified online female hosts ──────────────────────────────────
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
        eq(usersTable.acceptGuestCalls, true),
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

  // ── Record attempt in DB BEFORE issuing tokens (prevents retry abuse) ──────
  const now = new Date();
  await db
    .insert(guestCallAttemptsTable)
    .values({
      ipAddress:       ip,
      fingerprintHash: fingerprint,
      lastCallAt:      now,
      callCount:       1,
    })
    .onConflictDoUpdate({
      target: guestCallAttemptsTable.ipAddress,
      set: {
        fingerprintHash: fingerprint,
        lastCallAt:      now,
        callCount:       sql`${guestCallAttemptsTable.callCount} + 1`,
      },
    });

  // ── Build Agora tokens ─────────────────────────────────────────────────────
  const ttl         = GUEST_CALL_DURATION_SECONDS + 60;
  const channelName = `guest-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
  const guestUid    = Math.floor(Math.random() * 90_000) + 10_000;
  const hostUid     = Math.floor(Math.random() * 90_000) + 100_000;

  const guestToken = buildAgoraToken(appId, appCertificate, channelName, guestUid, ttl);
  const hostToken  = buildAgoraToken(appId, appCertificate, channelName, hostUid, ttl);

  req.log.info({ ip, fingerprint, hostUid: host.firebaseUid, channelName }, "Guest call initiated");

  // ── Signal host — they see "Guest Caller" incoming ────────────────────────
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
