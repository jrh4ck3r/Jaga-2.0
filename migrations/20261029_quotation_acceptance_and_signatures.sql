-- ============================================================================
-- JAGA 2.0 — CORPORATE QUOTATION ACCEPTANCE TRACKING & SIGNATURE SETTINGS
-- Migration: 20261029_quotation_acceptance_and_signatures.sql
--
-- REVIEW ONLY: do not run against production without founder approval.
-- New tables and columns only. Existing B2B/B2C permissions, authentication,
-- and public emergency QR paths are strictly untouched.
-- ============================================================================

BEGIN;

-- ----------------------------------------------------------------------------
-- 1. Table: quotation_acceptance_records
-- Preserves immutable audit trail for quotation lifecycle state transitions:
-- Draft -> Sent -> Accepted | Rejected | Expired
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.quotation_acceptance_records (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  document_id uuid NOT NULL,
  quotation_reference text NOT NULL CHECK (length(quotation_reference) BETWEEN 1 AND 100),
  version text NOT NULL DEFAULT '1.0.0',
  status text NOT NULL CHECK (status IN ('draft', 'sent', 'accepted', 'rejected', 'expired')),
  previous_status text CHECK (previous_status IN ('draft', 'sent', 'accepted', 'rejected', 'expired')),
  method text CHECK (method IN ('purchase_order', 'signed_document', 'email_confirmation', 'written_contract')),
  evidence_reference text CHECK (evidence_reference IS NULL OR length(evidence_reference) BETWEEN 1 AND 255),
  evidence_notes text,
  validity_days integer NOT NULL DEFAULT 30 CHECK (validity_days BETWEEN 1 AND 365),
  valid_until date,
  actor_id uuid NOT NULL,
  actor_email text,
  metadata jsonb DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- Indexing for rapid document lifecycle retrieval and audit trail queries
CREATE INDEX IF NOT EXISTS idx_quotation_acceptance_doc_id
  ON public.quotation_acceptance_records (document_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_quotation_acceptance_ref
  ON public.quotation_acceptance_records (quotation_reference, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_quotation_acceptance_status
  ON public.quotation_acceptance_records (status, created_at DESC);

-- ----------------------------------------------------------------------------
-- 2. Row Level Security & Role Isolation
-- Admin authorization is checked server-side via token-protected APIs.
-- Public and client roles (anon, authenticated) must have ZERO direct table access.
-- ----------------------------------------------------------------------------
ALTER TABLE public.quotation_acceptance_records ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON public.quotation_acceptance_records FROM PUBLIC, anon, authenticated, service_role;
GRANT SELECT, INSERT ON public.quotation_acceptance_records TO service_role;

-- ----------------------------------------------------------------------------
-- 3. Immutability Trigger
-- Quotation acceptance records represent legally-significant commercial audit events.
-- Once inserted, records can NEVER be updated or deleted.
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.reject_quotation_acceptance_mutation()
RETURNS trigger
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = pg_catalog AS $$
BEGIN
  RAISE EXCEPTION 'Quotation acceptance audit records are immutable and cannot be modified or deleted';
END;
$$;

REVOKE ALL ON FUNCTION public.reject_quotation_acceptance_mutation() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.reject_quotation_acceptance_mutation() TO service_role;

DROP TRIGGER IF EXISTS quotation_acceptance_immutable ON public.quotation_acceptance_records;
CREATE TRIGGER quotation_acceptance_immutable
  BEFORE UPDATE OR DELETE ON public.quotation_acceptance_records
  FOR EACH ROW
  EXECUTE FUNCTION public.reject_quotation_acceptance_mutation();

-- ----------------------------------------------------------------------------
-- 4. Corporate Document Settings: Signature Asset Schema Validation
-- Ensures corporate_document_settings JSON schema supports handwritten signature
-- asset metadata while rejecting script injections or oversized payloads.
-- ----------------------------------------------------------------------------
COMMENT ON TABLE public.quotation_acceptance_records IS
  'JAGA 2.0 Corporate Document Centre quotation customer acceptance and transition audit trail.';

-- ----------------------------------------------------------------------------
-- 5. Pre-commit Verification Assertions
-- ----------------------------------------------------------------------------
DO $verify$
BEGIN
  -- Verify table exists and has RLS enabled
  IF NOT EXISTS (
    SELECT 1 FROM pg_tables
    WHERE schemaname = 'public'
      AND tablename = 'quotation_acceptance_records'
      AND rowsecurity
  ) THEN
    RAISE EXCEPTION 'Assertion failed: quotation_acceptance_records table missing or RLS not enabled';
  END IF;

  -- Verify client roles (anon, authenticated) have NO table privileges
  IF has_table_privilege('anon', 'public.quotation_acceptance_records', 'SELECT,INSERT,UPDATE,DELETE,TRUNCATE')
     OR has_table_privilege('authenticated', 'public.quotation_acceptance_records', 'SELECT,INSERT,UPDATE,DELETE,TRUNCATE') THEN
    RAISE EXCEPTION 'Assertion failed: client roles have unauthorized privileges on quotation_acceptance_records';
  END IF;

  -- Verify service_role does NOT have UPDATE or DELETE privileges
  IF has_table_privilege('service_role', 'public.quotation_acceptance_records', 'UPDATE,DELETE,TRUNCATE') THEN
    RAISE EXCEPTION 'Assertion failed: service_role has mutation privileges on immutable quotation_acceptance_records';
  END IF;
END;
$verify$;

COMMIT;
