import { Router, type IRouter } from "express";
import { and, eq, inArray, ne, notInArray, sql } from "drizzle-orm";
import { RtcTokenBuilder, RtcRole } from "agora-token";
import {
  db,
  usersTable,
  callRecordsTable,
  randomCallCooldownsTable,
  userKycTable,
} from "@workspace/db";
import { FindRandomCallMatchBody } from "@workspace/api-zod";
import { broadcastIncomingCall } from "../lib/signaling";
import {
  recordDeclinedPair,
  filterOutDeclinedPairs,
} from "../lib/firestore-random-call";
import { getBlockExclusionList } from "../lib/firestore-blocks";

const router: IRouter = Router();

const RANDOM_CALL_DURATION_SECONDS = 30;
const POST_CALL_COOLDOWN_MS        = 5 * 60 * 1_000;   // 5 minutes
const DECLINED_STREAK_COOLDOWN_MS  = 30 * 60 * 1_000;  // 30 minutes
const STREAK_WINDOW_MS             = 60 * 60 * 1_000;   // 1 hour
const STREAK_THRESHOLD             = 3;                  // declines before penalty

function buildAgoraToken(
  appId: string,
  cert: string,
  channel: string,
  uid: number,
  ttlSeconds: number
): string {
  const now = Math.floor(Date.now() / 1_000);
  const exp = now + ttlSeconds;
  return RtcTokenBuilder.buildTokenWithUid(appId, cert, channel, uid, RtcRole.PUBLISHER, exp, exp);
}

function todayUtc(): string {
  return new Date().toISOString().slice(0, 10);
}

// ── Cooldown helpers ─────────────────────────────────────────────────────────

async function getActiveCooldown(
  manUid: string
): Promise<{ cooldownUntil: Date; reason: string } | null> {
  const [row] = await db
    .select()
    .from(randomCallCooldownsTable)
    .where(eq(randomCallCooldownsTable.manUid, manUid))
    .limit(1);

  if (!row || !row.cooldownUntil) return null;
  if (row.cooldownUntil <= new Date()) return null;
  return { cooldownUntil: row.cooldownUntil, reason: row.cooldownReason ?? "post_call" };
}

async function setPostCallCooldown(manUid: string): Promise<void> {
  const cooldownUntil = new Date(Date.now() + POST_CALL_COOLDOWN_MS);
  await db
    .insert(randomCallCooldownsTable)
    .values({
      manUid,
      cooldownUntil,
      cooldownReason:   "post_call",
      declineStreak:    0,
      streakStartedAt:  null,
    })
    .onConflictDoUpdate({
      target: randomCallCooldownsTable.manUid,
      set: {
        // Only shorten an existing streak-based cooldown if the new one is later.
        // For a post_call cooldown we always set it (unless a streak cooldown is longer).
        cooldownUntil:  sql`GREATEST(${randomCallCooldownsTable.cooldownUntil}, ${cooldownUntil})`,
        cooldownReason: "post_call",
        updatedAt:      new Date(),
      },
    });
}

// ── GET /random-call/cooldown ─────────────────────────────────────────────────
// Returns cooldown status for a man. Client polls this to display remaining time.
router.get("/random-call/cooldown", async (req, res): Promise<void> => {
  const firebaseUid = req.query.firebaseUid as string | undefined;
  if (!firebaseUid) {
    res.status(400).json({ error: "firebaseUid required" });
    return;
  }

  const active = await getActiveCooldown(firebaseUid);
  if (!active) {
    res.json({ onCooldown: false });
    return;
  }

  const remainingSeconds = Math.max(
    0,
    Math.ceil((active.cooldownUntil.getTime() - Date.now()) / 1_000)
  );

  res.json({
    onCooldown:      true,
    cooldownUntil:   active.cooldownUntil.toISOString(),
    remainingSeconds,
    reason:          active.reason,
  });
});

// ── POST /random-call/decline ─────────────────────────────────────────────────
// Called by the woman's client when she declines a random call.
// 1. Records the declined_pair in Firestore (24h TTL).
// 2. Updates the man's decline streak in Postgres.
// 3. If 3+ declines within 1 hour → 30-min cooldown.
router.post("/random-call/decline", async (req, res): Promise<void> => {
  const { callId, manUid, womanUid } = req.body as {
    callId?: string;
    manUid?: string;
    womanUid?: string;
  };
  if (!callId || !manUid || !womanUid) {
    res.status(400).json({ error: "callId, manUid, womanUid are required" });
    return;
  }

  // 1. Write declined_pair to Firestore (fire-and-forget, non-fatal)
  recordDeclinedPair(manUid, womanUid, callId).catch(() => {});

  // 2. Upsert the decline streak row for this man
  const now = new Date();

  const [existing] = await db
    .select()
    .from(randomCallCooldownsTable)
    .where(eq(randomCallCooldownsTable.manUid, manUid))
    .limit(1);

  let newStreak      = 1;
  let streakStarted  = now;

  if (existing) {
    const streakStillActive =
      existing.streakStartedAt &&
      now.getTime() - existing.streakStartedAt.getTime() <= STREAK_WINDOW_MS;

    if (streakStillActive) {
      newStreak     = (existing.declineStreak ?? 0) + 1;
      streakStarted = existing.streakStartedAt!;
    }
    // else: streak expired → reset to 1
  }

  const hitStreakPenalty =
    newStreak >= STREAK_THRESHOLD &&
    (now.getTime() - streakStarted.getTime()) <= STREAK_WINDOW_MS;

  const cooldownUntil = hitStreakPenalty
    ? new Date(now.getTime() + DECLINED_STREAK_COOLDOWN_MS)
    : (existing?.cooldownUntil && existing.cooldownUntil > now ? existing.cooldownUntil : null);

  await db
    .insert(randomCallCooldownsTable)
    .values({
      manUid,
      cooldownUntil,
      cooldownReason:  hitStreakPenalty ? "declined_streak" : (existing?.cooldownReason ?? "post_call"),
      declineStreak:   newStreak,
      streakStartedAt: streakStarted,
    })
    .onConflictDoUpdate({
      target: randomCallCooldownsTable.manUid,
      set: {
        cooldownUntil:   cooldownUntil,
        cooldownReason:  hitStreakPenalty ? "declined_streak" : sql`${randomCallCooldownsTable.cooldownReason}`,
        declineStreak:   newStreak,
        streakStartedAt: streakStarted,
        updatedAt:       now,
      },
    });

  req.log.info(
    { manUid, womanUid, callId, newStreak, hitStreakPenalty },
    "Random call declined"
  );

  res.json({ ok: true, streakPenalty: hitStreakPenalty });
});

// ── POST /random-call/match ───────────────────────────────────────────────────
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

  // ── Req 1: Server-side cooldown check ────────────────────────────────────
  // (Only enforce for men — women use random calls differently)
  if (me.gender === "male") {
    const activeCooldown = await getActiveCooldown(parsed.data.firebaseUid);
    if (activeCooldown) {
      const remainingSeconds = Math.max(
        0,
        Math.ceil((activeCooldown.cooldownUntil.getTime() - Date.now()) / 1_000)
      );
      const isStreakPenalty = activeCooldown.reason === "declined_streak";

      res.status(429).json({
        error:           isStreakPenalty
          ? "Please try again later"
          : "Please wait before your next random call",
        onCooldown:      true,
        cooldownUntil:   activeCooldown.cooldownUntil.toISOString(),
        remainingSeconds,
        reason:          activeCooldown.reason,
      });
      return;
    }
  }

  // ── Req 1: Server-side daily card enforcement ─────────────────────────────
  const today = todayUtc();
  const usedFreeToday = me.lastRandomCardDate === today;
  let cardUsed: "randomCallCard" | "videoCallCard";

  if (!usedFreeToday && me.randomCallCards <= 0) {
    // Grant 1 free card and mark it as claimed for today using a dedicated column
    // (never touches lastClaimDate which belongs exclusively to the streak reward system)
    await db
      .update(usersTable)
      .set({ randomCallCards: 1, lastRandomCardDate: today })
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

  // ── Find candidates (fetch more to allow declined-pair filtering) ─────────
  const oppositeGender = me.gender === "female" ? "male" : "female";

  // When a male user is calling, only surface KYC-verified female hosts.
  // Female hosts calling male users have no KYC requirement.
  const kycVerifiedFemaleUids =
    me.gender === "male"
      ? db
          .select({ firebaseUid: userKycTable.firebaseUid })
          .from(userKycTable)
          .where(eq(userKycTable.status, "verified"))
      : null;

  // Mutual block exclusion — fail-open on Firestore error
  const blockedUids = await getBlockExclusionList(parsed.data.firebaseUid);

  const candidates = await db
    .select()
    .from(usersTable)
    .where(
      and(
        eq(usersTable.gender, oppositeGender),
        eq(usersTable.isOnline, true),
        ne(usersTable.firebaseUid, parsed.data.firebaseUid),
        kycVerifiedFemaleUids
          ? inArray(usersTable.firebaseUid, kycVerifiedFemaleUids)
          : undefined,
        blockedUids.length > 0
          ? notInArray(usersTable.firebaseUid, blockedUids)
          : undefined
      )
    )
    .orderBy(sql`random()`)
    .limit(20); // fetch more so we can filter declined pairs

  if (candidates.length === 0) {
    res.status(404).json({ error: "No online users available right now" });
    return;
  }

  // ── Req 3: Filter out women who declined this man in the last 24h ─────────
  let validCandidates = candidates;
  if (me.gender === "male" && candidates.length > 0) {
    const allUids     = candidates.map((c) => c.firebaseUid);
    const allowedUids = new Set(await filterOutDeclinedPairs(parsed.data.firebaseUid, allUids));
    validCandidates   = candidates.filter((c) => allowedUids.has(c.firebaseUid));
  }

  const peer = validCandidates[0];
  if (!peer) {
    res.status(404).json({ error: "No available matches right now — try again soon" });
    return;
  }

  // ── Req 2: Set 5-minute post-match cooldown (server-side) ─────────────────
  if (me.gender === "male") {
    await setPostCallCooldown(parsed.data.firebaseUid);
  }

  // ── Decrement card ────────────────────────────────────────────────────────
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

  const channelName    = `random-${parsed.data.firebaseUid.slice(0, 6)}-${Date.now()}`;
  const callerAgoraUid = Math.floor(Math.random() * 90_000) + 10_000;
  const calleeAgoraUid = Math.floor(Math.random() * 90_000) + 100_000;
  const callerToken    = buildAgoraToken(appId, appCertificate, channelName, callerAgoraUid, 600);
  const calleeToken    = buildAgoraToken(appId, appCertificate, channelName, calleeAgoraUid, 600);

  req.log.info(
    { channelName, callerAgoraUid, calleeAgoraUid, peerUid: peer.firebaseUid },
    "Random match: tokens generated"
  );

  const [callRecord] = await db
    .insert(callRecordsTable)
    .values({
      callerUid:       parsed.data.firebaseUid,
      calleeUid:       peer.firebaseUid,
      callerName:      me.displayName,
      calleeName:      peer.displayName,
      callerPhoto:     me.photoUrl,
      calleePhoto:     peer.photoUrl,
      channelName,
      durationSeconds: 0,
      coinsSpent:      0,
      coinsEarned:     0,
      status:          "active",
      startedAt:       new Date(),
    })
    .returning();

  await broadcastIncomingCall(peer.firebaseUid, {
    callId:             String(callRecord.id),
    channelName,
    appId,
    agoraToken:         calleeToken,
    agoraUid:           calleeAgoraUid,
    callerUid:          parsed.data.firebaseUid,
    callerName:         me.displayName,
    callerPhoto:        me.photoUrl,
    isRandom:           true,
    maxDurationSeconds: RANDOM_CALL_DURATION_SECONDS,
  });

  res.json({
    token:           callerToken,
    channelName,
    appId,
    callId:          String(callRecord.id),
    agoraUid:        callerAgoraUid,
    peerUid:         peer.firebaseUid,
    peerName:        peer.displayName,
    peerPhoto:       peer.photoUrl,
    durationSeconds: RANDOM_CALL_DURATION_SECONDS,
    cardUsed,
  });
});

export default router;
