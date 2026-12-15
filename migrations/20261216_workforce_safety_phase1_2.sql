-- ============================================================================
-- JAGA WORKFORCE SAFETY — PHASE 1 + PHASE 2 + BASIC OFFICER REVIEW
-- Migration: 20261216_workforce_safety_phase1_2.sql
--
-- Scope:
--   1. Additive commercial tier + site/worker metadata columns on existing tables
--      (zero breaking changes to B2C or public emergency /s/:pin scans)
--   2. Multi-tenant Company Portal RBAC & Multi-Site management tables
--   3. Worker site assignment history (site transfers keep profile & sticker PIN)
--   4. Incident, hazard, and near-miss reporting + private photo evidence + audit events
--   5. Strict Postgres RLS policies + private helper schema + atomic RPCs
-- ============================================================================

BEGIN;

-- ----------------------------------------------------------------------------
-- 1. ADDITIVE COLUMNS ON EXISTING TABLES
-- ----------------------------------------------------------------------------

ALTER TABLE public.organizations
  ADD COLUMN IF NOT EXISTS plan_tier text NOT NULL DEFAULT 'workforce_qr',
  ADD COLUMN IF NOT EXISTS registration_number text;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'organizations_plan_tier_check'
      AND conrelid = 'public.organizations'::regclass
  ) THEN
    ALTER TABLE public.organizations
      ADD CONSTRAINT organizations_plan_tier_check
      CHECK (plan_tier IN ('workforce_qr', 'workforce_safety_pro'));
  END IF;
END $$;

ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS employee_code text,
  ADD COLUMN IF NOT EXISTS job_title text,
  ADD COLUMN IF NOT EXISTS current_site_id uuid,
  ADD COLUMN IF NOT EXISTS employment_status text NOT NULL DEFAULT 'active';

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'profiles_employment_status_check'
      AND conrelid = 'public.profiles'::regclass
  ) THEN
    ALTER TABLE public.profiles
      ADD CONSTRAINT profiles_employment_status_check
      CHECK (employment_status IN ('active', 'suspended', 'deactivated'));
  END IF;
END $$;

-- ----------------------------------------------------------------------------
-- 2. PHASE 1 TABLES — MEMBERS, SITES, SITE SCOPES & WORKER ASSIGNMENTS
-- ----------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS public.organization_members (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  role text NOT NULL CHECK (role IN (
    'company_owner',
    'safety_manager',
    'site_safety_officer',
    'site_supervisor',
    'worker'
  )),
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('invited', 'active', 'suspended')),
  invited_by uuid REFERENCES public.users(id) ON DELETE SET NULL,
  invited_at timestamptz DEFAULT now(),
  accepted_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (organization_id, user_id)
);

CREATE TABLE IF NOT EXISTS public.organization_sites (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  site_code text NOT NULL,
  name text NOT NULL,
  address text,
  description text,
  project_manager_name text,
  project_manager_phone text,
  safety_officer_member_id uuid REFERENCES public.organization_members(id) ON DELETE SET NULL,
  start_date date,
  expected_end_date date,
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'suspended', 'completed')),
  report_access_code text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (organization_id, site_code),
  UNIQUE (site_code)
);

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'profiles_current_site_id_fkey'
      AND conrelid = 'public.profiles'::regclass
  ) THEN
    ALTER TABLE public.profiles
      ADD CONSTRAINT profiles_current_site_id_fkey
      FOREIGN KEY (current_site_id) REFERENCES public.organization_sites(id) ON DELETE SET NULL;
  END IF;
END $$;

CREATE TABLE IF NOT EXISTS public.organization_member_sites (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  member_id uuid NOT NULL REFERENCES public.organization_members(id) ON DELETE CASCADE,
  site_id uuid NOT NULL REFERENCES public.organization_sites(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (member_id, site_id)
);

CREATE TABLE IF NOT EXISTS public.worker_site_assignments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  profile_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  site_id uuid NOT NULL REFERENCES public.organization_sites(id) ON DELETE RESTRICT,
  job_title text,
  assigned_at timestamptz NOT NULL DEFAULT now(),
  unassigned_at timestamptz,
  is_current boolean NOT NULL DEFAULT true,
  moved_by uuid REFERENCES public.users(id) ON DELETE SET NULL,
  move_reason text,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX IF NOT EXISTS worker_site_assignments_one_current_idx
  ON public.worker_site_assignments (profile_id)
  WHERE is_current = true;

-- ----------------------------------------------------------------------------
-- 3. PHASE 2 TABLES — SAFETY REPORTS, EVIDENCE ATTACHMENTS & AUDIT EVENTS
-- ----------------------------------------------------------------------------

CREATE SEQUENCE IF NOT EXISTS public.safety_report_ref_seq START 1 INCREMENT 1;

CREATE OR REPLACE FUNCTION public.next_safety_report_ref()
RETURNS text
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  RETURN 'JGA-INC-' || to_char(now(), 'YYYY') || '-' || lpad(nextval('public.safety_report_ref_seq')::text, 5, '0');
END;
$$;

CREATE TABLE IF NOT EXISTS public.safety_reports (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  reference_code text NOT NULL UNIQUE DEFAULT public.next_safety_report_ref(),
  organization_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  site_id uuid NOT NULL REFERENCES public.organization_sites(id) ON DELETE RESTRICT,
  category text NOT NULL CHECK (category IN (
    'accident_injury',
    'near_miss',
    'unsafe_condition',
    'equipment_hazard',
    'fire_electrical',
    'environmental',
    'procedure_violation',
    'other'
  )),
  occurred_at timestamptz NOT NULL,
  description text NOT NULL,
  reported_severity text NOT NULL CHECK (reported_severity IN ('low', 'medium', 'high', 'critical')),
  verified_severity text CHECK (verified_severity IS NULL OR verified_severity IN ('low', 'medium', 'high', 'critical')),
  immediate_action text,
  involved_profile_id uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  equipment_ref text,
  submitted_by_user_id uuid REFERENCES public.users(id) ON DELETE SET NULL,
  submitted_by_name text NOT NULL,
  submitted_by_phone text,
  submitted_by_role text NOT NULL,
  status text NOT NULL DEFAULT 'submitted' CHECK (status IN (
    'submitted',
    'under_review',
    'more_info_required',
    'verified',
    'rejected',
    'investigating',
    'action_required',
    'closed'
  )),
  reviewed_by_user_id uuid REFERENCES public.users(id) ON DELETE SET NULL,
  reviewed_at timestamptz,
  review_decision_notes text,
  closed_by_user_id uuid REFERENCES public.users(id) ON DELETE SET NULL,
  closed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.safety_report_attachments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  report_id uuid NOT NULL REFERENCES public.safety_reports(id) ON DELETE CASCADE,
  storage_bucket text NOT NULL DEFAULT 'b2b-safety-evidence',
  storage_path text NOT NULL,
  file_name text,
  mime_type text NOT NULL,
  file_size_bytes integer NOT NULL CHECK (file_size_bytes > 0 AND file_size_bytes <= 10485760),
  uploaded_by uuid REFERENCES public.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.safety_report_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  report_id uuid NOT NULL REFERENCES public.safety_reports(id) ON DELETE CASCADE,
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
-- 4. INDEXES ON FK & RLS LOOKUP COLUMNS
-- ----------------------------------------------------------------------------

CREATE INDEX IF NOT EXISTS org_members_user_org_idx
  ON public.organization_members (user_id, organization_id);

CREATE INDEX IF NOT EXISTS org_members_org_status_idx
  ON public.organization_members (organization_id, status);

CREATE INDEX IF NOT EXISTS org_sites_org_status_idx
  ON public.organization_sites (organization_id, status);

CREATE INDEX IF NOT EXISTS org_member_sites_member_site_idx
  ON public.organization_member_sites (member_id, site_id);

CREATE INDEX IF NOT EXISTS org_member_sites_org_site_idx
  ON public.organization_member_sites (organization_id, site_id);

CREATE INDEX IF NOT EXISTS worker_assignments_org_profile_idx
  ON public.worker_site_assignments (organization_id, profile_id);

CREATE INDEX IF NOT EXISTS worker_assignments_site_current_idx
  ON public.worker_site_assignments (site_id, is_current);

CREATE INDEX IF NOT EXISTS profiles_current_site_idx
  ON public.profiles (current_site_id);

CREATE INDEX IF NOT EXISTS safety_reports_org_site_status_idx
  ON public.safety_reports (organization_id, site_id, status, created_at DESC);

CREATE INDEX IF NOT EXISTS safety_report_attachments_report_idx
  ON public.safety_report_attachments (report_id);

CREATE INDEX IF NOT EXISTS safety_report_events_report_created_idx
  ON public.safety_report_events (report_id, created_at DESC);

-- ----------------------------------------------------------------------------
-- 5. PRIVATE RLS HELPER FUNCTIONS & ROW LEVEL SECURITY
-- ----------------------------------------------------------------------------

CREATE SCHEMA IF NOT EXISTS jaga_org_rls;
REVOKE ALL ON SCHEMA jaga_org_rls FROM PUBLIC, anon;

CREATE OR REPLACE FUNCTION jaga_org_rls.current_app_user_id()
RETURNS uuid
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT u.id
  FROM public.users u
  WHERE u.auth_user_id = (select auth.uid()) OR u.id = (select auth.uid())
  LIMIT 1;
$$;

CREATE OR REPLACE FUNCTION jaga_org_rls.is_active_org_member(org_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.organization_members m
    WHERE m.organization_id = org_id
      AND m.user_id = (select jaga_org_rls.current_app_user_id())
      AND m.status = 'active'
  );
$$;

CREATE OR REPLACE FUNCTION jaga_org_rls.has_site_access(org_id uuid, p_site_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.organization_members m
    LEFT JOIN public.organization_member_sites ms
      ON ms.member_id = m.id AND ms.site_id = p_site_id
    WHERE m.organization_id = org_id
      AND m.user_id = (select jaga_org_rls.current_app_user_id())
      AND m.status = 'active'
      AND (m.role = 'company_owner' OR ms.id IS NOT NULL)
  );
$$;

REVOKE ALL ON FUNCTION jaga_org_rls.current_app_user_id() FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION jaga_org_rls.is_active_org_member(uuid) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION jaga_org_rls.has_site_access(uuid, uuid) FROM PUBLIC, anon;
GRANT USAGE ON SCHEMA jaga_org_rls TO authenticated;
GRANT EXECUTE ON FUNCTION jaga_org_rls.current_app_user_id() TO authenticated;
GRANT EXECUTE ON FUNCTION jaga_org_rls.is_active_org_member(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION jaga_org_rls.has_site_access(uuid, uuid) TO authenticated;

ALTER TABLE public.organization_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.organization_sites ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.organization_member_sites ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.worker_site_assignments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.safety_reports ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.safety_report_attachments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.safety_report_events ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS org_members_select_policy ON public.organization_members;
CREATE POLICY org_members_select_policy
  ON public.organization_members
  FOR SELECT
  TO authenticated
  USING ((select jaga_org_rls.is_active_org_member(organization_id)));

DROP POLICY IF EXISTS org_sites_select_policy ON public.organization_sites;
CREATE POLICY org_sites_select_policy
  ON public.organization_sites
  FOR SELECT
  TO authenticated
  USING ((select jaga_org_rls.has_site_access(organization_id, id)));

DROP POLICY IF EXISTS org_member_sites_select_policy ON public.organization_member_sites;
CREATE POLICY org_member_sites_select_policy
  ON public.organization_member_sites
  FOR SELECT
  TO authenticated
  USING ((select jaga_org_rls.is_active_org_member(organization_id)));

DROP POLICY IF EXISTS worker_site_assignments_select_policy ON public.worker_site_assignments;
CREATE POLICY worker_site_assignments_select_policy
  ON public.worker_site_assignments
  FOR SELECT
  TO authenticated
  USING ((select jaga_org_rls.has_site_access(organization_id, site_id)));

DROP POLICY IF EXISTS safety_reports_select_policy ON public.safety_reports;
CREATE POLICY safety_reports_select_policy
  ON public.safety_reports
  FOR SELECT
  TO authenticated
  USING ((select jaga_org_rls.has_site_access(organization_id, site_id)));

DROP POLICY IF EXISTS safety_report_attachments_select_policy ON public.safety_report_attachments;
CREATE POLICY safety_report_attachments_select_policy
  ON public.safety_report_attachments
  FOR SELECT
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.safety_reports r
      WHERE r.id = safety_report_attachments.report_id
        AND (select jaga_org_rls.has_site_access(r.organization_id, r.site_id))
    )
  );

DROP POLICY IF EXISTS safety_report_events_select_policy ON public.safety_report_events;
CREATE POLICY safety_report_events_select_policy
  ON public.safety_report_events
  FOR SELECT
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.safety_reports r
      WHERE r.id = safety_report_events.report_id
        AND (select jaga_org_rls.has_site_access(r.organization_id, r.site_id))
    )
  );

-- ----------------------------------------------------------------------------
-- 6. PRIVATE STORAGE BUCKET FOR EVIDENCE PHOTOS & DOCUMENTS
-- ----------------------------------------------------------------------------

INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'b2b-safety-evidence',
  'b2b-safety-evidence',
  false,
  10485760,
  ARRAY['image/jpeg', 'image/png', 'image/webp', 'application/pdf']
)
ON CONFLICT (id) DO NOTHING;

-- ----------------------------------------------------------------------------
-- 7. ATOMIC RPCs — WORKER SITE TRANSFER & SAFE DEACTIVATION / RETIREMENT
-- ----------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.org_transfer_worker_site(
  p_organization_id uuid,
  p_profile_id uuid,
  p_new_site_id uuid,
  p_job_title text DEFAULT NULL,
  p_actor_user_id uuid DEFAULT NULL,
  p_reason text DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_worker RECORD;
  v_site RECORD;
  v_now timestamptz := now();
  v_new_assignment_id uuid;
BEGIN
  SELECT id, organization_id, full_name, job_title
  INTO v_worker
  FROM public.profiles
  WHERE id = p_profile_id
    AND deleted_at IS NULL
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Worker profile not found';
  END IF;

  IF v_worker.organization_id IS DISTINCT FROM p_organization_id THEN
    RAISE EXCEPTION 'Cross-organization transfer rejected';
  END IF;

  SELECT id, organization_id, name, site_code, status
  INTO v_site
  FROM public.organization_sites
  WHERE id = p_new_site_id
    AND organization_id = p_organization_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Target site does not belong to organization';
  END IF;

  IF v_site.status = 'completed' THEN
    RAISE EXCEPTION 'Cannot assign worker to a completed site';
  END IF;

  UPDATE public.worker_site_assignments
  SET is_current = false,
      unassigned_at = v_now
  WHERE profile_id = p_profile_id
    AND is_current = true;

  INSERT INTO public.worker_site_assignments (
    organization_id,
    profile_id,
    site_id,
    job_title,
    assigned_at,
    is_current,
    moved_by,
    move_reason
  )
  VALUES (
    p_organization_id,
    p_profile_id,
    p_new_site_id,
    COALESCE(NULLIF(btrim(p_job_title), ''), v_worker.job_title),
    v_now,
    true,
    p_actor_user_id,
    NULLIF(btrim(COALESCE(p_reason, '')), '')
  )
  RETURNING id INTO v_new_assignment_id;

  UPDATE public.profiles
  SET current_site_id = p_new_site_id,
      site_location = v_site.name,
      job_title = COALESCE(NULLIF(btrim(p_job_title), ''), job_title),
      updated_at = v_now
  WHERE id = p_profile_id
    AND organization_id = p_organization_id;

  RETURN jsonb_build_object(
    'assignment_id', v_new_assignment_id,
    'profile_id', p_profile_id,
    'site_id', v_site.id,
    'site_name', v_site.name,
    'transferred_at', v_now
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.org_deactivate_worker(
  p_organization_id uuid,
  p_profile_id uuid,
  p_actor_user_id uuid DEFAULT NULL,
  p_actor_email text DEFAULT 'org_member',
  p_status text DEFAULT 'deactivated',
  p_reason text DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_worker RECORD;
  v_sticker RECORD;
  v_now timestamptz := now();
  v_retired_pins text[] := ARRAY[]::text[];
BEGIN
  IF p_status NOT IN ('suspended', 'deactivated') THEN
    RAISE EXCEPTION 'Invalid worker deactivation status';
  END IF;

  SELECT id, organization_id, full_name
  INTO v_worker
  FROM public.profiles
  WHERE id = p_profile_id
    AND deleted_at IS NULL
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Worker profile not found';
  END IF;

  IF v_worker.organization_id IS DISTINCT FROM p_organization_id THEN
    RAISE EXCEPTION 'Cross-organization deactivation rejected';
  END IF;

  IF p_status = 'suspended' THEN
    UPDATE public.profiles
    SET employment_status = 'suspended',
        updated_at = v_now
    WHERE id = p_profile_id
      AND organization_id = p_organization_id;
  ELSE
    FOR v_sticker IN
      SELECT id, pin, batch_id
      FROM public.stickers
      WHERE profile_id = p_profile_id
    LOOP
      v_retired_pins := array_append(v_retired_pins, v_sticker.pin);

      UPDATE public.stickers
      SET profile_id = NULL,
          status = 'disabled'
      WHERE id = v_sticker.id;

      INSERT INTO public.retired_sticker_identifiers (
        original_sticker_id,
        pin,
        batch_id,
        category,
        reason,
        retired_at,
        metadata
      )
      VALUES (
        v_sticker.id,
        v_sticker.pin,
        v_sticker.batch_id,
        'b2b_worker_deactivated',
        COALESCE(NULLIF(btrim(COALESCE(p_reason, '')), ''), 'Worker deactivated from organization roster'),
        v_now,
        jsonb_build_object(
          'organization_id', p_organization_id,
          'profile_id', p_profile_id,
          'actor_email', p_actor_email
        )
      );
    END LOOP;

    UPDATE public.worker_site_assignments
    SET is_current = false,
        unassigned_at = v_now
    WHERE profile_id = p_profile_id
      AND is_current = true;

    UPDATE public.profiles
    SET employment_status = 'deactivated',
        is_active = false,
        deleted_at = v_now,
        updated_at = v_now
    WHERE id = p_profile_id
      AND organization_id = p_organization_id;
  END IF;

  INSERT INTO public.admin_audit_log (
    admin_user_id,
    action,
    target_user_id,
    details,
    created_at
  )
  VALUES (
    p_actor_user_id,
    'org_worker_' || p_status,
    NULL,
    jsonb_build_object(
      'actor_email', COALESCE(p_actor_email, 'org_member'),
      'organization_id', p_organization_id,
      'profile_id', p_profile_id,
      'full_name', v_worker.full_name,
      'status', p_status,
      'retired_pins', v_retired_pins,
      'reason', COALESCE(NULLIF(btrim(COALESCE(p_reason, '')), ''), 'Roster status update')
    ),
    v_now
  );

  RETURN jsonb_build_object(
    'profile_id', p_profile_id,
    'status', p_status,
    'retired_pins', v_retired_pins,
    'updated_at', v_now
  );
END;
$$;

REVOKE ALL ON FUNCTION public.next_safety_report_ref() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.org_transfer_worker_site(uuid, uuid, uuid, text, uuid, text) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.org_deactivate_worker(uuid, uuid, uuid, text, text, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.next_safety_report_ref() TO service_role;
GRANT EXECUTE ON FUNCTION public.org_transfer_worker_site(uuid, uuid, uuid, text, uuid, text) TO service_role;
GRANT EXECUTE ON FUNCTION public.org_deactivate_worker(uuid, uuid, uuid, text, text, text) TO service_role;

COMMIT;
