-- ─────────────────────────────────────────────────────────────────────────────
-- KYC Verification Schema Migration
-- Run this in Supabase SQL Editor AFTER kyc-setup.sql
-- Adds PAN & bank penny-drop verification columns
-- ─────────────────────────────────────────────────────────────────────────────

-- ── kyc_profiles — PAN verification columns ──────────────────────────────────
ALTER TABLE kyc_profiles
  ADD COLUMN IF NOT EXISTS pan_masked          TEXT,
  ADD COLUMN IF NOT EXISTS pan_name_from_api   TEXT,
  ADD COLUMN IF NOT EXISTS pan_match_score     SMALLINT,
  ADD COLUMN IF NOT EXISTS pan_verified        BOOLEAN DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS pan_verified_at     TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS pan_verify_provider TEXT,
  ADD COLUMN IF NOT EXISTS pan_verify_error    TEXT,
  ADD COLUMN IF NOT EXISTS auto_verified       BOOLEAN DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS reviewed_by         TEXT;

-- ── bank_accounts — penny drop verification columns ──────────────────────────
ALTER TABLE bank_accounts
  ADD COLUMN IF NOT EXISTS account_number_masked     TEXT,
  ADD COLUMN IF NOT EXISTS account_number_encrypted  TEXT,
  ADD COLUMN IF NOT EXISTS bank_name_from_api        TEXT,
  ADD COLUMN IF NOT EXISTS bank_match_score          SMALLINT,
  ADD COLUMN IF NOT EXISTS bank_verify_provider      TEXT,
  ADD COLUMN IF NOT EXISTS bank_verify_error         TEXT,
  ADD COLUMN IF NOT EXISTS penny_drop_at             TIMESTAMPTZ;

-- ── Index for fast verification status queries ────────────────────────────────
CREATE INDEX IF NOT EXISTS idx_kyc_profiles_auto_verified ON kyc_profiles(auto_verified);
CREATE INDEX IF NOT EXISTS idx_kyc_profiles_pan_verified  ON kyc_profiles(pan_verified);
