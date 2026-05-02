# Flink Arora — Dating + Video Calling App

## Overview

A full-stack dating and video calling app where men purchase coins and spend them on video calls with women, who earn coins and can withdraw as cash.

## Features

- **Firebase Authentication**: Google Sign-In, Email/Password
- **Profile Setup**: Gender, age, bio, photo, interests. Women's call rate is derived from level.
- **Discover**: Browse women's profiles (men), see online users, daily reward banner, random call CTA
- **Video Calling**: Agora RTC powered video calls, level-based billing (45 + 10×level coins/min)
- **Coin Wallet**: Men purchase coins via Razorpay; calling cards display (random + video)
- **Earnings Dashboard**: Women earn 40% of coins; conversion ₹0.78/coin; payout threshold 50,000 coins
- **Daily Login Streak (gender-split)**: 7-day reward cycle. *Females*: Day 1–6 = 1–3 coins; Day 7 = 5 coins + 3 video cards. *Males*: every streak day unlocks a 5% coin-purchase discount (no coins credited — coins are a paid item for men); Day 7 additionally grants 3 video call cards.
- **Calling Cards**: Random call cards (1 free/day) and video call cards (bonus tickets)
- **Gift System**: Send virtual gifts in chats/calls; receiver earns 40% of coins
- **Referral Program**: Unique code per user; 50 coins to inviter / 20 coins to invitee on first activity
- **Random Call**: 30-second video call match with a random online woman
- **Messaging**: Real-time chat via Supabase subscriptions
- **Call History**: Both genders view past calls
- **Hardened Payment Flow**: Razorpay webhook (`POST /api/coins/webhook`) is the sole coin creditor. Webhook signature verified via `RAZORPAY_WEBHOOK_SECRET` + `X-Razorpay-Signature` (timing-safe HMAC). Idempotency guard via Firestore `processed_payments/{paymentId}`. `/coins/verify` validates client-side signature only (no coin credit). `payment.failed` and `refund.created` events logged to Firestore `payment_issues` for manual admin review (no auto-deduction). `payment.dispute.created` increments `chargeback_count`; wallet auto-frozen (`wallet_frozen=true`) after 2 chargebacks. Frozen wallets cannot create new orders; wallet page shows lock banner + disabled buttons. Frontend polls balance via staggered retries (3 s / 8 s / 18 s / 30 s) after checkout to catch the async webhook credit. **First purchase bonus**: when `creditCoinsForPayment` detects the first-ever transaction, it credits an extra 30% of (coins + bonusCoins), inserts a bonus credit transaction, and sets `hasEverPurchased=true`. **Streak discount**: `POST /coins/order` reads `buyer.streakDiscountPct` (set after male streak claim), applies `Math.ceil(price * (1 − pct/100))`, returns `originalAmount + discountApplied`; the discount is consumed (reset to 0) by the webhook on payment success. **Capacitor Browser checkout**: when `window.Capacitor` is detected, `use-razorpay.ts` opens `/api/coins/checkout-page?...` in an external browser tab via `Capacitor.Plugins.Browser.open()` instead of the popup modal — avoids Google Play WebView billing rules.
- **Online Presence (RTDB)**: Firebase Realtime Database tracks live connection state. On login, `usePresence` registers `onDisconnect().update({online:false})` before setting `online:true` — guaranteeing cleanup even on tab crash / phone kill. `PATCH /api/users/:uid/presence` mirrors status to Postgres (`is_online`, `last_seen`) and Firestore (`users/{uid}`) via REST, replacing the need for a Cloud Function. Explicit sign-out calls `goOfflineNow()` to mark offline before the TCP connection drops. Zombie guard runs every 30 min and resets sessions stuck online >4 h. UI shows green dot + "Online Now", or "Active Xm/h/d ago" from `lastSeen`. RTDB security rules must allow `users/$uid` write only when `auth.uid === $uid`.
- **Post-Call Ratings**: After every call (≥10 s), both parties are sent to a rating screen. Men give 1–5 stars + optional comment (100 chars). Women give 1–5 stars + flag chips (respectful / uncomfortable / shared contact). Ratings stored in Firestore `ratings/{callId}_{raterUid}`; running average mirrored to Postgres `avg_rating` / `rating_count`. Women's average shown on Discover cards. Auto-flag: woman avg < 3.5 after 10+ calls → `low_rating: true` in Firestore. Auto-suspend: man flagged "uncomfortable" 3× → suspended 7 days.
- **Admin Dashboard** (`/admin`): 5 tabs — Users (search/suspend/unsuspend), Reports (Firestore reports, review/dismiss/action), Withdrawals (approve/reject with reason), Flagged Accounts (clear/suspend), Revenue (platform earnings chart). Protected by `ADMIN_UIDS` env var.
- **Call Signaling**: Supabase Realtime broadcast on `user:{firebaseUid}` channel — `incoming_call` event ringing modal (accept/decline) + `call_declined` event back to caller. Server generates two distinct numeric Agora UIDs (caller + callee) and matching tokens; client must `join()` with the same numeric uid the token was built for, otherwise Agora silently rejects.

## Stack

- **Monorepo tool**: pnpm workspaces
- **Node.js version**: 24
- **Package manager**: pnpm
- **Frontend**: React + Vite (artifacts/dating-app) — dark premium theme
- **API framework**: Express 5 (artifacts/api-server)
- **Database**: PostgreSQL + Drizzle ORM (Replit's built-in DB)
- **Messages DB**: Supabase (real-time messaging)
- **Auth**: Firebase Authentication
- **Video**: Agora RTC SDK
- **Payments**: Razorpay (coin purchases)
- **Validation**: Zod (zod/v4), drizzle-zod
- **API codegen**: Orval (from OpenAPI spec)

## Required Environment Secrets

- `FIREBASE_API_KEY` — Firebase project API key
- `FIREBASE_AUTH_DOMAIN` — Firebase auth domain
- `FIREBASE_PROJECT_ID` — Firebase project ID
- `FIREBASE_APP_ID` — Firebase app ID
- `SUPABASE_URL` — Supabase project URL
- `SUPABASE_ANON_KEY` — Supabase anonymous key
- `SUPABASE_SERVICE_ROLE_KEY` — Supabase service role key
- `RAZORPAY_KEY_ID` — Razorpay key ID
- `RAZORPAY_KEY_SECRET` — Razorpay secret
- `AGORA_APP_ID` — Agora application ID
- `AGORA_APP_CERTIFICATE` — Agora app certificate

## Supabase Setup Required

Run this SQL in Supabase Dashboard > SQL Editor:

```sql
CREATE TABLE IF NOT EXISTS messages (
  id BIGSERIAL PRIMARY KEY,
  sender_uid TEXT NOT NULL,
  receiver_uid TEXT NOT NULL,
  sender_name TEXT,
  content TEXT NOT NULL,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_messages_sender ON messages(sender_uid);
CREATE INDEX IF NOT EXISTS idx_messages_receiver ON messages(receiver_uid);

-- Enable Row Level Security
ALTER TABLE messages ENABLE ROW LEVEL SECURITY;

-- Allow all operations (use service role key on backend)
CREATE POLICY "Service role can do everything" ON messages
  FOR ALL USING (true) WITH CHECK (true);

-- Enable real-time
ALTER PUBLICATION supabase_realtime ADD TABLE messages;
```

## Firebase Setup Required

In Firebase Console:
1. Enable Authentication → Google Sign-In provider
2. Add your app domain to Authorized Domains

## Key Commands

- `pnpm --filter @workspace/api-spec run codegen` — regenerate API hooks and Zod schemas
- `pnpm --filter @workspace/db run push` — push DB schema changes (dev only)

## Economics

- Men purchase coins via Razorpay (purchase blocked server-side for `gender === "female"`).
- Per-minute coin deduction during video calls (rate set by women).
- Hosts (women) receive a host earnings share; platform retains the rest.
- Coin → INR conversion: 1 coin = ₹0.78.

## Withdrawal Rules

- Female / host accounts only.
- KYC + bank verification (PAN, account number, IFSC, optional UPI) required before withdrawal. Schema: `user_kyc` table; routes: `POST /api/kyc/submit`, `GET /api/kyc/status`. Statuses: `pending | verified | rejected`. Rejected submissions can be resubmitted; pending/verified cannot be edited.
- Per-request minimum: first withdrawal ≥ 1500 coins; subsequent withdrawals ≥ ceil(₹500 / 0.78) = 642 coins.
- One in-flight withdrawal at a time (409 if a `pending`/`processing` request already exists).
- Coins are NOT deducted on request — only when an admin transitions the request to `completed`. Until then the wallet balance is untouched.

## Messages

- Supabase `messages` table persists `sender_name` and `receiver_name` so realtime listeners can render names without joining Postgres.
- API falls back to inserting without `receiver_name` if the column hasn't been added to legacy tables (logs a startup warning with the SQL hint).

## Architecture

- `/api/*` — Express API server
- `/` — React Vite frontend (Flink Arora UI)
