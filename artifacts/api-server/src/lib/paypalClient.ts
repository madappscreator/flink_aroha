/**
 * PayPal REST API v2 client helpers.
 *
 * Environment variables required:
 *   PAYPAL_CLIENT_ID      — PayPal REST app client ID
 *   PAYPAL_CLIENT_SECRET  — PayPal REST app client secret
 *   PAYPAL_WEBHOOK_ID     — Webhook ID for signature verification (optional but recommended)
 *   PAYPAL_MODE           — "sandbox" | "live" (defaults to "live")
 */

const PAYPAL_BASE =
  process.env.PAYPAL_MODE === "sandbox"
    ? "https://api-m.sandbox.paypal.com"
    : "https://api-m.paypal.com";

export function isPayPalConfigured(): boolean {
  return !!(process.env.PAYPAL_CLIENT_ID && process.env.PAYPAL_CLIENT_SECRET);
}

async function getAccessToken(): Promise<string> {
  const clientId = process.env.PAYPAL_CLIENT_ID;
  const secret   = process.env.PAYPAL_CLIENT_SECRET;

  if (!clientId || !secret) {
    throw new Error(
      "PayPal credentials not configured. Set PAYPAL_CLIENT_ID and PAYPAL_CLIENT_SECRET."
    );
  }

  const basic = Buffer.from(`${clientId}:${secret}`).toString("base64");

  const resp = await fetch(`${PAYPAL_BASE}/v1/oauth2/token`, {
    method: "POST",
    headers: {
      Authorization:  `Basic ${basic}`,
      "Content-Type": "application/x-www-form-urlencoded",
    },
    body:   "grant_type=client_credentials",
    signal: AbortSignal.timeout(10_000),
  });

  if (!resp.ok) {
    const text = await resp.text().catch(() => "");
    throw new Error(`PayPal OAuth failed: ${resp.status} ${text}`);
  }

  const data = (await resp.json()) as { access_token: string };
  return data.access_token;
}

// ── Create Order ──────────────────────────────────────────────────────────────

export async function createPayPalOrder(opts: {
  amountUsd:   string;   // e.g. "3.99"
  description: string;
  customId:    string;   // "firebaseUid:packageId" — stored in capture for webhook
  returnUrl:   string;
  cancelUrl:   string;
}): Promise<{ orderId: string; approvalUrl: string }> {
  const token = await getAccessToken();

  const resp = await fetch(`${PAYPAL_BASE}/v2/checkout/orders`, {
    method:  "POST",
    headers: {
      Authorization:  `Bearer ${token}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      intent: "CAPTURE",
      purchase_units: [
        {
          amount:      { currency_code: "USD", value: opts.amountUsd },
          description: opts.description,
          custom_id:   opts.customId,
        },
      ],
      application_context: {
        return_url:          opts.returnUrl,
        cancel_url:          opts.cancelUrl,
        brand_name:          "Flink Aroha",
        user_action:         "PAY_NOW",
        shipping_preference: "NO_SHIPPING",
        landing_page:        "LOGIN",
      },
    }),
    signal: AbortSignal.timeout(15_000),
  });

  if (!resp.ok) {
    const text = await resp.text().catch(() => "");
    throw new Error(`PayPal create order failed: ${resp.status} ${text}`);
  }

  const data = (await resp.json()) as {
    id:    string;
    links: { rel: string; href: string }[];
  };

  const approvalUrl =
    data.links.find((l) => l.rel === "payer-action")?.href ??
    data.links.find((l) => l.rel === "approve")?.href;

  if (!approvalUrl) {
    throw new Error("PayPal: no approval URL in create-order response");
  }

  return { orderId: data.id, approvalUrl };
}

// ── Capture Order ─────────────────────────────────────────────────────────────

export async function capturePayPalOrder(orderId: string): Promise<{
  captureId: string;
  status:    string;
  customId:  string;
}> {
  const token = await getAccessToken();

  const resp = await fetch(
    `${PAYPAL_BASE}/v2/checkout/orders/${encodeURIComponent(orderId)}/capture`,
    {
      method:  "POST",
      headers: {
        Authorization:  `Bearer ${token}`,
        "Content-Type": "application/json",
      },
      signal: AbortSignal.timeout(20_000),
    }
  );

  if (!resp.ok) {
    const text = await resp.text().catch(() => "");
    throw new Error(`PayPal capture failed: ${resp.status} ${text}`);
  }

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const data = (await resp.json()) as any;
  const capture = data.purchase_units?.[0]?.payments?.captures?.[0];

  if (!capture) {
    throw new Error("PayPal capture: no capture object in response");
  }

  return {
    captureId: capture.id as string,
    status:    capture.status as string,
    customId:  (data.purchase_units?.[0]?.custom_id as string) ?? "",
  };
}

// ── Webhook Verification ──────────────────────────────────────────────────────

export async function verifyPayPalWebhook(
  headers: {
    authAlgo:         string;
    certUrl:          string;
    transmissionId:   string;
    transmissionSig:  string;
    transmissionTime: string;
  },
  webhookId:    string,
  webhookEvent: unknown
): Promise<boolean> {
  if (!webhookId || !isPayPalConfigured()) return false;

  try {
    const token = await getAccessToken();

    const resp = await fetch(
      `${PAYPAL_BASE}/v1/notifications/verify-webhook-signature`,
      {
        method:  "POST",
        headers: {
          Authorization:  `Bearer ${token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          auth_algo:         headers.authAlgo,
          cert_url:          headers.certUrl,
          transmission_id:   headers.transmissionId,
          transmission_sig:  headers.transmissionSig,
          transmission_time: headers.transmissionTime,
          webhook_id:        webhookId,
          webhook_event:     webhookEvent,
        }),
        signal: AbortSignal.timeout(10_000),
      }
    );

    if (!resp.ok) return false;
    const data = (await resp.json()) as { verification_status: string };
    return data.verification_status === "SUCCESS";
  } catch {
    return false;
  }
}
