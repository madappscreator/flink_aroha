import app from "./app";
import { logger } from "./lib/logger";
import { ensureSupabaseTables } from "./lib/supabase-setup";
import { startBillingTicker } from "./lib/billing-ticker";
import { startZombieGuard } from "./lib/zombie-guard";
import { isPayPalConfigured } from "./lib/paypalClient";

const rawPort = process.env["PORT"];

if (!rawPort) {
  throw new Error("PORT environment variable is required but was not provided.");
}

const port = Number(rawPort);

if (Number.isNaN(port) || port <= 0) {
  throw new Error(`Invalid PORT value: "${rawPort}"`);
}

if (!process.env["PAYPAL_WEBHOOK_ID"]) {
  throw new Error("FATAL: Webhook secret not configured. Set the required env var: PAYPAL_WEBHOOK_ID");
}

app.listen(port, async (err) => {
  if (err) {
    logger.error({ err }, "Error listening on port");
    process.exit(1);
  }

  logger.info({ port }, "Server listening");

  await ensureSupabaseTables();

  // PayPal credential check — non-fatal
  if (isPayPalConfigured()) {
    logger.info("PayPal credentials detected — payment processing enabled");
  } else {
    logger.warn(
      "PayPal not configured — set PAYPAL_CLIENT_ID and PAYPAL_CLIENT_SECRET to enable payments"
    );
  }

  startBillingTicker();
  startZombieGuard();
});
