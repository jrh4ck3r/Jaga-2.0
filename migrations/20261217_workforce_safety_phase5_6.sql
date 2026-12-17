-- ============================================================================
-- JAGA WORKFORCE SAFETY — PHASE 5 (MONTHLY REPORTS) + PHASE 6 (SAFETY INTELLIGENCE)
-- Migration: 20261217_workforce_safety_phase5_6.sql
--
-- Scope:
--   1. JGA-MSR-YYYYMM-XXXXX reference generator with strict execution revokes
--   2. Company-consolidated report authorization helper inside jaga_org_rls
--   3. Immutable public.monthly_safety_reports table with site/company scope checks
--   4. Performance indexes & strict RLS policies
-- ============================================================================

BEGIN;

-- ----------------------------------------------------------------------------
-- 1. MONTHLY SAFETY REPORT REFERENCE SEQUENCE & SECURITY HARDENED GENERATOR
-- ----------------------------------------------------------------------------

CREATE SEQUENCE IF NOT EXISTS public.monthly_safety_report_ref_seq START 1 INCREMENT 1;

CREATE OR REPLACE FUNCTION public.next_monthly_safety_report_ref(p_month text DEFAULT NULL)
RETURNS text
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_clean text := regexp_replace(coalesce(p_month, ''), '[^0-9]', '', 'g');
  v_ym text;
BEGIN
  IF v_clean ~ '^\d{6}$' THEN
    v_ym := v_clean;
  ELSE
    v_ym := to_char(now(), 'YYYYMM');
  END IF;

  RETURN 'JGA-MSR-' || v_ym || '-' || lpad(nextval('public.monthly_safety_report_ref_seq')::text, 5, '0');
END;
$$;

REVOKE ALL ON FUNCTION public.next_monthly_safety_report_ref(text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.next_monthly_safety_report_ref(text) TO service_role;

-- ----------------------------------------------------------------------------
-- 2. RLS HELPER FOR COMPANY-WIDE CONSOLIDATED REPORTS
-- ----------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION jaga_org_rls.can_view_company_reports(org_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, jaga_org_rls
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.organization_members m
    WHERE m.organization_id = org_id
      AND m.user_id = (select jaga_org_rls.current_app_user_id())
      AND m.status = 'active'
      AND m.role IN ('company_owner', 'safety_manager')
  );
$$;

REVOKE ALL ON FUNCTION jaga_org_rls.can_view_company_reports(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION jaga_org_rls.can_view_company_reports(uuid) TO authenticated;

-- ----------------------------------------------------------------------------
-- 3. IMMUTABLE MONTHLY SAFETY REPORTS TABLE
-- ----------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS public.monthly_safety_reports (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  reference_code text NOT NULL UNIQUE,
  organization_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  site_id uuid REFERENCES public.organization_sites(id) ON DELETE SET NULL,
  report_month text NOT NULL CHECK (report_month ~ '^\d{4}-(0[1-9]|1[0-2])$'),
  scope_type text NOT NULL CHECK (scope_type IN ('company', 'site')),
  title text NOT NULL,
  snapshot jsonb NOT NULL,
  generated_by_user_id uuid REFERENCES public.users(id) ON DELETE SET NULL,
  generated_by_name text NOT NULL,
  generated_by_role text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT monthly_safety_reports_scope_site_check CHECK (
    (scope_type = 'company' AND site_id IS NULL) OR
    (scope_type = 'site' AND site_id IS NOT NULL)
  )
);

-- ----------------------------------------------------------------------------
-- 4. INDEXES
-- ----------------------------------------------------------------------------

CREATE INDEX IF NOT EXISTS monthly_safety_reports_org_month_idx
  ON public.monthly_safety_reports (organization_id, report_month DESC, created_at DESC);

CREATE INDEX IF NOT EXISTS monthly_safety_reports_org_site_month_idx
  ON public.monthly_safety_reports (organization_id, site_id, report_month DESC);

-- ----------------------------------------------------------------------------
-- 5. ROW LEVEL SECURITY POLICIES
-- ----------------------------------------------------------------------------

ALTER TABLE public.monthly_safety_reports ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS monthly_safety_reports_select_policy ON public.monthly_safety_reports;
CREATE POLICY monthly_safety_reports_select_policy
  ON public.monthly_safety_reports
  FOR SELECT
  TO authenticated
  USING (
    (site_id IS NOT NULL AND (select jaga_org_rls.has_site_access(organization_id, site_id))) OR
    (site_id IS NULL AND (select jaga_org_rls.can_view_company_reports(organization_id)))
  );

COMMIT;
