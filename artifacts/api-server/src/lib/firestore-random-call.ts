/**
 * Firestore REST helpers for the random-call declined_pairs collection.
 *
 * declined_pairs/{manUid}_{womanUid}:
 *   manUid, womanUid, callId, declinedAt (ISO), expiresAt (ISO +24h)
 *
 * The server checks expiresAt to enforce the 24-hour block; Firestore
 * does not need native TTL support — we check the timestamp on read.
 */

const projectId = process.env.FIREBASE_PROJECT_ID;
const apiKey    = process.env.FIREBASE_API_KEY;
const BASE      = projectId
  ? `https://firestore.googleapis.com/v1/projects/${projectId}/databases/(default)/documents`
  : null;

function key() { return apiKey ? `?key=${apiKey}` : ""; }
function str(v: string) { return { stringValue: v }; }
function ts(v: string)  { return { timestampValue: v }; }

// ── Public API ─────────────────────────────────────────────────────────────

/**
 * Write (or overwrite) a declined_pair document.
 * Expires 24 hours after the decline.
 */
export async function recordDeclinedPair(
  manUid:   string,
  womanUid: string,
  callId:   string
): Promise<void> {
  if (!BASE || !apiKey) return;

  const now       = new Date();
  const expiresAt = new Date(now.getTime() + 24 * 60 * 60 * 1000).toISOString();
  const docId     = `${manUid}_${womanUid}`;

  await fetch(`${BASE}/declined_pairs/${docId}${key()}`, {
    method:  "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      fields: {
        manUid:     str(manUid),
        womanUid:   str(womanUid),
        callId:     str(callId),
        declinedAt: ts(now.toISOString()),
        expiresAt:  ts(expiresAt),
      },
    }),
  }).catch(() => {}); // non-fatal
}

/**
 * Returns true if the man is blocked from random-calling this woman
 * (i.e., a declined_pair doc exists and has not expired yet).
 */
export async function isDeclinedPairActive(
  manUid:   string,
  womanUid: string
): Promise<boolean> {
  if (!BASE || !apiKey) return false;

  try {
    const res = await fetch(`${BASE}/declined_pairs/${manUid}_${womanUid}${key()}`);
    if (!res.ok) return false; // 404 → not blocked

    const body = (await res.json()) as { fields?: Record<string, unknown> };
    const expiresAt = (body.fields?.expiresAt as { timestampValue?: string } | undefined)
      ?.timestampValue;

    if (!expiresAt) return false;
    return new Date(expiresAt).getTime() > Date.now(); // still within 24h window
  } catch {
    return false;
  }
}

/**
 * Given a list of womanUids, returns those NOT blocked by a live declined_pair.
 * Checked in parallel; errors are treated as "not blocked" (fail-open).
 */
export async function filterOutDeclinedPairs(
  manUid:    string,
  womanUids: string[]
): Promise<string[]> {
  const results = await Promise.all(
    womanUids.map(async (uid) => ({
      uid,
      blocked: await isDeclinedPairActive(manUid, uid),
    }))
  );
  return results.filter((r) => !r.blocked).map((r) => r.uid);
}
