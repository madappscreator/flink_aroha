/**
 * Bank Account Verification — Penny Drop Service
 *
 * Primary provider: Setu Bank Account Verification (BAN)
 *   https://docs.setu.co/data/bank-verification
 *   Required env vars: same SETU_CLIENT_ID / SETU_CLIENT_SECRET as PAN.
 *   Uses endpoint: POST /api/verify/ban
 *
 * When credentials are absent the call is SKIPPED and manual review is used.
 *
 * Setu sandbox test accounts:
 *   Account: 1234567890, IFSC: SBIN0000001 → valid, returns "Account Holder"
 */

import { logger } from "./logger";

export interface BankVerifyResult {
  accountStatus: "VALID" | "INVALID" | "ERROR" | "SKIPPED";
  nameFromApi:   string | null;
  bankName:      string | null;
  provider:      string;
  error?:        string;
}

export async function verifyBankAccount(
  accountNumber: string,
  ifscCode:      string,
): Promise<BankVerifyResult> {
  const clientId  = process.env.SETU_CLIENT_ID?.trim();
  const clientSec = process.env.SETU_CLIENT_SECRET?.trim();
  const env       = process.env.SETU_ENVIRONMENT ?? "sandbox";
  const instId    = process.env.SETU_PRODUCT_INSTANCE_ID?.trim() ?? "";

  if (!clientId || !clientSec) {
    logger.info("Bank verification skipped — SETU credentials not set");
    return { accountStatus: "SKIPPED", nameFromApi: null, bankName: null, provider: "none" };
  }

  const base = env === "production"
    ? "https://dg.setu.co"
    : "https://dg-sandbox.setu.co";

  const headers: Record<string, string> = {
    "Content-Type":    "application/json",
    "x-client-id":    clientId,
    "x-client-secret": clientSec,
  };
  if (instId) headers["x-product-instance-id"] = instId;

  try {
    const res = await fetch(`${base}/api/verify/ban`, {
      method:  "POST",
      headers,
      body:    JSON.stringify({ ifsc: ifscCode, accountNumber }),
      signal:  AbortSignal.timeout(20_000), // Penny drop is slower — up to 20 s
    });

    const body = await res.json() as Record<string, unknown>;

    if (!res.ok) {
      const msg = String((body as Record<string, unknown>).message ?? res.status);
      logger.warn({ ifsc: ifscCode }, `Bank verify HTTP error: ${msg}`);
      return { accountStatus: "ERROR", nameFromApi: null, bankName: null, provider: "setu", error: `HTTP ${res.status}: ${msg}` };
    }

    const d = (body.data ?? body) as Record<string, unknown>;

    const name     = String(d.accountHolderName ?? d.account_holder_name ?? d.name ?? "").trim();
    const bankName = String(d.bankName ?? d.bank_name ?? d.bank ?? "").trim();

    return {
      accountStatus: "VALID",
      nameFromApi:   name     || null,
      bankName:      bankName || null,
      provider:      "setu",
    };

  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : String(err);
    logger.warn({ ifsc: ifscCode }, `Bank verify exception: ${msg}`);
    return { accountStatus: "ERROR", nameFromApi: null, bankName: null, provider: "setu", error: msg };
  }
}
