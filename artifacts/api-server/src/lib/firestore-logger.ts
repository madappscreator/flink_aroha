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
 * Stores only the first 50 characters of the content (content_snippet) for
 * privacy and storage efficiency.
 *
 * All writes are fire-and-forget: failures are recorded in the app logger
 * but never propagate to the caller so the content-filter path is non-blocking.
 */

import { and, eq, gte, sql } from "drizzle-orm";
import { db, flaggedMessagesTable, flaggedUsersTable, usersTable } from "@workspace/db";
import { logger } from "./logger";

const VIOLATION_THRESHOLD = 3;

export function logBlockedMessage(opts: {
  userId: string;
  content: string;
  reason: string;
}): void {
  const { userId, content, reason } = opts;
  // Store only the first 50 chars as a content snippet.
  const contentSnippet = content.slice(0, 50);

  (async () => {
    // 1. Persist the blocked attempt (snippet only).
    try {
      await db.insert(flaggedMessagesTable).values({
        userId,
        content: contentSnippet,
        reason,
      });
    } catch (err: unknown) {
      logger.warn(
        { err: err instanceof Error ? err.message : String(err) },
        "Failed to insert flagged_messages row"
      );
      return;
    }

    // 2. Count how many violations this user has had in the last 24 hours.
    let count = 0;
    try {
      const oneDayAgo = new Date(Date.now() - 24 * 60 * 60 * 1000);
      const [{ count: raw }] = await db
        .select({ count: sql<number>`cast(count(*) as int)` })
        .from(flaggedMessagesTable)
        .where(
          and(
            eq(flaggedMessagesTable.userId, userId),
            gte(flaggedMessagesTable.createdAt, oneDayAgo)
          )
        );
      count = raw;
    } catch (err: unknown) {
      logger.warn(
        { err: err instanceof Error ? err.message : String(err) },
        "Failed to count flagged_messages rows"
      );
      return;
    }

    if (count >= VIOLATION_THRESHOLD) {
      // 3a. Upsert into flagged_users: bump the violation count + mark pending review.
      try {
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
      } catch (err: unknown) {
        logger.warn(
          { err: err instanceof Error ? err.message : String(err) },
          "Failed to upsert flagged_users row"
        );
      }

      // 3b. Set users.flagged = true on the main users table.
      try {
        await db
          .update(usersTable)
          .set({ flagged: true })
          .where(eq(usersTable.firebaseUid, userId));
      } catch (err: unknown) {
        logger.warn(
          { err: err instanceof Error ? err.message : String(err) },
          "Failed to set users.flagged = true"
        );
      }

      logger.warn(
        { userId, violationCount: count },
        "User auto-flagged for admin review after repeated contact-sharing attempts"
      );
    }
  })();
}
