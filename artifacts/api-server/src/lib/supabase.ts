import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { logger } from "./logger";

let _client: SupabaseClient | null = null;

export function getSupabaseClient(): SupabaseClient {
  if (_client) return _client;
  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) throw new Error("Supabase not configured (missing SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY)");
  _client = createClient(url, key, { auth: { persistSession: false } });
  return _client;
}

export const KYC_BUCKET = "kyc-documents";

export async function probeKycTables(): Promise<void> {
  try {
    const sb = getSupabaseClient();
    const { error } = await sb.from("kyc_profiles").select("id").limit(1);
    if (error) {
      logger.warn({ error: error.message }, "kyc_profiles table not found — run the KYC setup SQL in Supabase dashboard");
    } else {
      logger.info("Supabase KYC tables ready");
    }
  } catch (err) {
    logger.warn({ err: String(err) }, "Supabase KYC table probe skipped");
  }
}
