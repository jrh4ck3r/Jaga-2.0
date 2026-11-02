-- Follow-up to master_admin_atomic_controls.sql. Review/apply in isolation first.
-- NOT executed against connected Supabase by Codex. No table/RLS changes.
-- Retention policy: no user, medical, consent, payment, order, document or audit
-- rows are destroyed. Organization membership is removed; issued QR rows remain
-- disabled so an old physical sticker cannot become claimable again.
BEGIN;

CREATE OR REPLACE FUNCTION public.jaga_master_organization_deletion_plan(p_organization uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY INVOKER SET search_path = public, pg_temp
SET lock_timeout='3s' SET statement_timeout='10s' AS $$
DECLARE
  report jsonb; profiles_plan jsonb; stickers_plan jsonb; steps jsonb := '[]';
  blockers jsonb := '[]'; dependency record; n bigint; archived bigint;
  preserved bigint; ids jsonb; fingerprint jsonb := '[]'; unknown_identity bigint;
  o public.organizations; additional bigint:=0;
BEGIN
  IF current_user<>'service_role' OR coalesce(auth.role(),'')<>'service_role' THEN
    RAISE EXCEPTION 'Service-only operation' USING ERRCODE='42501';
  END IF;
  SELECT * INTO STRICT o FROM public.organizations WHERE id=p_organization;
  SELECT jsonb_build_object('success',true,'organization',to_jsonb(o),'canArchive',true,
    'workersCount',(SELECT count(*) FROM public.profiles WHERE organization_id=o.id),
    'stickersCount',(SELECT count(*) FROM public.stickers WHERE organization_id=o.id OR profile_id IN (SELECT id FROM public.profiles WHERE organization_id=o.id)),
    'quotationsCount',(SELECT count(*) FROM public.quotations WHERE organization_id=o.id),
    'fieldCollectionsCount',(SELECT count(*) FROM public.field_collections WHERE organization_id=o.id),
    'documentsCount',(SELECT count(*) FROM public.corporate_document_snapshots WHERE
      snapshot #>> '{document,legal,organizationId}'=o.id::text OR
      snapshot #>> '{document,workforce,organizationReference}'=o.id::text OR
      snapshot #>> '{document,legal,values,organization_name}'=o.name OR
      split_part(snapshot #>> '{document,recipient}',E'\n',1)=o.name),
    'paymentsCount',(SELECT count(*) FROM public.chip_payments WHERE organization_id=o.id OR profile_id IN (SELECT id FROM public.profiles WHERE organization_id=o.id)),
    'ordersCount',(SELECT count(*) FROM public.orders WHERE id IN (
      SELECT order_id FROM public.stickers WHERE organization_id=o.id OR profile_id IN (SELECT id FROM public.profiles WHERE organization_id=o.id)
      UNION SELECT order_id FROM public.chip_payments WHERE organization_id=o.id)),
    'auditRecordsRetained',(SELECT count(*) FROM public.admin_audit_log WHERE details->>'target_id'=o.id::text)
  ) INTO report;
  SELECT coalesce(jsonb_agg(jsonb_build_object('id', p.id, 'user', p.user_id,
    'updated', p.updated_at, 'archive', p.user_id IS NULL OR
      (u.is_org_placeholder IS TRUE AND u.auth_user_id IS NULL)) ORDER BY p.id), '[]')
    INTO profiles_plan FROM public.profiles p LEFT JOIN public.users u ON u.id=p.user_id
    WHERE p.organization_id=p_organization;
  -- Never infer that a legacy Auth-backed user is organization-owned simply
  -- because auth_user_id is null. Unknown ownership blocks archival.
  SELECT count(*) INTO unknown_identity FROM public.profiles p JOIN public.users u ON u.id=p.user_id
    WHERE p.organization_id=p_organization AND u.is_org_placeholder IS TRUE AND u.auth_user_id IS NULL;
  IF unknown_identity > 0 THEN
    IF to_regclass('auth.users') IS NULL OR NOT has_table_privilege(current_user, 'auth.users', 'SELECT') THEN
      blockers := blockers || jsonb_build_array(jsonb_build_object('table','profiles','column','user_id',
        'count',unknown_identity,'reason','identity_review'));
    ELSE
      -- Keep independently authenticated users and their emergency information.
      SELECT coalesce(jsonb_agg(CASE WHEN EXISTS (SELECT 1 FROM auth.users a WHERE a.id=(v->>'user')::uuid)
        THEN jsonb_set(v,'{archive}','false') ELSE v END ORDER BY v->>'id'),'[]')
        INTO profiles_plan FROM jsonb_array_elements(profiles_plan) v;
    END IF;
  END IF;
  SELECT count(*) FILTER (WHERE (v->>'archive')::boolean), count(*) FILTER (WHERE NOT (v->>'archive')::boolean)
    INTO archived,preserved FROM jsonb_array_elements(profiles_plan) v;
  SELECT coalesce(jsonb_agg(jsonb_build_object('id',s.id,'profile',s.profile_id,'status',s.status,
    'organization',s.organization_id,'order',s.order_id) ORDER BY s.id),'[]') INTO stickers_plan
    FROM public.stickers s WHERE s.organization_id=p_organization OR
      (s.organization_id IS NULL AND s.profile_id IN
        (SELECT (v->>'id')::uuid FROM jsonb_array_elements(profiles_plan) v WHERE (v->>'archive')::boolean));
  -- A sticker belonging to another organization must never be silently revoked.
  SELECT count(*) INTO n FROM public.stickers s WHERE s.organization_id IS NOT NULL AND s.organization_id<>p_organization
    AND s.profile_id IN (SELECT (v->>'id')::uuid FROM jsonb_array_elements(profiles_plan) v WHERE (v->>'archive')::boolean);
  IF n>0 THEN blockers:=blockers||jsonb_build_array(jsonb_build_object('table','stickers','column','profile_id','count',n,'reason','other_organization')); END IF;
  steps := jsonb_build_array(
    jsonb_build_object('table','organizations','action','delete','count',1,'reason','organization_only'),
    jsonb_build_object('table','profiles','action','archive','count',archived,'reason','withdraw_org_profiles'),
    jsonb_build_object('table','profiles','action','detach','count',archived+preserved,'reason','remove_membership'),
    jsonb_build_object('table','profiles','action','preserve','count',preserved,'reason','preserve_personal_profiles'),
    jsonb_build_object('table','users','action','preserve','count',(SELECT count(DISTINCT user_id) FROM public.profiles WHERE organization_id=p_organization),'reason','preserve_accounts'),
    jsonb_build_object('table','stickers','action','revoke','count',jsonb_array_length(stickers_plan),'reason','disable_qr'),
    jsonb_build_object('table','orders','action','retain','count',report->'ordersCount','reason','retain_evidence'),
    jsonb_build_object('table','corporate_document_snapshots','action','retain','count',report->'documentsCount','reason','immutable_documents'),
    jsonb_build_object('table','admin_audit_log','action','retain','count',report->'auditRecordsRetained','reason','retain_evidence'));
  -- Inspect ACTUAL FK columns/nullability, including unknown/composite FKs.
  -- Only explicitly supported organization columns may be detached. Unknown
  -- relationships are never acted on, irrespective of their ON DELETE action.
  FOR dependency IN
    SELECT c.conrelid::regclass AS relation, ns.nspname AS schema_name, t.relname AS table_name,
      a.attname AS column_name, a.attnotnull AS required, cardinality(c.conkey) AS width, c.conname,
      (SELECT attname FROM pg_attribute WHERE attrelid=c.confrelid AND attnum=c.confkey[1]) AS referenced_column,
      (SELECT string_agg(format('t.%I=o.%I',child.attname,parent.attname),' AND ' ORDER BY pair.ordinality)
        FROM unnest(c.conkey,c.confkey) WITH ORDINALITY pair(child_key,parent_key,ordinality)
        JOIN pg_attribute child ON child.attrelid=c.conrelid AND child.attnum=pair.child_key
        JOIN pg_attribute parent ON parent.attrelid=c.confrelid AND parent.attnum=pair.parent_key) AS join_condition
    FROM pg_constraint c JOIN pg_class t ON t.oid=c.conrelid JOIN pg_namespace ns ON ns.oid=t.relnamespace
    JOIN pg_attribute a ON a.attrelid=c.conrelid AND a.attnum=c.conkey[1]
    WHERE c.contype='f' AND c.confrelid='public.organizations'::regclass ORDER BY c.conrelid,c.conname
  LOOP
    EXECUTE format('SELECT count(*),coalesce(jsonb_agg(to_jsonb(t)->''id'' ORDER BY to_jsonb(t)->>''id''),''[]'') FROM %s t JOIN public.organizations o ON %s WHERE o.id=$1',dependency.relation,dependency.join_condition)
      INTO n,ids USING p_organization;
    fingerprint:=fingerprint||jsonb_build_array(jsonb_build_object('constraint',dependency.conname,'required',dependency.required,'ids',ids));
    IF n=0 THEN CONTINUE; END IF;
    IF dependency.width<>1 OR dependency.referenced_column<>'id' OR dependency.schema_name<>'public' OR dependency.column_name<>'organization_id'
      OR dependency.table_name NOT IN ('profiles','stickers','chip_payments','field_collections','quotations') THEN
      additional:=additional+n;
      blockers:=blockers||jsonb_build_array(jsonb_build_object('table',dependency.schema_name||'.'||dependency.table_name,'column',dependency.column_name,'count',n,'reason','unknown_dependency'));
    ELSIF dependency.required THEN
      blockers:=blockers||jsonb_build_array(jsonb_build_object('table',dependency.table_name,'column',dependency.column_name,'count',n,'reason','required_reference'));
    END IF;
  END LOOP;
  -- Some historical schemas have these columns without declared FKs. Inspect
  -- them explicitly too; do not rely only on FK discovery for financial data.
  FOR dependency IN SELECT t.oid::regclass AS relation,t.relname AS table_name,a.attnotnull AS required
    FROM pg_class t JOIN pg_namespace ns ON ns.oid=t.relnamespace
    JOIN pg_attribute a ON a.attrelid=t.oid AND a.attname='organization_id' AND NOT a.attisdropped
    WHERE ns.nspname='public' AND t.relname IN ('chip_payments','field_collections','quotations') ORDER BY t.relname
  LOOP
    EXECUTE format('SELECT count(*),coalesce(jsonb_agg(id ORDER BY id),''[]'') FROM %s WHERE organization_id=$1',dependency.relation) INTO n,ids USING p_organization;
    fingerprint:=fingerprint||jsonb_build_array(jsonb_build_object('table',dependency.table_name,'ids',ids));
    IF n>0 AND dependency.required AND NOT EXISTS (SELECT 1 FROM jsonb_array_elements(blockers) v WHERE v->>'table'=dependency.table_name AND v->>'column'='organization_id') THEN
      blockers:=blockers||jsonb_build_array(jsonb_build_object('table',dependency.table_name,'column','organization_id','count',n,'reason','required_reference'));
    END IF;
    steps:=steps||jsonb_build_array(jsonb_build_object('table',dependency.table_name,'action','retain','count',CASE WHEN dependency.table_name='chip_payments' THEN (report->>'paymentsCount')::bigint ELSE n END,'reason','retain_evidence'));
  END LOOP;
  -- Legacy QR assignments require a separately reviewed lifecycle. Blocking is
  -- intentional: a generic FK detach could leave a printed QR active/claimable.
  IF to_regclass('public.qr_stickers') IS NOT NULL THEN
    EXECUTE 'SELECT count(*) FROM public.qr_stickers WHERE organization_id=$1 OR profile_id IN (SELECT id FROM public.profiles WHERE organization_id=$1)' INTO n USING p_organization;
    IF n>0 THEN blockers:=blockers||jsonb_build_array(jsonb_build_object('table','qr_stickers','column','organization_id/profile_id','count',n,'reason','legacy_qr_review')); END IF;
  END IF;
  report:=report||jsonb_build_object('planVersion',2,'steps',steps,'blockers',blockers,'profiles',profiles_plan,'stickers',stickers_plan,'retainedReferences',fingerprint,'additionalDependenciesCount',additional,
    'canPermanentlyDelete',jsonb_array_length(blockers)=0,'retentionReason',NULL);
  -- A concurrency precondition, not an authorization token. Include identities,
  -- ownership, QR state and FK catalog shape; authorization remains server-only.
  RETURN report||jsonb_build_object('previewToken',md5((report||jsonb_build_object('fk',fingerprint))::text));
END $$;

CREATE OR REPLACE FUNCTION public.jaga_master_delete_organization(
  p_actor uuid,p_actor_auth uuid,p_organization uuid,p_confirm_name text,
  p_reason text,p_request_id uuid,p_preview_token text
) RETURNS jsonb LANGUAGE plpgsql SECURITY INVOKER SET search_path=public,pg_temp
SET lock_timeout='3s' SET statement_timeout='10s' AS $$
DECLARE o public.organizations; plan jsonb; request jsonb; replay jsonb; result jsonb;
  item jsonb; dependency record; failed_table text; failed_constraint text; stage text:='organizations';
BEGIN
  PERFORM public.jaga_master_assert_actor(p_actor,p_actor_auth);
  IF nullif(btrim(p_reason),'') IS NULL OR length(p_reason)>1000 OR p_request_id IS NULL
    OR p_preview_token IS NULL OR p_preview_token !~ '^[a-f0-9]{32}$' THEN
    RETURN jsonb_build_object('success',false,'code','DELETE_CONFIRMATION_REQUIRED');
  END IF;
  request:=jsonb_build_object('organization',p_organization,'name',p_confirm_name,'reason',p_reason,'preview',p_preview_token);
  PERFORM pg_advisory_xact_lock(hashtextextended('jaga-master-request:'||p_request_id,0));
  SELECT details INTO replay FROM public.admin_audit_log WHERE action='master_admin_organization_delete_v2' AND details->>'request_id'=p_request_id::text;
  IF replay IS NOT NULL THEN
    IF replay->'request'<>request OR replay->>'actor_id'<>p_actor::text THEN
      RETURN jsonb_build_object('success',false,'code','DELETE_REQUEST_CONFLICT');
    END IF;
    RETURN replay->'result';
  END IF;
  -- Rare administrative operation. Freeze writers briefly and recompute the
  -- whole plan in this transaction, including JSON references and account links.
  LOCK TABLE public.organizations,public.profiles,public.stickers,public.users,
    public.quotations,public.field_collections,public.chip_payments,
    public.orders,public.corporate_document_snapshots IN SHARE ROW EXCLUSIVE MODE;
  IF to_regclass('public.qr_stickers') IS NOT NULL THEN EXECUTE 'LOCK TABLE public.qr_stickers IN SHARE ROW EXCLUSIVE MODE'; END IF;
  SELECT * INTO o FROM public.organizations WHERE id=p_organization FOR UPDATE;
  IF NOT FOUND THEN RETURN jsonb_build_object('success',false,'code','DELETE_NOT_FOUND'); END IF;
  IF p_confirm_name IS DISTINCT FROM o.name THEN RETURN jsonb_build_object('success',false,'code','DELETE_NAME_MISMATCH'); END IF;
  plan:=public.jaga_master_organization_deletion_plan(p_organization);
  IF plan->>'previewToken' IS DISTINCT FROM p_preview_token THEN
    RETURN jsonb_build_object('success',false,'code','DELETE_PLAN_CHANGED','plan',plan);
  END IF;
  IF (plan->>'canPermanentlyDelete')::boolean IS NOT TRUE THEN
    RETURN jsonb_build_object('success',false,'code','DELETE_DEPENDENCIES_BLOCKED','plan',plan);
  END IF;
  stage:='stickers';
  FOR item IN SELECT value FROM jsonb_array_elements(plan->'stickers') LOOP
    UPDATE public.stickers SET organization_id=NULL,profile_id=NULL,status='disabled' WHERE id=(item->>'id')::uuid;
  END LOOP;
  stage:='profiles';
  FOR item IN SELECT value FROM jsonb_array_elements(plan->'profiles') LOOP
    IF (item->>'archive')::boolean THEN
      UPDATE public.profiles SET organization_id=NULL,is_active=false,is_hidden=true,
        deleted_at=coalesce(deleted_at,now()),updated_at=clock_timestamp() WHERE id=(item->>'id')::uuid;
    ELSE
      -- Do not change a consumer's consent, privacy flags or emergency data.
      UPDATE public.profiles SET organization_id=NULL WHERE id=(item->>'id')::uuid;
    END IF;
  END LOOP;
  -- Preserve every financial/consent row. Nullable memberships may be detached;
  -- non-nullable ones were blocked by the catalog-based preview above.
  FOR dependency IN SELECT unnest(ARRAY['chip_payments','field_collections','quotations']) AS relation LOOP
    stage:=dependency.relation;
    EXECUTE format('UPDATE public.%I SET organization_id=NULL WHERE organization_id=$1',dependency.relation) USING p_organization;
  END LOOP;
  stage:='organizations';
  DELETE FROM public.organizations WHERE id=p_organization;
  result:=jsonb_build_object('success',true,'deletedOrganizationId',p_organization,'steps',plan->'steps');
  stage:='admin_audit_log';
  INSERT INTO public.admin_audit_log(admin_user_id,action,details) VALUES(p_actor,'master_admin_organization_delete_v2',
    jsonb_build_object('actor_id',p_actor,'actor_role','master_admin','target_id',p_organization,
      'request_id',p_request_id,'request',request,'reason',p_reason,'previous_values',to_jsonb(o),
      'plan',plan,'result',result));
  RETURN result;
EXCEPTION WHEN foreign_key_violation OR not_null_violation OR check_violation THEN
  -- This exception block rolls back ALL writes above. Never expose raw SQL or
  -- row contents; identify only the constraint requiring separate review.
  GET STACKED DIAGNOSTICS failed_table=TABLE_NAME,failed_constraint=CONSTRAINT_NAME;
  RETURN jsonb_build_object('success',false,'code','DELETE_CONSTRAINT_BLOCKED',
    'blockers',jsonb_build_array(jsonb_build_object('table',failed_table,'constraint',failed_constraint,'reason','constraint_review')));
WHEN raise_exception THEN
  RETURN jsonb_build_object('success',false,'code','DELETE_TRANSACTION_BLOCKED',
    'blockers',jsonb_build_array(jsonb_build_object('table',stage,'reason','constraint_review')));
END $$;

REVOKE ALL ON FUNCTION public.jaga_master_organization_deletion_plan(uuid) FROM PUBLIC,anon,authenticated;
REVOKE ALL ON FUNCTION public.jaga_master_delete_organization(uuid,uuid,uuid,text,text,uuid,text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.jaga_master_organization_deletion_plan(uuid),
  public.jaga_master_delete_organization(uuid,uuid,uuid,text,text,uuid,text) TO service_role;
NOTIFY pgrst,'reload schema';
COMMIT;
