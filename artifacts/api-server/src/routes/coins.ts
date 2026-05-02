import { Router, type IRouter } from "express";
import { eq, and, desc, sql } from "drizzle-orm";
import crypto from "crypto";
import Razorpay from "razorpay";
import {
  db,
  usersTable,
  coinTransactionsTable,
  referralRedemptionsTable,
} from "@workspace/db";
import {
  GetCoinWalletQueryParams,
  CreateCoinOrderBody,
  VerifyCoinPaymentBody,
} from "@workspace/api-zod";
import {
  markReferralBonusPaid,
  logReferralTransactionToFirestore,
} from "../lib/firestore-referrals";
import {
  isPaymentProcessed,
  markPaymentProcessed,
  getProcessedPaymentUid,
  logPaymentIssue,
} from "../lib/firestore-payments";

const router: IRouter = Router();

const COIN_PACKAGES = [
  { id: "pack_50",   name: "Starter Pack",  coins: 50,   priceInr: 49,  bonusCoins: 0,   popular: false },
  { id: "pack_150",  name: "Value Pack",    coins: 150,  priceInr: 129, bonusCoins: 10,  popular: false },
  { id: "pack_350",  name: "Popular Pack",  coins: 350,  priceInr: 299, bonusCoins: 30,  popular: true  },
  { id: "pack_700",  name: "Premium Pack",  coins: 700,  priceInr: 549, bonusCoins: 100, popular: false },
  { id: "pack_1500", name: "Ultimate Pack", coins: 1500, priceInr: 999, bonusCoins: 250, popular: false },
];

const MAX_PAID_REFERRALS   = 50;
const MIN_ACCOUNT_AGE_MS   = 24 * 60 * 60 * 1000;
const FIRST_PURCHASE_BONUS = 0.3; // 30% extra coins on the very first purchase

const getRazorpay = () => {
  const keyId     = process.env.RAZORPAY_KEY_ID;
  const keySecret = process.env.RAZORPAY_KEY_SECRET;
  if (!keyId || !keySecret) throw new Error("Razorpay keys not configured");
  return new Razorpay({ key_id: keyId, key_secret: keySecret });
};

// ── Shared: credit coins for a confirmed payment (idempotent) ─────────────────
async function creditCoinsForPayment(
  log:         { info: (...a: any[]) => void; warn: (...a: any[]) => void; error: (...a: any[]) => void },
  firebaseUid: string,
  paymentId:   string,
  orderId:     string,
  packageId:   string
): Promise<{ alreadyProcessed: boolean; totalCoins: number }> {
  // 1. Idempotency guard
  const alreadyProcessed = await isPaymentProcessed(paymentId);
  if (alreadyProcessed) {
    log.info({ paymentId }, "Payment already processed — skipping credit");
    return { alreadyProcessed: true, totalCoins: 0 };
  }

  const pkg = COIN_PACKAGES.find((p) => p.id === packageId);
  if (!pkg) throw new Error(`Package not found: ${packageId}`);

  const [user] = await db
    .select()
    .from(usersTable)
    .where(eq(usersTable.firebaseUid, firebaseUid));
  if (!user) throw new Error(`User not found: ${firebaseUid}`);
  if (user.gender === "female")
    throw new Error(`Female account ${firebaseUid} cannot purchase coins`);

  const baseCoins = pkg.coins + pkg.bonusCoins;

  // 2. Credit base coins
  await db
    .update(usersTable)
    .set({ coinBalance: sql`${usersTable.coinBalance} + ${baseCoins}` })
    .where(eq(usersTable.firebaseUid, firebaseUid));

  await db.insert(coinTransactionsTable).values({
    firebaseUid,
    type:              "purchase",
    amount:            baseCoins,
    description:       `Purchased ${pkg.name} (${baseCoins} coins)`,
    razorpayOrderId:   orderId,
    razorpayPaymentId: paymentId,
  });

  // 3. Mark as processed in Firestore (idempotency record)
  await markPaymentProcessed(paymentId, { firebaseUid, coins: baseCoins, orderId });

  // 4. First-purchase bonus + housekeeping flags
  const allPurchases = await db
    .select()
    .from(coinTransactionsTable)
    .where(
      and(
        eq(coinTransactionsTable.firebaseUid, firebaseUid),
        eq(coinTransactionsTable.type, "purchase")
      )
    );

  const isFirstPurchase = allPurchases.length === 1;

  let totalCoins = baseCoins;

  if (isFirstPurchase) {
    // Grant a 30% bonus to celebrate the first top-up.
    const bonusCoins = Math.round(baseCoins * FIRST_PURCHASE_BONUS);
    totalCoins += bonusCoins;

    await db
      .update(usersTable)
      .set({
        coinBalance:       sql`${usersTable.coinBalance} + ${bonusCoins}`,
        hasEverPurchased:  true,
        streakDiscountPct: 0, // consume any active streak discount
      })
      .where(eq(usersTable.firebaseUid, firebaseUid));

    await db.insert(coinTransactionsTable).values({
      firebaseUid,
      type:        "credit",
      amount:      bonusCoins,
      description: `First purchase bonus (+30% — ${bonusCoins} extra coins)`,
    });

    log.info({ firebaseUid, bonusCoins }, "First purchase bonus applied");
  } else {
    // Not the first purchase: just reset the streak discount (it's been consumed).
    await db
      .update(usersTable)
      .set({ hasEverPurchased: true, streakDiscountPct: 0 })
      .where(eq(usersTable.firebaseUid, firebaseUid));
  }

  // 5. Referral bonus — only on the very first successful purchase
  try {
    if (isFirstPurchase && user.referredBy) {
      const now          = new Date();
      const accountAgeMs = now.getTime() - user.createdAt.getTime();

      if (accountAgeMs < MIN_ACCOUNT_AGE_MS) {
        log.info({ firebaseUid, accountAgeMs }, "Referral bonus skipped: account younger than 24 h");
      } else if (!user.emailVerified) {
        log.info({ firebaseUid }, "Referral bonus skipped: email not verified");
      } else {
        const [redemption] = await db
          .select()
          .from(referralRedemptionsTable)
          .where(
            and(
              eq(referralRedemptionsTable.referrerUid, user.referredBy),
              eq(referralRedemptionsTable.newUserUid,  firebaseUid),
              eq(referralRedemptionsTable.rewardPaid,  false)
            )
          )
          .limit(1);

        if (redemption) {
          const paidCount = await db
            .select()
            .from(referralRedemptionsTable)
            .where(
              and(
                eq(referralRedemptionsTable.referrerUid, user.referredBy),
                eq(referralRedemptionsTable.rewardPaid,  true)
              )
            );

          if (paidCount.length < MAX_PAID_REFERRALS) {
            const nowIso = now.toISOString();

            await db
              .update(usersTable)
              .set({ coinBalance: sql`${usersTable.coinBalance} + 20` })
              .where(eq(usersTable.firebaseUid, firebaseUid));

            await db.insert(coinTransactionsTable).values({
              firebaseUid,
              type:        "credit",
              amount:      20,
              description: "Referral bonus — first purchase reward",
            });

            await db
              .update(usersTable)
              .set({ coinBalance: sql`${usersTable.coinBalance} + 50` })
              .where(eq(usersTable.firebaseUid, user.referredBy));

            await db.insert(coinTransactionsTable).values({
              firebaseUid: user.referredBy,
              type:        "credit",
              amount:      50,
              description: `Referral bonus — ${user.displayName} made their first purchase`,
            });

            await db
              .update(referralRedemptionsTable)
              .set({ rewardPaid: true, paidAt: now })
              .where(eq(referralRedemptionsTable.id, redemption.id));

            markReferralBonusPaid(user.referredBy, firebaseUid, nowIso).catch(() => {});
            logReferralTransactionToFirestore({
              uid:         firebaseUid,
              amount:      20,
              description: "Referral bonus — first purchase reward",
              timestamp:   nowIso,
            }).catch(() => {});
            logReferralTransactionToFirestore({
              uid:         user.referredBy,
              amount:      50,
              description: `Referral bonus — ${user.displayName} made their first purchase`,
              timestamp:   nowIso,
            }).catch(() => {});

            log.info(
              { inviteeUid: firebaseUid, inviterUid: user.referredBy },
              "Referral bonuses paid"
            );
          }
        }
      }
    }
  } catch (err) {
    log.error({ err, firebaseUid }, "Referral bonus processing error");
  }

  return { alreadyProcessed: false, totalCoins };
}

// ── GET /coins/packages ───────────────────────────────────────────────────────

router.get("/coins/packages", async (_req, res): Promise<void> => {
  res.json(COIN_PACKAGES);
});

// ── GET /coins/wallet ─────────────────────────────────────────────────────────

router.get("/coins/wallet", async (req, res): Promise<void> => {
  const parsed = GetCoinWalletQueryParams.safeParse(req.query);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }

  const [user] = await db
    .select()
    .from(usersTable)
    .where(eq(usersTable.firebaseUid, parsed.data.firebaseUid));

  if (!user) {
    res.status(404).json({ error: "User not found" });
    return;
  }

  const transactions = await db
    .select()
    .from(coinTransactionsTable)
    .where(eq(coinTransactionsTable.firebaseUid, parsed.data.firebaseUid))
    .orderBy(desc(coinTransactionsTable.createdAt))
    .limit(50);

  res.json({
    firebaseUid:  parsed.data.firebaseUid,
    balance:      user.coinBalance,
    walletFrozen: user.walletFrozen,
    transactions: transactions.map((t) => ({
      ...t,
      id:        String(t.id),
      createdAt: t.createdAt.toISOString(),
    })),
  });
});

// ── POST /coins/order ─────────────────────────────────────────────────────────

router.post("/coins/order", async (req, res): Promise<void> => {
  const parsed = CreateCoinOrderBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }

  const [buyer] = await db
    .select()
    .from(usersTable)
    .where(eq(usersTable.firebaseUid, parsed.data.firebaseUid));

  if (!buyer) {
    res.status(404).json({ error: "User not found" });
    return;
  }
  if (buyer.gender === "female") {
    res.status(403).json({ error: "Coin purchases are not available for this account type" });
    return;
  }
  if (buyer.walletFrozen) {
    res.status(403).json({
      error: "Your wallet has been frozen due to chargeback activity. Please contact support.",
      code:  "WALLET_FROZEN",
    });
    return;
  }

  const pkg = COIN_PACKAGES.find((p) => p.id === parsed.data.packageId);
  if (!pkg) {
    res.status(404).json({ error: "Package not found" });
    return;
  }

  // Apply streak discount if the buyer has an active one
  const discountPct        = buyer.streakDiscountPct ?? 0;
  const originalPriceInr   = pkg.priceInr;
  const discountedPriceInr = discountPct > 0
    ? Math.ceil(originalPriceInr * (1 - discountPct / 100))
    : originalPriceInr;

  const razorpay = getRazorpay();
  const order    = await razorpay.orders.create({
    amount:   discountedPriceInr * 100,
    currency: "INR",
    receipt:  `receipt_${Date.now()}`,
    notes: {
      firebaseUid:       parsed.data.firebaseUid,
      packageId:         pkg.id,
      streakDiscountPct: String(discountPct),
    },
  });

  res.json({
    orderId:         order.id,
    amount:          discountedPriceInr,
    originalAmount:  originalPriceInr,
    discountApplied: discountPct,
    currency:        "INR",
    keyId:           process.env.RAZORPAY_KEY_ID || "",
    packageId:       pkg.id,
    coins:           pkg.coins + pkg.bonusCoins,
  });
});

// ── GET /coins/checkout-page ──────────────────────────────────────────────────
// Serves a self-contained HTML payment page for the Capacitor native app flow.
// When running in a Capacitor WebView, the app opens this URL via
// `Capacitor.Plugins.Browser.open()` (Chrome Custom Tab / Safari View Controller)
// so the payment runs outside the WebView — avoiding Google Play billing rules.

router.get("/coins/checkout-page", (_req, res): void => {
  const html = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Flink Aroha — Complete Payment</title>
  <style>
    *{box-sizing:border-box;margin:0;padding:0}
    body{font-family:system-ui,sans-serif;display:flex;align-items:center;justify-content:center;min-height:100vh;background:#0a0a0a;color:#fff}
    .wrap{text-align:center;padding:2rem;max-width:360px}
    .logo{font-size:1.5rem;font-weight:700;margin-bottom:2rem;color:#f97316}
    .spinner{width:44px;height:44px;border:3px solid rgba(249,115,22,.25);border-top-color:#f97316;border-radius:50%;animation:spin 1s linear infinite;margin:0 auto 1.25rem}
    @keyframes spin{to{transform:rotate(360deg)}}
    .icon{font-size:3rem;margin-bottom:.75rem}
    h2{font-size:1.25rem;margin-bottom:.5rem}
    p{color:#888;font-size:.875rem;line-height:1.5}
    .btn{display:inline-block;margin-top:1.25rem;background:#f97316;color:#fff;border:none;padding:.75rem 2.5rem;border-radius:9999px;font-size:1rem;cursor:pointer;font-weight:600}
    .btn:hover{opacity:.9}
    #err{display:none} #ok{display:none}
  </style>
</head>
<body>
<div class="wrap">
  <div class="logo">Flink Arora</div>

  <div id="loading">
    <div class="spinner"></div>
    <p>Opening secure payment…</p>
  </div>

  <div id="ok">
    <div class="icon">✅</div>
    <h2>Payment Successful!</h2>
    <p>Your coins will appear in the app shortly.</p>
    <button class="btn" onclick="window.close()">Close</button>
  </div>

  <div id="err">
    <div class="icon">❌</div>
    <h2>Payment Failed</h2>
    <p id="errmsg">Please try again in the app.</p>
    <button class="btn" onclick="window.close()">Close</button>
  </div>
</div>

<script src="https://checkout.razorpay.com/v1/checkout.js"></script>
<script>
  function show(id) {
    ['loading','ok','err'].forEach(function(s){ document.getElementById(s).style.display = s===id?'block':'none'; });
  }

  var p = new URLSearchParams(location.search);
  var orderId = p.get('orderId'), keyId = p.get('keyId'),
      amount = Number(p.get('amount')), currency = p.get('currency')||'INR',
      firebaseUid = p.get('firebaseUid'), packageId = p.get('packageId');

  if (!orderId||!keyId||!amount||!firebaseUid||!packageId) {
    show('err');
    document.getElementById('errmsg').textContent='Invalid payment link. Please go back to the app.';
  } else {
    var rzp = new Razorpay({
      key: keyId,
      amount: amount * 100,
      currency: currency,
      name: 'Flink Arora',
      description: 'Coin Purchase',
      order_id: orderId,
      handler: function(r) {
        fetch('/api/coins/verify',{
          method:'POST',
          headers:{'Content-Type':'application/json'},
          body: JSON.stringify({
            firebaseUid: firebaseUid,
            packageId: packageId,
            razorpayOrderId: r.razorpay_order_id,
            razorpayPaymentId: r.razorpay_payment_id,
            razorpaySignature: r.razorpay_signature
          })
        }).finally(function(){ show('ok'); setTimeout(function(){ window.close(); },3000); });
      },
      modal:{ ondismiss: function(){ window.close(); } },
      theme:{ color:'#f97316' }
    });
    rzp.on('payment.failed',function(e){
      show('err');
      document.getElementById('errmsg').textContent=e.error.description||'Payment failed. Please try again.';
    });
    rzp.open();
  }
</script>
</body>
</html>`;

  res.setHeader("Content-Type", "text/html; charset=utf-8");
  res.send(html);
});

// ── POST /coins/verify ────────────────────────────────────────────────────────
// Verifies the client-side Razorpay signature and credits coins immediately.
// The webhook (payment.captured) also calls creditCoinsForPayment — the
// Firestore idempotency guard ensures coins are only ever credited once even
// if both paths fire.

router.post("/coins/verify", async (req, res): Promise<void> => {
  const parsed = VerifyCoinPaymentBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }

  const { firebaseUid, packageId, razorpayOrderId, razorpayPaymentId, razorpaySignature } = parsed.data;

  // 1. Verify the payment signature
  const keySecret         = process.env.RAZORPAY_KEY_SECRET || "";
  const expectedSignature = crypto
    .createHmac("sha256", keySecret)
    .update(`${razorpayOrderId}|${razorpayPaymentId}`)
    .digest("hex");

  if (expectedSignature !== razorpaySignature) {
    req.log.warn({ razorpayOrderId, razorpayPaymentId }, "Coin verify: invalid signature");
    res.status(400).json({ error: "Invalid payment signature" });
    return;
  }

  req.log.info({ razorpayOrderId, razorpayPaymentId, firebaseUid }, "Coin verify: signature valid — crediting coins");

  // 2. Credit coins (idempotent — safe to call from webhook too)
  try {
    const { alreadyProcessed, totalCoins } = await creditCoinsForPayment(
      req.log,
      firebaseUid,
      razorpayPaymentId,
      razorpayOrderId,
      packageId
    );

    res.json({ ok: true, status: "credited", alreadyProcessed, totalCoins });
  } catch (err: any) {
    req.log.error({ err, firebaseUid, razorpayPaymentId }, "Coin verify: failed to credit coins");
    res.status(500).json({ error: "Failed to credit coins. Please contact support.", paymentId: razorpayPaymentId });
  }
});

// ── POST /coins/webhook ───────────────────────────────────────────────────────

router.post("/coins/webhook", async (req, res): Promise<void> => {
  const webhookSecret = process.env.RAZORPAY_WEBHOOK_SECRET;
  if (!webhookSecret) {
    req.log.warn("RAZORPAY_WEBHOOK_SECRET not configured — rejecting webhook");
    res.status(500).json({ error: "Webhook secret not configured" });
    return;
  }

  const sig     = req.headers["x-razorpay-signature"] as string | undefined;
  const rawBody = req.rawBody;

  if (!sig) {
    res.status(400).json({ error: "Missing X-Razorpay-Signature header" });
    return;
  }
  if (!rawBody || rawBody.length === 0) {
    res.status(400).json({ error: "Empty request body" });
    return;
  }

  const expectedSig = crypto
    .createHmac("sha256", webhookSecret)
    .update(rawBody)
    .digest("hex");

  const sigBuf      = Buffer.from(sig);
  const expectedBuf = Buffer.from(expectedSig);
  const sigValid =
    sigBuf.length === expectedBuf.length &&
    crypto.timingSafeEqual(sigBuf, expectedBuf);

  if (!sigValid) {
    req.log.warn({ sig }, "Webhook signature mismatch — request rejected");
    res.status(400).json({ error: "Invalid webhook signature" });
    return;
  }

  const event = req.body as { event: string; payload: Record<string, any> };
  req.log.info({ event: event.event }, "Razorpay webhook received");

  try {
    switch (event.event) {

      case "payment.captured": {
        const payment     = (event.payload?.payment?.entity ?? {}) as Record<string, any>;
        const paymentId   = String(payment.id          ?? "");
        const orderId     = String(payment.order_id    ?? "");
        const firebaseUid = String(payment.notes?.firebaseUid ?? "");
        const packageId   = String(payment.notes?.packageId   ?? "");

        if (!paymentId || !firebaseUid || !packageId) {
          req.log.warn({ payment }, "payment.captured missing required fields in notes");
          break;
        }

        const { alreadyProcessed, totalCoins } = await creditCoinsForPayment(
          req.log,
          firebaseUid,
          paymentId,
          orderId,
          packageId
        );

        if (!alreadyProcessed) {
          req.log.info({ paymentId, firebaseUid, totalCoins }, "Coins credited via webhook");
        }
        break;
      }

      case "payment.failed": {
        const payment     = (event.payload?.payment?.entity ?? {}) as Record<string, any>;
        const paymentId   = String(payment.id                        ?? "");
        const firebaseUid = String(payment.notes?.firebaseUid        ?? "");
        const amount      = Number(payment.amount ?? 0) / 100;
        const reason      = String(
          payment.error_description ?? payment.error_reason ?? "Payment failed"
        );

        await logPaymentIssue({ eventType: "payment.failed", paymentId, firebaseUid: firebaseUid || undefined, amount, reason });
        req.log.info({ paymentId, firebaseUid }, "Logged payment.failed for admin review");
        break;
      }

      case "refund.created": {
        const refund      = (event.payload?.refund?.entity ?? {}) as Record<string, any>;
        const paymentId   = String(refund.payment_id ?? "");
        const amount      = Number(refund.amount ?? 0) / 100;
        const firebaseUid = await getProcessedPaymentUid(paymentId);

        await logPaymentIssue({
          eventType:   "refund.created",
          paymentId,
          firebaseUid: firebaseUid ?? undefined,
          amount,
          reason:      `Refund of ₹${amount} — pending admin review, coins not auto-deducted`,
        });
        req.log.info({ paymentId, firebaseUid }, "Logged refund.created for admin review");
        break;
      }

      case "payment.dispute.created": {
        const dispute   = (event.payload?.dispute?.entity ?? {}) as Record<string, any>;
        const paymentId = String(dispute.payment_id ?? "");
        const amount    = Number(dispute.amount ?? 0) / 100;
        const reason    = String(
          dispute.reason_description ?? dispute.reason_code ?? "Chargeback dispute raised"
        );

        const firebaseUid = await getProcessedPaymentUid(paymentId);

        await logPaymentIssue({ eventType: "payment.dispute.created", paymentId, firebaseUid: firebaseUid ?? undefined, amount, reason });

        if (firebaseUid) {
          await db
            .update(usersTable)
            .set({ chargebackCount: sql`${usersTable.chargebackCount} + 1` })
            .where(eq(usersTable.firebaseUid, firebaseUid));

          const [updated] = await db
            .select({ chargebackCount: usersTable.chargebackCount, walletFrozen: usersTable.walletFrozen })
            .from(usersTable)
            .where(eq(usersTable.firebaseUid, firebaseUid));

          const count = updated?.chargebackCount ?? 0;

          if (count >= 2 && !updated?.walletFrozen) {
            await db
              .update(usersTable)
              .set({ walletFrozen: true })
              .where(eq(usersTable.firebaseUid, firebaseUid));

            req.log.warn({ firebaseUid, chargebackCount: count }, "Wallet frozen: chargeback threshold (≥2)");
          } else {
            req.log.info({ paymentId, firebaseUid, chargebackCount: count }, "Chargeback recorded");
          }
        }
        break;
      }

      default:
        req.log.info({ event: event.event }, "Unhandled Razorpay webhook event — ignored");
    }
  } catch (err) {
    req.log.error({ err, event: event.event }, "Webhook processing error");
  }

  res.json({ ok: true });
});

export default router;
