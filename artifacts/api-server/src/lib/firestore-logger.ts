const projectId = process.env.FIREBASE_PROJECT_ID;
const apiKey = process.env.FIREBASE_API_KEY;
const BASE = projectId
  ? `https://firestore.googleapis.com/v1/projects/${projectId}/databases/(default)/documents`
  : null;
function keyParam() { return apiKey ? `?key=${apiKey}` : ""; }

/**
 * Check if `senderUid` has been blocked by `receiverUid` using Firestore REST API.
 * Returns false on any error (fail-open) so a Firestore outage never silently
 * breaks messaging — the content filter remains the primary safety layer.
 */
export async function checkUserBlocked(
  receiverUid: string,
  senderUid: string
): Promise<boolean> {
  if (!BASE || !apiKey) return false;
  try {
    const res = await fetch(
      `${BASE}/users/${receiverUid}/blocked_users/${senderUid}${keyParam()}`,
      { method: "GET" }
    );
    return res.ok; // 200 = document exists (blocked); 404 = not blocked
  } catch {
    return false;
  }
}

/**
 * Logs blocked message attempts to Postgres (via Drizzle) and auto-flags
 * users who accumulate 3+ violations within a 24-hour window.
 *
 * All writes are fire-and-forget: failures are recorded in the app logger
 * but never propagate to the caller so the content-filter path is non-blocking.
 */

import { and, eq, gte, sql } from "drizzle-orm";
import { db, flaggedMessagesTable, flaggedUsersTable } from "@workspace/db";
import { logger } from "./logger";

const VIOLATION_THRESHOLD = 3;

export function logBlockedMessage(opts: {
  userId: string;
  content: string;
  reason: string;
}): void {
  const { userId, content, reason } = opts;

  (async () => {
    // 1. Persist the blocked attempt.
    try {
      await db.insert(flaggedMessagesTable).values({ userId, content, reason });
    } catch (err: unknown) {
      logger.warn(
        { err: err instanceof Error ? err.message : String(err) },
        "Failed to insert flagged_messages row"
      );
      return;
    }

    // 2. Count how many violations this user has had in the last 24 hours.
    try {
      const oneDayAgo = new Date(Date.now() - 24 * 60 * 60 * 1000);
      const [{ count }] = await db
        .select({ count: sql<number>`cast(count(*) as int)` })
        .from(flaggedMessagesTable)
        .where(
          and(
            eq(flaggedMessagesTable.userId, userId),
            gte(flaggedMessagesTable.createdAt, oneDayAgo)
          )
        );

      if (count >= VIOLATION_THRESHOLD) {
        // Upsert into flagged_users: bump the violation count + mark pending review.
        await db
          .insert(flaggedUsersTable)
          .values({
            userId,
            violationCount: count,
            status: "pending_review",
          })
          .onConflictDoUpdate({
            target: flaggedUsersTable.userId,
            set: {
              violationCount: count,
              status: "pending_review",
              updatedAt: new Date(),
            },
          });

        logger.warn(
          { userId, violationCount: count },
          "User auto-flagged for admin review after repeated contact-sharing attempts"
        );
      }
    } catch (err: unknown) {
      logger.warn(
        { err: err instanceof Error ? err.message : String(err) },
        "Failed to check/upsert flagged_users row"
      );
    }
  })();
}
