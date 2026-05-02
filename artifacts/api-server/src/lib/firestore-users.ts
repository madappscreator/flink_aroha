/**
 * Firestore REST helpers for user online status mirroring.
 *
 * Called by the presence API endpoint to keep the Firestore users/{uid}
 * document in sync with the RTDB/Postgres state. This is the server-side
 * equivalent of a Cloud Function triggered on RTDB writes — without
 * needing Firebase billing or CLI deployment.
 */

const FS_PROJECT = process.env.FIREBASE_PROJECT_ID;
const FS_KEY     = process.env.FIREBASE_API_KEY;
const BASE       = FS_PROJECT
  ? `https://firestore.googleapis.com/v1/projects/${FS_PROJECT}/databases/(default)/documents`
  : null;

function key() { return FS_KEY ? `?key=${FS_KEY}` : ""; }

/**
 * Updates isOnline and lastSeen on the Firestore users/{uid} document.
 * Uses a field mask so only these two fields are touched.
 */
export async function updateFirestoreOnlineStatus(
  uid:      string,
  isOnline: boolean,
  lastSeen: string   // ISO timestamp
): Promise<void> {
  if (!BASE || !FS_KEY) return;

  const url = `${BASE}/users/${uid}${key()}&updateMask.fieldPaths=isOnline&updateMask.fieldPaths=lastSeen`;

  await fetch(url, {
    method:  "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      fields: {
        isOnline: { booleanValue: isOnline },
        lastSeen: { timestampValue: lastSeen },
      },
    }),
  }).catch(() => {}); // non-fatal — Postgres is the source of truth
}
