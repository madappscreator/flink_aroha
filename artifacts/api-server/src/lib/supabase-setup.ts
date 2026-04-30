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
  //   receiver_name TEXT,
  //   content TEXT NOT NULL,
  //   created_at TIMESTAMPTZ DEFAULT NOW()
  // );
  // ALTER TABLE messages ENABLE ROW LEVEL SECURITY;
  // CREATE POLICY "Allow all" ON messages FOR ALL USING (true) WITH CHECK (true);
  //
  // If the table existed before sender_name/receiver_name were introduced, run:
  //   ALTER TABLE messages ADD COLUMN IF NOT EXISTS sender_name TEXT;
  //   ALTER TABLE messages ADD COLUMN IF NOT EXISTS receiver_name TEXT;

  const { error } = await supabase.from("messages").select("id").limit(1);

  if (error) {
    logger.warn(
      { error: error.message },
      "Messages table not ready — please create it in Supabase dashboard"
    );
    return;
  }

  // Probe for the new columns so operators see clear startup logs if a
  // migration is still needed. We don't fail startup either way — the
  // /messages/send route falls back to writing only sender_name.
  const { error: senderProbe } = await supabase
    .from("messages")
    .select("sender_name")
    .limit(1);
  if (senderProbe && /sender_name/i.test(senderProbe.message)) {
    logger.warn(
      "messages.sender_name column missing — run: ALTER TABLE messages ADD COLUMN IF NOT EXISTS sender_name TEXT;"
    );
  }

  const { error: receiverProbe } = await supabase
    .from("messages")
    .select("receiver_name")
    .limit(1);
  if (receiverProbe && /receiver_name/i.test(receiverProbe.message)) {
    logger.warn(
      "messages.receiver_name column missing — run: ALTER TABLE messages ADD COLUMN IF NOT EXISTS receiver_name TEXT;"
    );
  }

  logger.info("Supabase messages table is ready");
}
