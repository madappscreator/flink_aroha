import { createClient } from "@supabase/supabase-js";
import { logger } from "./logger";

export async function ensureSupabaseTables(): Promise<void> {
  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;

  if (!url || !key) {
    logger.warn("Supabase not configured, skipping table setup");
    return;
  }

  const supabase = createClient(url, key);

  // Try to query the messages table; if it fails, we log it
  // Table must be created via Supabase dashboard SQL editor:
  // CREATE TABLE IF NOT EXISTS messages (
  //   id BIGSERIAL PRIMARY KEY,
  //   sender_uid TEXT NOT NULL,
  //   receiver_uid TEXT NOT NULL,
  //   sender_name TEXT,
  //   content TEXT NOT NULL,
  //   created_at TIMESTAMPTZ DEFAULT NOW()
  // );
  // ALTER TABLE messages ENABLE ROW LEVEL SECURITY;
  // CREATE POLICY "Allow all" ON messages FOR ALL USING (true) WITH CHECK (true);

  const { error } = await supabase.from("messages").select("id").limit(1);

  if (error) {
    logger.warn(
      { error: error.message },
      "Messages table not ready — please create it in Supabase dashboard"
    );
  } else {
    logger.info("Supabase messages table is ready");
  }
}
