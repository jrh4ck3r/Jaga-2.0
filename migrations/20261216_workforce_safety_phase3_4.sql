-- ============================================================================
-- JAGA WORKFORCE SAFETY — PHASE 3 (INVESTIGATIONS & CLOSURE) + PHASE 4 (CAPA)
-- Migration: 20261216_workforce_safety_phase3_4.sql
--
-- Scope:
--   1. Security Advisor hardening on public.next_safety_report_ref()
--   2. Structured investigation & closure fields on public.safety_reports
--   3. Corrective Actions (CAPA) table + JGA-ACT-YYYY-XXXXX sequence
--   4. Corrective Action proof-of-completion attachments & immutable event log
--   5. Strict RLS policies + FK/lookup indexes
-- ============================================================================

BEGIN;

-- ----------------------------------------------------------------------------
-- 1. SECURITY HARDENING FOR REPORT REFERENCE GENERATOR
-- ----------------------------------------------------------------------------

REVOKE ALL ON FUNCTION public.next_safety_report_ref() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.next_safety_report_ref() TO service_role;

-- ----------------------------------------------------------------------------
-- 2. PHASE 3 — STRUCTURED INVESTIGATION & CLOSURE COLUMNS ON SAFETY REPORTS
-- ----------------------------------------------------------------------------

ALTER TABLE public.safety_reports
  ADD COLUMN IF NOT EXISTS root_cause_category text,
  ADD COLUMN IF NOT EXISTS root_cause_summary text,
  ADD COLUMN IF NOT EXISTS investigation_notes text,
  ADD COLUMN IF NOT EXISTS investigator_user_id uuid REFERENCES public.users(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS investigation_started_at timestamptz,
  ADD COLUMN IF NOT EXISTS closure_notes text;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'safety_reports_root_cause_category_check'
      AND conrelid = 'public.safety_reports'::regclass
  ) THEN
    ALTER TABLE public.safety_reports
      ADD CONSTRAINT safety_reports_root_cause_category_check
      CHECK (
        root_cause_category IS NULL OR root_cause_category IN (
          'equipment_fault',
          'unsafe_condition',
          'missing_ppe',
          'procedure_violation',
          'training_gap',
          'housekeeping',
          'environmental',
          'other'
        )
      );
  END IF;
END $$;

-- ----------------------------------------------------------------------------
-- 3. PHASE 4 — CORRECTIVE ACTIONS (CAPA), ATTACHMENTS & IMMUTABLE EVENTS
-- ----------------------------------------------------------------------------

CREATE SEQUENCE IF NOT EXISTS public.corrective_action_ref_seq START 1 INCREMENT 1;

CREATE OR REPLACE FUNCTION public.next_corrective_action_ref()
RETURNS text
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  RETURN 'JGA-ACT-' || to_char(now(), 'YYYY') || '-' || lpad(nextval('public.corrective_action_ref_seq')::text, 5, '0');
END;
$$;

REVOKE ALL ON FUNCTION public.next_corrective_action_ref() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.next_corrective_action_ref() TO service_role;

CREATE TABLE IF NOT EXISTS public.corrective_actions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  reference_code text NOT NULL UNIQUE DEFAULT public.next_corrective_action_ref(),
  organization_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  site_id uuid NOT NULL REFERENCES public.organization_sites(id) ON DELETE RESTRICT,
  report_id uuid NOT NULL REFERENCES public.safety_reports(id) ON DELETE CASCADE,
  title text NOT NULL,
  required_action text NOT NULL,
  priority text NOT NULL DEFAULT 'medium' CHECK (priority IN ('low', 'medium', 'high', 'critical')),
  assigned_to_user_id uuid REFERENCES public.users(id) ON DELETE SET NULL,
  assigned_to_name text NOT NULL,
  due_date date NOT NULL,
  status text NOT NULL DEFAULT 'assigned' CHECK (status IN (
    'open',
    'assigned',
    'in_progress',
    'submitted_for_verification',
    'verified_complete'
  )),
  completion_notes text,
  completed_at timestamptz,
  verified_by_user_id uuid REFERENCES public.users(id) ON DELETE SET NULL,
  verified_at timestamptz,
  rejection_reason text,
  rejection_count integer NOT NULL DEFAULT 0 CHECK (rejection_count >= 0),
  created_by_user_id uuid REFERENCES public.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.corrective_action_attachments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  action_id uuid NOT NULL REFERENCES public.corrective_actions(id) ON DELETE CASCADE,
  storage_bucket text NOT NULL DEFAULT 'b2b-safety-evidence',
  storage_path text NOT NULL,
  file_name text,
  mime_type text NOT NULL,
  file_size_bytes integer NOT NULL CHECK (file_size_bytes > 0 AND file_size_bytes <= 10485760),
  uploaded_by uuid REFERENCES public.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.corrective_action_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  action_id uuid NOT NULL REFERENCES public.corrective_actions(id) ON DELETE CASCADE,
  actor_user_id uuid REFERENCES public.users(id) ON DELETE SET NULL,
  actor_name text,
  actor_role text NOT NULL,
  from_status text,
  to_status text NOT NULL,
  comment text,
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- ----------------------------------------------------------------------------
-- 4. INDEXES
-- ----------------------------------------------------------------------------

CREATE INDEX IF NOT EXISTS corrective_actions_org_site_status_idx
  ON public.corrective_actions (organization_id, site_id, status, due_date ASC);

CREATE INDEX IF NOT EXISTS corrective_actions_report_idx
  ON public.corrective_actions (report_id);

CREATE INDEX IF NOT EXISTS corrective_actions_assignee_idx
  ON public.corrective_actions (assigned_to_user_id, status);

CREATE INDEX IF NOT EXISTS corrective_action_attachments_action_idx
  ON public.corrective_action_attachments (action_id);

CREATE INDEX IF NOT EXISTS corrective_action_events_action_created_idx
  ON public.corrective_action_events (action_id, created_at DESC);

-- ----------------------------------------------------------------------------
-- 5. ROW LEVEL SECURITY POLICIES
-- ----------------------------------------------------------------------------

ALTER TABLE public.corrective_actions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.corrective_action_attachments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.corrective_action_events ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS corrective_actions_select_policy ON public.corrective_actions;
CREATE POLICY corrective_actions_select_policy
  ON public.corrective_actions
  FOR SELECT
  TO authenticated
  USING ((select jaga_org_rls.has_site_access(organization_id, site_id)));

DROP POLICY IF EXISTS corrective_action_attachments_select_policy ON public.corrective_action_attachments;
CREATE POLICY corrective_action_attachments_select_policy
  ON public.corrective_action_attachments
  FOR SELECT
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.corrective_actions a
      WHERE a.id = corrective_action_attachments.action_id
        AND (select jaga_org_rls.has_site_access(a.organization_id, a.site_id))
    )
  );

DROP POLICY IF EXISTS corrective_action_events_select_policy ON public.corrective_action_events;
CREATE POLICY corrective_action_events_select_policy
  ON public.corrective_action_events
  FOR SELECT
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.corrective_actions a
      WHERE a.id = corrective_action_events.action_id
        AND (select jaga_org_rls.has_site_access(a.organization_id, a.site_id))
    )
  );

COMMIT;
