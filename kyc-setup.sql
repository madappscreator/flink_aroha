-- ============================================================
-- Flink Aroha — KYC Supabase Setup SQL
-- Run this in your Supabase SQL Editor (Dashboard > SQL Editor)
-- Also create a private Storage bucket named: kyc-documents
-- ============================================================

-- 1. KYC Profiles (personal info + address + status)
CREATE TABLE IF NOT EXISTS kyc_profiles (
  id              BIGSERIAL PRIMARY KEY,
  firebase_uid    TEXT NOT NULL UNIQUE,
  full_name       TEXT NOT NULL,
  pan_number      TEXT NOT NULL,
  dob             DATE NOT NULL,
  address_line1   TEXT NOT NULL DEFAULT '',
  address_line2   TEXT          DEFAULT '',
  city            TEXT NOT NULL DEFAULT '',
  state           TEXT NOT NULL DEFAULT '',
  pincode         TEXT NOT NULL DEFAULT '',
  status          TEXT NOT NULL DEFAULT 'pending',
    -- pending | under_review | verified | rejected
  rejection_reason TEXT,
  submitted_at    TIMESTAMPTZ DEFAULT NOW(),
  reviewed_at     TIMESTAMPTZ,
  reviewed_by     TEXT,
  created_at      TIMESTAMPTZ DEFAULT NOW(),
  updated_at      TIMESTAMPTZ DEFAULT NOW()
);

-- 2. KYC Documents (upload records — actual files in Storage)
CREATE TABLE IF NOT EXISTS kyc_documents (
  id            BIGSERIAL PRIMARY KEY,
  firebase_uid  TEXT NOT NULL,
  doc_type      TEXT NOT NULL, -- pan_card | selfie | address_proof
  storage_path  TEXT NOT NULL,
  file_name     TEXT,
  mime_type     TEXT,
  uploaded_at   TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_kyc_documents_uid ON kyc_documents(firebase_uid);

-- 3. Bank Accounts (payout details)
CREATE TABLE IF NOT EXISTS bank_accounts (
  id                   BIGSERIAL PRIMARY KEY,
  firebase_uid         TEXT NOT NULL UNIQUE,
  account_holder_name  TEXT NOT NULL,
  account_number       TEXT NOT NULL,
  ifsc_code            TEXT NOT NULL,
  bank_name            TEXT DEFAULT '',
  upi_id               TEXT DEFAULT '',
  verified             BOOLEAN DEFAULT FALSE,
  verified_at          TIMESTAMPTZ,
  created_at           TIMESTAMPTZ DEFAULT NOW(),
  updated_at           TIMESTAMPTZ DEFAULT NOW()
);

-- 4. Row Level Security (RLS) — service role key bypasses these
ALTER TABLE kyc_profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE kyc_documents ENABLE ROW LEVEL SECURITY;
ALTER TABLE bank_accounts ENABLE ROW LEVEL SECURITY;

-- Allow all via service role (backend uses service role key)
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename='kyc_profiles' AND policyname='service_all') THEN
    CREATE POLICY service_all ON kyc_profiles FOR ALL USING (true) WITH CHECK (true);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename='kyc_documents' AND policyname='service_all') THEN
    CREATE POLICY service_all ON kyc_documents FOR ALL USING (true) WITH CHECK (true);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename='bank_accounts' AND policyname='service_all') THEN
    CREATE POLICY service_all ON bank_accounts FOR ALL USING (true) WITH CHECK (true);
  END IF;
END $$;

-- ============================================================
-- Storage bucket setup (do this in Supabase Dashboard > Storage)
-- 1. Create a new bucket named: kyc-documents
-- 2. Set it to PRIVATE (not public)
-- 3. No public access needed — backend creates signed URLs
-- ============================================================
