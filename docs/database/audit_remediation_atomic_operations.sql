-- Source section for the consolidated 20261028 handoff; not an independent installer.
-- Service-only INVOKER functions: no new blanket table permissions or RLS bypass.
CREATE OR REPLACE FUNCTION public.jaga_admin_set_status(p_actor uuid,p_actor_auth uuid,p_target uuid,p_kind text,p_status text,p_request uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY INVOKER SET search_path=public,pg_temp
SET lock_timeout='3s' SET statement_timeout='10s' AS $$
DECLARE prior jsonb; result jsonb; replay jsonb; payload jsonb; s public.subscriptions; o public.orders;
BEGIN
  IF current_user<>'service_role' OR coalesce(auth.role(),'')<>'service_role' OR NOT EXISTS(
    SELECT 1 FROM public.users WHERE id=p_actor AND is_admin IS TRUE AND (id=p_actor_auth OR auth_user_id=p_actor_auth)) THEN
    RAISE EXCEPTION 'Verified administrative context required' USING ERRCODE='42501'; END IF;
  IF p_request IS NULL THEN RAISE EXCEPTION 'Request ID required' USING ERRCODE='22023'; END IF;
  payload:=jsonb_build_object('target',p_target,'kind',p_kind,'status',p_status);
  PERFORM pg_advisory_xact_lock(hashtextextended('jaga-admin-status:'||p_request,0));
  SELECT details INTO replay FROM public.admin_audit_log WHERE action='admin_status_change' AND details->>'request_id'=p_request::text;
  IF replay IS NOT NULL THEN
    IF replay->'request'<>payload OR replay->>'actor_id'<>p_actor::text THEN RAISE EXCEPTION 'Request conflict' USING ERRCODE='40001'; END IF;
    RETURN replay->'result';
  END IF;
  IF p_kind='subscription' AND p_status IN ('active','past_due','cancelled') THEN
    PERFORM 1 FROM public.users WHERE id=p_target AND is_org_placeholder IS NOT TRUE FOR UPDATE;
    IF NOT FOUND THEN RAISE EXCEPTION 'Customer unavailable' USING ERRCODE='22023'; END IF;
    SELECT * INTO s FROM public.subscriptions WHERE user_id=p_target FOR UPDATE;
    prior:=to_jsonb(s);
    INSERT INTO public.subscriptions(user_id,status,current_period_end,past_due_since,entitlement_source,payment_status)
      VALUES(p_target,p_status,now()+interval '30 days',CASE WHEN p_status='past_due' THEN now() ELSE NULL END,'admin_grant','no_payment')
    ON CONFLICT(user_id) DO UPDATE SET status=p_status,
      current_period_end=CASE WHEN p_status='active' THEN greatest(public.subscriptions.current_period_end,now()+interval '30 days') ELSE public.subscriptions.current_period_end END,
      past_due_since=CASE WHEN p_status='past_due' THEN coalesce(public.subscriptions.past_due_since,now()) WHEN p_status='active' THEN NULL ELSE public.subscriptions.past_due_since END,
      entitlement_source='admin_grant',updated_at=clock_timestamp()
    RETURNING * INTO s;
    result:=jsonb_build_object('success',true,'subscription',to_jsonb(s),'paymentCollectedCents',0);
  ELSIF p_kind='order' AND p_status IN ('pending','cancelled','shipped','delivered') THEN
    SELECT * INTO STRICT o FROM public.orders WHERE id=p_target FOR UPDATE;
    prior:=to_jsonb(o);
    -- Fulfillment is distinct from collecting a payment. Preserve legitimate
    -- legacy paid orders, without inventing CHIP proof or rewriting its ledger.
    IF (p_status IN ('shipped','delivered') AND o.status NOT IN ('paid','shipped','delivered'))
      OR (p_status='pending' AND o.status NOT IN ('pending','cancelled')) THEN
      RAISE EXCEPTION 'Unsupported fulfillment transition' USING ERRCODE='42501';
    END IF;
    UPDATE public.orders SET status=p_status,updated_at=clock_timestamp() WHERE id=p_target RETURNING * INTO o;
    result:=jsonb_build_object('success',true,'order',to_jsonb(o),'paymentCollectedCents',0,'refundIssued',false);
  ELSE RAISE EXCEPTION 'Unsupported administrative transition' USING ERRCODE='22023'; END IF;
  INSERT INTO public.admin_audit_log(admin_user_id,action,details) VALUES(p_actor,'admin_status_change',
    jsonb_build_object('actor_id',p_actor,'request_id',p_request,'request',payload,'previous_values',prior,'result',result,'payment_collected_cents',0));
  RETURN result;
END $$;
REVOKE ALL ON FUNCTION public.jaga_admin_set_status(uuid,uuid,uuid,text,text,uuid) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.jaga_admin_set_status(uuid,uuid,uuid,text,text,uuid) TO service_role;

CREATE OR REPLACE FUNCTION public.jaga_complete_registration(p_auth_user uuid,p_email text,p_full_name text,p_phone text,p_language text)
RETURNS jsonb LANGUAGE plpgsql SECURITY INVOKER SET search_path=public,pg_temp
SET lock_timeout='3s' SET statement_timeout='10s' AS $$
DECLARE u public.users;
BEGIN
  IF current_user<>'service_role' OR coalesce(auth.role(),'')<>'service_role' THEN RAISE EXCEPTION 'Service context required' USING ERRCODE='42501'; END IF;
  IF p_auth_user IS NULL OR p_language NOT IN ('en','bm') OR length(p_full_name)>200 OR length(p_phone)>64 THEN RAISE EXCEPTION 'Invalid account details' USING ERRCODE='22023'; END IF;
  PERFORM pg_advisory_xact_lock(hashtextextended('jaga-registration:'||p_auth_user,0));
  SELECT * INTO u FROM public.users WHERE id=p_auth_user OR auth_user_id=p_auth_user FOR UPDATE;
  IF NOT FOUND THEN
    INSERT INTO public.users(id,auth_user_id,email,full_name,phone,is_admin,is_org_placeholder)
      VALUES(p_auth_user,p_auth_user,p_email,p_full_name,p_phone,false,false) RETURNING * INTO u;
  END IF;
  -- Never alter existing admin/identity/consent/medical information during recovery.
  IF NOT EXISTS(SELECT 1 FROM public.profiles WHERE user_id=u.id AND deleted_at IS NULL) THEN
    INSERT INTO public.profiles(user_id,blood_type,allergies,conditions,medications,language_preference,organ_donor)
      VALUES(u.id,'Unknown','','','',p_language,false);
  END IF;
  RETURN jsonb_build_object('success',true,'user',to_jsonb(u));
END $$;
REVOKE ALL ON FUNCTION public.jaga_complete_registration(uuid,text,text,text,text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.jaga_complete_registration(uuid,text,text,text,text) TO service_role;

CREATE OR REPLACE FUNCTION public.jaga_save_profile_contacts(p_user uuid,p_profile uuid,p_patch jsonb,p_contacts jsonb)
RETURNS jsonb LANGUAGE plpgsql SECURITY INVOKER SET search_path=public,pg_temp
SET lock_timeout='3s' SET statement_timeout='10s' AS $$
DECLARE p public.profiles; contact jsonb; changes public.profiles; k text; s public.subscriptions;
BEGIN
  IF current_user<>'service_role' OR coalesce(auth.role(),'')<>'service_role' THEN RAISE EXCEPTION 'Service context required' USING ERRCODE='42501'; END IF;
  IF jsonb_typeof(p_patch) IS DISTINCT FROM 'object' OR jsonb_typeof(p_contacts) IS DISTINCT FROM 'array'
    OR jsonb_array_length(p_contacts)>10 OR p_user IS NULL OR p_profile IS NULL THEN RAISE EXCEPTION 'Invalid payload' USING ERRCODE='22023'; END IF;
  FOR k IN SELECT jsonb_object_keys(p_patch) LOOP
    IF k NOT IN ('blood_type','allergies','conditions','medications','organ_donor','doctor_contact','language_preference','is_active','is_hidden','visible_fields','profile_label',
      'medical_insurance_provider','medical_insurance_policy_number','medical_insurance_hotline','vehicle_insurance_provider','vehicle_insurance_policy_number','vehicle_insurance_hotline')
      THEN RAISE EXCEPTION 'Invalid profile field' USING ERRCODE='22023'; END IF;
    IF k IN ('is_active','is_hidden','organ_donor') AND jsonb_typeof(p_patch->k)<>'boolean' THEN RAISE EXCEPTION 'Invalid boolean' USING ERRCODE='22023'; END IF;
  END LOOP;
  -- Same user lock as administrative adjustments; serialize full replacements.
  PERFORM 1 FROM public.users WHERE id=p_user FOR UPDATE;
  SELECT * INTO STRICT p FROM public.profiles WHERE id=p_profile AND user_id=p_user AND deleted_at IS NULL FOR UPDATE;
  SELECT * INTO s FROM public.subscriptions WHERE user_id=p_user FOR UPDATE;
  IF s.status IN ('cancelled','suspended','revoked') OR (s.current_period_end IS NOT NULL AND s.current_period_end +
      CASE WHEN s.monthly_amount=39.90 THEN interval '30 days' ELSE interval '14 days' END <= now()) THEN
    RAISE EXCEPTION 'Entitlement does not permit editing' USING ERRCODE='42501';
  END IF;
  -- Validate all contacts before changing any record. Ownership/IDs are not accepted.
  FOR contact IN SELECT value FROM jsonb_array_elements(p_contacts) LOOP
    IF jsonb_typeof(contact)<>'object' OR jsonb_typeof(contact->'name') IS DISTINCT FROM 'string'
      OR nullif(btrim(contact->>'name'),'') IS NULL OR length(contact->>'name')>200
      OR jsonb_typeof(contact->'phone') IS DISTINCT FROM 'string' OR nullif(btrim(contact->>'phone'),'') IS NULL
      OR length(contact->>'phone')>64 OR contact ?| ARRAY['id','profile_id'] THEN RAISE EXCEPTION 'Invalid contact' USING ERRCODE='22023'; END IF;
  END LOOP;
  changes:=jsonb_populate_record(p,p_patch);
  UPDATE public.profiles SET blood_type=changes.blood_type,allergies=changes.allergies,conditions=changes.conditions,
    medications=changes.medications,organ_donor=changes.organ_donor,doctor_contact=changes.doctor_contact,
    language_preference=changes.language_preference,is_active=changes.is_active,is_hidden=changes.is_hidden,
    visible_fields=changes.visible_fields,profile_label=changes.profile_label,
    medical_insurance_provider=changes.medical_insurance_provider,medical_insurance_policy_number=changes.medical_insurance_policy_number,
    medical_insurance_hotline=changes.medical_insurance_hotline,vehicle_insurance_provider=changes.vehicle_insurance_provider,
    vehicle_insurance_policy_number=changes.vehicle_insurance_policy_number,vehicle_insurance_hotline=changes.vehicle_insurance_hotline,
    updated_at=clock_timestamp() WHERE id=p.id;
  DELETE FROM public.emergency_contacts WHERE profile_id=p.id;
  INSERT INTO public.emergency_contacts(profile_id,name,phone,relationship,priority_order)
    SELECT p.id,v->>'name',v->>'phone',coalesce(v->>'relationship','Contact'),ordinality::integer
    FROM jsonb_array_elements(p_contacts) WITH ORDINALITY c(v,ordinality);
  RETURN jsonb_build_object('success',true);
END $$;

CREATE OR REPLACE FUNCTION public.jaga_record_user_consent(p_user uuid,p_language text,p_version text)
RETURNS jsonb LANGUAGE plpgsql SECURITY INVOKER SET search_path=public,pg_temp
SET lock_timeout='3s' SET statement_timeout='10s' AS $$
DECLARE stamp timestamptz:=clock_timestamp(); u public.users;
BEGIN
  IF current_user<>'service_role' OR coalesce(auth.role(),'')<>'service_role' THEN RAISE EXCEPTION 'Service context required' USING ERRCODE='42501'; END IF;
  IF p_language NOT IN ('en','bm') OR p_version IS DISTINCT FROM '1.0' THEN RAISE EXCEPTION 'Invalid consent version' USING ERRCODE='22023'; END IF;
  SELECT * INTO STRICT u FROM public.users WHERE id=p_user FOR UPDATE;
  IF u.pdpa_consent_version=p_version AND u.pdpa_consent_at IS NOT NULL AND u.emergency_contact_consent_at IS NOT NULL
    AND EXISTS(SELECT 1 FROM public.user_consents WHERE user_id=p_user AND consent_type='medical_profile_disclosure' AND consent_version=p_version)
    AND EXISTS(SELECT 1 FROM public.user_consents WHERE user_id=p_user AND consent_type='emergency_contacts_permission' AND consent_version=p_version) THEN
    RETURN jsonb_build_object('success',true,'user',to_jsonb(u),'pdpa_consent_at',u.pdpa_consent_at);
  END IF;
  INSERT INTO public.user_consents(user_id,consent_type,consent_version,language,consented_at)
    VALUES(p_user,'medical_profile_disclosure',p_version,p_language,stamp),(p_user,'emergency_contacts_permission',p_version,p_language,stamp);
  UPDATE public.users SET pdpa_consent_at=stamp,pdpa_consent_version=p_version,pdpa_consent_lang=p_language,
    emergency_contact_consent_at=stamp WHERE id=p_user RETURNING * INTO u;
  RETURN jsonb_build_object('success',true,'user',to_jsonb(u),'pdpa_consent_at',stamp);
END $$;

CREATE OR REPLACE FUNCTION public.jaga_record_emergency_scan(p_profile uuid,p_scan uuid,p_ip text,p_user_agent text,p_latitude double precision,p_longitude double precision,p_location_shared boolean)
RETURNS jsonb LANGUAGE plpgsql SECURITY INVOKER SET search_path=public,pg_temp
SET lock_timeout='3s' SET statement_timeout='5s' AS $$
DECLARE p public.profiles; latest timestamptz; total bigint; located boolean; cooldown boolean; suppressed boolean;
BEGIN
  IF current_user<>'service_role' OR coalesce(auth.role(),'')<>'service_role' THEN RAISE EXCEPTION 'Service context required' USING ERRCODE='42501'; END IF;
  IF p_scan IS NULL OR p_profile IS NULL OR length(p_ip)>64 OR length(p_user_agent)>512
    OR abs(p_latitude)>90 OR abs(p_longitude)>180 THEN RAISE EXCEPTION 'Invalid scan' USING ERRCODE='22023'; END IF;
  -- Shared quota and profile reservation work across serverless instances.
  PERFORM pg_advisory_xact_lock(hashtextextended('jaga-scan-ip:'||p_ip,0));
  IF (SELECT count(*) FROM public.scans WHERE ip_address=p_ip AND scanned_at>now()-interval '1 minute')>=30 THEN
    RETURN jsonb_build_object('success',false,'code','SCAN_RATE_LIMITED','recorded',false);
  END IF;
  SELECT * INTO p FROM public.profiles WHERE id=p_profile FOR UPDATE;
  IF NOT FOUND OR p.deleted_at IS NOT NULL OR p.is_hidden IS TRUE OR p.is_active IS FALSE THEN
    RETURN jsonb_build_object('success',true,'recorded',false,'withdrawn',true);
  END IF;
  IF EXISTS(SELECT 1 FROM public.scans WHERE id=p_scan) THEN RAISE EXCEPTION 'Scan ID already used' USING ERRCODE='23505'; END IF;
  SELECT max(scanned_at),count(*),coalesce(bool_or(location_shared),false) INTO latest,total,located FROM public.scans
    WHERE profile_id=p_profile AND scanned_at>=now()-interval '24 hours';
  cooldown:=coalesce(latest>now()-interval '30 minutes',false);suppressed:=total>=5 AND NOT located;
  INSERT INTO public.scans(id,profile_id,scanned_at,ip_address,user_agent,latitude,longitude,location_shared,email_sent,sms_sent,alert_suppressed)
    VALUES(p_scan,p_profile,clock_timestamp(),p_ip,p_user_agent,p_latitude,p_longitude,p_location_shared,false,false,cooldown OR suppressed);
  RETURN jsonb_build_object('success',true,'recorded',true,'cooldownActive',cooldown,'alertSuppressed',suppressed);
END $$;
CREATE INDEX IF NOT EXISTS jaga_scans_profile_time ON public.scans(profile_id,scanned_at DESC);
CREATE INDEX IF NOT EXISTS jaga_scans_ip_time ON public.scans(ip_address,scanned_at DESC);

REVOKE ALL ON FUNCTION public.jaga_save_profile_contacts(uuid,uuid,jsonb,jsonb),public.jaga_record_user_consent(uuid,text,text),
  public.jaga_record_emergency_scan(uuid,uuid,text,text,double precision,double precision,boolean) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.jaga_save_profile_contacts(uuid,uuid,jsonb,jsonb),public.jaga_record_user_consent(uuid,text,text),
  public.jaga_record_emergency_scan(uuid,uuid,text,text,double precision,double precision,boolean) TO service_role;
