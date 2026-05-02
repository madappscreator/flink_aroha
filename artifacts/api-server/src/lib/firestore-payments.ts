/**
 * Firestore REST helpers for payment security.
 *
 * Collections:
 *   processed_payments/{paymentId}
 *     Fields: paymentId, firebaseUid, coins, orderId, processedAt
 *
 *   payment_issues/{autoId}
 *     Fields: eventType, paymentId, firebaseUid?, amount?, reason, createdAt, status
 */

const FS_PROJECT = process.env.FIREBASE_PROJECT_ID;
const FS_KEY     = process.env.FIREBASE_API_KEY;
const BASE       = FS_PROJECT
  ? `https://firestore.googleapis.com/v1/projects/${FS_PROJECT}/databases/(default)/documents`
  : null;

function key()              { return FS_KEY ? `?key=${FS_KEY}` : ""; }
function str(v: string)     { return { stringValue: v }; }
function num(v: number)     { return { doubleValue: v }; }
function ts(v: string)      { return { timestampValue: v }; }

// ── Idempotency helpers ───────────────────────────────────────────────────────

/**
 * Returns true if this paymentId has already been credited.
 * Uses Firestore processed_payments/{paymentId}.
 */
export async function isPaymentProcessed(paymentId: string): Promise<boolean> {
  if (!BASE || !FS_KEY) return false;
  const url  = `${BASE}/processed_payments/${paymentId}${key()}`;
  const resp = await fetch(url);
  if (resp.status === 404) return false;
  if (!resp.ok)            return false;
  const doc = (await resp.json()) as { fields?: { paymentId?: unknown } };
  return !!doc?.fields?.paymentId;
}

/**
 * Records a payment as successfully processed to prevent duplicate credits.
 */
export async function markPaymentProcessed(
  paymentId: string,
  data: { firebaseUid: string; coins: number; orderId: string }
): Promise<void> {
  if (!BASE || !FS_KEY) return;
  const url = `${BASE}/processed_payments/${paymentId}${key()}`;
  await fetch(url, {
    method:  "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      fields: {
        paymentId:   str(paymentId),
        firebaseUid: str(data.firebaseUid),
        coins:       num(data.coins),
        orderId:     str(data.orderId),
        processedAt: ts(new Date().toISOString()),
      },
    }),
  }).catch(() => {});
}

/**
 * Returns the firebaseUid associated with a processed payment, or null.
 * Used to link disputes/refunds back to users.
 */
export async function getProcessedPaymentUid(paymentId: string): Promise<string | null> {
  if (!BASE || !FS_KEY) return null;
  const url  = `${BASE}/processed_payments/${paymentId}${key()}`;
  const resp = await fetch(url);
  if (!resp.ok) return null;
  const doc = (await resp.json()) as { fields?: { firebaseUid?: { stringValue?: string } } };
  return doc?.fields?.firebaseUid?.stringValue ?? null;
}

// ── Issue logging ─────────────────────────────────────────────────────────────

/**
 * Logs a payment event that requires manual admin review (refunds, failures,
 * disputes) into the payment_issues Firestore collection.
 * Does NOT auto-action anything — admin must review each issue.
 */
export async function logPaymentIssue(data: {
  eventType:    string;
  paymentId:    string;
  firebaseUid?: string;
  amount?:      number;
  reason?:      string;
}): Promise<void> {
  if (!BASE || !FS_KEY) return;
  const url = `${BASE}/payment_issues${key()}`;

  const fields: Record<string, unknown> = {
    eventType: str(data.eventType),
    paymentId: str(data.paymentId),
    createdAt: ts(new Date().toISOString()),
    status:    str("pending_review"),
  };
  if (data.firebaseUid) fields.firebaseUid = str(data.firebaseUid);
  if (data.amount !== undefined) fields.amount = num(data.amount);
  if (data.reason) fields.reason = str(data.reason);

  await fetch(url, {
    method:  "POST",
    headers: { "Content-Type": "application/json" },
    body:    JSON.stringify({ fields }),
  }).catch(() => {});
}
