/**
 * Server-side Firestore REST helpers for reading block lists.
 *
 * Two directions:
 *   getBlockedByMe(uid)  — UIDs the given user has blocked
 *   getBlockersOf(uid)   — UIDs of users who have blocked the given user
 *
 * Both fail-open: any Firestore error returns an empty array so a temporary
 * outage never prevents normal app usage.
 */

const FS_PROJECT = process.env.FIREBASE_PROJECT_ID;
const FS_KEY     = process.env.FIREBASE_API_KEY;

const BASE = FS_PROJECT
  ? `https://firestore.googleapis.com/v1/projects/${FS_PROJECT}/databases/(default)/documents`
  : null;

function keyParam() {
  return FS_KEY ? `?key=${FS_KEY}` : "";
}

/**
 * Returns a list of UIDs that `uid` has blocked.
 * Reads the `users/{uid}/blocked_users` subcollection.
 */
export async function getBlockedByMe(uid: string): Promise<string[]> {
  if (!BASE || !FS_KEY) return [];
  try {
    const url = `${BASE}/users/${uid}/blocked_users${keyParam()}`;
    const res = await fetch(url);
    if (!res.ok) return [];
    const data = await res.json() as { documents?: Array<{ fields?: { uid?: { stringValue?: string } } }> };
    if (!data.documents) return [];
    const uids: string[] = [];
    for (const doc of data.documents) {
      const uid = doc.fields?.uid?.stringValue;
      if (uid) uids.push(uid);
    }
    return uids;
  } catch {
    return [];
  }
}

/**
 * Returns a list of UIDs that have blocked `uid`.
 * Uses a Firestore collection-group query on `blocked_users` filtered by the
 * `uid` field (which is stored in every block document by the client SDK).
 * The blocker's UID is extracted from the document path:
 *   .../users/{blockerUid}/blocked_users/{uid}
 */
export async function getBlockersOf(uid: string): Promise<string[]> {
  if (!BASE || !FS_KEY) return [];
  try {
    const url = `https://firestore.googleapis.com/v1/projects/${FS_PROJECT}/databases/(default)/documents:runQuery${keyParam()}`;
    const res = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        structuredQuery: {
          from: [{ collectionId: "blocked_users", allDescendants: true }],
          where: {
            fieldFilter: {
              field: { fieldPath: "uid" },
              op: "EQUAL",
              value: { stringValue: uid },
            },
          },
        },
      }),
    });
    if (!res.ok) return [];
    const data = await res.json() as Array<{ document?: { name?: string } }>;
    const blockerUids: string[] = [];
    for (const item of data) {
      const name = item.document?.name;
      if (!name) continue;
      // path: .../documents/users/{blockerUid}/blocked_users/{uid}
      const parts = name.split("/");
      const usersIdx = parts.lastIndexOf("users");
      if (usersIdx >= 0 && parts[usersIdx + 1]) {
        blockerUids.push(parts[usersIdx + 1]);
      }
    }
    return blockerUids;
  } catch {
    return [];
  }
}

/**
 * Convenience: returns the union of UIDs to exclude for a given user —
 * i.e., everyone they blocked plus everyone who blocked them.
 */
export async function getBlockExclusionList(uid: string): Promise<string[]> {
  const [blockedByMe, blockersOfMe] = await Promise.all([
    getBlockedByMe(uid),
    getBlockersOf(uid),
  ]);
  // Deduplicate
  return [...new Set([...blockedByMe, ...blockersOfMe])];
}
