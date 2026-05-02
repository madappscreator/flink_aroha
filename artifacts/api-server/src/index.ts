import app from "./app";
import { logger } from "./lib/logger";
import { ensureSupabaseTables } from "./lib/supabase-setup";
import { startBillingTicker } from "./lib/billing-ticker";
import { startZombieGuard } from "./lib/zombie-guard";

const rawPort = process.env["PORT"];

if (!rawPort) {
  throw new Error("PORT environment variable is required but was not provided.");
}

const port = Number(rawPort);

if (Number.isNaN(port) || port <= 0) {
  throw new Error(`Invalid PORT value: "${rawPort}"`);
}

app.listen(port, async (err) => {
  if (err) {
    logger.error({ err }, "Error listening on port");
    process.exit(1);
  }

  logger.info({ port }, "Server listening");

  await ensureSupabaseTables();

  // Start the server-authoritative per-minute billing ticker.
  // This deducts coins from the caller's Postgres balance every 60 seconds
  // for each active call, and signals the client to disconnect when balance
  // reaches zero by updating the Firestore call session status.
  startBillingTicker();

  // Reset zombie online sessions (stuck >4 h without activity).
  startZombieGuard();
});
