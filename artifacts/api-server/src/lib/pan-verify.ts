/**
 * PAN Verification Service
 *
 * Primary provider: Setu (https://setu.co/data/pan)
 *   Required env vars:
 *     SETU_CLIENT_ID          — from Setu dashboard
 *     SETU_CLIENT_SECRET      — from Setu dashboard
 *     SETU_PRODUCT_INSTANCE_ID — (optional) if required by your product
 *     SETU_ENVIRONMENT        — "sandbox" (default) | "production"
 *
 * When credentials are absent the call is SKIPPED and manual review is used.
 *
 * Setu sandbox test PANs: https://docs.setu.co/data/pan/quickstart
 *   GFHPK3187H  → valid, returns name
 */

import { logger } from "./logger";

export interface PanVerifyResult {
  panStatus:   "VALID" | "INVALID" | "NOT_FOUND" | "ERROR" | "SKIPPED";
  nameFromApi: string | null;
  provider:    string;
  error?:      string;
}

export async function verifyPan(panNumber: string): Promise<PanVerifyResult> {
  const clientId  = process.env.SETU_CLIENT_ID?.trim();
  const clientSec = process.env.SETU_CLIENT_SECRET?.trim();
  const env       = process.env.SETU_ENVIRONMENT ?? "sandbox";
  const instId    = process.env.SETU_PRODUCT_INSTANCE_ID?.trim() ?? "";

  if (!clientId || !clientSec) {
    logger.info("PAN verification skipped — SETU_CLIENT_ID / SETU_CLIENT_SECRET not set");
    return { panStatus: "SKIPPED", nameFromApi: null, provider: "none" };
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
    const res = await fetch(`${base}/api/verify/pan`, {
      method:  "POST",
      headers,
      body:    JSON.stringify({ pan: panNumber }),
      signal:  AbortSignal.timeout(12_000),
    });

    const body = await res.json() as Record<string, unknown>;

    if (!res.ok) {
      const msg = String((body as Record<string, unknown>).message ?? res.status);
      logger.warn({ status: res.status, pan: panNumber }, `PAN verify HTTP error: ${msg}`);
      return { panStatus: "ERROR", nameFromApi: null, provider: "setu", error: `HTTP ${res.status}: ${msg}` };
    }

    const d    = (body.data ?? body) as Record<string, unknown>;
    const stat = String(d.status ?? "UNKNOWN").toUpperCase();

    // Setu returns first_name, middle_name, last_name (or sometimes 'name')
    const name = [d.first_name, d.middle_name, d.last_name]
      .map((v) => String(v ?? "").trim())
      .filter(Boolean)
      .join(" ") || String(d.name ?? "").trim();

    if (stat === "VALID") {
      return { panStatus: "VALID", nameFromApi: name || null, provider: "setu" };
    }
    if (stat.includes("INVALID") || stat.includes("INOPERATIVE")) {
      return { panStatus: "INVALID", nameFromApi: null, provider: "setu", error: stat };
    }
    return { panStatus: "NOT_FOUND", nameFromApi: null, provider: "setu", error: stat };

  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : String(err);
    logger.warn({ pan: panNumber }, `PAN verify exception: ${msg}`);
    return { panStatus: "ERROR", nameFromApi: null, provider: "setu", error: msg };
  }
}
