# Flink Aroha — Dating + Video Calling App

## Overview

A full-stack dating and video calling platform where men purchase coins and spend them on live HD video calls with women, who earn coins redeemable as real cash. Built on a pnpm monorepo with React+Vite frontend, Express 5 API, PostgreSQL+Drizzle ORM, Firebase Auth+Firestore, Supabase Realtime, and Agora RTC.

**Current Version: 1.6.0** — See `/changelog` in the app for full version history.

---

## App Routes

| Route | Description | Auth Required |
|---|---|---|
| `/` | Splash screen (auth check + redirect) | No |
| `/landing` | Public marketing landing page | No |
| `/changelog` | Version history & release notes | No |
| `/auth/login` | Sign in / create account | No |
| `/onboarding` | New user profile setup | Yes |
| `/age-gate` | DOB verification (18+) | Yes |
| `/discover` | Browse profiles (main feed) | Yes |
| `/profile/me` | Your profile + settings | Yes |
| `/profile/edit` | Edit profile info & photo | Yes |
| `/profile/:uid` | View another user's profile | Yes |
| `/wallet` | Coin balance + purchase packages | Yes (male) |
| `/earnings` | Host earnings + payout requests | Yes (female) |
| `/messages` | Real-time chat inbox | Yes |
| `/history` | Call history | Yes |
| `/blocked-users` | Manage blocked accounts | Yes |
| `/call/:channelName` | Live video call screen | Yes |
| `/rate-call` | Post-call rating screen | Yes |
| `/admin` | Admin dashboard | Yes + ADMIN_UIDS |

---

## Features

### Authentication
- **Firebase Authentication**: Google Sign-In and Email/Password
- **Age Verification**: DOB stored in Firestore `users/{uid}.dob`; enforced on every login via `/age-gate` for users who predate the gate
- Unauthenticated visitors land on `/landing` (marketing page); splash screen handles routing

### Profiles
- Fields: displayName, gender, age (computed from DOB), bio, photoUrl, location, interests, level
- Photo upload via Replit Object Storage (`@workspace/object-storage-web`)
- Women's call rate: `45 + (level × 10)` coins/min; level set by admin
- `PUT /api/users/profile` upserts profile; `GET /api/users/profile?firebaseUid=…` fetches it

### Discover
- Browse female profiles (for male users) or all users (for female hosts)
- Online status from Firebase RTDB + Postgres `is_online`; last-seen display
- Daily reward banner (if unclaimed streak reward available)
- Random call CTA with server-enforced 5-min cooldown

### Video Calling (Agora RTC)
- `POST /api/calls/token` → generates two distinct numeric Agora UIDs + tokens (caller + callee)
- `POST /api/calls/end` → calculates duration, deducts coins, credits host earnings (40% share)
- Billing: `Math.ceil(durationSeconds / 60) × callRate` coins deducted
- Caller must join with the exact numeric UID their token was minted for
- Random call: `POST /api/random-call/match` finds an online woman; uses 1 calling card

### Call Signaling (Supabase Realtime)
- Broadcast channel: `user:{firebaseUid}`
- Events: `incoming_call` (ringing modal on female client) → `call_declined` or Agora join
- Server creates both caller and callee tokens; passed via URL params to call screen

### Coin Wallet (Male users)
- `GET /api/coins/wallet` — balance + transaction history
- `GET /api/coins/packages` — available purchase packages
- `POST /api/coins/order` — creates Razorpay order; applies streak discount if active
- `POST /api/coins/verify` — **primary coin creditor**: verifies HMAC signature then immediately credits coins (idempotent via Firestore `processed_payments/{paymentId}`)
- `POST /api/coins/webhook` — **backup creditor**: fires on `payment.captured` event; idempotency guard prevents double-credit if verify already ran
- First purchase: +30% bonus coins; sets `hasEverPurchased=true`
- Streak discount: `streakDiscountPct` consumed on successful verify
- Wallet frozen after 2 chargebacks: purchase buttons disabled, lock banner shown
- Capacitor Browser checkout opens external tab (Play Store WebView compliance)
- Frontend polls balance after checkout: 3s/8s/18s/30s staggered retries

### Earnings Dashboard (Female users)
- Coin balance with INR equivalent (₹0.78/coin)
- Request payouts via `POST /api/earnings/withdrawal`
- KYC required: PAN, bank account, IFSC, optional UPI (`POST /api/kyc/submit`)
- Min payout: first ≥ 1500 coins; subsequent ≥ 642 coins (≈₹500)
- One in-flight withdrawal at a time; coins not deducted until admin approves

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
- **Random Call Cards**: 1 awarded free daily; 1 consumed per random call match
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
- Messages stored in Supabase `messages` table (see SQL setup below)
- Real-time via Supabase channel subscription per conversation
- `sender_name` stored inline (no join needed on render)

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

---

## Admin Dashboard (`/admin`)

**Access control**: Two-layer check — fast path via `ADMIN_UIDS` env var, fallback via Firestore `users/{uid}.isAdmin === true || role === "admin"`. Client-side also checks Firestore before rendering the dashboard.

### Tabs

| Tab | Functionality |
|---|---|
| **Users** | Search by name/email, view profiles, suspend (7-day), unsuspend |
| **Reports** | View Firestore reports, mark reviewed, dismiss, or take action (suspend user) |
| **Withdrawals** | List pending payout requests; approve (triggers coin deduction) or reject with reason |
| **Flagged Accounts** | Review auto-flagged low-rating women; clear flag or suspend |
| **Revenue** | Platform earnings chart — daily coin spend vs host payout breakdown |

### Setting Up Admin Access
1. In Firebase Console → Firestore → `users/{uid}` document, set `isAdmin: true` and `role: "admin"`
2. Optionally add the UID to the `ADMIN_UIDS` environment secret for the fast path: `UID1,UID2`
3. Navigate to `/admin` — unauthorised users are redirected to `/discover`
4. Any new admin only needs step 1 (Firestore) — no code or env var change required

---

## Firebase Configuration

### Firebase Console Setup
1. **Create a Firebase project** at https://console.firebase.google.com
2. **Authentication** → Sign-in method → Enable:
   - Google (configure OAuth consent screen)
   - Email/Password
3. **Add your domain** to Authentication → Settings → Authorized Domains
4. **Firestore Database** → Create database in production mode
5. **Realtime Database** → Create database; note the URL

### Firestore Collections

| Collection | Purpose |
|---|---|
| `users/{uid}` | Profile cache: displayName, photoUrl, isAdmin, gender, dob |
| `users/{uid}/blocked` | Blocked user ID list |
| `ratings/{callId}_{raterUid}` | Post-call rating records |
| `reports` | User-submitted reports |
| `processed_payments/{paymentId}` | Razorpay idempotency guard |
| `payment_issues/{paymentId}` | Failed payments / refunds / disputes |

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
| Document DB | Firebase Firestore (ratings, reports, payments) |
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
      pages/           # Route components (landing, changelog, discover, wallet…)
      components/      # Shared UI (layout, theme-provider, block-report-menu…)
      lib/             # Firebase, Firestore, auth-context, photo-url, utils
      hooks/           # use-razorpay, use-presence, use-toast
    public/            # logo-icon.png, logo-brand.png, favicon

  api-server/          # Express 5 API
    src/
      routes/          # coins, calls, users, random-call, earnings, kyc, referrals…
      lib/             # db, firebase-admin, agora, razorpay, supabase

lib/
  api-spec/            # OpenAPI 3.1 spec → codegen source
  api-client-react/    # Generated: React Query hooks
  db/                  # Drizzle schema + migrations
  object-storage-web/  # Client-side upload hook (Replit Object Storage)
```

---

## Economics

- **1 coin = ₹0.78** (cash rate for payouts)
- Men pay INR via Razorpay; coins credited to their wallet
- Call billing: `ceil(durationSeconds / 60) × callRate` coins/minute
- Host (female) earnings: **40%** of coins spent on their calls
- Platform retains: **60%** of coin spend
- Gift split: **40%** to recipient, **60%** platform
- Payout minimum: first withdrawal ≥ 1500 coins; subsequent ≥ 642 coins

---

## Withdrawal / KYC Flow

1. Female user submits KYC: PAN + bank account + IFSC + optional UPI (`POST /api/kyc/submit`)
2. Admin verifies KYC: status transitions `pending → verified | rejected`
3. Verified user requests payout (`POST /api/earnings/withdrawal`)
4. Admin reviews in Withdrawals tab → approves (coins deducted) or rejects with reason
5. One in-flight request allowed at a time (409 if `pending`/`processing` exists)
6. Coins not deducted until admin marks `completed`

---

## Brand & UI

- **App Name**: Flink Aroha
- **Tagline**: Real-Time Connections
- **Background**: Deep purple near-black (`#0A0015` → `#1F0038`)
- **Primary gradient**: Orange → Pink → Magenta (`#FF8A00` → `#FF3D6D` → `#D100FF`)
- **Font**: Outfit (Google Fonts)
- **Logo files**: `artifacts/dating-app/public/logo-icon.png` (app icon), `logo-brand.png` (wordmark)
- **CSS utilities**: `.btn-brand`, `.gradient-text`, `.glass-card`, `.card-hover`, `.online-dot`
- **Theme**: Always dark (ThemeProvider defaultTheme="dark", storageKey "soulcall-ui-theme")
