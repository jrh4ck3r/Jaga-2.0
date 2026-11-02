-- Antigravity review handoff. NOT applied by Codex to connected Supabase.
-- Requires the existing columns confirmed in PostgREST metadata on 2026-10-27.
-- No table recreation, customer backfill, payment writes or RLS changes.
BEGIN;

CREATE OR REPLACE FUNCTION public.jaga_master_assert_actor(p_actor uuid, p_actor_auth uuid)
RETURNS void LANGUAGE plpgsql SECURITY INVOKER SET search_path = public, pg_temp AS $$
BEGIN
  IF current_user <> 'service_role' OR coalesce(auth.role(), '') <> 'service_role' THEN
    RAISE EXCEPTION 'Service-only operation' USING ERRCODE = '42501';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.users WHERE id = p_actor AND is_admin IS TRUE
      AND (id = p_actor_auth OR auth_user_id = p_actor_auth)) THEN
    RAISE EXCEPTION 'Invalid administrative actor' USING ERRCODE = '42501';
  END IF;
END $$;

CREATE OR REPLACE FUNCTION public.jaga_master_organization_dependencies(p_organization uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY INVOKER SET search_path = public, pg_temp AS $$
DECLARE o public.organizations; c jsonb; blocked boolean; dependency record; n bigint; additional bigint := 0;
BEGIN
  IF current_user <> 'service_role' OR coalesce(auth.role(), '') <> 'service_role' THEN
    RAISE EXCEPTION 'Service-only operation' USING ERRCODE = '42501';
  END IF;
  SELECT * INTO STRICT o FROM public.organizations WHERE id = p_organization;
  -- Discover other FK children too. Unknown dependencies are retained, never
  -- silently cascaded away by an organization deletion.
  FOR dependency IN SELECT conrelid::regclass AS relation, conkey FROM pg_constraint
    WHERE contype = 'f' AND confrelid = 'public.organizations'::regclass
      AND conrelid NOT IN ('public.profiles'::regclass, 'public.stickers'::regclass,
        'public.quotations'::regclass, 'public.field_collections'::regclass, 'public.chip_payments'::regclass)
  LOOP
    IF cardinality(dependency.conkey) <> 1 THEN additional := additional + 1;
    ELSE
      EXECUTE format('SELECT count(*) FROM %s WHERE %I = $1', dependency.relation,
        (SELECT attname FROM pg_attribute WHERE attrelid = dependency.relation AND attnum = dependency.conkey[1]))
        INTO n USING o.id;
      additional := additional + n;
    END IF;
  END LOOP;
  SELECT jsonb_build_object(
    'workersCount', (SELECT count(*) FROM public.profiles WHERE organization_id = o.id),
    'stickersCount', (SELECT count(*) FROM public.stickers WHERE organization_id = o.id
      OR profile_id IN (SELECT id FROM public.profiles WHERE organization_id = o.id)),
    'quotationsCount', (SELECT count(*) FROM public.quotations WHERE organization_id = o.id),
    'fieldCollectionsCount', (SELECT count(*) FROM public.field_collections WHERE organization_id = o.id),
    'documentsCount', (SELECT count(*) FROM public.corporate_document_snapshots WHERE
      snapshot #>> '{document,legal,organizationId}' = o.id::text OR
      snapshot #>> '{document,workforce,organizationReference}' = o.id::text OR
      snapshot #>> '{document,legal,values,organization_name}' = o.name OR
      split_part(snapshot #>> '{document,recipient}', E'\n', 1) = o.name),
    'paymentsCount', (SELECT count(*) FROM public.chip_payments WHERE organization_id = o.id
      OR profile_id IN (SELECT id FROM public.profiles WHERE organization_id = o.id)),
    'ordersCount', (SELECT count(*) FROM public.orders WHERE id IN (
      SELECT order_id FROM public.stickers WHERE organization_id = o.id OR profile_id IN
        (SELECT id FROM public.profiles WHERE organization_id = o.id)
      UNION SELECT order_id FROM public.chip_payments WHERE organization_id = o.id)),
    'auditRecordsRetained', (SELECT count(*) FROM public.admin_audit_log WHERE details->>'target_id' = o.id::text),
    'additionalDependenciesCount', additional
  ) INTO c;
  SELECT EXISTS (SELECT 1 FROM jsonb_each_text(c) e WHERE e.key <> 'auditRecordsRetained' AND e.value::bigint > 0) INTO blocked;
  RETURN jsonb_build_object('success', true, 'organization', to_jsonb(o),
    'canPermanentlyDelete', NOT blocked, 'canArchive', true,
    'retentionReason', CASE WHEN blocked THEN 'Linked records must be retained. Archive instead / Rekod berkaitan mesti disimpan. Sila arkibkan.' END) || c;
END $$;

CREATE OR REPLACE FUNCTION public.jaga_master_organization_lifecycle(
  p_actor uuid, p_actor_auth uuid, p_organization uuid, p_action text,
  p_confirm_name text, p_reason text, p_request_id uuid
) RETURNS jsonb LANGUAGE plpgsql SECURITY INVOKER SET search_path = public, pg_temp
SET lock_timeout = '3s' SET statement_timeout = '10s' AS $$
DECLARE o public.organizations; report jsonb; replay jsonb; result jsonb; request jsonb; prior_status text;
BEGIN
  PERFORM public.jaga_master_assert_actor(p_actor, p_actor_auth);
  IF p_action IS NULL OR p_action NOT IN ('archive', 'restore', 'delete') OR nullif(btrim(p_reason), '') IS NULL
    OR length(p_reason) > 1000 OR p_request_id IS NULL THEN RAISE EXCEPTION 'Invalid lifecycle request'; END IF;
  request := jsonb_build_object('organization', p_organization, 'action', p_action, 'name', p_confirm_name, 'reason', p_reason);
  PERFORM pg_advisory_xact_lock(hashtextextended('jaga-master-request:' || p_request_id, 0));
  SELECT details INTO replay FROM public.admin_audit_log WHERE action = 'master_admin_organization_lifecycle'
    AND details->>'request_id' = p_request_id::text;
  IF replay IS NOT NULL THEN
    IF replay->'request' <> request OR replay->>'actor_id' <> p_actor::text THEN RAISE EXCEPTION 'Idempotency conflict'; END IF;
    RETURN replay->'result';
  END IF;
  -- The rare permanent-delete operation freezes every dependency relation while
  -- checking JSON snapshot references as well as FK links. No partial cascades.
  IF p_action = 'delete' THEN
    LOCK TABLE public.organizations, public.profiles, public.stickers, public.quotations,
      public.field_collections, public.corporate_document_snapshots, public.orders, public.chip_payments IN SHARE ROW EXCLUSIVE MODE;
  END IF;
  SELECT * INTO STRICT o FROM public.organizations WHERE id = p_organization FOR UPDATE;
  IF p_confirm_name IS DISTINCT FROM o.name THEN RAISE EXCEPTION 'Organization name confirmation mismatch'; END IF;
  IF p_action = 'delete' THEN
    report := public.jaga_master_organization_dependencies(o.id);
    IF (report->>'canPermanentlyDelete')::boolean IS NOT TRUE THEN RAISE EXCEPTION 'Dependencies retained; archive instead'; END IF;
    DELETE FROM public.organizations WHERE id = o.id;
    result := jsonb_build_object('success', true, 'deletedOrganizationId', o.id);
  ELSIF p_action = 'archive' THEN
    UPDATE public.organizations SET status = 'archived' WHERE id = o.id;
    result := jsonb_build_object('success', true, 'organization', to_jsonb(o) || '{"status":"archived"}'::jsonb);
  ELSE
    IF o.status <> 'archived' THEN RAISE EXCEPTION 'Only an archived organization can be restored'; END IF;
    SELECT details #>> '{previous_values,status}' INTO prior_status FROM public.admin_audit_log
      WHERE action = 'master_admin_organization_lifecycle' AND details->>'target_id' = o.id::text
      AND details #>> '{request,action}' = 'archive' AND details #>> '{previous_values,status}' <> 'archived'
      ORDER BY created_at DESC LIMIT 1;
    -- Never infer that an old archived organization was authorized to be active.
    prior_status := CASE WHEN prior_status IN ('active', 'suspended', 'ended') THEN prior_status ELSE 'suspended' END;
    UPDATE public.organizations SET status = prior_status WHERE id = o.id;
    result := jsonb_build_object('success', true, 'organization', to_jsonb(o) || jsonb_build_object('status', prior_status));
  END IF;
  INSERT INTO public.admin_audit_log(admin_user_id, action, details) VALUES (p_actor, 'master_admin_organization_lifecycle',
    jsonb_build_object('actor_id', p_actor, 'actor_role', 'master_admin', 'target_entity', 'organization', 'target_id', o.id,
      'request_id', p_request_id, 'request', request, 'reason', p_reason, 'previous_values', to_jsonb(o), 'result', result));
  RETURN result;
END $$;

CREATE OR REPLACE FUNCTION public.jaga_master_adjust_subscription(
  p_actor uuid, p_actor_auth uuid, p_user uuid, p_action text, p_days integer,
  p_expiry timestamptz, p_reason text, p_request_id uuid, p_expected_updated_at timestamptz
) RETURNS jsonb LANGUAGE plpgsql SECURITY INVOKER SET search_path = public, pg_temp
SET lock_timeout = '3s' SET statement_timeout = '10s' AS $$
DECLARE s public.subscriptions; previous jsonb; replay jsonb; request jsonb; result jsonb;
  ending timestamptz; state text; source text; rate numeric; due timestamptz; existing boolean;
BEGIN
  PERFORM public.jaga_master_assert_actor(p_actor, p_actor_auth);
  IF nullif(btrim(p_reason), '') IS NULL OR length(p_reason) > 1000 OR p_request_id IS NULL THEN RAISE EXCEPTION 'Reason and request ID required'; END IF;
  IF p_action IS NULL OR p_action NOT IN ('grant_annual','grant_monthly','grant_complimentary','custom_duration','activate','extend_days','shorten_days','correct_expiry','suspend','revoke') THEN RAISE EXCEPTION 'Invalid action'; END IF;
  IF p_action IN ('grant_complimentary','custom_duration','extend_days','shorten_days') AND (p_days IS NULL OR p_days < 1 OR p_days > 3650) THEN RAISE EXCEPTION 'Invalid duration'; END IF;
  IF p_action = 'correct_expiry' AND (p_expiry IS NULL OR NOT isfinite(p_expiry)) THEN RAISE EXCEPTION 'Invalid expiry'; END IF;
  request := jsonb_build_object('user',p_user,'action',p_action,'days',p_days,'expiry',p_expiry,'reason',p_reason,'expected_updated_at',p_expected_updated_at);
  PERFORM pg_advisory_xact_lock(hashtextextended('jaga-master-request:' || p_request_id, 0));
  SELECT details INTO replay FROM public.admin_audit_log WHERE action = 'master_admin_subscription_adjust' AND details->>'request_id' = p_request_id::text;
  IF replay IS NOT NULL THEN
    IF replay->'request' <> request OR replay->>'actor_id' <> p_actor::text THEN RAISE EXCEPTION 'Idempotency conflict'; END IF;
    RETURN replay->'result';
  END IF;
  PERFORM 1 FROM public.users WHERE id = p_user AND coalesce(is_org_placeholder, false) IS FALSE FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'User not found'; END IF;
  -- Shared subscription row locking serializes with payment fulfilment updates.
  SELECT * INTO s FROM public.subscriptions WHERE user_id = p_user FOR UPDATE;
  existing := FOUND;
  IF (existing AND s.updated_at IS DISTINCT FROM p_expected_updated_at) OR (NOT existing AND p_expected_updated_at IS NOT NULL) THEN RAISE EXCEPTION 'Stale entitlement; refresh before retrying'; END IF;
  previous := CASE WHEN existing THEN to_jsonb(s) ELSE NULL END;
  IF NOT existing AND p_action IN ('shorten_days','suspend','revoke','extend_days') THEN RAISE EXCEPTION 'No existing entitlement'; END IF;
  ending := coalesce(s.current_period_end, now()); state := coalesce(s.status, 'active');
  rate := coalesce(s.monthly_amount, 3.99); due := s.past_due_since; source := 'admin_grant';
  CASE p_action
    WHEN 'grant_annual' THEN ending := greatest(ending, now()) + interval '365 days'; rate := 39.90; state := 'active'; due := NULL;
    WHEN 'grant_monthly' THEN ending := greatest(ending, now()) + interval '30 days'; rate := 3.99; state := 'active'; due := NULL;
    WHEN 'grant_complimentary' THEN ending := greatest(ending, now()) + make_interval(days=>p_days); rate := CASE WHEN p_days=365 THEN 39.90 ELSE 0 END; source := 'complimentary_grant'; state := 'active'; due := NULL;
    WHEN 'custom_duration' THEN ending := now() + make_interval(days=>p_days); state := 'active'; due := NULL;
    WHEN 'activate' THEN ending := CASE WHEN ending <= now() THEN now() + interval '30 days' ELSE ending END; state := 'active'; due := NULL;
    WHEN 'extend_days' THEN ending := greatest(ending, now()) + make_interval(days=>p_days); state := 'active'; due := NULL;
    WHEN 'shorten_days' THEN ending := ending - make_interval(days=>p_days); state := CASE WHEN ending <= now() THEN 'past_due' ELSE state END; due := CASE WHEN ending <= now() THEN ending ELSE due END;
    WHEN 'correct_expiry' THEN ending := p_expiry; state := CASE WHEN ending <= now() THEN 'past_due' ELSE 'active' END; due := CASE WHEN ending <= now() THEN ending ELSE NULL END;
    WHEN 'suspend' THEN state := 'suspended';
    WHEN 'revoke' THEN state := 'revoked';
  END CASE;
  IF existing THEN
    UPDATE public.subscriptions SET status=state, current_period_end=ending, monthly_amount=rate,
      past_due_since=due, entitlement_source=source, admin_notes=p_reason, updated_at=clock_timestamp()
      WHERE id=s.id RETURNING * INTO s;
  ELSE
    INSERT INTO public.subscriptions(user_id,status,current_period_end,monthly_amount,past_due_since,entitlement_source,payment_status,admin_notes)
      VALUES(p_user,state,ending,rate,due,source,'no_payment',p_reason) RETURNING * INTO s;
  END IF;
  -- Existing payment evidence is untouched, including failed/test transactions.
  result := jsonb_build_object('success',true,'subscription',to_jsonb(s),'paymentCollectedCents',0);
  INSERT INTO public.admin_audit_log(admin_user_id,action,target_user_id,details) VALUES(p_actor,'master_admin_subscription_adjust',p_user,
    jsonb_build_object('actor_id',p_actor,'actor_role','master_admin','target_entity','subscription','target_id',p_user,
      'request_id',p_request_id,'request',request,'reason',p_reason,'previous_values',previous,'result',result,
      'payment_collected_cents',0,'reference_price_cents',CASE WHEN p_action='grant_annual' THEN 3990 ELSE (rate*100)::integer END,
      'coverage_days',CASE WHEN p_action='grant_annual' THEN 365 ELSE p_days END,'grace_days',CASE WHEN rate=39.90 THEN 30 ELSE 14 END));
  RETURN result;
END $$;

REVOKE ALL ON FUNCTION public.jaga_master_assert_actor(uuid,uuid) FROM PUBLIC,anon,authenticated;
REVOKE ALL ON FUNCTION public.jaga_master_organization_dependencies(uuid) FROM PUBLIC,anon,authenticated;
REVOKE ALL ON FUNCTION public.jaga_master_organization_lifecycle(uuid,uuid,uuid,text,text,text,uuid) FROM PUBLIC,anon,authenticated;
REVOKE ALL ON FUNCTION public.jaga_master_adjust_subscription(uuid,uuid,uuid,text,integer,timestamptz,text,uuid,timestamptz) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.jaga_master_assert_actor(uuid,uuid),
  public.jaga_master_organization_dependencies(uuid),
  public.jaga_master_organization_lifecycle(uuid,uuid,uuid,text,text,text,uuid),
  public.jaga_master_adjust_subscription(uuid,uuid,uuid,text,integer,timestamptz,text,uuid,timestamptz) TO service_role;
COMMIT;
