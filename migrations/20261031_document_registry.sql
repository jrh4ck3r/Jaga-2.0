-- REVIEW / ISOLATED INSTALLATION ONLY. No live SQL executed by this change.
-- Requires corporate_document_centre tables and public.users / organizations.
-- Does not install the unrelated legal template approval lifecycle migration.
BEGIN;

CREATE TABLE IF NOT EXISTS public.corporate_documents (
  id uuid PRIMARY KEY,
  reference text NOT NULL UNIQUE CHECK(length(reference) BETWEEN 1 AND 100),
  kind text NOT NULL CHECK(kind IN ('agreement','nda','dpa','letter','worker_form','consent','quotation','invoice','handover','receipt')),
  organization_id uuid REFERENCES public.organizations(id) ON DELETE RESTRICT,
  customer_id uuid REFERENCES public.users(id) ON DELETE RESTRICT,
  parent_id uuid REFERENCES public.corporate_documents(id) ON DELETE RESTRICT,
  current_snapshot_id uuid NOT NULL REFERENCES public.corporate_document_snapshots(id),
  revision integer NOT NULL DEFAULT 1 CHECK(revision > 0),
  state text NOT NULL DEFAULT 'draft' CHECK(state IN ('draft','review','issued','sent','accepted','rejected','expired','superseded','voided')),
  total_sen bigint NOT NULL DEFAULT 0 CHECK(total_sen BETWEEN 0 AND 100000000000),
  paid_sen bigint NOT NULL DEFAULT 0 CHECK(paid_sen BETWEEN 0 AND total_sen),
  billing_key text,
  created_by uuid NOT NULL REFERENCES auth.users(id),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  finalized_at timestamptz,
  CHECK(num_nonnulls(organization_id,customer_id)=1)
);
CREATE INDEX IF NOT EXISTS corporate_documents_org ON public.corporate_documents(organization_id,created_at DESC,id);
CREATE UNIQUE INDEX IF NOT EXISTS corporate_documents_source_invoice ON public.corporate_documents(parent_id)
  WHERE kind='invoice' AND parent_id IS NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS corporate_documents_billing_cycle ON public.corporate_documents(billing_key) WHERE billing_key IS NOT NULL;

CREATE TABLE IF NOT EXISTS public.corporate_document_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  document_id uuid NOT NULL REFERENCES public.corporate_documents(id),
  request_id uuid NOT NULL UNIQUE,
  request_hash text NOT NULL,
  action text NOT NULL,
  revision integer NOT NULL,
  actor_id uuid NOT NULL REFERENCES auth.users(id),
  details jsonb NOT NULL,
  result jsonb NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS corporate_document_events_doc ON public.corporate_document_events(document_id,created_at,id);
CREATE TABLE IF NOT EXISTS public.corporate_document_versions (
  snapshot_id uuid PRIMARY KEY REFERENCES public.corporate_document_snapshots(id),
  document_id uuid NOT NULL REFERENCES public.corporate_documents(id),
  revision integer NOT NULL,
  UNIQUE(document_id,revision)
);
CREATE TABLE IF NOT EXISTS public.corporate_document_payments (
  id uuid PRIMARY KEY,
  invoice_id uuid NOT NULL REFERENCES public.corporate_documents(id),
  amount_sen bigint NOT NULL CHECK(amount_sen > 0),
  method text NOT NULL CHECK(method IN ('bank_transfer','cheque','cash','credit_card')),
  evidence_reference text NOT NULL UNIQUE CHECK(length(evidence_reference) BETWEEN 3 AND 255),
  paid_at date NOT NULL,
  evidence_type text NOT NULL DEFAULT 'admin_reconciled' CHECK(evidence_type='admin_reconciled'),
  actor_id uuid NOT NULL REFERENCES auth.users(id),
  balance_after_sen bigint NOT NULL CHECK(balance_after_sen >= 0),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS public.corporate_document_receipts (
  payment_id uuid PRIMARY KEY REFERENCES public.corporate_document_payments(id),
  document_id uuid NOT NULL UNIQUE REFERENCES public.corporate_documents(id)
);
CREATE TABLE IF NOT EXISTS public.corporate_document_receipt_replacements (
  previous_id uuid PRIMARY KEY REFERENCES public.corporate_documents(id),
  replacement_id uuid NOT NULL UNIQUE REFERENCES public.corporate_documents(id),
  payment_id uuid NOT NULL REFERENCES public.corporate_document_payments(id)
);
-- SQL-owner controlled founder binding; ordinary admins and service_role cannot provision it.
CREATE TABLE IF NOT EXISTS public.corporate_document_signatories (
  auth_user_id uuid PRIMARY KEY REFERENCES auth.users(id),
  name text NOT NULL,
  designation text NOT NULL,
  enabled boolean NOT NULL DEFAULT true
);
CREATE TABLE IF NOT EXISTS public.corporate_document_signature_assets (
  auth_user_id uuid PRIMARY KEY REFERENCES public.corporate_document_signatories(auth_user_id),
  data_url text NOT NULL CHECK(length(data_url) <= 275000 AND data_url ~ '^data:image/(png|jpeg);base64,'),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- Replace ONLY checks on kind and snapshot shape, keeping append-only triggers and other constraints.
DO $$ DECLARE c record; BEGIN
  FOR c IN SELECT conname FROM pg_constraint
    WHERE conrelid='public.corporate_document_snapshots'::regclass AND contype='c'
      AND (pg_get_constraintdef(oid) ~ '\mkind\M' OR pg_get_constraintdef(oid) ~ '\msnapshot\M')
  LOOP
    IF c.conname NOT IN ('corporate_document_snapshots_kind_check','corporate_document_snapshots_snapshot_check','corporate_snapshot_kind','corporate_snapshot_shape') THEN
      RAISE EXCEPTION 'Unknown document snapshot constraint %. Review catalog before installation; no constraint removed.',c.conname;
    END IF;
    EXECUTE format('ALTER TABLE public.corporate_document_snapshots DROP CONSTRAINT %I',c.conname);
  END LOOP;
END $$;
ALTER TABLE public.corporate_document_snapshots ADD CONSTRAINT corporate_snapshot_kind
  CHECK(kind IN ('agreement','nda','dpa','letter','worker_form','consent','quotation','invoice','handover','receipt')) NOT VALID;
ALTER TABLE public.corporate_document_snapshots ADD CONSTRAINT corporate_snapshot_shape
  CHECK(coalesce(jsonb_typeof(snapshot)='object' AND snapshot->>'schemaVersion'='1'
    AND snapshot->>'status' IN ('draft','review_requested','legal_approved','issued'),false)) NOT VALID;
-- NOT VALID preserves unknown historical rows; new writes are checked. Catalog review before validation.

DO $$ DECLARE t text; BEGIN
 FOREACH t IN ARRAY ARRAY['corporate_documents','corporate_document_events','corporate_document_versions',
   'corporate_document_payments','corporate_document_receipts','corporate_document_receipt_replacements','corporate_document_signatories','corporate_document_signature_assets'] LOOP
   EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY',t);
   EXECUTE format('REVOKE ALL ON public.%I FROM PUBLIC,anon,authenticated,service_role',t);
 END LOOP;
 FOREACH t IN ARRAY ARRAY['corporate_document_events','corporate_document_versions','corporate_document_payments','corporate_document_receipts','corporate_document_receipt_replacements'] LOOP
   EXECUTE format('DROP TRIGGER IF EXISTS corporate_evidence_immutable ON public.%I',t);
   EXECUTE format('CREATE TRIGGER corporate_evidence_immutable BEFORE UPDATE OR DELETE ON public.%I FOR EACH ROW EXECUTE FUNCTION public.reject_corporate_snapshot_mutation()',t);
 END LOOP;
END $$;

CREATE OR REPLACE FUNCTION public.jaga_document_signature_authorized(p_actor uuid,p_document jsonb)
RETURNS boolean LANGUAGE sql STABLE SECURITY INVOKER SET search_path=pg_catalog,public AS $$
 SELECT EXISTS(SELECT 1 FROM public.corporate_document_signatories f
 JOIN public.corporate_document_signature_assets a USING(auth_user_id)
 WHERE f.auth_user_id=p_actor AND f.enabled
 AND p_document#>>'{signatureSettings,issuerSignatoryId}'=p_actor::text
 AND p_document#>>'{signatureSettings,issuerSignatoryName}'=f.name
 AND p_document#>>'{signatureSettings,issuerSignatoryDesignation}'=f.designation
 AND p_document#>>'{signatureSettings,issuerSignatureApproved}'='true'
 AND p_document#>>'{signatureSettings,issuerSignatureImageUrl}'=a.data_url);
$$;
REVOKE ALL ON FUNCTION public.jaga_document_signature_authorized(uuid,jsonb) FROM PUBLIC,anon,authenticated,service_role;

CREATE OR REPLACE FUNCTION public.jaga_document_command(p_actor uuid,p_request uuid,p_action text,p_id uuid,p_expected integer,p_input jsonb)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public AS $$
DECLARE d public.corporate_documents; parent public.corporate_documents; prior public.corporate_document_events;
  s jsonb; doc jsonb; sid uuid; org uuid; customer uuid; result jsonb; next_state text;
  fingerprint text; amount bigint; payment public.corporate_document_payments; billing text;
BEGIN
 IF coalesce(auth.role(),'')<>'service_role' OR NOT EXISTS(SELECT 1 FROM public.users u
   WHERE (u.id=p_actor OR u.auth_user_id=p_actor) AND u.is_admin IS TRUE) THEN
   RAISE EXCEPTION 'DOCUMENT_ADMIN_REQUIRED' USING ERRCODE='42501'; END IF;
 IF p_request IS NULL OR p_id IS NULL OR p_input IS NULL THEN RAISE EXCEPTION 'INVALID_DOCUMENT_COMMAND'; END IF;
 fingerprint:=md5(jsonb_build_array(p_actor,p_action,p_id,p_expected,p_input->>'clientHash')::text);
 -- Serializes duplicate request IDs even when they target separate documents.
 PERFORM pg_advisory_xact_lock(hashtextextended(p_request::text,0));
 SELECT * INTO prior FROM public.corporate_document_events WHERE request_id=p_request;
 IF FOUND THEN
   IF prior.request_hash<>fingerprint THEN RAISE EXCEPTION 'IDEMPOTENCY_CONFLICT'; END IF;
   RETURN prior.result;
 END IF;
 IF p_action='create' THEN
   s:=p_input->'snapshot'; doc:=s->'document'; sid:=(p_input->>'snapshotId')::uuid;
   org:=nullif(p_input->>'organizationId','')::uuid; customer:=nullif(p_input->>'customerId','')::uuid;
   billing:=CASE WHEN doc->>'kind'='invoice' AND doc#>>'{workforce,billingSnapshot,periodStart}' IS NOT NULL THEN
     org::text||':'||(doc#>>'{workforce,billingSnapshot,periodStart}')||':'||(doc#>>'{workforce,billingSnapshot,periodEnd}') END;
   IF num_nonnulls(org,customer)<>1 OR s->>'status'<>'draft' OR doc->>'kind'='receipt'
     OR doc->>'paymentStatus'='paid' THEN RAISE EXCEPTION 'INVALID_DOCUMENT_CREATE'; END IF;
   IF org IS NOT NULL THEN PERFORM 1 FROM public.organizations WHERE id=org FOR KEY SHARE;
     IF NOT FOUND THEN RAISE EXCEPTION 'ORGANIZATION_NOT_FOUND'; END IF; END IF;
   IF (p_input->>'parentId') IS NOT NULL THEN
     SELECT * INTO parent FROM public.corporate_documents WHERE id=(p_input->>'parentId')::uuid FOR UPDATE;
     IF NOT FOUND OR parent.state<>'accepted' OR parent.kind<>'quotation' OR doc->>'kind'<>'invoice'
       OR parent.organization_id IS DISTINCT FROM org OR parent.customer_id IS DISTINCT FROM customer
       OR (p_input->>'totalSen')::bigint<>parent.total_sen
       OR doc->'financialRows' IS DISTINCT FROM (SELECT snapshot->'document'->'financialRows' FROM public.corporate_document_snapshots WHERE id=parent.current_snapshot_id)
     THEN RAISE EXCEPTION 'INVALID_INVOICE_SOURCE'; END IF;
   END IF;
   INSERT INTO public.corporate_document_snapshots(id,reference,kind,snapshot,created_by)
     VALUES(sid,doc->>'reference',doc->>'kind',s,p_actor);
   INSERT INTO public.corporate_documents(id,reference,kind,organization_id,customer_id,parent_id,current_snapshot_id,total_sen,created_by,billing_key)
     VALUES(p_id,doc->>'reference',doc->>'kind',org,customer,(p_input->>'parentId')::uuid,sid,(p_input->>'totalSen')::bigint,p_actor,billing) RETURNING * INTO d;
   INSERT INTO public.corporate_document_versions VALUES(sid,p_id,1);
 ELSE
   SELECT * INTO d FROM public.corporate_documents WHERE id=p_id FOR UPDATE;
   IF NOT FOUND THEN RAISE EXCEPTION 'DOCUMENT_NOT_FOUND'; END IF;
   IF d.revision IS DISTINCT FROM p_expected THEN RAISE EXCEPTION 'DOCUMENT_VERSION_CONFLICT'; END IF;
   SELECT snapshot INTO s FROM public.corporate_document_snapshots WHERE id=d.current_snapshot_id;
   IF p_action IN ('revise','finalize') THEN
     IF p_action='finalize' AND d.state NOT IN ('draft','review') THEN RAISE EXCEPTION 'INVALID_DOCUMENT_TRANSITION'; END IF;
     IF p_action='revise' AND (d.kind='receipt' OR d.paid_sen>0 OR d.state IN ('accepted','voided','superseded')) THEN RAISE EXCEPTION 'REVISION_REQUIRES_ADJUSTMENT'; END IF;
     s:=p_input->'snapshot'; doc:=s->'document'; sid:=(p_input->>'snapshotId')::uuid;
     billing:=CASE WHEN doc->>'kind'='invoice' AND doc#>>'{workforce,billingSnapshot,periodStart}' IS NOT NULL THEN
       d.organization_id::text||':'||(doc#>>'{workforce,billingSnapshot,periodStart}')||':'||(doc#>>'{workforce,billingSnapshot,periodEnd}') END;
     IF d.finalized_at IS NOT NULL AND billing IS DISTINCT FROM d.billing_key THEN RAISE EXCEPTION 'BILLING_CYCLE_ADJUSTMENT_REQUIRED'; END IF;
     IF p_action='revise' AND d.kind IN ('invoice','quotation') AND (
       (p_input->>'totalSen')::bigint IS DISTINCT FROM d.total_sen OR
       (SELECT jsonb_agg(r-'unitPrice') FROM jsonb_array_elements(doc->'financialRows') r) IS DISTINCT FROM
       (SELECT jsonb_agg(r-'unitPrice') FROM public.corporate_document_snapshots old,
         LATERAL jsonb_array_elements(old.snapshot#>'{document,financialRows}') r WHERE old.id=d.current_snapshot_id)
     ) AND length(coalesce(p_input->>'adjustmentReason',''))<10 THEN RAISE EXCEPTION 'FINANCIAL_ADJUSTMENT_REASON_REQUIRED'; END IF;
     IF doc->>'reference'<>d.reference OR doc->>'kind'<>d.kind OR
       nullif(p_input->>'organizationId','')::uuid IS DISTINCT FROM d.organization_id OR
       nullif(p_input->>'customerId','')::uuid IS DISTINCT FROM d.customer_id THEN RAISE EXCEPTION 'DOCUMENT_IDENTITY_IMMUTABLE'; END IF;
     IF p_action='finalize' THEN
       IF s->>'status'<>'issued' OR (p_input->>'totalSen')::bigint<>d.total_sen THEN RAISE EXCEPTION 'INVALID_FINAL_SNAPSHOT'; END IF;
       IF (doc-'signatureSettings') IS DISTINCT FROM (SELECT (snapshot->'document')-'signatureSettings'
         FROM public.corporate_document_snapshots WHERE id=d.current_snapshot_id)
         OR coalesce(doc#>>'{signatureSettings,mode}','no_signature') IS DISTINCT FROM
           (SELECT coalesce(snapshot#>>'{document,signatureSettings,mode}','no_signature') FROM public.corporate_document_snapshots WHERE id=d.current_snapshot_id)
       THEN RAISE EXCEPTION 'FINALIZATION_CONTENT_CHANGED'; END IF;
       IF doc#>>'{signatureSettings,mode}' IN ('issuer_only','both') THEN
         IF NOT public.jaga_document_signature_authorized(p_actor,doc) THEN RAISE EXCEPTION 'SIGNATORY_AUTHORIZATION_REQUIRED' USING ERRCODE='42501'; END IF;
       END IF;
     ELSIF s->>'status'<>'draft' OR doc->>'paymentStatus'='paid' THEN RAISE EXCEPTION 'INVALID_DRAFT'; END IF;
     INSERT INTO public.corporate_document_snapshots(id,reference,kind,snapshot,created_by) VALUES(sid,d.reference,d.kind,s,p_actor);
     INSERT INTO public.corporate_document_versions VALUES(sid,d.id,d.revision+1);
     UPDATE public.corporate_documents SET current_snapshot_id=sid,state=CASE WHEN p_action='finalize' THEN 'issued' ELSE 'draft' END,
       total_sen=(p_input->>'totalSen')::bigint,billing_key=billing,finalized_at=CASE WHEN p_action='finalize' THEN now() ELSE finalized_at END WHERE id=d.id;
   ELSIF p_action='payment' THEN
     IF d.kind<>'invoice' OR d.state NOT IN ('issued','sent','accepted') THEN RAISE EXCEPTION 'ISSUED_INVOICE_REQUIRED'; END IF;
     amount:=(p_input->>'amountSen')::bigint;
     IF amount IS NULL OR amount<=0 OR amount>d.total_sen-d.paid_sen OR (p_input->>'paidAt')::date>(now() AT TIME ZONE 'Asia/Kuala_Lumpur')::date THEN RAISE EXCEPTION 'INVALID_PAYMENT_AMOUNT_OR_DATE'; END IF;
     INSERT INTO public.corporate_document_payments(id,invoice_id,amount_sen,method,evidence_reference,paid_at,actor_id,balance_after_sen)
       VALUES((p_input->>'paymentId')::uuid,d.id,amount,p_input->>'method',btrim(p_input->>'evidenceReference'),(p_input->>'paidAt')::date,p_actor,d.total_sen-d.paid_sen-amount);
     UPDATE public.corporate_documents SET paid_sen=paid_sen+amount WHERE id=d.id;
   ELSIF p_action='receipt' THEN
     SELECT * INTO payment FROM public.corporate_document_payments WHERE id=(p_input->>'paymentId')::uuid AND invoice_id=d.id;
     IF NOT FOUND THEN RAISE EXCEPTION 'RECONCILED_PAYMENT_REQUIRED'; END IF;
     IF EXISTS(SELECT 1 FROM public.corporate_document_receipts WHERE payment_id=payment.id) THEN
       IF NOT EXISTS(SELECT 1 FROM public.corporate_documents r WHERE r.id=(p_input->>'replaceReceiptId')::uuid AND r.state='voided' AND r.kind='receipt' AND r.parent_id=d.id
         AND (EXISTS(SELECT 1 FROM public.corporate_document_receipts x WHERE x.document_id=r.id AND x.payment_id=payment.id)
          OR EXISTS(SELECT 1 FROM public.corporate_document_receipt_replacements x WHERE x.replacement_id=r.id AND x.payment_id=payment.id)))
         OR EXISTS(SELECT 1 FROM public.corporate_document_receipt_replacements WHERE previous_id=(p_input->>'replaceReceiptId')::uuid)
       THEN RAISE EXCEPTION 'RECEIPT_ALREADY_EXISTS'; END IF;
     ELSIF p_input->>'replaceReceiptId' IS NOT NULL THEN RAISE EXCEPTION 'INVALID_RECEIPT_REPLACEMENT'; END IF;
     s:=p_input->'snapshot'; doc:=s->'document'; sid:=(p_input->>'snapshotId')::uuid;
     IF doc->>'kind'<>'receipt' OR s->>'status'<>'issued' OR round((doc->>'total')::numeric*100)<>payment.amount_sen
       OR doc#>>'{paymentRecord,reference}' IS DISTINCT FROM payment.evidence_reference THEN RAISE EXCEPTION 'INVALID_RECEIPT'; END IF;
     IF doc#>>'{signatureSettings,mode}' IN ('issuer_only','both') AND NOT public.jaga_document_signature_authorized(p_actor,doc)
       THEN RAISE EXCEPTION 'SIGNATORY_AUTHORIZATION_REQUIRED' USING ERRCODE='42501'; END IF;
     INSERT INTO public.corporate_document_snapshots(id,reference,kind,snapshot,created_by) VALUES(sid,doc->>'reference','receipt',s,p_actor);
     INSERT INTO public.corporate_documents(id,reference,kind,organization_id,customer_id,parent_id,current_snapshot_id,state,total_sen,paid_sen,created_by,finalized_at)
       VALUES((p_input->>'receiptId')::uuid,doc->>'reference','receipt',d.organization_id,d.customer_id,d.id,sid,'issued',payment.amount_sen,payment.amount_sen,p_actor,now());
     INSERT INTO public.corporate_document_versions VALUES(sid,(p_input->>'receiptId')::uuid,1);
     IF p_input->>'replaceReceiptId' IS NULL THEN
       INSERT INTO public.corporate_document_receipts VALUES(payment.id,(p_input->>'receiptId')::uuid);
     ELSE INSERT INTO public.corporate_document_receipt_replacements VALUES((p_input->>'replaceReceiptId')::uuid,(p_input->>'receiptId')::uuid,payment.id); END IF;
     INSERT INTO public.corporate_document_events(document_id,request_id,request_hash,action,revision,actor_id,details,result)
       VALUES((p_input->>'receiptId')::uuid,gen_random_uuid(),fingerprint,'issued_from_payment',1,p_actor,
         jsonb_build_object('paymentId',payment.id,'invoiceId',d.id,'replaces',p_input->>'replaceReceiptId'),'{}');
   ELSE
     next_state:=CASE p_action WHEN 'review' THEN 'review' WHEN 'sent' THEN 'sent' WHEN 'accept' THEN 'accepted'
       WHEN 'reject' THEN 'rejected' WHEN 'expire' THEN 'expired' WHEN 'void' THEN 'voided' WHEN 'supersede' THEN 'superseded' END;
     IF next_state IS NULL OR NOT (
       (p_action='review' AND d.state='draft') OR
       (p_action='sent' AND d.state='issued') OR
       (p_action IN ('accept','reject','expire') AND d.kind='quotation' AND d.state='sent') OR
       (p_action IN ('void','supersede') AND d.state NOT IN ('voided','superseded') AND d.paid_sen=0 AND d.kind<>'receipt') OR
       (p_action='void' AND d.kind='receipt' AND d.state='issued')
     ) THEN RAISE EXCEPTION 'INVALID_DOCUMENT_TRANSITION'; END IF;
     IF p_action='accept' AND (coalesce(p_input->>'method','') NOT IN ('purchase_order','signed_document','email_confirmation','written_contract')
       OR length(coalesce(p_input->>'evidenceReference',''))<2) THEN RAISE EXCEPTION 'ACCEPTANCE_EVIDENCE_REQUIRED'; END IF;
     IF p_action='accept' AND (s#>>'{document,date}')::date+coalesce((s#>>'{document,validityDays}')::int,30)<(now() AT TIME ZONE 'Asia/Kuala_Lumpur')::date THEN RAISE EXCEPTION 'QUOTATION_EXPIRED'; END IF;
     IF p_action='expire' AND (s#>>'{document,date}')::date+coalesce((s#>>'{document,validityDays}')::int,30)>=(now() AT TIME ZONE 'Asia/Kuala_Lumpur')::date THEN RAISE EXCEPTION 'QUOTATION_NOT_EXPIRED'; END IF;
     IF p_action IN ('reject','void','supersede') AND length(coalesce(p_input->>'reason',''))<3 THEN RAISE EXCEPTION 'AUDIT_REASON_REQUIRED'; END IF;
     IF p_action IN ('void','supersede') AND EXISTS(SELECT 1 FROM public.corporate_documents child WHERE child.parent_id=d.id AND child.state NOT IN ('voided','superseded'))
       THEN RAISE EXCEPTION 'DEPENDENT_DOCUMENT_ADJUSTMENT_REQUIRED'; END IF;
     UPDATE public.corporate_documents SET state=next_state WHERE id=d.id;
   END IF;
   UPDATE public.corporate_documents SET revision=revision+1,updated_at=now() WHERE id=d.id RETURNING * INTO d;
 END IF;
 result:=jsonb_build_object('id',d.id,'revision',d.revision,'state',d.state,'snapshotId',d.current_snapshot_id,
   'paymentId',p_input->>'paymentId','receiptId',p_input->>'receiptId');
 INSERT INTO public.corporate_document_events(document_id,request_id,request_hash,action,revision,actor_id,details,result)
   VALUES(d.id,p_request,fingerprint,p_action,d.revision,p_actor,p_input-'snapshot',result);
 RETURN result;
END $$;
REVOKE ALL ON FUNCTION public.jaga_document_command(uuid,uuid,text,uuid,integer,jsonb) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.jaga_document_command(uuid,uuid,text,uuid,integer,jsonb) TO service_role;
-- Reads are service-only. RLS has no client policies; service_role is Supabase's trusted server role.
GRANT SELECT ON public.corporate_documents,public.corporate_document_events,public.corporate_document_versions,
  public.corporate_document_payments,public.corporate_document_receipts,public.corporate_document_signatories,public.corporate_document_signature_assets TO service_role;
GRANT SELECT ON public.corporate_document_receipt_replacements TO service_role;
-- The API signature upload path additionally verifies the configured founder. SQL binding is owner-provisioned.
CREATE OR REPLACE FUNCTION public.jaga_document_signature(p_actor uuid,p_data text)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public AS $$
BEGIN
 IF coalesce(auth.role(),'')<>'service_role' OR NOT EXISTS(SELECT 1 FROM public.corporate_document_signatories f
 JOIN public.users u ON (u.id=p_actor OR u.auth_user_id=p_actor) WHERE f.auth_user_id=p_actor AND f.enabled AND u.is_admin IS TRUE)
 THEN RAISE EXCEPTION 'SIGNATORY_AUTHORIZATION_REQUIRED' USING ERRCODE='42501'; END IF;
 INSERT INTO public.corporate_document_signature_assets(auth_user_id,data_url) VALUES(p_actor,p_data)
 ON CONFLICT(auth_user_id) DO UPDATE SET data_url=excluded.data_url,updated_at=now();
END $$;
REVOKE ALL ON FUNCTION public.jaga_document_signature(uuid,text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.jaga_document_signature(uuid,text) TO service_role;
CREATE OR REPLACE FUNCTION public.jaga_document_list(p_actor uuid,p_org uuid DEFAULT NULL,p_kind text DEFAULT NULL,
 p_state text DEFAULT NULL,p_search text DEFAULT '',p_page integer DEFAULT 1)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public AS $$
DECLARE result jsonb;
BEGIN
 IF coalesce(auth.role(),'')<>'service_role' OR NOT EXISTS(SELECT 1 FROM public.users u
 WHERE (u.id=p_actor OR u.auth_user_id=p_actor) AND u.is_admin IS TRUE) THEN RAISE EXCEPTION 'DOCUMENT_ADMIN_REQUIRED' USING ERRCODE='42501'; END IF;
 IF p_page<1 OR p_page>100000 OR length(p_search)>200 THEN RAISE EXCEPTION 'INVALID_DOCUMENT_FILTER'; END IF;
 WITH scoped AS (SELECT d.*,s.snapshot FROM public.corporate_documents d JOIN public.corporate_document_snapshots s ON s.id=d.current_snapshot_id
   WHERE (p_org IS NULL OR d.organization_id=p_org)),
 filtered AS (SELECT * FROM scoped WHERE (p_kind IS NULL OR kind=p_kind) AND (p_state IS NULL OR state=p_state)
   AND (p_search='' OR strpos(lower(reference||' '||coalesce(snapshot#>>'{document,recipient}','')||' '||coalesce(snapshot#>>'{document,title}','')),lower(p_search))>0)),
 page AS (SELECT * FROM filtered ORDER BY created_at DESC,id LIMIT 50 OFFSET (p_page-1)*50)
 SELECT jsonb_build_object('documents',coalesce((SELECT jsonb_agg(jsonb_build_object('id',id,'reference',reference,'kind',kind,
  'organizationId',organization_id,'customerId',customer_id,'parentId',parent_id,'revision',revision,'status',state,
  'acceptanceStatus',CASE WHEN kind='quotation' THEN state END,'paymentStatus',CASE WHEN kind IN ('invoice','receipt') THEN CASE WHEN paid_sen=total_sen AND total_sen>0 THEN 'paid' WHEN paid_sen>0 THEN 'partially_paid' ELSE 'unpaid' END END,
  'total',total_sen/100.0,'balance', (total_sen-paid_sen)/100.0,'created_at',created_at,'title',snapshot#>>'{document,title}',
  'recipient',snapshot#>>'{document,recipient}','language',snapshot#>>'{document,language}','version',revision,
  'validUntil',CASE WHEN kind='quotation' THEN ((snapshot#>>'{document,date}')::date+coalesce((snapshot#>>'{document,validityDays}')::int,30))::text END) ORDER BY created_at DESC,id) FROM page),'[]'::jsonb),
  'total',(SELECT count(*) FROM filtered),'page',p_page,'pageSize',50,'stats',jsonb_build_object('total',(SELECT count(*) FROM filtered),
  'drafts',(SELECT count(*) FROM filtered WHERE state IN ('draft','review')),'issued',(SELECT count(*) FROM filtered WHERE state IN ('issued','sent','accepted','rejected','expired')),
  'paid',(SELECT count(*) FROM filtered WHERE kind='invoice' AND total_sen>0 AND paid_sen=total_sen),
  'companies',(SELECT count(DISTINCT organization_id) FROM filtered)),
  'legacySnapshots',(SELECT count(*) FROM public.corporate_document_snapshots s WHERE coalesce(s.snapshot#>>'{workflow,type}','') NOT IN ('template_review','template_approval') AND NOT EXISTS(SELECT 1 FROM public.corporate_document_versions v WHERE v.snapshot_id=s.id))) INTO result;
 RETURN result;
END $$;
REVOKE ALL ON FUNCTION public.jaga_document_list(uuid,uuid,text,text,text,integer) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.jaga_document_list(uuid,uuid,text,text,text,integer) TO service_role;
CREATE OR REPLACE FUNCTION public.jaga_document_reconciliation(p_actor uuid,p_page integer DEFAULT 1)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public AS $$
DECLARE result jsonb;
BEGIN
 IF coalesce(auth.role(),'')<>'service_role' OR NOT EXISTS(SELECT 1 FROM public.users u
 WHERE (u.id=p_actor OR u.auth_user_id=p_actor) AND u.is_admin IS TRUE) THEN RAISE EXCEPTION 'DOCUMENT_ADMIN_REQUIRED' USING ERRCODE='42501'; END IF;
 IF p_page<1 OR p_page>100000 THEN RAISE EXCEPTION 'INVALID_DOCUMENT_FILTER'; END IF;
 WITH legacy AS (SELECT s.* FROM public.corporate_document_snapshots s
   WHERE NOT EXISTS(SELECT 1 FROM public.corporate_document_versions v WHERE v.snapshot_id=s.id)
     AND coalesce(s.snapshot#>>'{workflow,type}','') NOT IN ('template_review','template_approval')),
 page AS (SELECT * FROM legacy ORDER BY created_at,id LIMIT 50 OFFSET (p_page-1)*50)
 SELECT jsonb_build_object('total',(SELECT count(*) FROM legacy),'snapshots',coalesce((SELECT jsonb_agg(jsonb_build_object(
   'id',p.id,'reference',p.reference,'kind',p.kind,'created_at',p.created_at,'sourceSnapshotId',p.snapshot#>>'{workflow,sourceId}',
   'candidateOrganizationId',CASE WHEN c.n=1 AND EXISTS(SELECT 1 FROM public.organizations o WHERE o.id::text=lower(c.candidate)) THEN c.candidate END,'reviewCandidateOnly',true) ORDER BY p.created_at,p.id)
 FROM page p CROSS JOIN LATERAL(SELECT count(DISTINCT value) n,min(value) candidate FROM (VALUES
   (p.snapshot#>>'{document,organizationId}'),(p.snapshot#>>'{document,legal,organizationId}'),(p.snapshot#>>'{document,workforce,organizationReference}')) ids(value)
 WHERE value ~* '^[a-f0-9]{8}(-[a-f0-9]{4}){3}-[a-f0-9]{12}$') c),'[]'::jsonb)) INTO result;
 RETURN result;
END $$;
REVOKE ALL ON FUNCTION public.jaga_document_reconciliation(uuid,integer) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.jaga_document_reconciliation(uuid,integer) TO service_role;
NOTIFY pgrst,'reload schema';
COMMIT;
