/**
 * Server-side Firestore writer via the REST API.
 * Uses FIREBASE_PROJECT_ID + FIREBASE_API_KEY (both already available as env vars).
 *
 * All writes are fire-and-forget: failures are logged to the app logger but
 * never propagate to the caller so the content-filter path stays non-blocking.
 *
 * Required Firestore security rules (deploy once in Firebase console):
 *   match /flagged_messages/{id} { allow write: if true; }
 *   match /flagged_users/{id}    { allow write: if true; }
 * (These collections are write-only from the client perspective — admins
 *  read them via the Firebase console or a service-account-enabled admin tool.)
 */

import { logger } from "./logger";

const projectId = process.env.FIREBASE_PROJECT_ID;
const apiKey = process.env.FIREBASE_API_KEY;

const BASE =
  projectId
    ? `https://firestore.googleapis.com/v1/projects/${projectId}/databases/(default)/documents`
    : null;

function keyParam() {
  return apiKey ? `?key=${apiKey}` : "";
}

function toFirestoreValue(v: string | number | boolean): Record<string, unknown> {
  if (typeof v === "string") return { stringValue: v };
  if (typeof v === "number") return { integerValue: String(v) };
  return { booleanValue: v };
}

async function writeDocument(
  collection: string,
  fields: Record<string, string | number | boolean>
): Promise<void> {
  if (!BASE) return;
  const body = {
    fields: Object.fromEntries(
      Object.entries(fields).map(([k, v]) => [k, toFirestoreValue(v)])
    ),
  };
  const res = await fetch(`${BASE}/${collection}${keyParam()}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  if (!res.ok) {
    const text = await res.text().catch(() => "");
    throw new Error(`Firestore write failed (${res.status}): ${text}`);
  }
}

async function countFlaggedInLast24h(userId: string): Promise<number> {
  if (!BASE) return 0;
  const oneDayAgo = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
  const body = {
    structuredQuery: {
      from: [{ collectionId: "flagged_messages" }],
      where: {
        compositeFilter: {
          op: "AND",
          filters: [
            {
              fieldFilter: {
                field: { fieldPath: "userId" },
                op: "EQUAL",
                value: { stringValue: userId },
              },
            },
            {
              fieldFilter: {
                field: { fieldPath: "timestamp" },
                op: "GREATER_THAN",
                value: { timestampValue: oneDayAgo },
              },
            },
          ],
        },
      },
      select: { fields: [{ fieldPath: "userId" }] },
    },
  };
  const res = await fetch(`${BASE}:runQuery${keyParam()}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  if (!res.ok) return 0;
  const json = (await res.json()) as Array<{ document?: unknown }>;
  // Firestore returns one result per matching doc; filter out empty "no results" rows.
  return json.filter((r) => r.document != null).length;
}

/**
 * Log a blocked message attempt to Firestore and, if the user has reached
 * 3+ blocked attempts in the last 24 hours, flag their account for review.
 */
export function logBlockedMessage(opts: {
  userId: string;
  content: string;
  reason: string;
}): void {
  const { userId, content, reason } = opts;
  const timestamp = new Date().toISOString();

  (async () => {
    try {
      await writeDocument("flagged_messages", {
        userId,
        timestamp,
        content,
        reason,
      });
    } catch (err: unknown) {
      logger.warn(
        { err: err instanceof Error ? err.message : String(err) },
        "Failed to write flagged_messages to Firestore"
      );
      return;
    }

    // Check if this user has now hit the auto-flag threshold.
    try {
      const recentCount = await countFlaggedInLast24h(userId);
      if (recentCount >= 3) {
        await writeDocument(`flagged_users/${userId}`, {
          userId,
          flaggedAt: timestamp,
          reason: `${recentCount} blocked message attempts in 24 hours`,
          status: "pending_review",
        });
        logger.warn(
          { userId, recentCount },
          "User auto-flagged for admin review after repeated contact-sharing attempts"
        );
      }
    } catch (err: unknown) {
      logger.warn(
        { err: err instanceof Error ? err.message : String(err) },
        "Failed to check/write flagged_users to Firestore"
      );
    }
  })();
}
