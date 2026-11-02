-- ANTIGRAVITY REVIEW ONLY. NOT APPLIED TO CONNECTED SUPABASE.
-- Prerequisites: reviewed atomic_controls + organization_deletion_v2 behavior.
-- Do NOT apply the unconditional *_final.sql over the reviewed v2 functions.
BEGIN;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_proc WHERE oid=to_regprocedure('public.jaga_master_delete_organization(uuid,uuid,uuid,text,text,uuid,text)')
      AND NOT prosecdef AND position('DELETE_PLAN_CHANGED' in prosrc)>0)
    OR NOT EXISTS (SELECT 1 FROM pg_proc WHERE oid=to_regprocedure('public.jaga_master_organization_deletion_plan(uuid)')
      AND NOT prosecdef AND position('retainedReferences' in prosrc)>0) THEN
    RAISE EXCEPTION 'Restore reviewed transactional deletion_v2 functions before founder binding';
  END IF;
END $$;
CREATE SCHEMA IF NOT EXISTS jaga_master_private;
REVOKE ALL ON SCHEMA jaga_master_private FROM PUBLIC,anon,authenticated,service_role;
GRANT USAGE ON SCHEMA jaga_master_private TO service_role;
CREATE TABLE IF NOT EXISTS jaga_master_private.founder_identity (
  singleton boolean PRIMARY KEY DEFAULT true CHECK(singleton),
  public_user_id uuid NOT NULL UNIQUE REFERENCES public.users(id),
  auth_user_id uuid NOT NULL UNIQUE
);
REVOKE ALL ON jaga_master_private.founder_identity FROM PUBLIC,anon,authenticated,service_role;
GRANT SELECT ON jaga_master_private.founder_identity TO service_role;
ALTER TABLE jaga_master_private.founder_identity ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS service_identity_read ON jaga_master_private.founder_identity;
CREATE POLICY service_identity_read ON jaga_master_private.founder_identity FOR SELECT TO service_role USING(true);
-- OWNER-ONLY PROVISIONING REQUIRED AFTER VERIFIED IDENTITY REVIEW.
-- Insert exactly one verified public/Auth UUID pair using the SQL owner. No
-- identity is inferred from admin flags, request parameters or session_user.
-- INSERT INTO jaga_master_private.founder_identity(public_user_id,auth_user_id)
-- VALUES ('<verified public UUID>','<verified Auth UUID>');
-- Empty/unprovisioned configuration disables all actor-checked master writes.

CREATE OR REPLACE FUNCTION public.jaga_master_assert_actor(p_actor uuid,p_actor_auth uuid)
RETURNS void LANGUAGE plpgsql SECURITY INVOKER SET search_path=public,pg_temp AS $$
BEGIN
  IF current_user<>'service_role' OR coalesce(auth.role(),'')<>'service_role'
    OR NOT EXISTS (SELECT 1 FROM jaga_master_private.founder_identity f JOIN public.users u ON u.id=f.public_user_id
      WHERE f.singleton AND f.public_user_id=p_actor AND f.auth_user_id=p_actor_auth AND u.is_admin IS TRUE
        AND (u.id=f.auth_user_id OR u.auth_user_id=f.auth_user_id)) THEN
    RAISE EXCEPTION 'Verified founder service context required' USING ERRCODE='42501';
  END IF;
END $$;
-- A legacy dependency wrapper must not turn an invoker call into owner context.
ALTER FUNCTION public.jaga_master_organization_dependencies(uuid) SECURITY INVOKER;

CREATE OR REPLACE FUNCTION public.jaga_master_security_capabilities()
RETURNS jsonb LANGUAGE plpgsql SECURITY INVOKER SET search_path=public,pg_temp AS $$
BEGIN
  IF current_user<>'service_role' OR coalesce(auth.role(),'')<>'service_role' THEN
    RAISE EXCEPTION 'Service-only operation' USING ERRCODE='42501';
  END IF;
  RETURN jsonb_build_object('version',1,'founderBound',EXISTS (
    SELECT 1 FROM jaga_master_private.founder_identity f JOIN public.users u ON u.id=f.public_user_id
    WHERE f.singleton AND u.is_admin IS TRUE AND (u.id=f.auth_user_id OR u.auth_user_id=f.auth_user_id)));
END $$;
REVOKE ALL ON FUNCTION public.jaga_master_assert_actor(uuid,uuid),public.jaga_master_security_capabilities() FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.jaga_master_assert_actor(uuid,uuid),public.jaga_master_security_capabilities() TO service_role;
NOTIFY pgrst,'reload schema';
COMMIT;
