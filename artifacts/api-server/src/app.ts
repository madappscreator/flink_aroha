import express, { type Express } from "express";
import cors from "cors";
import pinoHttp from "pino-http";
import router from "./routes";
import { logger } from "./lib/logger";
import { handlePayPalWebhookEvent } from "./routes/coins";

const app: Express = express();

app.use(
  pinoHttp({
    logger,
    serializers: {
      req(req) {
        return {
          id:     req.id,
          method: req.method,
          url:    req.url?.split("?")[0],
        };
      },
      res(res) {
        return { statusCode: res.statusCode };
      },
    },
  })
);
app.use(cors());

// ── Standard JSON parsing for all routes ──────────────────────────────────────
// PayPal webhook verification uses an API-based approach (not raw-body HMAC),
// so we do NOT need express.raw() before this middleware.
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// ── PayPal webhook endpoint ───────────────────────────────────────────────────
app.post(
  "/api/paypal/webhook",
  async (req, res): Promise<void> => {
    try {
      await handlePayPalWebhookEvent(req.body, req.headers as Record<string, string | undefined>);
    } catch (err: any) {
      const sourceIp = (req.headers["x-forwarded-for"] as string | undefined)?.split(",")[0]?.trim()
        ?? req.socket.remoteAddress
        ?? "unknown";
      logger.warn({ err: err?.message, sourceIp }, "PayPal webhook rejected");
      res.status(400).json({ error: "Webhook handling failed" });
      return;
    }

    res.status(200).json({ received: true });
  }
);

app.use("/api", router);

export default app;
