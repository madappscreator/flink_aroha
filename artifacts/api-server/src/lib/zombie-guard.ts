/**
 * Zombie session guard.
 *
 * A "zombie" session is a user whose is_online flag is stuck at true because
 * their device lost connectivity without a clean disconnect (e.g. phone ran
 * out of battery, app was force-killed, RTDB onDisconnect() never fired).
 *
 * Every 30 minutes this guard scans for users who have been online for more
 * than 4 hours without any activity, and resets them to offline.
 *
 * The 4-hour threshold is conservative to avoid false positives for long
 * active sessions (e.g. a host on a long video call).
 */

import { and, eq, lt, isNotNull } from "drizzle-orm";
import { db, usersTable } from "@workspace/db";
import { logger } from "./logger";
import { updateFirestoreOnlineStatus } from "./firestore-users";

const ZOMBIE_THRESHOLD_MS = 4 * 60 * 60 * 1000; // 4 hours
const CHECK_INTERVAL_MS   = 30 * 60 * 1000;      // 30 minutes

let handle: ReturnType<typeof setInterval> | null = null;

async function resetZombieSessions(): Promise<void> {
  const threshold = new Date(Date.now() - ZOMBIE_THRESHOLD_MS);

  // Find users who are stuck online with a stale lastSeen
  const zombies = await db
    .select({
      firebaseUid: usersTable.firebaseUid,
      lastSeen:    usersTable.lastSeen,
    })
    .from(usersTable)
    .where(
      and(
        eq(usersTable.isOnline, true),
        isNotNull(usersTable.lastSeen),
        lt(usersTable.lastSeen, threshold)
      )
    );

  if (zombies.length === 0) return;

  logger.info({ count: zombies.length, threshold }, "Zombie guard: resetting stale online sessions");

  const now = new Date();

  // Reset each zombie's Postgres record
  await db
    .update(usersTable)
    .set({ isOnline: false, lastSeen: now })
    .where(
      and(
        eq(usersTable.isOnline, true),
        isNotNull(usersTable.lastSeen),
        lt(usersTable.lastSeen, threshold)
      )
    );

  // Mirror each zombie to Firestore (non-fatal if any fail)
  const nowIso = now.toISOString();
  await Promise.allSettled(
    zombies.map((z) =>
      updateFirestoreOnlineStatus(z.firebaseUid, false, nowIso).catch(() => {})
    )
  );

  logger.info({ count: zombies.length }, "Zombie guard: reset complete");
}

export function startZombieGuard(): void {
  if (handle) return;

  // Run once on startup to clean up any lingering zombies from a server restart
  resetZombieSessions().catch((err: unknown) =>
    logger.error({ err }, "Zombie guard: initial check error")
  );

  handle = setInterval(() => {
    resetZombieSessions().catch((err: unknown) =>
      logger.error({ err }, "Zombie guard: periodic check error")
    );
  }, CHECK_INTERVAL_MS);

  logger.info({ intervalMs: CHECK_INTERVAL_MS, thresholdHours: 4 }, "Zombie guard started");
}

export function stopZombieGuard(): void {
  if (!handle) return;
  clearInterval(handle);
  handle = null;
}
