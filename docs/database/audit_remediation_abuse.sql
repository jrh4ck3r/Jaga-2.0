-- Source section for the consolidated handoff. No medical data or raw IPs stored.
CREATE TABLE IF NOT EXISTS jaga_master_private.security_windows (
 scope text NOT NULL CHECK(scope IN ('pin','payment','field','admin_lookup')),
 key text NOT NULL CHECK(key ~ '^[a-f0-9]{64}$'),
 attempts integer NOT NULL CHECK(attempts>0),until timestamptz NOT NULL,
 PRIMARY KEY(scope,key)
);
REVOKE ALL ON jaga_master_private.security_windows FROM PUBLIC,anon,authenticated,service_role;
GRANT SELECT,INSERT,UPDATE,DELETE ON jaga_master_private.security_windows TO service_role;
ALTER TABLE jaga_master_private.security_windows ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS service_windows ON jaga_master_private.security_windows;
CREATE POLICY service_windows ON jaga_master_private.security_windows TO service_role USING(true) WITH CHECK(true);
CREATE INDEX IF NOT EXISTS jaga_security_windows_expiry ON jaga_master_private.security_windows(until);
CREATE OR REPLACE FUNCTION public.jaga_allow_security_attempt(p_scope text,p_key text)
RETURNS boolean LANGUAGE plpgsql SECURITY INVOKER SET search_path=public,pg_temp
SET lock_timeout='2s' SET statement_timeout='3s' AS $$
DECLARE w jaga_master_private.security_windows; ceiling integer;
BEGIN
 IF current_user<>'service_role' OR coalesce(auth.role(),'')<>'service_role' THEN RAISE EXCEPTION 'Service context required' USING ERRCODE='42501'; END IF;
 IF p_scope NOT IN ('pin','payment','field','admin_lookup') OR p_key !~ '^[a-f0-9]{64}$' THEN RAISE EXCEPTION 'Invalid bucket' USING ERRCODE='22023'; END IF;
 ceiling:=CASE WHEN p_scope='admin_lookup' THEN 30 ELSE 10 END;
 -- Bounded shared state, no eviction of active attacker/legitimate limits.
 PERFORM pg_advisory_xact_lock(hashtextextended('jaga-security-capacity',0));
 DELETE FROM jaga_master_private.security_windows WHERE until<=now();
 SELECT * INTO w FROM jaga_master_private.security_windows WHERE scope=p_scope AND key=p_key FOR UPDATE;
 IF FOUND THEN
  IF w.attempts>=ceiling THEN RETURN false; END IF;
  UPDATE jaga_master_private.security_windows SET attempts=attempts+1 WHERE scope=p_scope AND key=p_key;
 ELSE
  IF (SELECT count(*) FROM jaga_master_private.security_windows)>=4096 THEN RETURN false; END IF;
  INSERT INTO jaga_master_private.security_windows(scope,key,attempts,until) VALUES(p_scope,p_key,1,now()+interval '1 minute');
 END IF;
 RETURN true;
END $$;
REVOKE ALL ON FUNCTION public.jaga_allow_security_attempt(text,text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.jaga_allow_security_attempt(text,text) TO service_role;
