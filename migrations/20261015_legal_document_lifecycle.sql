-- REVIEW ONLY. Run in an approved isolated database first; no automatic production execution.
-- Reuses immutable corporate snapshots. No new tables, RLS policies or role grants.
BEGIN;
DO $$
DECLARE existing_check text; matching_checks integer;
BEGIN
  SELECT count(*), min(conname) INTO matching_checks, existing_check
  FROM pg_catalog.pg_constraint
  WHERE conrelid = 'public.corporate_document_snapshots'::regclass AND contype = 'c'
    AND pg_catalog.pg_get_constraintdef(oid) LIKE '%schemaVersion%'
    AND pg_catalog.pg_get_constraintdef(oid) LIKE '%status%';
  IF matching_checks <> 1 THEN
    RAISE EXCEPTION 'Expected exactly one existing snapshot lifecycle check; inspect the isolated catalog before proceeding';
  END IF;
  EXECUTE format('ALTER TABLE public.corporate_document_snapshots DROP CONSTRAINT %I', existing_check);
END;
$$;
ALTER TABLE public.corporate_document_snapshots
  ADD CONSTRAINT corporate_document_snapshot_lifecycle_check CHECK (COALESCE((
    jsonb_typeof(snapshot) = 'object'
    AND snapshot ? 'schemaVersion' AND snapshot->>'schemaVersion' = '1'
    AND snapshot ? 'status' AND snapshot->>'status' IN ('draft','review_requested','legal_approved','issued')
    AND (snapshot->>'status' = 'draft' OR (
      snapshot ? 'workflow' AND jsonb_typeof(snapshot->'workflow') = 'object'
      AND snapshot->'workflow' ? 'actor' AND snapshot->'workflow' ? 'templateDigest'
      AND ((snapshot->>'status' = 'review_requested' AND snapshot->'workflow'->>'type' = 'template_review')
        OR (snapshot->>'status' = 'legal_approved' AND snapshot->'workflow'->>'type' = 'template_approval')
        OR (snapshot->>'status' = 'issued' AND snapshot->'workflow'->>'type' = 'document_issue'))
    ))
  ), false));
-- Existing snapshots and their frozen HTML are not updated. The immutability trigger stays enabled.
COMMIT;
-- Roll back the application lifecycle routes/UI first, preserving all retained rows.
-- Do not restore a draft-only constraint once non-draft audit records exist: it would
-- require destroying or rewriting history. A separately reviewed forward migration
-- is required for a later schema change. No SQL was executed by Codex.
