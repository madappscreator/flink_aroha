# Flink Aroha — Dating + Video Calling App

## Overview

A full-stack dating and video calling platform where men purchase coins and spend them on live HD video calls with women, who earn coins redeemable as real cash (INR). Built on a pnpm monorepo with React + Vite frontend, Express 5 API, PostgreSQL + Drizzle ORM, Firebase Auth + Firestore, Supabase Realtime, and Agora RTC.

---

## App Routes

| Route | Description | Auth Required |
|---|---|---|
| `/` | Splash screen — auth check + redirect | No |
| `/landing` | Public marketing landing page | No |
| `/users` | SEO landing page for male users | No |
| `/hosts` | SEO landing page for female hosts | No |
| `/blog` | Blog index | No |
| `/blog/:slug` | Individual blog post | No |
| `/changelog` | Version history and release notes | No |
| `/guest-call` | 1 free 30-second video call — no login required | No |
| `/privacy-policy` | Privacy policy (data, age restriction, refund policy) | No |
| `/terms` | Terms of use (prohibited conduct, host earnings terms) | No |
| `/auth/login` | Sign in / create account | No |
| `/onboarding` | New user profile setup | Yes |
| `/age-gate` | Date of birth verification (18+) | Yes |
| `/discover` | Browse profiles — main feed | Yes |
| `/profile/me` | Your own profile and settings | Yes |
| `/profile/edit` | Edit profile info and photo | Yes |
| `/profile/:uid` | View another user's profile | Yes |
| `/wallet` | Coin balance + purchase packages (male users) | Yes |
| `/earnings` | Host earnings + KYC banner + payout requests (female users) | Yes |
| `/kyc` | Multi-step KYC verification wizard (female users) | Yes |
| `/messages` | Real-time chat inbox | Yes |
| `/history` | Call history | Yes |
| `/blocked-users` | Manage blocked accounts | Yes |
| `/notifications` | Notification preferences | Yes |
| `/privacy-safety` | Privacy and safety settings | Yes |
| `/help-support` | Help and support page | Yes |
| `/call/:channelName` | Live video call screen | Yes |
| `/rate-call` | Post-call rating screen | Yes |
| `/admin` | Admin dashboard | Yes + admin role |

---

## Features

### Authentication
- **Firebase Authentication** — Google Sign-In and Email/Password
- **Age Verification** — date of birth stored in Firestore `users/{uid}.dob`; enforced on every login via `/age-gate` (must be 18+)
- Unauthenticated visitors land on `/landing`; splash screen handles routing
- Female hosts are redirected to `/earnings` after onboarding to complete KYC before they can appear in calls

### Guest Free Call (No Login)
- Any visitor can try **1 free 30-second video call** without creating an account
- Accessed via "Try Free Call" buttons on `/landing` and `/users`
- Rate-limited to **1 call per IP address per 24 hours** (in-memory; resets on server restart)
- Connects to a random KYC-verified online female host via Agora RTC with `acceptGuestCalls = true`
- Host receives a standard incoming call notification labelled "Guest Caller"
- After 30 seconds, or if no host accepts within 20 seconds, the call ends and a sign-up CTA is shown
- `localStorage.guestCallUsed` prevents replay in the same browser session
- API: `POST /api/guest-call/match` — no auth required; returns Agora token + channel name for a 30-second call
- Hosts can opt out via `/privacy-safety` → "Accept calls from guests" toggle (stored in `users.accept_guest_calls`)

### Profiles
- Fields: `displayName`, `gender`, `bio`, `photoUrl`, `location`, `interests`, `level`, `age` (computed from DOB)
- Photo upload via Replit Object Storage (`@workspace/object-storage-web`)
- Female host call rate: `35 + (level × 10)` coins per minute; `level` is set by admin only
- `POST /api/users/profile` — upsert profile; `GET /api/users/profile?firebaseUid=` — fetch profile

### Discover Feed
- Male users browse female profiles; female hosts see all users
- Online status from Firebase RTDB + Postgres `is_online` column; last-seen displayed when offline
- Daily reward banner shown if an unclaimed streak reward is available
- Random call CTA with server-enforced 5-minute post-call cooldown
- KYC status banners for female users (not submitted / pending / rejected)
- Blocked users filtered from the feed client-side using Firestore `blocks/{uid}/blocked`

### Video Calling (Agora RTC)
- `POST /api/calls/token` — generates two distinct numeric Agora UIDs and tokens (one for caller, one for callee), creates a Postgres call record, creates a Firestore call session, and signals the callee via Supabase Realtime
- Billing ticker runs every 60 seconds during the call, deducting `ratePerMinute` coins from the caller's balance via Firestore
- `POST /api/calls/end` — reconciles ticker tally against server-authoritative duration (Postgres `startedAt` → now); applies correcting debit or refund if delta > 5 coins; credits host 40% of final coins charged; never trusts client-reported duration
- Caller must have at least 1 minute's worth of coins before a call can begin
- In-call top-up: bottom sheet shows the 3 cheapest coin packages; Razorpay modal opens over the call screen
- `GET /api/calls/history` — returns last 50 call records for a user

### Random Call System
- `POST /api/random-call/match` — finds an online KYC-verified female; consumes 1 Random Call Card; 5-minute post-call cooldown enforced in `random_call_cooldowns` table
- `POST /api/random-call/decline` — records a decline; 3+ declines within 1 hour triggers a 30-minute streak cooldown penalty
- `GET /api/random-call/cooldown` — returns current cooldown status and expiry time
- Only KYC-verified female hosts with `is_online = true` appear as match candidates
- Random calls are free (30-second limit, no coin charge); channel name starts with `random-`

### Call Signaling (Supabase Realtime)
- Broadcast channel: `user:{firebaseUid}`
- Events: `incoming_call` → triggers ringing modal on the female client → host accepts (joins Agora) or `call_declined`
- Server creates both caller and callee Agora tokens; passed via URL params to the call screen

### Coin Wallet (Male Users) — Razorpay / INR

#### Coin Packages
| ID | Price | Base Coins | Bonus | Total Coins | Label |
|---|---|---|---|---|---|
| `pkg_49` | ₹49 (4900 paise) | 50 | 0% | 50 | Starter |
| `pkg_99` | ₹99 (9900 paise) | 110 | +10% | 110 | Basic |
| `pkg_299` | ₹299 (29900 paise) | 360 | +20% | 360 | Popular (Most Popular badge) |
| `pkg_499` | ₹499 (49900 paise) | 650 | +30% | 650 | Value |
| `pkg_999` | ₹999 (99900 paise) | 1400 | +40% | 1400 | Pro |

#### Payment Flow
- `GET /api/coins/packages` — returns all packages with `inr`, `coins`, `bonusPct`, `label`, `badge`
- `POST /api/coins/order` — creates a Razorpay Order in INR (amount in paise); applies `streakDiscountPct` and calculates `totalCoins` including bonus percentage and 30% first-purchase bonus; stores in `pending_coin_orders`; returns `{orderId, amount, currency, keyId, totalCoins}`
- `POST /api/coins/verify` — verifies Razorpay HMAC signature (`order_id|payment_id` + key secret); credits coins; handles referral bonus for first purchase; resets streak discount
- `POST /api/coins/webhook` — raw-body Razorpay webhook (registered before `express.json`); verifies with `RAZORPAY_WEBHOOK_SECRET`; handles `payment.captured` (backup credit), `payment.failed`, `refund.created` (freeze wallet), `payment.dispute.created` (freeze + flag)

#### Wallet Rules
- `COIN_TO_INR = ₹0.40` per coin (host payout rate); purchase rate ~₹1/coin (₹99 → 110 coins)
- Razorpay amounts use pre-calculated `paise` field from `COIN_PACKAGES`; `currency: "INR"`
- **First purchase**: +30% bonus coins; sets `hasEverPurchased = true`
- **Streak discount**: `streakDiscountPct` (5%) applied to purchase price; reset to 0 after successful purchase
- **Idempotency**: Firestore `processed_payments/{paymentId}` prevents double-credit; `pending_coin_orders` table tracks order status
- **Wallet freeze**: triggered by refunds or disputes; purchase buttons disabled; lock banner shown
- Frontend hook: `src/hooks/use-razorpay.ts`; Razorpay `checkout.js` loaded in `index.html`
- Webhook URL for Razorpay Dashboard: `https://flinkaroha.com/api/coins/webhook`
- Webhook events to enable: `payment.captured`, `payment.failed`, `refund.created`, `payment.dispute.created`

### Earnings Dashboard (Female Users) — INR Payouts
- Coin balance displayed with INR equivalent (1 coin = ₹0.40 payout rate)
- KYC form and status shown inline (see KYC section below)
- `POST /api/earnings/withdrawal` — requires `kycVerified = true`; minimum first withdrawal 500 coins (₹200); subsequent minimum 200 coins (₹80); 7-day cooldown between requests
- One in-flight withdrawal request at a time; 409 if a pending or processing request already exists
- Coins are **not** deducted until admin marks the withdrawal as `completed`
- `GET /api/earnings/summary` — returns `availableCoins`, `coinToInrRate`, `kycStatus`, `pendingWithdrawal`, `withdrawalHistory`, `minimumCoinsRequired`, `withdrawalCooldownUntil`

### Daily Streak System

| Day | Female Reward | Male Reward |
|---|---|---|
| 1 | 1 coin | 5% purchase discount |
| 2 | 2 coins | 5% purchase discount |
| 3 | 3 coins | 5% purchase discount |
| 4 | 3 coins | 5% purchase discount |
| 5 | 3 coins | 5% purchase discount |
| 6 | 3 coins | 5% purchase discount |
| 7 | 5 coins + 3 video call cards | 5% discount + 3 video call cards |

- Streak resets to Day 1 if a day is missed
- Male discount is applied to the next coin purchase and reset after use
- `GET /api/rewards/daily/status` — returns `canClaim`, `currentStreak`, `nextStreakDay`, `nextRewardCoins`, `isDiscountReward`
- `POST /api/rewards/daily/claim` — claims the reward; idempotent within the same UTC day

### Calling Cards
- **Random Call Cards**: 1 awarded free per day (`lastRandomCardDate` prevents double-granting); 1 card consumed per random call match
- **Video Call Cards**: Bonus tickets earned on Day 7 streak (3 cards); consumed before coins for video calls

### Gift System

| Gift | Cost | Host Receives (40%) |
|---|---|---|
| 👍 Like | 5 coins | 2 coins |
| ❤️ Heart | 10 coins | 4 coins |
| 🌹 Rose | 25 coins | 10 coins |
| ⭐ Star | 50 coins | 20 coins |
| 💎 Diamond | 100 coins | 40 coins |
| 👑 Crown | 250 coins | 100 coins |
| 🚀 Rocket | 500 coins | 200 coins |

- `GET /api/gifts/catalog` — returns full gift catalog
- `POST /api/gifts/send` — deducts coins from sender; credits 40% to receiver; logs to `gift_sends` table
- `GET /api/gifts/history?firebaseUid=` — returns last 100 sent/received gift records
- Platform retains 60% of each gift's coin value

### Referral Program
- Each user gets a unique referral code generated at onboarding (format: `{4-char name prefix}{4 digits}`)
- **Inviter**: +50 coins after invitee completes first activity (`hasCompletedFirstAction = true`); capped at 50 paid referrals
- **Invitee**: +20 bonus coins credited on their first coin purchase when a referral code was used at signup
- `GET /api/referrals/info?firebaseUid=` — returns code, total referrals, paid referrals count

### Messaging (Supabase Realtime)
- Messages stored in Supabase `messages` table with `sender_uid`, `receiver_uid`, `sender_name`, `receiver_name`, `content`
- Real-time updates via Supabase Realtime channel subscription per conversation pair
- No join needed on render — sender/receiver names stored inline

### Online Presence (Firebase RTDB)
- `usePresence` hook sets `onDisconnect().update({online: false})` before writing `online: true`
- `PATCH /api/users/:uid/presence` — mirrors presence to Postgres `is_online` + Firestore
- Zombie guard runs every 30 minutes; resets sessions stuck online for more than 4 hours
- RTDB path: `users/{uid}` — security rules must allow write only when `auth.uid === $uid`

### Post-Call Ratings
- Both parties see a rating screen after calls lasting 10 seconds or more
- **Male callers**: 1–5 stars + optional comment (100 chars max)
- **Female hosts**: 1–5 stars + flag chips (respectful / uncomfortable / shared contact info)
- Ratings stored in Firestore `ratings/{callId}_{raterUid}` and averaged into Postgres `users.avgRating`
- Auto-flag: female average rating below 3.5 after 10+ calls → sets `low_rating = true`
- Auto-suspend: male flagged "uncomfortable" 3 times → 7-day ban

### Block & Report
- `POST /api/users/:uid/block` / `DELETE /api/users/:uid/block` — toggle block
- Blocked user IDs read from Firestore `blocks/{uid}/blocked`; filtered from Discover feed client-side
- Reports stored in Firestore `reports` collection; reviewed in the admin dashboard

### SEO & Analytics
- `/users`, `/hosts`, `/blog`, `/blog/:slug` — fully SEO-optimised public pages
- `useSEO` hook injects `<title>`, `<meta>`, Open Graph, and Twitter Card tags dynamically
- `analytics.ts` — GA4 `gtag` integration with typed `trackEvent(name, params)`
- `robots.txt` and `sitemap.xml` in `public/` for crawlers
- JSON-LD schemas (`WebSite`, `Organization`) in `index.html`

---

## Admin Dashboard (`/admin`)

**Access control**: Two-layer check — fast path via `ADMIN_UIDS` env var (comma-separated UIDs); fallback via Firestore `users/{uid}.isAdmin === true` or `role === "admin"`.

### Tabs

| Tab | Functionality |
|---|---|
| **Users** | Search by name or email; view profiles; suspend (7-day ban); unsuspend |
| **KYC** | Review Supabase KYC submissions — view PAN, DOB, address, bank details, document photos; approve or reject with reason |
| **Reports** | View Firestore reports; mark reviewed; dismiss or take action |
| **Withdrawals** | List pending withdrawal requests; approve or reject payouts; shows bank details |
| **Flagged Accounts** | Review auto-flagged low-rating female hosts; clear flag or suspend |
| **Revenue** | Platform earnings chart — daily coin spend vs host payout breakdown |

### Setting Up Admin Access
1. In Firebase Console → Firestore → `users/{uid}` document, set `isAdmin: true` and `role: "admin"`
2. Optionally add the UID to the `ADMIN_UIDS` environment secret (comma-separated)
3. Navigate to `/admin` — unauthorised users are redirected to `/discover`

---

## KYC & Host Onboarding Flow

KYC (Know Your Customer) is required for all female hosts before they can receive payouts. It is a **manual admin review** process. The v3 system stores all data natively in Postgres — no Supabase or paid verification API required.

### V3 System (Current — Postgres-native)

**Drizzle table:** `kyc_submissions` (`lib/db/src/schema/kyc_submissions.ts`)

- PAN number and bank account number encrypted at rest with **AES-256-GCM** using `KYC_ENCRYPTION_KEY` env var (64-char hex)
- Masked values (`panMasked`, `bankAccountMasked`) stored alongside for admin display
- IFSC validated via free Razorpay IFSC API (`https://ifsc.razorpay.com/:code`) with 1-hour in-memory server cache
- On approval/rejection admin writes to `kyc_submissions` and syncs to `user_kyc` (withdrawal gate mirror)

**Status values:**
- `pending` — awaiting admin action
- `bank_verification` — ₹1 penny drop payout in-flight via Razorpay
- `verified` — penny drop succeeded (set by `payout.processed` webhook)
- `bank_failed` — penny drop failed (set by `payout.failed` webhook); admin can retry
- `rejected` — admin rejected; host can resubmit
- `resubmitted` — host resubmitted after rejection (treated same as `pending`)

#### Host KYC Wizard (`/kyc`) — 3 Steps

1. **Personal** — Legal name (as on PAN), Date of Birth (18+ check), PAN number (validated `ABCDE1234F`)
2. **Bank** — Account number + confirmation, IFSC with live server-side lookup showing bank name/branch/city, account type (savings/current)
3. **Review** — Confirm masked details before submit

#### Admin KYC Tab — Penny Drop Verification

- Lists `kyc_submissions` rows joined with `users` for display name + email
- Filter tabs: All / Pending / Bank Verification / Bank Failed / Verified / Rejected
- Expandable rows showing masked PAN, masked account, IFSC, bank name/branch, account type, DOB
- **Approve & Verify ₹1** button (shown for `pending`, `resubmitted`, `bank_failed`) — opens a confirmation modal showing the exact bank account/IFSC/bank name before sending
  1. Sets status to `bank_verification`, marks `reviewedAt`
  2. Creates Razorpay Contact + Fund Account via Payouts API
  3. Triggers a ₹1 IMPS payout (`purpose: "verification"`)
  4. Stores `pennyDropRef` (payout ID) + `fundAccountId` on the submission
  5. Stores `razorpayFundAccountId` on `users` for future withdrawal reuse
  6. On error → reverts status back to `pending` so admin can retry
- **Reject** — requires a non-empty reason (≤300 chars); syncs to `user_kyc` as rejected
- Penny drop status shown inline: spinner for in-progress, green checkmark for verified, orange alert with `pennyDropError` for failed

#### Penny Drop Webhook — `payout.processed` / `payout.failed`

These events arrive at the existing `POST /api/coins/webhook` endpoint (same Razorpay webhook secret).

- `payout.processed` → looks up `kyc_submissions` by `penny_drop_ref = payoutId` → sets status to `verified`, records `verifiedAt`, syncs to `user_kyc`
- `payout.failed` → same lookup → sets status to `bank_failed`, stores failure reason in `pennyDropError`, syncs `user_kyc` status to `rejected`

**Required Razorpay Dashboard webhook events:** add `payout.processed` and `payout.failed` to the existing webhook (`payment.captured`, `payment.failed`, `refund.created`, `payment.dispute.created`).

### V2 System (Legacy — Supabase-backed, kept for compat)

Requires Supabase setup: run `kyc-setup.sql` in Supabase SQL Editor + create `kyc-documents` private bucket.
The old 4-step wizard (Personal, Address, Documents, Bank) with Setu auto-verification. Routes remain live at `/api/kyc/v2/*` and `/api/admin/kyc/*`.

### Postgres Tables

| Table | Purpose |
|---|---|
| `kyc_submissions` | V3 native: encrypted PAN + bank, IFSC, status, audit fields |
| `user_kyc` | Withdrawal gate mirror: synced from both v2 and v3 on approval/rejection |

### KYC Status Effects

| Status | Can withdraw? | Earnings banner |
|---|---|---|
| `not_started` | No | Gradient "Start KYC" button linking to `/kyc` |
| `pending` | No | Yellow "Under review" notice |
| `verified` | Yes | Green shield |
| `rejected` | No | Red alert with reason + "Resubmit" button |

### API Endpoints

**V3 (Postgres-native — current frontend):**
- `GET /api/kyc/v3/status?firebaseUid=` — check submission status from `kyc_submissions`
- `POST /api/kyc/v3/submit` — validate + AES-256 encrypt PAN + bank → store in `kyc_submissions`, mirror to `user_kyc`
- `GET /api/kyc/ifsc/:code` — server-side IFSC lookup (Razorpay API, 1-hour in-memory cache)

**V3 Admin:**
- `GET /api/admin/kyc-submissions?adminUid=` — list all from `kyc_submissions` + joined display name/email; includes `pennyDropRef`, `pennyDropError`, `fundAccountId`, `verifiedAt`
- `PUT /api/admin/kyc-submissions/:id/approve` — initiates ₹1 penny drop; status → `bank_verification`; final status set by webhook
- `PUT /api/admin/kyc-submissions/:id/reject` — reject with required reason (≤300 chars) + sync `user_kyc`

**V2 (Supabase-backed, legacy):**
- `GET /api/kyc/v2/status`, `POST /api/kyc/v2/profile`, `POST /api/kyc/v2/bank`, `POST /api/kyc/v2/document/*`, `POST /api/kyc/v2/submit`

**V2 Admin (legacy):**
- `GET /api/admin/kyc`, `GET /api/admin/kyc/:uid/documents`, `PUT /api/admin/kyc/:uid/approve`, `PUT /api/admin/kyc/:uid/reject`

**Legacy:**
- `GET /api/kyc/status?firebaseUid=` — tries Supabase first, falls back to Postgres
- `POST /api/kyc/submit` — writes directly to `user_kyc`

---

## Economics

| Item | Rate |
|---|---|
| Host payout rate | ₹0.40 per coin (`COIN_TO_INR = 0.40`) |
| Purchase rate | ~₹1 per coin (base; ₹99 for 110 coins) |
| Call billing | `ceil(durationSeconds / 60) × callRate` coins/minute |
| Host call earnings | 40% of coins charged to caller |
| Platform call cut | 60% of coins charged (`PLATFORM_SHARE = 0.60`) |
| Gift split | 40% to recipient, 60% platform |
| First withdrawal minimum | 500 coins (= ₹200 at ₹0.40/coin) |
| Subsequent withdrawal minimum | 200 coins (= ₹80 at ₹0.40/coin) |
| Withdrawal cooldown | 7 days between requests |
| TDS | Section 194J, 10% TDS on hosts earning ₹50,000+/year |

---

## Firebase Configuration

### Console Setup
1. Create a Firebase project at https://console.firebase.google.com
2. **Authentication** → Sign-in method → Enable Google and Email/Password
3. Add your domain to Authentication → Settings → Authorized Domains
4. **Firestore Database** → Create in production mode
5. **Realtime Database** → Create database; note the URL

### Firestore Collections

| Collection | Purpose |
|---|---|
| `users/{uid}` | Profile cache: displayName, photoUrl, isAdmin, gender, dob, kyc (mirrored) |
| `blocks/{uid}/blocked` | Blocked user ID list per user |
| `ratings/{callId}_{raterUid}` | Post-call rating records |
| `reports` | User-submitted reports |
| `processed_payments/{paymentId}` | Payment idempotency guard (Razorpay payment IDs) |
| `payment_issues/{paymentId}` | Failed payments, refunds, and disputes |
| `withdrawal_requests/{id}` | Mirrored withdrawal request data |
| `call_sessions/{callId}` | Live call session: status, startTime, coinsDeductedSoFar |

### Firestore Security Rules (Recommended)
```
rules_version = '2';
service cloud.firestore {
  match /databases/{database}/documents {
    match /users/{uid} {
      allow read: if request.auth != null;
      allow write: if request.auth.uid == uid;
    }
    match /ratings/{ratingId} {
      allow read: if request.auth != null;
      allow create: if request.auth != null;
    }
    match /reports/{reportId} {
      allow create: if request.auth != null;
      allow read, update: if false;
    }
    match /processed_payments/{paymentId} {
      allow read, write: if false;
    }
    match /conversations/{convId} {
      allow read: if request.auth != null &&
                     request.auth.uid in resource.data.participants;
      allow write: if request.auth != null;
      match /messages/{msgId} {
        allow read: if request.auth != null;
        allow create: if request.auth != null &&
                         request.auth.uid == request.resource.data.senderUid;
      }
    }
  }
}
```

### Firebase Realtime Database Security Rules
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

### Environment Secrets (Firebase)
| Secret | Where to Find |
|---|---|
| `FIREBASE_API_KEY` | Firebase Console → Project Settings → Web app → apiKey |
| `FIREBASE_AUTH_DOMAIN` | Project Settings → authDomain |
| `FIREBASE_PROJECT_ID` | Project Settings → projectId |
| `FIREBASE_APP_ID` | Project Settings → appId |

---

## Supabase Configuration

### Setup
1. Create a project at https://supabase.com
2. Run the SQL below in the SQL Editor
3. Project Settings → API → copy URL, anon key, service role key

### KYC Tables SQL

Run `kyc-setup.sql` then `kyc-verification-setup.sql` (both in project root) in Supabase SQL Editor. Also create a private bucket named `kyc-documents` in Supabase Storage.

### Automated PAN + Bank Verification

Provider: **Setu** (`https://setu.co/data`)

| Env Var | Purpose |
|---|---|
| `SETU_CLIENT_ID` | Setu dashboard client ID |
| `SETU_CLIENT_SECRET` | Setu dashboard client secret |
| `SETU_PRODUCT_INSTANCE_ID` | Optional — required for some Setu product setups |
| `SETU_ENVIRONMENT` | `"sandbox"` (default) or `"production"` |
| `KYC_ENCRYPTION_KEY` | 64-char hex key for AES-256-GCM bank account encryption |

Generate `KYC_ENCRYPTION_KEY`: `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"`

Verification flow (background, fires immediately after submit):
1. PAN number → Setu `/api/verify/pan` → returns registered name
2. Bank account + IFSC → Setu `/api/verify/ban` (penny drop) → returns account holder name
3. Jaro-Winkler + token-set fuzzy match: submitted name vs API name, 0–100 score
4. If PAN match ≥ 80% AND bank match ≥ 80% → auto-approve (status = `verified`, withdrawal unlocked immediately)
5. If either check fails threshold or API is unavailable → stays `under_review` for manual admin check

When `SETU_CLIENT_ID`/`SETU_CLIENT_SECRET` are not set, both checks are **SKIPPED** and all submissions go to manual review.

Security:
- PAN stored masked (`ABCDE****F`) after verification
- Bank account number encrypted (AES-256-GCM) + masked (`********1234`) in Supabase
- Full account number never returned to frontend; raw PAN accessible to admin only before masking

### Messages Table SQL
```sql
CREATE TABLE IF NOT EXISTS messages (
  id BIGSERIAL PRIMARY KEY,
  sender_uid TEXT NOT NULL,
  receiver_uid TEXT NOT NULL,
  sender_name TEXT,
  receiver_name TEXT,
  content TEXT NOT NULL,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_messages_sender   ON messages(sender_uid);
CREATE INDEX IF NOT EXISTS idx_messages_receiver ON messages(receiver_uid);

ALTER TABLE messages ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Service role can do everything" ON messages
  FOR ALL USING (true) WITH CHECK (true);

ALTER PUBLICATION supabase_realtime ADD TABLE messages;
```

### Environment Secrets (Supabase)
| Secret | Where to Find |
|---|---|
| `SUPABASE_URL` | Project Settings → API → Project URL |
| `SUPABASE_ANON_KEY` | Project Settings → API → anon public key |
| `SUPABASE_SERVICE_ROLE_KEY` | Project Settings → API → service_role secret key |

---

## Agora Configuration

1. Create an app at https://console.agora.io
2. Enable **Token Authentication** (set App Certificate)
3. Tokens are generated server-side using the `agora-token` npm package

### Environment Secrets (Agora)
| Secret | Where to Find |
|---|---|
| `AGORA_APP_ID` | Agora Console → Project → App ID |
| `AGORA_APP_CERTIFICATE` | Agora Console → Project → App Certificate |

---

## Razorpay Configuration

1. Create an account at https://razorpay.com
2. Dashboard → Settings → API Keys → Generate Key
3. **Razorpay X (Payouts)** — Enable the Payouts product to get a current account number for penny drop:
   - Razorpay Dashboard → Payouts → Settings → note your `Account Number`
   - Set as `RAZORPAY_ACCOUNT_NUMBER` secret
4. Dashboard → Settings → Webhooks → Add webhook:
   - URL: `https://flinkaroha.com/api/coins/webhook`
   - Events: `payment.captured`, `payment.failed`, `refund.created`, `payment.dispute.created`, **`payout.processed`**, **`payout.failed`**
   - Copy the webhook secret and set as `RAZORPAY_WEBHOOK_SECRET`

### Environment Secrets (Razorpay)
| Secret | Where to Find |
|---|---|
| `RAZORPAY_KEY_ID` | Razorpay Dashboard → Settings → API Keys |
| `RAZORPAY_KEY_SECRET` | Razorpay Dashboard → Settings → API Keys |
| `RAZORPAY_WEBHOOK_SECRET` | Razorpay Dashboard → Settings → Webhooks → Secret |
| `RAZORPAY_ACCOUNT_NUMBER` | Razorpay Dashboard → Payouts → Settings → Account Number (required for penny drop) |

---

## Email Notifications (Withdrawal Alerts)

When a verified host submits a withdrawal request, an email is automatically sent to the admin with full bank and host details so the payment can be processed manually via RTGS / NEFT / IMPS.

### Email includes:
- Amount highlighted (coins + INR equivalent)
- Request ID + timestamp (IST)
- Host display name, legal name (from KYC), email address, Firebase UID
- Full bank details: masked account number, IFSC, bank name, branch, city, account type
- Step-by-step instructions: transfer amount, narration to use, and link to mark as Completed in Admin panel

### Setup (Gmail recommended)

1. Enable 2FA on your Gmail account
2. Go to https://myaccount.google.com/apppasswords → create an App Password for "Mail"
3. Set the following secrets:

| Secret | Value |
|---|---|
| `ADMIN_EMAIL` | Your admin email address (where alerts are delivered) |
| `SMTP_USER` | Your Gmail address (e.g. `flinkaroha@gmail.com`) |
| `SMTP_PASS` | The 16-character Gmail App Password (not your normal password) |

Optional (only needed if using a custom SMTP provider instead of Gmail):

| Secret | Default | Description |
|---|---|---|
| `SMTP_HOST` | `smtp.gmail.com` | SMTP server hostname |
| `SMTP_PORT` | `587` | SMTP port (587 = STARTTLS, 465 = SSL) |

If `ADMIN_EMAIL`, `SMTP_USER`, or `SMTP_PASS` are not set, the notification is silently skipped — withdrawals still work normally, just no email is sent.

---

## All Required Environment Secrets

| Secret | Required | Description |
|---|---|---|
| `FIREBASE_API_KEY` | Yes | Firebase web API key |
| `FIREBASE_AUTH_DOMAIN` | Yes | Firebase auth domain |
| `FIREBASE_PROJECT_ID` | Yes | Firebase project ID |
| `FIREBASE_APP_ID` | Yes | Firebase app ID |
| `SUPABASE_URL` | Yes | Supabase project URL |
| `SUPABASE_ANON_KEY` | Yes | Supabase anonymous key |
| `SUPABASE_SERVICE_ROLE_KEY` | Yes | Supabase service role key |
| `RAZORPAY_KEY_ID` | Yes | Razorpay key ID |
| `RAZORPAY_KEY_SECRET` | Yes | Razorpay secret key |
| `RAZORPAY_WEBHOOK_SECRET` | Yes | Razorpay webhook signature secret |
| `RAZORPAY_ACCOUNT_NUMBER` | Yes (penny drop) | Razorpay X current account number — from Payouts dashboard |
| `ADMIN_EMAIL` | Yes (email alerts) | Admin email address for withdrawal notifications |
| `SMTP_USER` | Yes (email alerts) | Gmail / SMTP sender address |
| `SMTP_PASS` | Yes (email alerts) | Gmail App Password or SMTP password |
| `AGORA_APP_ID` | Yes | Agora application ID |
| `AGORA_APP_CERTIFICATE` | Yes | Agora app certificate |
| `SESSION_SECRET` | Yes | Express session secret (random string) |
| `DEFAULT_OBJECT_STORAGE_BUCKET_ID` | Yes | Replit Object Storage bucket ID |
| `PRIVATE_OBJECT_DIR` | Yes | Private storage path prefix |
| `PUBLIC_OBJECT_SEARCH_PATHS` | Yes | Public storage search path |
| `ADMIN_UIDS` | Optional | Comma-separated Firebase UIDs with admin access |

---

## Tech Stack

| Layer | Technology |
|---|---|
| Monorepo | pnpm workspaces |
| Node.js | v24 |
| Frontend | React 18 + Vite 7 (`artifacts/dating-app`) |
| Routing | Wouter |
| State / Data | TanStack React Query v5 |
| UI Components | shadcn/ui + Tailwind CSS v4 |
| Fonts | Outfit — loaded via Google Fonts |
| Backend | Express 5 (`artifacts/api-server`) |
| Database | PostgreSQL + Drizzle ORM (Replit built-in) |
| Realtime DB | Firebase Realtime Database (online presence) |
| Document DB | Firebase Firestore (ratings, reports, payments, KYC mirror, call sessions) |
| Auth | Firebase Authentication |
| Messaging | Supabase Realtime |
| Video | Agora RTC SDK |
| Payments | Razorpay (INR) |
| File Storage | Replit Object Storage |
| Validation | Zod (v4) + drizzle-zod |
| API Codegen | Orval (OpenAPI → React Query hooks + Zod schemas) |

---

## Key Commands

```bash
# Regenerate API client hooks + Zod schemas from OpenAPI spec
pnpm --filter @workspace/api-spec run codegen

# Push DB schema changes to dev database
pnpm --filter @workspace/db run push

# Type-check all packages
pnpm run typecheck

# Run API server in dev
pnpm --filter @workspace/api-server run dev

# Run frontend in dev
pnpm --filter @workspace/dating-app run dev
```

---

## Architecture

```
artifacts/
  dating-app/              # React + Vite frontend
    src/
      pages/               # Route components: landing, users, hosts, blog, guest-call,
      │                    #   discover, wallet, earnings, call, history, messages, admin…
      components/          # Shared UI: layout, theme-provider, block-report-menu…
      lib/                 # Firebase, Firestore, auth-context, photo-url, analytics
      hooks/               # use-razorpay, use-presence, use-toast
    public/                # logo-icon.png, logo-brand.png, robots.txt, sitemap.xml

  api-server/              # Express 5 API
    src/
      routes/              # coins, calls, users, random-call, guest-call,
      │                    #   earnings, kyc, referral, rewards, gifts, ratings,
      │                    #   messages, storage, admin, health
      lib/                 # db, firebase-admin, agora, razorpay, supabase,
                           #   signaling, firestore-calls, firestore-referrals,
                           #   firestore-blocks, coin-packages

lib/
  api-spec/                # OpenAPI 3.1 spec — codegen source
  api-client-react/        # Generated: React Query hooks
  api-zod/                 # Generated: Zod request/response validators
  db/                      # Drizzle schema + migrations (usersTable, userKycTable,
                           #   callRecordsTable, coinTransactionsTable, giftSendsTable…)
  object-storage-web/      # Client-side upload hook (Replit Object Storage)
```

---

## Brand & UI

- **App Name**: Flink Aroha
- **Tagline**: Real-Time Connections
- **Background**: Deep purple near-black (`#0A0015` → `#1F0038`)
- **Primary gradient**: Orange → Pink → Magenta (`#FF8A00` → `#FF3D6D` → `#D100FF`)
- **Font**: Outfit (Google Fonts)
- **Logo files**: `artifacts/dating-app/public/logo-icon.png` (app icon), `logo-brand.png` (wordmark), `logo-brand-nobg.png` (transparent)
- **CSS utilities**: `.btn-brand`, `.gradient-text`, `.glass-card`, `.card-hover`, `.online-dot`
- **Theme**: Always dark (`ThemeProvider defaultTheme="dark"`)
