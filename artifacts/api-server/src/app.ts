import express, { type Express, type Request } from "express";
import cors from "cors";
import pinoHttp from "pino-http";
import router from "./routes";
import { logger } from "./lib/logger";
import { WebhookHandlers } from "./lib/webhookHandlers";
import { handleStripeWebhookEvent } from "./routes/coins";

declare global {
  namespace Express {
    interface Request {
      rawBody?: Buffer;
    }
  }
}

const app: Express = express();

app.use(
  pinoHttp({
    logger,
    serializers: {
      req(req) {
        return {
          id: req.id,
          method: req.method,
          url: req.url?.split("?")[0],
        };
      },
      res(res) {
        return {
          statusCode: res.statusCode,
        };
      },
    },
  }),
);
app.use(cors());

// ── Stripe webhook — MUST be registered BEFORE express.json() ─────────────────
// Stripe requires the raw body Buffer for signature verification.
app.post(
  "/api/stripe/webhook",
  express.raw({ type: "application/json" }),
  async (req, res): Promise<void> => {
    const signature = req.headers["stripe-signature"] as string | undefined;

    if (!signature) {
      res.status(400).json({ error: "Missing stripe-signature header" });
      return;
    }

    if (!Buffer.isBuffer(req.body)) {
      logger.error("Stripe webhook: req.body is not a Buffer — check middleware order");
      res.status(500).json({ error: "Webhook processing error" });
      return;
    }

    // 1. StripeSync processing (syncs products/customers/subscriptions to DB)
    try {
      await WebhookHandlers.processWebhook(req.body, signature);
    } catch (syncErr: any) {
      // Non-fatal: StripeSync failures don't block coin crediting
      logger.warn({ err: syncErr?.message }, "StripeSync webhook processing failed (non-fatal)");
    }

    // 2. Custom coin-crediting logic
    try {
      await handleStripeWebhookEvent(req.body, signature);
    } catch (err: any) {
      logger.error({ err }, "Stripe webhook custom handling failed");
      res.status(400).json({ error: "Webhook handling failed" });
      return;
    }

    res.status(200).json({ received: true });
  }
);

app.use(
  express.json({
    verify: (req: Request, _res, buf) => {
      req.rawBody = buf;
    },
  })
);
app.use(express.urlencoded({ extended: true }));

app.use("/api", router);

export default app;
