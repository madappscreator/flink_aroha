/**
 * Razorpay Payouts API helpers for penny-drop bank verification.
 * Uses the Razorpay X (payouts) API — separate from the payment gateway API.
 * Docs: https://razorpay.com/docs/razorpayx/api/
 */

const RAZORPAY_KEY_ID     = process.env.RAZORPAY_KEY_ID!;
const RAZORPAY_KEY_SECRET = process.env.RAZORPAY_KEY_SECRET!;

function authHeader(): string {
  return "Basic " + Buffer.from(`${RAZORPAY_KEY_ID}:${RAZORPAY_KEY_SECRET}`).toString("base64");
}

async function rzPost<T>(path: string, body: unknown, idempotencyKey?: string): Promise<T> {
  const headers: Record<string, string> = {
    Authorization:   authHeader(),
    "Content-Type":  "application/json",
  };
  if (idempotencyKey) headers["X-Payout-Idempotency"] = idempotencyKey;

  const res = await fetch(`https://api.razorpay.com${path}`, {
    method:  "POST",
    headers,
    body:    JSON.stringify(body),
  });

  if (!res.ok) {
    const err = await res.json().catch(() => ({})) as { error?: { description?: string } };
    throw new Error(err?.error?.description ?? `Razorpay API error ${res.status}: ${path}`);
  }
  return res.json() as Promise<T>;
}

// ── Types ─────────────────────────────────────────────────────────────────────

export interface RzContact {
  id:   string;
  name: string;
}

export interface RzFundAccount {
  id:         string;
  contact_id: string;
}

export interface RzPayout {
  id:     string;
  status: "queued" | "pending" | "processing" | "processed" | "cancelled" | "failed" | "reversed";
}

// ── Step 1: Create a Razorpay Contact ────────────────────────────────────────

export async function createContact(params: {
  name:        string;
  email?:      string | null;
  referenceId: string;
}): Promise<RzContact> {
  return rzPost<RzContact>("/v1/contacts", {
    name:         params.name,
    email:        params.email ?? undefined,
    reference_id: params.referenceId,
    type:         "vendor",
  });
}

// ── Step 2: Create a Fund Account ────────────────────────────────────────────

export async function createFundAccount(params: {
  contactId:     string;
  accountNumber: string;
  ifsc:          string;
  name:          string;
}): Promise<RzFundAccount> {
  return rzPost<RzFundAccount>("/v1/fund_accounts", {
    contact_id:   params.contactId,
    account_type: "bank_account",
    bank_account: {
      name:           params.name,
      ifsc:           params.ifsc,
      account_number: params.accountNumber,
    },
  });
}

// ── Step 3: Trigger ₹1 penny drop payout ─────────────────────────────────────

export async function triggerPennyDrop(params: {
  fundAccountId:  string;
  idempotencyKey: string;
}): Promise<RzPayout> {
  const accountNumber = process.env.RAZORPAY_ACCOUNT_NUMBER;
  if (!accountNumber) throw new Error("RAZORPAY_ACCOUNT_NUMBER env var is not set");

  return rzPost<RzPayout>(
    "/v1/payouts",
    {
      account_number:      accountNumber,
      fund_account_id:     params.fundAccountId,
      amount:              100,
      currency:            "INR",
      mode:                "IMPS",
      purpose:             "verification",
      queue_if_low_balance: false,
      reference_id:        `pd_${params.idempotencyKey}`,
      narration:           "Flink Aroha KYC Verify",
    },
    params.idempotencyKey,
  );
}
