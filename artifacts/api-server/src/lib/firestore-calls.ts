/**
 * Server-side Firestore REST helpers for call session management.
 *
 * The call session doc (`calls/{callId}`) is the single source of truth for:
 *   - authoritative startTime (set by server on token issue)
 *   - real-time status (active → ended | ended_insufficient_balance)
 *   - running deduction tally (coinsDeductedSoFar)
 *
 * The client subscribes to this doc via onSnapshot so it receives
 * server-driven disconnect signals without trusting any local timer.
 */

const projectId = process.env.FIREBASE_PROJECT_ID;
const apiKey    = process.env.FIREBASE_API_KEY;

const BASE_DOCS = projectId
  ? `https://firestore.googleapis.com/v1/projects/${projectId}/databases/(default)/documents`
  : null;
const PARENT = projectId
  ? `projects/${projectId}/databases/(default)/documents`
  : null;

function key() { return apiKey ? `?key=${apiKey}` : ""; }
function str(v: string)  { return { stringValue: v }; }
function num(v: number)  { return { integerValue: String(v) }; }
function ts(v: string)   { return { timestampValue: v }; }

// ── Type ──────────────────────────────────────────────────────────────────────

export interface CallSession {
  callId:              string;
  callerUid:           string;
  receiverUid:         string;
  callerName:          string;
  receiverName:        string;
  ratePerMin:          number; // coins per minute
  startTime:           string; // ISO – set by server, never trusted from client
  status:              string; // active | ended | ended_insufficient_balance
  coinsDeductedSoFar:  number; // incremented atomically each billing tick
}

// ── Internal field parsers ────────────────────────────────────────────────────

function pStr(v: unknown): string {
  return (v as { stringValue?: string } | undefined)?.stringValue ?? "";
}
function pNum(v: unknown): number {
  const f = v as { integerValue?: string; doubleValue?: string } | undefined;
  return parseInt(f?.integerValue ?? f?.doubleValue ?? "0", 10);
}

function docToSession(fields: Record<string, unknown>): CallSession {
  return {
    callId:             pStr(fields.callId),
    callerUid:          pStr(fields.callerUid),
    receiverUid:        pStr(fields.receiverUid),
    callerName:         pStr(fields.callerName),
    receiverName:       pStr(fields.receiverName),
    ratePerMin:         pNum(fields.ratePerMin),
    startTime:          pStr(fields.startTime),
    status:             pStr(fields.status),
    coinsDeductedSoFar: pNum(fields.coinsDeductedSoFar),
  };
}

// ── Public API ────────────────────────────────────────────────────────────────

/**
 * Create a call session doc in Firestore when a call token is issued.
 * startTime is stamped by the server here — never from the client.
 */
export async function createCallSession(opts: {
  callId:      string;
  callerUid:   string;
  receiverUid: string;
  callerName:  string;
  receiverName:string;
  ratePerMin:  number;
}): Promise<void> {
  if (!BASE_DOCS || !apiKey) return;

  const now = new Date().toISOString();
  await fetch(`${BASE_DOCS}/calls/${opts.callId}${key()}`, {
    method:  "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      fields: {
        callId:             str(opts.callId),
        callerUid:          str(opts.callerUid),
        receiverUid:        str(opts.receiverUid),
        callerName:         str(opts.callerName),
        receiverName:       str(opts.receiverName),
        ratePerMin:         num(opts.ratePerMin),
        startTime:          ts(now),
        status:             str("active"),
        coinsDeductedSoFar: num(0),
      },
    }),
  });
}

/** Fetch a single call session document. Returns null if not found / Firestore unavailable. */
export async function getCallSession(callId: string): Promise<CallSession | null> {
  if (!BASE_DOCS || !apiKey) return null;
  try {
    const res = await fetch(`${BASE_DOCS}/calls/${callId}${key()}`);
    if (!res.ok) return null;
    const body = (await res.json()) as { fields?: Record<string, unknown> };
    if (!body.fields) return null;
    return docToSession(body.fields);
  } catch {
    return null;
  }
}

/**
 * Query all docs in the `calls` collection with status == 'active'.
 * Used by the billing ticker to find calls that need per-minute deduction.
 */
export async function getActiveCallSessions(): Promise<CallSession[]> {
  if (!BASE_DOCS || !apiKey || !PARENT) return [];
  try {
    const res = await fetch(
      `https://firestore.googleapis.com/v1/${PARENT}:runQuery${key()}`,
      {
        method:  "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          structuredQuery: {
            from:  [{ collectionId: "calls" }],
            where: {
              fieldFilter: {
                field: { fieldPath: "status" },
                op:    "EQUAL",
                value: { stringValue: "active" },
              },
            },
          },
        }),
      }
    );
    if (!res.ok) return [];
    const results = (await res.json()) as Array<{ document?: { fields?: Record<string, unknown> } }>;
    return results
      .filter((r) => r.document?.fields)
      .map((r) => docToSession(r.document!.fields!));
  } catch {
    return [];
  }
}

/**
 * Atomically increment coinsDeductedSoFar using a Firestore server-side
 * field transform (no read-modify-write race condition).
 */
export async function incrementCoinsDeducted(callId: string, amount: number): Promise<void> {
  if (!BASE_DOCS || !apiKey || !PARENT) return;
  try {
    await fetch(
      `https://firestore.googleapis.com/v1/${PARENT}:commit${key()}`,
      {
        method:  "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          writes: [
            {
              transform: {
                document: `${PARENT}/calls/${callId}`,
                fieldTransforms: [
                  {
                    fieldPath: "coinsDeductedSoFar",
                    increment: { integerValue: String(amount) },
                  },
                ],
              },
            },
          ],
        }),
      }
    );
  } catch {
    // Non-fatal: reconciliation on call-end will correct any drift.
  }
}

/**
 * Update the call document status (and optional final billing summary).
 * Uses updateMask so only the listed fields are overwritten.
 */
export async function setCallStatus(
  callId: string,
  status: "ended" | "ended_insufficient_balance",
  extras?: { totalDurationSeconds?: number; totalCoinsCharged?: number }
): Promise<void> {
  if (!BASE_DOCS || !apiKey) return;

  const now = new Date().toISOString();
  const fields: Record<string, unknown> = {
    status:  str(status),
    endTime: ts(now),
  };
  if (extras?.totalDurationSeconds !== undefined) {
    fields.totalDurationSeconds = num(extras.totalDurationSeconds);
  }
  if (extras?.totalCoinsCharged !== undefined) {
    fields.totalCoinsCharged = num(extras.totalCoinsCharged);
  }

  const maskParams = Object.keys(fields)
    .map((p) => `updateMask.fieldPaths=${encodeURIComponent(p)}`)
    .join("&");

  try {
    await fetch(`${BASE_DOCS}/calls/${callId}?${maskParams}&key=${apiKey}`, {
      method:  "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ fields }),
    });
  } catch {
    // Non-fatal: Postgres record is still updated correctly.
  }
}
