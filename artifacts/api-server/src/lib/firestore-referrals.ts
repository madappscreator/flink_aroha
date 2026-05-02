/**
 * Firestore REST helpers for the referral tracking system.
 *
 * Structure:
 *   referrals/{inviterUid}/invited/{inviteeUid}
 *   Fields: signupDate, firstPurchaseDate (null until paid), bonusPaid (bool)
 *
 *   transaction_history/{autoId}
 *   Fields: uid, type, amount, description, timestamp
 */

const FS_PROJECT = process.env.FIREBASE_PROJECT_ID;
const FS_KEY     = process.env.FIREBASE_API_KEY;
const BASE       = FS_PROJECT
  ? `https://firestore.googleapis.com/v1/projects/${FS_PROJECT}/databases/(default)/documents`
  : null;

function key() { return FS_KEY ? `?key=${FS_KEY}` : ""; }
function str(v: string)  { return { stringValue: v }; }
function bool(v: boolean){ return { booleanValue: v }; }
function ts(v: string)   { return { timestampValue: v }; }
function nul()           { return { nullValue: "NULL_VALUE" }; }

// ── Referral docs ─────────────────────────────────────────────────────────────

/**
 * Called at signup: creates the initial referral tracking document
 * at referrals/{inviterUid}/invited/{inviteeUid}.
 */
export async function recordReferralSignup(
  inviterUid:  string,
  inviteeUid:  string,
  signupDate:  string  // ISO timestamp
): Promise<void> {
  if (!BASE || !FS_KEY) return;
  const url = `${BASE}/referrals/${inviterUid}/invited/${inviteeUid}${key()}`;
  await fetch(url, {
    method:  "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      fields: {
        inviterUid:        str(inviterUid),
        inviteeUid:        str(inviteeUid),
        signupDate:        ts(signupDate),
        firstPurchaseDate: nul(),
        bonusPaid:         bool(false),
      },
    }),
  }).catch(() => {}); // non-fatal
}

/**
 * Called after bonuses are credited: updates the referral doc to mark it paid.
 */
export async function markReferralBonusPaid(
  inviterUid:        string,
  inviteeUid:        string,
  firstPurchaseDate: string  // ISO timestamp
): Promise<void> {
  if (!BASE || !FS_KEY) return;
  const url =
    `${BASE}/referrals/${inviterUid}/invited/${inviteeUid}` +
    `?updateMask.fieldPaths=firstPurchaseDate&updateMask.fieldPaths=bonusPaid${FS_KEY ? `&key=${FS_KEY}` : ""}`;
  await fetch(url, {
    method:  "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      fields: {
        firstPurchaseDate: ts(firstPurchaseDate),
        bonusPaid:         bool(true),
      },
    }),
  }).catch(() => {});
}

// ── Transaction history mirror ────────────────────────────────────────────────

/**
 * Mirrors a referral bonus coin transaction to Firestore transaction_history
 * so it surfaces in any Firestore-based audit trail.
 * The Postgres coinTransactionsTable is the source of truth for the wallet UI.
 */
export async function logReferralTransactionToFirestore(opts: {
  uid:         string;
  amount:      number;
  description: string;
  timestamp:   string;
}): Promise<void> {
  if (!BASE || !FS_KEY) return;
  // POST creates a doc with an auto-generated Firestore ID.
  await fetch(`${BASE}/transaction_history${key()}`, {
    method:  "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      fields: {
        uid:         str(opts.uid),
        type:        str("credit"),
        amount:      { integerValue: String(opts.amount) },
        description: str(opts.description),
        timestamp:   ts(opts.timestamp),
      },
    }),
  }).catch(() => {});
}
