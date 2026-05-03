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

async function initStripe(): Promise<void> {
  const databaseUrl = process.env.DATABASE_URL;
  if (!databaseUrl) {
    logger.warn("DATABASE_URL not set — skipping Stripe initialisation");
    return;
  }

  try {
    const { runMigrations } = await import("stripe-replit-sync");
    const { getStripeSync }  = await import("./lib/stripeClient");

    logger.info("Initialising Stripe schema…");
    await runMigrations({ databaseUrl, schema: "stripe" });
    logger.info("Stripe schema ready");

    const stripeSync = await getStripeSync();

    const webhookBaseUrl = `https://${(process.env.REPLIT_DOMAINS ?? "").split(",")[0]}`;
    const webhookResult  = await stripeSync.findOrCreateManagedWebhook(
      `${webhookBaseUrl}/api/stripe/webhook`
    );
    logger.info({ url: webhookResult?.webhook?.url ?? "setup complete" }, "Stripe webhook configured");

    stripeSync.syncBackfill()
      .then(() => logger.info("Stripe data backfill complete"))
      .catch((err: unknown) => logger.error({ err }, "Stripe backfill error"));
  } catch (err: any) {
    // Non-fatal: if Stripe integration is not yet connected, log and continue.
    // The server still handles all other features.
    logger.warn(
      { err: err?.message },
      "Stripe not initialised — connect the Stripe integration in the Integrations tab to enable payments"
    );
  }
}

app.listen(port, async (err) => {
  if (err) {
    logger.error({ err }, "Error listening on port");
    process.exit(1);
  }

  logger.info({ port }, "Server listening");

  await ensureSupabaseTables();
  await initStripe();

  startBillingTicker();
  startZombieGuard();
});
