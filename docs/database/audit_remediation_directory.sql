-- Source section for the single consolidated handoff.
CREATE OR REPLACE FUNCTION public.jaga_master_subscription_directory(p_actor uuid,p_actor_auth uuid,p_query text,p_status text,p_limit integer,p_offset integer)
RETURNS jsonb LANGUAGE plpgsql SECURITY INVOKER SET search_path=public,pg_temp
SET statement_timeout='10s' AS $$
DECLARE result jsonb;
BEGIN
  PERFORM public.jaga_master_assert_actor(p_actor,p_actor_auth);
  IF p_limit NOT BETWEEN 1 AND 100 OR p_offset<0 OR length(p_query)>200 OR p_status NOT IN
    ('all','active','no_subscription','past_due','grace_period','expired','cancelled','suspended','revoked') THEN RAISE EXCEPTION 'Invalid directory filter' USING ERRCODE='22023'; END IF;
  WITH customers AS (
    SELECT u.id AS uid,u.full_name,u.email,u.phone,u.created_at AS registered,
      s.*,CASE WHEN s.id IS NULL THEN 'no_subscription'
      WHEN s.status NOT IN ('active','past_due') THEN s.status
      WHEN (s.status='past_due' OR s.current_period_end<=now()) THEN
        CASE WHEN coalesce(CASE WHEN s.current_period_end<=now() THEN s.current_period_end ELSE s.past_due_since END,'infinity')+
          CASE WHEN s.monthly_amount=39.90 THEN interval '30 days' ELSE interval '14 days' END<=now() THEN 'expired' ELSE 'grace_period' END
      ELSE s.status END AS effective,
      CASE WHEN s.monthly_amount=39.90 THEN 30 ELSE 14 END AS grace
    FROM public.users u LEFT JOIN public.subscriptions s ON s.user_id=u.id
    WHERE u.is_org_placeholder IS NOT TRUE AND (p_query='' OR position(lower(p_query) in lower(coalesce(u.full_name,'')||' '||coalesce(u.email,'')||' '||coalesce(u.phone,'')||' '||u.id::text))>0)
  ), filtered AS (
    SELECT * FROM customers WHERE p_status='all' OR effective=p_status OR (p_status='past_due' AND effective='grace_period')
  ), page AS (
    SELECT * FROM filtered ORDER BY registered DESC,uid LIMIT p_limit OFFSET p_offset
  ), enriched AS (
    SELECT jsonb_build_object('id',p.id,'userId',uid,'userName',coalesce(full_name,'Customer'),'userEmail',coalesce(email,''),'userPhone',coalesce(phone,''),
      'registeredAt',registered,'status',coalesce(status,'no_subscription'),'effectiveStatus',effective,'currentPeriodEnd',current_period_end,
      'daysRemaining',CASE WHEN current_period_end IS NULL THEN 0 ELSE ceil(extract(epoch FROM current_period_end-now())/86400) END,
      'monthlyAmount',coalesce(monthly_amount,0),'pastDueSince',past_due_since,'isInGracePeriod',effective='grace_period','graceDays',grace,
      'graceDaysPassed',greatest(0,floor(extract(epoch FROM now()-coalesce(current_period_end,past_due_since))/86400)),
      'gracePeriodDay',CASE WHEN effective IN ('expired','grace_period') THEN greatest(0,floor(extract(epoch FROM now()-coalesce(current_period_end,past_due_since))/86400)) ELSE NULL END,
      'entitlementSource',CASE WHEN p.id IS NULL THEN 'none' ELSE coalesce(entitlement_source,'unknown') END,
      'paymentStatus',CASE WHEN EXISTS(SELECT 1 FROM public.chip_payments c WHERE c.user_id=uid AND c.environment='live' AND c.status='paid' AND c.processed_at IS NOT NULL) THEN 'paid'
        WHEN EXISTS(SELECT 1 FROM public.chip_payments c WHERE c.user_id=uid AND c.status='failed') THEN 'failed'
        WHEN EXISTS(SELECT 1 FROM public.chip_payments c WHERE c.user_id=uid) OR EXISTS(SELECT 1 FROM public.orders o WHERE o.user_id=uid) THEN 'unpaid' ELSE 'no_payment' END,
      'chipPayments',coalesce((SELECT jsonb_agg(to_jsonb(c)) FROM (SELECT id,environment,user_id,purpose,amount_cents,status,chip_purchase_id,processed_at,created_at
         FROM public.chip_payments WHERE user_id=uid ORDER BY created_at DESC LIMIT 10)c),'[]'),
      'adminNotes',admin_notes,'createdAt',created_at,'updatedAt',updated_at) AS record,registered,uid FROM page p
  ) SELECT jsonb_build_object('success',true,'subscriptions',coalesce((SELECT jsonb_agg(record ORDER BY registered DESC,uid) FROM enriched),'[]'),
    'total',(SELECT count(*) FROM filtered),'limit',p_limit,'offset',p_offset) INTO result;
  RETURN result;
END $$;
REVOKE ALL ON FUNCTION public.jaga_master_subscription_directory(uuid,uuid,text,text,integer,integer) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.jaga_master_subscription_directory(uuid,uuid,text,text,integer,integer) TO service_role;
