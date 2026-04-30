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
- **Daily Login Streak**: 7-day reward cycle (Day 1–6 = 1–3 coins; Day 7 = 5 coins + 3 video cards)
- **Calling Cards**: Random call cards (1 free/day) and video call cards (bonus tickets)
- **Gift System**: Send virtual gifts in chats/calls; receiver earns 40% of coins
- **Referral Program**: Unique code per user; 50 coins to inviter / 20 coins to invitee on first activity
- **Random Call**: 30-second video call match with a random online woman
- **Messaging**: Real-time chat via Supabase subscriptions
- **Call History**: Both genders view past calls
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

- Men purchase coins via Razorpay
- Per-minute coin deduction during video calls (rate set by women)
- Women earn 80% of coins charged; platform takes 20%
- Coin → INR conversion: 1 coin = ₹0.10

## Architecture

- `/api/*` — Express API server
- `/` — React Vite frontend (Flink Arora UI)
