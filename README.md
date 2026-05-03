# Flink Aroha — Dating + Video Calling App

> **Real-Time Connections** — A full-stack platform where men purchase coins and spend them on live HD video calls with women, who earn coins redeemable as real cash.

---

## Table of Contents

1. [Overview](#overview)
2. [Tech Stack](#tech-stack)
3. [Architecture](#architecture)
4. [App Routes](#app-routes)
5. [Features](#features)
   - [Authentication & Age Gate](#authentication--age-gate)
   - [Guest Free Call](#guest-free-call)
   - [Profiles & Discover](#profiles--discover)
   - [Video Calling (Agora RTC)](#video-calling-agora-rtc)
   - [Random Call System](#random-call-system)
   - [Coin Wallet & Payments (Razorpay)](#coin-wallet--payments-razorpay)
   - [Earnings Dashboard & KYC](#earnings-dashboard--kyc)
   - [Daily Streak System](#daily-streak-system)
   - [Calling Cards](#calling-cards)
   - [Gift System](#gift-system)
   - [Referral Program](#referral-program)
   - [Messaging](#messaging)
   - [Online Presence](#online-presence)
   - [Post-Call Ratings](#post-call-ratings)
   - [Block & Report](#block--report)
   - [SEO & Analytics](#seo--analytics)
6. [Admin Dashboard](#admin-dashboard)
7. [Economics](#economics)
8. [User Flows](#user-flows)
9. [Environment Secrets](#environment-secrets)
10. [Service Setup Guides](#service-setup-guides)
    - [Firebase](#firebase-setup)
    - [Supabase](#supabase-setup)
    - [Agora](#agora-setup)
    - [Razorpay](#razorpay-setup)
11. [Key Commands](#key-commands)
12. [Brand & UI](#brand--ui)

---

## Overview

Flink Aroha is a full-stack dating and video calling platform built as a **pnpm monorepo** with:

- **React + Vite** single-page frontend
- **Express 5** REST API
- **PostgreSQL + Drizzle ORM** (Replit built-in database)
- **Firebase Auth + Firestore + RTDB** for authentication, document storage, and presence
- **Supabase Realtime** for call signaling and messaging
- **Agora RTC** for live HD video calls
- **Razorpay** for coin purchases (USD pricing, global payments)
- **Replit Object Storage** for photo uploads

**Current Version: 1.8.0**

---

## Tech Stack

| Layer | Technology |
|---|---|
| Monorepo | pnpm workspaces |
| Runtime | Node.js v24 |
| Frontend | React 18 + Vite 7 |
| Routing | Wouter |
| State / Data | TanStack React Query v5 |
| UI Components | shadcn/ui + Tailwind CSS v4 |
| Fonts | Outfit + Playfair Display (Google Fonts) |
| Backend | Express 5 |
| Database | PostgreSQL + Drizzle ORM |
| Presence DB | Firebase Realtime Database |
| Document DB | Firebase Firestore |
| Auth | Firebase Authentication |
| Messaging | Supabase Realtime |
| Video | Agora RTC SDK |
| Payments | Razorpay |
| File Storage | Replit Object Storage |
| API Validation | Zod (zod/v4) + drizzle-zod |
| API Codegen | Orval (OpenAPI → React Query hooks) |

---

## Architecture

```
artifacts/
  dating-app/           # React + Vite frontend (served at /)
    src/
      pages/            # Route components
      components/       # Shared UI (layout, theme-provider, block-report-menu)
      lib/              # Firebase, auth-context, photo-url, analytics
      hooks/            # use-razorpay, use-presence, use-toast
    public/             # logo-icon.png, logo-brand.png, robots.txt, sitemap.xml

  api-server/           # Express 5 REST API (served at /api)
    src/
      routes/           # coins, calls, users, random-call, guest-call,
                        # earnings, kyc, referrals, admin, signaling
      lib/              # logger, firebase-admin, agora, razorpay,
                        # coin-packages, firestore-payments, signaling

lib/
  api-spec/             # OpenAPI 3.1 spec — the single source of truth
  api-client-react/     # Generated: React Query hooks (via Orval)
  api-zod/              # Generated: Zod validators (via Orval)
  db/                   # Drizzle schema + migrations
  object-storage-web/   # Client-side upload hook (Replit Object Storage)
```

---

## App Routes

| Route | Description | Auth |
|---|---|---|
| `/` | Splash screen — auth check + redirect | No |
| `/landing` | Public marketing landing page | No |
| `/users` | SEO landing page for male users | No |
| `/hosts` | SEO landing page for female hosts | No |
| `/blog` | Blog index | No |
| `/blog/:slug` | Individual blog post | No |
| `/changelog` | Version history & release notes | No |
| `/guest-call` | 1 free 30-second video call — no login required | No |
| `/privacy-policy` | Privacy Policy (data, age restriction, refund policy) | No |
| `/terms` | Terms of Use (prohibited conduct, host earnings) | No |
| `/auth/login` | Sign in / create account | No |
| `/onboarding` | New user profile setup | Yes |
| `/age-gate` | DOB verification (18+ enforcement) | Yes |
| `/discover` | Browse profiles — main feed | Yes |
| `/profile/me` | Your profile + settings | Yes |
| `/profile/edit` | Edit profile info & photo | Yes |
| `/profile/:uid` | View another user's profile | Yes |
| `/wallet` | Coin balance + purchase packages (male only) | Yes |
| `/earnings` | Host earnings + KYC + payout requests (female only) | Yes |
| `/messages` | Real-time chat inbox | Yes |
| `/history` | Call history | Yes |
| `/blocked-users` | Manage blocked accounts | Yes |
| `/notifications` | Notification preferences | Yes |
| `/privacy-safety` | Privacy & safety settings | Yes |
| `/help-support` | Help & support | Yes |
| `/call/:channelName` | Live HD video call screen | Yes |
| `/rate-call` | Post-call rating screen | Yes |
| `/admin` | Admin dashboard | Yes + Admin role |

---

## Features

### Authentication & Age Gate

- **Firebase Authentication** — Google Sign-In and Email/Password
- **18+ Age Verification** — Date of birth stored in Firestore; enforced on every login via `/age-gate`
- Unauthenticated visitors land on `/landing`; the splash screen handles all routing logic
- Female hosts are automatically redirected to `/earnings` after onboarding to complete KYC before accessing the platform

### Guest Free Call

Any visitor can try a **free 30-second HD video call without creating an account**.

- Accessed via "Try Free Call" buttons on `/landing` and `/users`
- Rate-limited to **1 call per IP address per 24 hours**
- Connects to a random KYC-verified, online female host who has opted in to guest calls
- Host receives a standard incoming call notification labelled "Guest Caller"
- Call auto-ends after 30 seconds (or 20 s if no host accepts) — followed by a sign-up CTA
- `localStorage.guestCallUsed` + server IP cooldown prevent repeat free calls
- Hosts can opt out in `/privacy-safety` → "Accept calls from guests"

**API:** `POST /api/guest-call/match` — no auth required

### Profiles & Discover

- **Profile fields:** displayName, gender, age (computed from DOB), bio, photoUrl, location, interests, level
- **Photo upload** via Replit Object Storage
- **Women's call rate:** `35 + (level × 10)` coins/min — level is set by admins
- **Discover feed** — male users browse female profiles; female hosts browse all users
- Online status sourced from Firebase RTDB + Postgres `is_online`; last-seen timestamp shown for offline users
- Daily reward banner shown if an unclaimed streak reward is available
- Random call CTA with a server-enforced 5-minute cooldown + streak penalty system

**APIs:**
- `PUT /api/users/profile` — upsert profile
- `GET /api/users/profile?firebaseUid=…` — fetch profile

### Video Calling (Agora RTC)

- `POST /api/calls/token` — generates two distinct numeric Agora UIDs + tokens (caller + callee)
- `POST /api/calls/end` — calculates duration, deducts coins from caller, credits 40% to host
- **Billing:** `Math.ceil(durationSeconds / 60) × callRate` coins per call
- Caller must join with the exact numeric UID their token was minted for (prevents token spoofing)
- **Call signaling via Supabase Realtime** — broadcast channel `user:{firebaseUid}`
  - `incoming_call` event triggers the ringing modal on female client
  - Host responds with `call_declined` or joins the Agora channel

**In-call features:**
- Live coin balance countdown with "≤ 3 min remaining" low-balance banner
- 10-second auto-disconnect countdown when coins run out
- **Quick top-up bottom sheet** — shows 3 cheapest packages; Razorpay checkout opens directly over the call; coins credited instantly; countdown resets
- Mute / camera toggle controls
- Mic and video on/off indicators

### Random Call System

- `POST /api/random-call/match` — finds an online KYC-verified female host; consumes 1 Random Call Card; applies 5-minute post-call cooldown
- `POST /api/random-call/decline` — records the decline; 3+ declines per hour triggers a 30-minute streak penalty
- `GET /api/random-call/cooldown` — returns current cooldown status for a user
- Only KYC-**verified** female hosts appear as match candidates

### Coin Wallet & Payments (Razorpay)

Male users purchase coins with USD via **Razorpay**. All prices are in USD; Razorpay handles international currency conversion.

#### Coin Packages

| Package | Price | Base Coins | Bonus | Total Coins |
|---|---|---|---|---|
| Starter | $0.99 | 100 | 0% | 100 |
| Basic | $1.99 | 210 | 5% | 220 |
| Popular ⭐ | $4.99 | 550 | 10% | 605 |
| Value | $9.99 | 1,150 | 15% | 1,322 |
| Pro | $19.99 | 2,400 | 20% | 2,880 |

> **First purchase bonus:** +30% extra coins on any package (one-time only).  
> **Streak discount:** Up to 5% off per streak day (applied to USD price, resets after use).

#### Payment Flow

1. **Frontend** calls `POST /api/coins/order` → server calculates `totalCoins` (base + bonusPct + first-purchase 30%) and creates a Razorpay Order
2. Server stores a **pending record** in `pending_coin_orders` table
3. **Razorpay Checkout** opens as a native modal (web) or sheet (mobile) over the current screen
4. On payment success, frontend calls `POST /api/coins/verify` with the three Razorpay response tokens
5. Server verifies the **HMAC signature** (`order_id|payment_id` + key secret), then credits coins
6. **Webhook backup:** `POST /api/coins/webhook` handles `payment.captured` as an idempotent fallback — coins are never double-credited (Firestore `processed_payments/{paymentId}` guards idempotency)

#### Safety & Fraud Handling

| Webhook Event | Action |
|---|---|
| `payment.captured` | Idempotent coin credit (backup) |
| `payment.failed` | Logs to `payment_issues` collection |
| `refund.created` | Logs issue + freezes wallet |
| `payment.dispute.created` | Logs issue + freezes wallet + flags account |

- Frozen wallets display a lock banner; purchase buttons are disabled
- `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET` required

**Frontend:** `useRazorpay()` hook (`src/hooks/use-razorpay.ts`) + `checkout.js` loaded in `index.html`

### Earnings Dashboard & KYC

Female hosts earn coins from calls and gifts, redeemable as real cash ($0.01/coin).

- **KYC form** — full name, country, PayPal email OR bank account + SWIFT/BIC
- KYC statuses: `not_submitted → pending → verified | rejected`
- Admin approves/rejects KYC in the admin dashboard
- `POST /api/earnings/withdrawal` — requires `kycStatus === "verified"`; min 500 coins (~$5); 7-day cooldown between requests; one in-flight request at a time
- Coins are **not deducted** until admin marks the withdrawal as completed
- Payout methods: PayPal or international bank wire (SWIFT)

### Daily Streak System

Log in every day to maintain your streak and earn rewards.

| Day | Female Reward | Male Reward |
|---|---|---|
| 1 | 1 coin | 5% purchase discount |
| 2 | 1 coin | 5% purchase discount |
| 3 | 2 coins | 5% purchase discount |
| 4 | 2 coins | 5% purchase discount |
| 5 | 2 coins | 5% purchase discount |
| 6 | 3 coins | 5% purchase discount |
| 7 | 5 coins + 3 Video Call Cards | 5% discount + 3 Video Call Cards |

### Calling Cards

| Card | Description |
|---|---|
| **Random Call Card** | 1 granted free daily; 1 consumed per random call match. `lastRandomCardDate` column prevents double-granting. |
| **Video Call Card** | Bonus ticket earned on Day 7 streak; consumed before coins for video calls. |

### Gift System

- Virtual gifts sent during chats or calls
- Receiver earns **40%** of the gift's coin value; platform retains 60%
- Gift history tracked in Postgres `gift_transactions`

### Referral Program

- Every user receives a unique referral code at onboarding
- **Inviter:** +50 coins after invitee's first purchase
- **Invitee:** +20 bonus coins on signup with code
- Guards: account must be ≥ 24 hours old and email-verified before referral bonus pays out
- Capped at 50 paid referrals per user
- `GET /api/referrals/info?firebaseUid=…` — returns code + redemption stats

### Messaging

- Real-time chat via **Supabase Realtime** — one channel per conversation pair
- Messages stored in Supabase `messages` table with `sender_name` and `receiver_name` inline (no join on render)
- Content moderation filter on outgoing messages

### Online Presence

- `usePresence` hook sets `onDisconnect().update({ online: false })` before going live — guarantees cleanup on tab close
- `PATCH /api/users/:uid/presence` mirrors status to both Postgres and Firestore
- **Zombie guard** runs every 30 minutes; resets any sessions that have been stuck online > 4 hours
- Firebase RTDB path: `users/{uid}` — security rules restrict write to `auth.uid === $uid`

### Post-Call Ratings

Both parties rate each other after any call lasting ≥ 10 seconds.

| Rater | Options |
|---|---|
| Men | 1–5 stars + optional comment (100 chars) |
| Women | 1–5 stars + flag chips: respectful / uncomfortable / shared contact |

- Ratings stored in Firestore `ratings/{callId}_{raterUid}` and averaged to Postgres
- **Auto-flag:** woman average < 3.5 after 10+ calls → `low_rating: true` (admin review)
- **Auto-suspend:** man flagged "uncomfortable" 3 times → 7-day ban

### Block & Report

- `POST /api/users/:uid/block` / `DELETE /api/users/:uid/block`
- Blocked user IDs stored in Firestore `blocks/{uid}/blocked`
- Blocked users filtered from Discover feed client-side
- Reports stored in Firestore `reports` collection for admin review

### SEO & Analytics

- `/users`, `/hosts`, `/blog`, `/blog/:slug` — fully SEO-optimised public pages
- `useSEO` hook injects `<title>`, `<meta>`, Open Graph, and Twitter Card tags dynamically
- `analytics.ts` — GA4 `gtag` integration with typed `trackEvent(name, params)`
- `robots.txt` and `sitemap.xml` in `public/`
- JSON-LD schemas (`WebSite`, `Organization`) in `index.html`

---

## Admin Dashboard

Access at `/admin`. Two-layer auth check: fast path via `ADMIN_UIDS` env var; fallback via Firestore `users/{uid}.isAdmin === true || role === "admin"`.

| Tab | What it does |
|---|---|
| **Users** | Search by name/email; view profiles; suspend (7-day) or unsuspend |
| **Reports** | View Firestore reports; mark reviewed, dismiss, or take action |
| **Withdrawals** | List pending payouts; **approve KYC**; approve/reject withdrawals with reason |
| **Flagged Accounts** | Review auto-flagged low-rating women; clear flag or suspend |
| **Revenue** | Platform earnings chart — daily coin spend vs host payout breakdown |

### Setting Up Admin Access

1. In Firebase Console → Firestore → `users/{uid}`, set `isAdmin: true` and `role: "admin"`
2. Optionally add the UID to the `ADMIN_UIDS` environment secret: `UID1,UID2`
3. Navigate to `/admin` — unauthorised users are silently redirected to `/discover`

---

## Economics

| Item | Value |
|---|---|
| Coin value (payout) | $0.01 per coin |
| Host earnings share | 40% of call coins |
| Platform share | 60% of call coins |
| Gift split | 40% to recipient, 60% platform |
| Call billing | `ceil(duration_seconds / 60) × callRate` coins |
| Default call rate | 45 coins/min (35 + level × 10) |
| Min withdrawal | 500 coins (~$5) |
| Withdrawal cooldown | 7 days |

---

## User Flows

### Guest Call Flow
1. Visitor clicks "Try Free Call" on `/landing` or `/users`
2. Navigated to `/guest-call` — no login required
3. Camera/mic permission requested
4. `POST /api/guest-call/match` — checks IP rate limit, finds a random KYC-verified online host, generates Agora tokens, signals host via Supabase ("Guest Caller")
5. Guest joins the Agora channel; 30-second countdown begins
6. If host accepts: both video feeds appear; call runs for up to 30 seconds
7. If host doesn't join within 20 s: call auto-ends
8. Screen transitions to sign-up CTA — "Create a free account for unlimited calls"

### Purchase Flow
1. Male user opens `/wallet` and taps a coin package
2. Razorpay Order created on server (with streak discount + first-purchase bonus applied)
3. Razorpay checkout modal opens in-browser
4. After payment, frontend verifies signature with server
5. Coins credited instantly; balance and transaction history refresh

### Host KYC & Withdrawal Flow
1. Female user completes onboarding → auto-redirected to `/earnings`
2. Fills in KYC form (name, country, payout details)
3. `POST /api/kyc/submit` validates and sets `status = "pending"`
4. Admin approves KYC in the Withdrawals tab
5. Host becomes eligible for random call matching and withdrawals
6. Host requests payout via `POST /api/earnings/withdrawal`
7. Admin approves → coins deducted and payout processed

---

## Environment Secrets

All secrets are set in Replit's Secrets panel and injected automatically into all workflow processes.

### Required Secrets

| Secret | Description | Where to find |
|---|---|---|
| `FIREBASE_API_KEY` | Firebase web API key | Firebase Console → Project Settings → Web app |
| `FIREBASE_AUTH_DOMAIN` | Firebase auth domain | Project Settings → authDomain |
| `FIREBASE_PROJECT_ID` | Firebase project ID | Project Settings → projectId |
| `FIREBASE_APP_ID` | Firebase app ID | Project Settings → appId |
| `SUPABASE_URL` | Supabase project URL | Supabase → Project Settings → API |
| `SUPABASE_ANON_KEY` | Supabase anonymous key | Supabase → Project Settings → API |
| `SUPABASE_SERVICE_ROLE_KEY` | Supabase service role key | Supabase → Project Settings → API |
| `AGORA_APP_ID` | Agora application ID | Agora Console → Project → App ID |
| `AGORA_APP_CERTIFICATE` | Agora app certificate | Agora Console → Project → App Certificate |
| `RAZORPAY_KEY_ID` | Razorpay public key ID | Razorpay Dashboard → Settings → API Keys |
| `RAZORPAY_KEY_SECRET` | Razorpay secret key | Razorpay Dashboard → Settings → API Keys |
| `RAZORPAY_WEBHOOK_SECRET` | Webhook signature secret | Set when creating the webhook in Razorpay |
| `SESSION_SECRET` | Express session signing secret | Any long random string |
| `DEFAULT_OBJECT_STORAGE_BUCKET_ID` | Replit Object Storage bucket | Replit Object Storage dashboard |
| `PRIVATE_OBJECT_DIR` | Private storage path prefix | Set to your private directory name |
| `PUBLIC_OBJECT_SEARCH_PATHS` | Public storage path prefix | Set to your public directory name |

### Optional Secrets

| Secret | Description |
|---|---|
| `ADMIN_UIDS` | Comma-separated Firebase UIDs with admin access |

---

## Service Setup Guides

### Firebase Setup

1. Create a project at [console.firebase.google.com](https://console.firebase.google.com)
2. **Authentication** → Sign-in method → Enable Google and Email/Password
3. Add your deployed domain to Authentication → Settings → Authorized Domains
4. **Firestore Database** → Create database in production mode
5. **Realtime Database** → Create database (used for presence)

**Firestore Collections**

| Collection | Purpose |
|---|---|
| `users/{uid}` | Profile cache: displayName, photoUrl, isAdmin, gender, dob, kyc (mirrored from Postgres) |
| `ratings/{callId}_{raterUid}` | Post-call rating records |
| `reports/{id}` | User-submitted reports |
| `processed_payments/{paymentId}` | Payment idempotency guard (Razorpay payment IDs) |
| `payment_issues/{id}` | Failed payments, refunds, and disputes for admin review |
| `withdrawal_requests/{id}` | Mirrored withdrawal request data |
| `blocks/{uid}/blocked` | Blocked user ID list |

**Firestore Security Rules**

```
rules_version = '2';
service cloud.firestore {
  match /databases/{database}/documents {
    match /users/{uid} {
      allow read: if request.auth != null;
      allow write: if request.auth.uid == uid;
    }
    match /ratings/{ratingId} {
      allow read, create: if request.auth != null;
    }
    match /reports/{reportId} {
      allow create: if request.auth != null;
      allow read, update: if false; // admin only via service account
    }
    match /processed_payments/{paymentId} {
      allow read, write: if false; // server-only via service account
    }
  }
}
```

**Firebase Realtime Database Security Rules**

```json
{
  "rules": {
    "users": {
      "$uid": {
        ".read": "auth != null",
        ".write": "auth.uid === $uid"
      }
    }
  }
}
```

---

### Supabase Setup

1. Create a project at [supabase.com](https://supabase.com)
2. Go to SQL Editor and run:

```sql
CREATE TABLE IF NOT EXISTS messages (
  id           BIGSERIAL PRIMARY KEY,
  sender_uid   TEXT NOT NULL,
  receiver_uid TEXT NOT NULL,
  sender_name  TEXT,
  receiver_name TEXT,
  content      TEXT NOT NULL,
  created_at   TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_messages_sender   ON messages(sender_uid);
CREATE INDEX IF NOT EXISTS idx_messages_receiver ON messages(receiver_uid);

ALTER TABLE messages ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Service role can do everything" ON messages
  FOR ALL USING (true) WITH CHECK (true);

ALTER PUBLICATION supabase_realtime ADD TABLE messages;
```

---

### Agora Setup

1. Create an app at [console.agora.io](https://console.agora.io)
2. Enable **Token Authentication** and set your App Certificate
3. Tokens are generated server-side using the `agora-access-token` package

---

### Razorpay Setup

1. Create an account at [razorpay.com](https://razorpay.com)
2. **Dashboard → Settings → API Keys** → Generate Key — copy the Key ID and Key Secret
3. **Dashboard → Settings → Webhooks** → Add a new webhook:
   - **URL:** `https://your-domain/api/coins/webhook`
   - **Events to enable:**
     - `payment.captured`
     - `payment.failed`
     - `refund.created`
     - `payment.dispute.created`
   - **Secret:** paste this value as your `RAZORPAY_WEBHOOK_SECRET` env var

---

## Key Commands

```bash
# Regenerate API client hooks + Zod validators from OpenAPI spec
pnpm --filter @workspace/api-spec run codegen

# Push Drizzle schema changes to the development database
pnpm --filter @workspace/db run push

# Full typecheck across all workspace packages
pnpm run typecheck

# Run the API server in development
pnpm --filter @workspace/api-server run dev

# Run the frontend in development
pnpm --filter @workspace/dating-app run dev
```

---

## Brand & UI

| Property | Value |
|---|---|
| App name | Flink Aroha |
| Tagline | Real-Time Connections |
| Theme | Always dark |
| Background | Deep purple near-black (`#0A0015` → `#1F0038`) |
| Primary gradient | Orange → Pink → Magenta (`#FF8A00` → `#FF3D6D` → `#D100FF`) |
| Primary font | Outfit (Google Fonts) |
| Serif font | Playfair Display (headings and card titles) |
| Logo files | `public/logo-icon.png` (app icon), `logo-brand.png` (wordmark), `logo-brand-nobg.png` (transparent) |
| CSS utilities | `.btn-brand`, `.gradient-text`, `.glass-card`, `.card-hover`, `.online-dot` |
