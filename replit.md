# Flink Aroha — Dating + Video Calling App

## Overview

A full-stack dating and video calling platform where men purchase coins and spend them on live HD video calls with women, who earn coins redeemable as real cash. Built on a pnpm monorepo with React+Vite frontend, Express 5 API, PostgreSQL+Drizzle ORM, Firebase Auth+Firestore, Supabase Realtime, and Agora RTC.

**Current Version: 1.8.0** — See `/changelog` in the app for full version history.

---

## App Routes

| Route | Description | Auth Required |
|---|---|---|
| `/` | Splash screen (auth check + redirect) | No |
| `/landing` | Public marketing landing page | No |
| `/users` | SEO landing page for male users | No |
| `/hosts` | SEO landing page for female hosts | No |
| `/blog` | Blog index | No |
| `/blog/:slug` | Individual blog post | No |
| `/changelog` | Version history & release notes | No |
| `/guest-call` | **1 free 30-second video call, no login needed** | No |
| `/privacy-policy` | Privacy Policy (data, age restriction, refund policy) | No |
| `/terms` | Terms of Use (prohibited conduct, host earnings terms) | No |
| `/auth/login` | Sign in / create account | No |
| `/onboarding` | New user profile setup | Yes |
| `/age-gate` | DOB verification (18+) | Yes |
| `/discover` | Browse profiles (main feed) | Yes |
| `/profile/me` | Your profile + settings | Yes |
| `/profile/edit` | Edit profile info & photo | Yes |
| `/profile/:uid` | View another user's profile | Yes |
| `/wallet` | Coin balance + purchase packages | Yes (male) |
| `/earnings` | Host earnings + KYC + payout requests | Yes (female) |
| `/messages` | Real-time chat inbox | Yes |
| `/history` | Call history | Yes |
| `/blocked-users` | Manage blocked accounts | Yes |
| `/notifications` | Notification preferences | Yes |
| `/privacy-safety` | Privacy & safety settings | Yes |
| `/help-support` | Help & support | Yes |
| `/call/:channelName` | Live video call screen | Yes |
| `/rate-call` | Post-call rating screen | Yes |
| `/admin` | Admin dashboard | Yes + ADMIN_UIDS |

---

## Features

### Authentication
- **Firebase Authentication**: Google Sign-In and Email/Password
- **Age Verification**: DOB stored in Firestore `users/{uid}.dob`; enforced on every login via `/age-gate`
- Unauthenticated visitors land on `/landing`; splash screen handles routing
- **Female hosts** are redirected to `/earnings` after onboarding to complete KYC before using the app

### Guest Free Call (No Login)
- Any visitor can try **1 free 30-second video call** without creating an account
- Accessed via "Try Free Call" buttons on `/landing` and `/users`
- Rate-limited to **1 call per IP address per 24 hours** (in-memory, resets on server restart)
- Connects to a random KYC-verified online female host via Agora RTC who has `acceptGuestCalls = true`
- Host receives a standard incoming call notification ("Guest Caller")
- After 30 seconds (or if no host accepts within 20 s), the call ends and a **sign-up CTA** is shown
- localStorage key `guestCallUsed` prevents the call from being replayed in the same browser
- API: `POST /api/guest-call/match` — no auth, returns Agora token + channel for a 30 s call
- Hosts can opt out via `/privacy-safety` → "Accept calls from guests" toggle (DB-backed: `users.accept_guest_calls`)

### Host KYC Gate
- **API enforcement**: `POST /api/random-call/match` uses a Drizzle subquery to filter — only KYC-**verified** female hosts are eligible as call candidates for male users
- **Discover page banner**: Female users without verified KYC see a contextual banner:
  - *Not submitted* → gradient "Submit KYC" banner linking to `/earnings`
  - *Pending* → yellow "Under Review" info card
  - *Rejected* → red alert with "Resubmit KYC" button
- **Onboarding redirect**: Female users are redirected to `/earnings` after completing onboarding so KYC is the natural next step

### Profiles
- Fields: displayName, gender, age (computed from DOB), bio, photoUrl, location, interests, level
- Photo upload via Replit Object Storage (`@workspace/object-storage-web`)
- Women's call rate: `35 + (level × 10)` coins/min; level set by admin
- `PUT /api/users/profile` upserts profile; `GET /api/users/profile?firebaseUid=…` fetches it

### Discover
- Browse female profiles (for male users) or all users (for female hosts)
- Online status from Firebase RTDB + Postgres `is_online`; last-seen display
- Daily reward banner (if unclaimed streak reward available)
- Random call CTA with server-enforced 5-min cooldown + streak penalty system

### Video Calling (Agora RTC)
- `POST /api/calls/token` → generates two distinct numeric Agora UIDs + tokens (caller + callee)
- `POST /api/calls/end` → calculates duration, deducts coins, credits host earnings (40% share)
- Billing: `Math.ceil(durationSeconds / 60) × callRate` coins deducted
- Caller must join with the exact numeric UID their token was minted for
- Random call: `POST /api/random-call/match` finds an online, KYC-verified woman; uses 1 calling card
- Guest call: `POST /api/guest-call/match` — no auth, 30-second limited trial

### Random Call System
- `POST /api/random-call/match` — finds an online KYC-verified female; 5-min post-call cooldown
- `POST /api/random-call/decline` — records decline; 3+ declines/hour → 30-min streak penalty
- `GET /api/random-call/cooldown` — returns current cooldown status for a user
- Only KYC-verified female hosts appear as match candidates

### Call Signaling (Supabase Realtime)
- Broadcast channel: `user:{firebaseUid}`
- Events: `incoming_call` (ringing modal on female client) → `call_declined` or Agora join
- Server creates both caller and callee tokens; passed via URL params to call screen

### Coin Wallet (Male users) — Razorpay / INR
- `GET /api/coins/wallet` — balance + transaction history
- `GET /api/coins/packages` — 5 packages: ₹49/50c, ₹99/110c, ₹299/360c (+Most Popular), ₹499/650c, ₹999/1400c (with bonusPct 0–40%)
- `POST /api/coins/order` — creates Razorpay Order in INR (paise); applies streak discount + calculates totalCoins (incl. bonusPct + 30% first-purchase bonus); stores in `pending_coin_orders`; returns `{orderId, amount, currency, keyId, totalCoins}`
- `POST /api/coins/verify` — verifies Razorpay HMAC signature (`order_id|payment_id` + key_secret), credits coins, handles referrals, resets streak discount
- `POST /api/coins/webhook` — raw-body webhook (express.raw before express.json in app.ts); verifies with `RAZORPAY_WEBHOOK_SECRET`; handles `payment.captured` (backup credit), `payment.failed`, `refund.created` (freeze wallet), `payment.dispute.created` (freeze + flag)
- COIN_TO_INR = ₹0.50/coin (host payout rate); all prices in INR; currency: "INR"; amount in paise
- First purchase: +30% bonus coins; sets `hasEverPurchased=true`
- Streak discount: `streakDiscountPct` applied to USD price, reset after successful purchase
- Idempotency: Firestore `processed_payments/{paymentId}` prevents double-credit; `pending_coin_orders` table tracks order status
- Wallet frozen after refunds/disputes: purchase buttons disabled, lock banner shown
- In-call top-up: bottom sheet with 3 cheapest packages; Razorpay modal opens over the call screen
- Frontend: `useRazorpay()` hook in `src/hooks/use-razorpay.ts`; Razorpay checkout.js loaded in `index.html`
- Env vars: `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET`

### Earnings Dashboard + KYC (Female users) — USD
- Coin balance with USD equivalent ($0.01/coin)
- **KYC form**: full name, country, PayPal email OR bank account + SWIFT/BIC (`POST /api/kyc/submit`)
- KYC statuses: `not_submitted → pending → verified | rejected`
- Admin approves/rejects KYC in the admin dashboard (Withdrawals tab)
- Request payouts via `POST /api/earnings/withdrawal` (requires `kycStatus === "verified"`)
- Min payout: 500 coins (~$5); 7-day cooldown between requests
- One in-flight withdrawal at a time; coins not deducted until admin approves
- Payout via PayPal or international bank wire (SWIFT)

### Daily Streak System (Gender-split)
| Day | Female Reward | Male Reward |
|---|---|---|
| 1 | 1 coin | 5% purchase discount |
| 2 | 1 coin | 5% purchase discount |
| 3 | 2 coins | 5% purchase discount |
| 4 | 2 coins | 5% purchase discount |
| 5 | 2 coins | 5% purchase discount |
| 6 | 3 coins | 5% purchase discount |
| 7 | 5 coins + 3 video cards | 5% discount + 3 video cards |

### Calling Cards
- **Random Call Cards**: 1 awarded free daily (`lastRandomCardDate` column prevents double-granting); 1 consumed per random call match
- **Video Call Cards**: Bonus tickets earned on Day 7 streak; used before coins for video calls

### Gift System
- Virtual gifts sent in chats/calls; receiver earns 40% of gift coin value
- Gift history tracked in Postgres `gift_transactions`

### Referral Program
- Each user gets a unique referral code at onboarding
- Inviter: +50 coins after invitee's first activity
- Invitee: +20 bonus coins on signup with code
- `GET /api/referrals/info?firebaseUid=…` returns code + stats

### Messaging (Supabase Realtime)
- Messages stored in Supabase `messages` table
- Real-time via Supabase channel subscription per conversation
- `sender_name` and `receiver_name` stored inline (no join needed on render)

### Online Presence (Firebase RTDB)
- `usePresence` hook: sets `onDisconnect().update({online:false})` before `online:true`
- `PATCH /api/users/:uid/presence` — mirrors to Postgres + Firestore
- Zombie guard runs every 30 min; resets sessions stuck online >4 hours
- RTDB path: `users/{uid}` — security rules must allow write only when `auth.uid === $uid`

### Post-Call Ratings
- Both parties rated after calls ≥10 seconds
- Men: 1–5 stars + optional comment (100 chars)
- Women: 1–5 stars + flag chips (respectful / uncomfortable / shared contact)
- Stored in Firestore `ratings/{callId}_{raterUid}` + averaged to Postgres
- Auto-flag: woman avg < 3.5 after 10+ calls → `low_rating: true`
- Auto-suspend: man flagged "uncomfortable" 3× → 7-day ban

### Block & Report
- `POST /api/users/:uid/block` / `DELETE /api/users/:uid/block`
- Blocked user IDs fetched from Firestore `blocks/{uid}/blocked`
- Blocked users filtered from Discover feed client-side
- Reports stored in Firestore `reports` collection

### SEO & Analytics
- `/users`, `/hosts`, `/blog`, `/blog/:slug` — fully SEO-optimised public pages
- `useSEO` hook injects `<title>`, `<meta>`, Open Graph, Twitter Card tags dynamically
- `analytics.ts` — GA4 `gtag` integration with typed `trackEvent(name, params)`
- `robots.txt` and `sitemap.xml` in `public/` for crawlers
- JSON-LD schemas (`WebSite`, `Organization`) in `index.html`

---

## Admin Dashboard (`/admin`)

**Access control**: Two-layer check — fast path via `ADMIN_UIDS` env var, fallback via Firestore `users/{uid}.isAdmin === true || role === "admin"`.

### Tabs

| Tab | Functionality |
|---|---|
| **Users** | Search by name/email, view profiles, suspend (7-day), unsuspend |
| **Reports** | View Firestore reports, mark reviewed, dismiss, or take action |
| **Withdrawals** | List pending payout requests; **approve KYC**, approve/reject withdrawals |
| **Flagged Accounts** | Review auto-flagged low-rating women; clear flag or suspend |
| **Revenue** | Platform earnings chart — daily coin spend vs host payout breakdown |

### Setting Up Admin Access
1. In Firebase Console → Firestore → `users/{uid}` document, set `isAdmin: true` and `role: "admin"`
2. Optionally add the UID to the `ADMIN_UIDS` environment secret: `UID1,UID2`
3. Navigate to `/admin` — unauthorised users are redirected to `/discover`

---

## Firebase Configuration

### Firebase Console Setup
1. **Create a Firebase project** at https://console.firebase.google.com
2. **Authentication** → Sign-in method → Enable Google and Email/Password
3. **Add your domain** to Authentication → Settings → Authorized Domains
4. **Firestore Database** → Create database in production mode
5. **Realtime Database** → Create database; note the URL

### Firestore Collections

| Collection | Purpose |
|---|---|
| `users/{uid}` | Profile cache: displayName, photoUrl, isAdmin, gender, dob, kyc (mirrored) |
| `users/{uid}/blocked` | Blocked user ID list |
| `ratings/{callId}_{raterUid}` | Post-call rating records |
| `reports` | User-submitted reports |
| `processed_payments/{paymentId}` | Payment idempotency guard (PayPal capture IDs) |
| `payment_issues/{paymentId}` | Failed payments / refunds / disputes |
| `withdrawal_requests/{id}` | Mirrored withdrawal request data |

### Firestore Security Rules (recommended)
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
      allow read, update: if false; // admin only via service account
    }
    match /processed_payments/{paymentId} {
      allow read, write: if false; // server-only via service account
    }
    // Messaging: authenticated users can read/write their own conversations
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
| Secret | Where to find |
|---|---|
| `FIREBASE_API_KEY` | Firebase Console → Project Settings → Web app → apiKey |
| `FIREBASE_AUTH_DOMAIN` | Project Settings → authDomain (e.g. `your-app.firebaseapp.com`) |
| `FIREBASE_PROJECT_ID` | Project Settings → projectId |
| `FIREBASE_APP_ID` | Project Settings → appId |

---

## Supabase Configuration

### Supabase Console Setup
1. Create a project at https://supabase.com
2. Go to SQL Editor and run the setup SQL below
3. Project Settings → API → copy URL, anon key, service role key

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
| Secret | Where to find |
|---|---|
| `SUPABASE_URL` | Project Settings → API → Project URL |
| `SUPABASE_ANON_KEY` | Project Settings → API → anon public key |
| `SUPABASE_SERVICE_ROLE_KEY` | Project Settings → API → service_role secret key |

---

## Agora Configuration

1. Create an app at https://console.agora.io
2. Enable **Token Authentication** (set App Certificate)
3. Tokens are generated server-side via `agora-access-token` npm package

### Environment Secrets (Agora)
| Secret | Where to find |
|---|---|
| `AGORA_APP_ID` | Agora Console → Project → App ID |
| `AGORA_APP_CERTIFICATE` | Agora Console → Project → App Certificate |

---

## Razorpay Configuration

1. Create an account at https://razorpay.com
2. Dashboard → Settings → API Keys → Generate Key
3. Dashboard → Settings → Webhooks → Add webhook:
   - URL: `https://your-domain/api/coins/webhook`
   - Events: `payment.captured`, `payment.failed`, `refund.created`, `payment.dispute.created`
   - Secret: set as `RAZORPAY_WEBHOOK_SECRET` env var

### Environment Secrets (Razorpay)
| Secret | Where to find |
|---|---|
| `RAZORPAY_KEY_ID` | Razorpay Dashboard → Settings → API Keys |
| `RAZORPAY_KEY_SECRET` | Razorpay Dashboard → Settings → API Keys |

---

## All Required Environment Secrets

| Secret | Required | Description |
|---|---|---|
| `FIREBASE_API_KEY` | ✅ | Firebase web API key |
| `FIREBASE_AUTH_DOMAIN` | ✅ | Firebase auth domain |
| `FIREBASE_PROJECT_ID` | ✅ | Firebase project ID |
| `FIREBASE_APP_ID` | ✅ | Firebase app ID |
| `SUPABASE_URL` | ✅ | Supabase project URL |
| `SUPABASE_ANON_KEY` | ✅ | Supabase anonymous key |
| `SUPABASE_SERVICE_ROLE_KEY` | ✅ | Supabase service role key |
| `RAZORPAY_KEY_ID` | ✅ | Razorpay key ID |
| `RAZORPAY_KEY_SECRET` | ✅ | Razorpay secret key |
| `AGORA_APP_ID` | ✅ | Agora application ID |
| `AGORA_APP_CERTIFICATE` | ✅ | Agora app certificate |
| `SESSION_SECRET` | ✅ | Express session secret (random string) |
| `DEFAULT_OBJECT_STORAGE_BUCKET_ID` | ✅ | Replit Object Storage bucket ID |
| `PRIVATE_OBJECT_DIR` | ✅ | Private storage path prefix |
| `PUBLIC_OBJECT_SEARCH_PATHS` | ✅ | Public storage path prefix |
| `PAYPAL_CLIENT_ID` | ✅ | PayPal REST API client ID |
| `PAYPAL_CLIENT_SECRET` | ✅ | PayPal REST API client secret |
| `PAYPAL_WEBHOOK_ID` | ✅ | PayPal webhook ID for signature verification (required at startup) |
| `PAYPAL_MODE` | Optional | `sandbox` or `live` (defaults to `live`) |
| `ADMIN_UIDS` | Optional | Comma-separated Firebase UIDs for admin access |
| `RAZORPAY_WEBHOOK_SECRET` | Optional | Razorpay webhook signature secret |

---

## Tech Stack

| Layer | Technology |
|---|---|
| Monorepo | pnpm workspaces |
| Node.js | v24 |
| Frontend | React 18 + Vite 7 (artifacts/dating-app) |
| Routing | Wouter |
| State / Data | TanStack React Query v5 |
| UI Components | shadcn/ui + Tailwind CSS v4 |
| Fonts | Outfit (primary), loaded via Google Fonts |
| Backend | Express 5 (artifacts/api-server) |
| Database | PostgreSQL + Drizzle ORM (Replit built-in) |
| Realtime DB | Firebase Realtime Database (presence) |
| Document DB | Firebase Firestore (ratings, reports, payments, KYC mirror) |
| Auth | Firebase Authentication |
| Messaging | Supabase Realtime |
| Video | Agora RTC SDK |
| Payments | Razorpay |
| File Storage | Replit Object Storage |
| Validation | Zod (zod/v4) + drizzle-zod |
| API Codegen | Orval (OpenAPI → React Query hooks) |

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
  dating-app/          # React + Vite frontend
    src/
      pages/           # Route components (landing, users, hosts, blog, guest-call, discover…)
      components/      # Shared UI (layout, theme-provider, block-report-menu…)
      lib/             # Firebase, Firestore, auth-context, photo-url, utils, analytics
      hooks/           # use-razorpay, use-presence, use-toast
    public/            # logo-icon.png, logo-brand.png, robots.txt, sitemap.xml

  api-server/          # Express 5 API
    src/
      routes/          # coins, calls, users, random-call, guest-call, earnings, kyc, referrals…
      lib/             # db, firebase-admin, agora, razorpay, supabase, signaling

lib/
  api-spec/            # OpenAPI 3.1 spec → codegen source
  api-client-react/    # Generated: React Query hooks
  db/                  # Drizzle schema + migrations (usersTable, userKycTable, …)
  object-storage-web/  # Client-side upload hook (Replit Object Storage)
```

---

## Economics

- **1 coin = ₹0.50** (host payout rate)
- ~₹1 per coin purchase rate (base, ₹99 pack = 100 coins)
- Men pay INR via Razorpay; amounts in paise; currency: "INR"
- Call billing: `ceil(durationSeconds / 60) × callRate` coins/minute
- Host (female) earnings: **40%** of coins spent on their calls
- Platform retains: **60%** of coin spend
- Gift split: **40%** to recipient, **60%** platform
- Payout minimum: first withdrawal ≥ 500 coins (~₹250); subsequent ≥ 200 coins (~₹100)

---

## KYC & Host Onboarding Flow

KYC (Know Your Customer) is required for all female hosts before they can receive payouts or appear in call matching. It is a **manual admin review** process — there is no automated third-party ID verification service.

### What the host submits

| Field | Required | Notes |
|---|---|---|
| Full legal name | Yes | Minimum 2 characters |
| Country | Yes | Free-text country code/name |
| Bank account number | Conditional | Required if no payout email |
| SWIFT / BIC / payout info | Conditional | Required if using bank wire |
| Payout email | Conditional | Alternative to bank wire (e.g. PayPal) |

At least one valid payout route must be provided: **payout email** OR **bank account + SWIFT/BIC**.

### Submission flow

1. Female user completes signup + onboarding → automatically redirected to `/earnings`
2. User fills in the KYC form on the Earnings page and submits
3. `POST /api/kyc/submit` validates the fields and inserts a row in `user_kyc` with `status = "pending"`
4. KYC details are mirrored to Firestore `users/{uid}.kyc` for real-time admin visibility
5. Host sees a yellow "KYC pending" banner on their Discover page until reviewed
6. If rejected: host is shown a red banner with the rejection reason and can resubmit (resubmission resets status to `pending`)
7. Verified hosts: appear as candidates in random/guest call matching; withdrawal button unlocks

### Admin verification process

- Admin opens the **Admin Dashboard → Withdrawals tab**
- Pending KYC submissions appear for review with all submitted details
- Admin clicks **Approve** or **Reject** (rejection requires a reason, which is shown to the host)
- Status transitions: `not_submitted → pending → verified | rejected`
- There is no automatic ID verification — the admin manually checks the submitted name and banking details

### How verification works in practice

Since there is no third-party identity check, the admin verification process should follow these manual steps:

1. **Name check** — confirm the submitted full name looks genuine (not a pseudonym or placeholder)
2. **Payout validity** — confirm the bank account number or payout email is plausible and correctly formatted
3. **Country match** — verify the country aligns with the banking details provided
4. **Profile review** — optionally cross-reference with the host's profile photo and display name for consistency
5. **Approve or Reject** — if anything looks suspicious or incomplete, reject with a clear reason so the host can correct it

### KYC status effects

| Status | Can appear in calls? | Can withdraw? | Banner shown |
|---|---|---|---|
| `not_submitted` | No | No | Gradient "Submit KYC" prompt |
| `pending` | No | No | Yellow "Under review" notice |
| `verified` | Yes | Yes | None (hidden) |
| `rejected` | No | No | Red alert with rejection reason + resubmit button |

### API endpoints

- `GET /api/kyc/status?firebaseUid=` — returns current KYC record (or empty shell if never submitted)
- `POST /api/kyc/submit` — creates or updates KYC record; only allowed for female users; 409 if already pending or verified

---

## Guest Call Flow

1. Visitor clicks "Try Free Call" on `/landing` or `/users`
2. Navigated to `/guest-call` (no auth required)
3. Click "Start Free Call" → camera/mic permission requested
4. `POST /api/guest-call/match` — server checks IP rate limit, finds a random KYC-verified online host, generates Agora tokens, signals the host via Supabase Realtime ("Guest Caller")
5. Guest joins the Agora channel; 30-second countdown begins
6. If host accepts: both video feeds appear; call runs for up to 30 seconds
7. If host doesn't join within 20 s: call auto-ends
8. After call ends → sign-up CTA screen ("Create a free account for unlimited calls")
9. `localStorage.guestCallUsed` + server IP cooldown prevent more than 1 free call per device/IP per day

---

## Withdrawal Flow

1. Female user submits KYC (`POST /api/kyc/submit`) → `status = "pending"`
2. Admin verifies KYC: `pending → verified | rejected`
3. Verified user requests payout (`POST /api/earnings/withdrawal`)
4. Admin reviews in Withdrawals tab → approves (coins deducted) or rejects with reason
5. One in-flight request allowed at a time (409 if `pending`/`processing` exists)
6. Coins not deducted until admin marks `completed`
7. 7-day cooldown between withdrawal requests

---

## Brand & UI

- **App Name**: Flink Aroha
- **Tagline**: Real-Time Connections
- **Background**: Deep purple near-black (`#0A0015` → `#1F0038`)
- **Primary gradient**: Orange → Pink → Magenta (`#FF8A00` → `#FF3D6D` → `#D100FF`)
- **Font**: Outfit (Google Fonts)
- **Logo files**: `artifacts/dating-app/public/logo-icon.png` (app icon), `logo-brand.png` (wordmark), `logo-brand-nobg.png` (transparent)
- **CSS utilities**: `.btn-brand`, `.gradient-text`, `.glass-card`, `.card-hover`, `.online-dot`
- **Theme**: Always dark (ThemeProvider defaultTheme="dark")
