import express from 'express';
import crypto from 'crypto';
import { isDeepStrictEqual } from 'node:util';
import { buildLegalDocument, getLegalTemplate, legalTemplates, validateLegalValues } from '../shared/legalTemplates.js';
import { CorporateSettings, DocumentSnapshot, missingCorporateFields, normalizeCorporateSettings, validCorporateSettings } from '../shared/corporateDocuments.js';
import { renderCorporateDocument } from '../src/lib/corporateLetterhead.js';

export const legalTemplateDigest = (id: string) => crypto.createHash('sha256').update(JSON.stringify(getLegalTemplate(id))).digest('hex');
const reference = (id: string) => `MASTER-${id}-v${getLegalTemplate(id).version}`;
const permitted = (req: express.Request, name: string) => (process.env[name] || '').split(',').map(v => v.trim()).filter(Boolean).includes((req as any).authUser?.id);
const uuid = (v: unknown): v is string => typeof v === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v);

export function registerLegalDocumentRoutes(router: express.Router, admin: express.RequestHandler, client: () => any) {
  async function settings(db: any): Promise<CorporateSettings> {
    const { data, error } = await db.from('corporate_document_settings').select('settings').eq('id', 1).maybeSingle();
    if (error || !data) throw new Error('Save corporate settings before creating retained documents');
    const value = normalizeCorporateSettings(data.settings);
    if (!validCorporateSettings(value)) throw new Error('Invalid persisted corporate settings'); return value;
  }
  async function events(db: any, templateId: string) {
    const { data, error } = await db.from('corporate_document_snapshots').select('id,snapshot,created_at').eq('reference', reference(templateId)).order('created_at', { ascending: false }).limit(100);
    if (error) throw new Error('Document workflow storage unavailable; verify the approved lifecycle migration'); return data || [];
  }
  async function store(db: any, snapshot: DocumentSnapshot, documentReference: string, actor: string, id: string = crypto.randomUUID()) {
    const frozen = { ...snapshot, renderedHtml: renderCorporateDocument(snapshot) };
    // Business documents use the same registry as the simple creator. Template-review
    // events remain library metadata and must never inflate business-document counters.
    if (snapshot.document.legal && !['template_review','template_approval'].includes(snapshot.workflow?.type || '')) {
      const organizationId = snapshot.document.legal.organizationId;
      if (!uuid(organizationId)) throw new Error('Select a verified organization before retaining a legal business document.');
      const sourceId = snapshot.workflow?.sourceId;
      let revision = 0;
      if (sourceId) {
        const head = await db.from('corporate_documents').select('revision').eq('id',sourceId).maybeSingle();
        if (head.error || !head.data) throw new Error('Legacy draft requires explicit identity reconciliation before issuance.');
        revision = head.data.revision;
      }
      const command = await db.rpc('jaga_document_command', { p_actor:actor,p_request:id,
        p_action:sourceId ? 'finalize' : 'create',p_id:sourceId || id,p_expected:revision,
        p_input:{organizationId,customerId:null,snapshotId:id,totalSen:0,snapshot:frozen,
          clientHash:crypto.createHash('sha256').update(JSON.stringify(snapshot.document)).digest('hex')} });
      if (command.error) throw new Error('Document transaction rejected; no completion confirmed. Check current version and registry installation.');
      return {id:sourceId || id,snapshot:frozen,revision:command.data.revision};
    }
    const { error } = await db.from('corporate_document_snapshots').insert({ id, reference: documentReference, kind: snapshot.document.kind, snapshot: frozen, created_by: actor });
    if (error) throw new Error('Document write failed; no completion is confirmed. Verify workflow storage and migration.');
    return { id, snapshot: frozen };
  }
  router.get('/admin/legal/templates', admin, async (req, res) => {
    const db = client(); let storageAvailable = !!db; const approvals: Record<string, { id: string; reviewReference: string }> = {};
    if (db) {
      try { for (const template of legalTemplates) {
        const rows = await events(db, template.id); const approved = rows.find((row: any) => row.snapshot?.status === 'legal_approved'
          && row.snapshot.workflow?.type === 'template_approval' && row.snapshot.workflow.templateDigest === legalTemplateDigest(template.id));
        if (approved) approvals[template.id] = { id: approved.id, reviewReference: approved.snapshot.workflow.reviewReference };
      } } catch { storageAvailable = false; }
    }
    res.json({ success: true, templates: legalTemplates, approvals, storageAvailable,
      permissions: { canApprove: permitted(req, 'JAGA_LEGAL_APPROVER_AUTH_IDS'), canIssue: permitted(req, 'JAGA_DOCUMENT_ISSUER_AUTH_IDS') } });
  });
  router.get('/admin/legal/history', admin, async (_req, res) => {
    try {
      const db = client(); if (!db) throw new Error('Storage unavailable');
      const { data, error } = await db.from('corporate_document_snapshots').select('id,reference,created_at,status:snapshot->>status,template_id:snapshot->document->legal->>templateId,organization_id:snapshot->document->legal->>organizationId,workflow_type:snapshot->workflow->>type,actor:snapshot->workflow->>actor,reviewer:snapshot->workflow->>reviewer').order('created_at', { ascending: false }).limit(100);
      if (error) throw new Error('Storage unavailable');
      res.json({ success: true, documents: (data || []).filter((row: any) => row.template_id || row.workflow_type || row.snapshot?.document?.legal || row.snapshot?.workflow).map((row: any) => ({
        id: row.id, reference: row.reference, created_at: row.created_at, status: row.status || row.snapshot?.status,
        templateId: row.template_id || row.snapshot?.document?.legal?.templateId || row.snapshot?.workflow?.templateId,
        organizationId: row.organization_id || row.snapshot?.document?.legal?.organizationId,
        actor: row.actor || row.snapshot?.workflow?.actor, reviewer: row.reviewer || row.snapshot?.workflow?.reviewer,
      })) });
    } catch { res.status(503).json({ success: false, error: 'Legal document history unavailable' }); }
  });
  router.post('/admin/legal/drafts', admin, async (req, res) => {
    if (!validateLegalValues(req.body?.variables)) return res.status(400).json({ success: false, error: 'Invalid variables' });
    let template;
    try { template = getLegalTemplate(req.body.templateId); } catch { return res.status(400).json({ success: false, error: 'Unknown template' }); }
    try {
      const db = client(); if (!db) throw new Error('Storage unavailable');
      const corporate = await settings(db);
      if (req.body.organizationId !== undefined) {
        if (!uuid(req.body.organizationId)) return res.status(400).json({ success: false, error: 'Invalid organization record id' });
        const found = await db.from('organizations').select('id').eq('id', req.body.organizationId).maybeSingle();
        if (found.error) throw new Error('Organization lookup failed');
        if (!found.data) return res.status(404).json({ success: false, error: 'Organization record not found' });
      }
      let document;
      try { document = buildLegalDocument(template.id, req.body.variables, corporate, true, req.body.organizationId); }
      catch (e) { return res.status(400).json({ success: false, error: (e as Error).message }); }
      const result = await store(db, { schemaVersion: 1, status: 'draft', settings: corporate, document }, document.reference, (req as any).authUser.id);
      res.status(201).json({ success: true, ...result });
    } catch (e) { res.status(503).json({ success: false, error: (e as Error).message }); }
  });
  router.post('/admin/legal/templates/:templateId/review', admin, async (req, res) => {
    let template;
    try { template = getLegalTemplate(req.params.templateId); } catch { return res.status(404).json({ success: false, error: 'Unknown template' }); }
    const { action, reviewReference, reviewer, acknowledgedLegalReview } = req.body || {};
    if (!['request_review', 'approve'].includes(action) || typeof reviewer !== 'string' || !reviewer.trim() || reviewer.length > 200
      || typeof reviewReference !== 'string' || reviewReference.trim().length < 10 || reviewReference.length > 1000) return res.status(400).json({ success: false, error: 'Name the reviewer and supply a review request/evidence reference (10–1000 characters).' });
    if (action === 'approve' && (!permitted(req, 'JAGA_LEGAL_APPROVER_AUTH_IDS') || acknowledgedLegalReview !== true))
      return res.status(403).json({ success: false, error: 'Explicit legal-review approval permission and acknowledgement are required.' });
    try {
      const db = client(); if (!db) throw new Error('Storage unavailable');
      const digest = legalTemplateDigest(template.id);
      if (action === 'approve' && !(await events(db, template.id)).some((row: any) => row.snapshot?.status === 'review_requested' && row.snapshot.workflow?.templateDigest === digest))
        return res.status(409).json({ success: false, error: 'Queue this exact master version for legal review before approval.' });
      const corporate = await settings(db); const actor = (req as any).authUser.id;
      const snapshot: DocumentSnapshot = { schemaVersion: 1, settings: corporate, status: action === 'approve' ? 'legal_approved' : 'review_requested',
        document: { kind: template.kind, title: template.title, language: template.language, version: template.version, reference: reference(template.id), date: new Date().toISOString().slice(0, 10),
          recipient: `Master version review: ${reviewer}`, sections: template.clauses, signatures: [] },
        workflow: { type: action === 'approve' ? 'template_approval' : 'template_review', templateId: template.id, templateVersion: template.version,
          templateDigest: digest, reviewReference: reviewReference.trim(), reviewer: reviewer.trim(), actor, at: new Date().toISOString() },
      };
      res.status(201).json({ success: true, ...(await store(db, snapshot, reference(template.id), actor)) });
    } catch (e) { res.status(503).json({ success: false, error: (e as Error).message }); }
  });
  router.post('/admin/legal/documents/:id/issue', admin, async (req, res) => {
    if (!permitted(req, 'JAGA_DOCUMENT_ISSUER_AUTH_IDS')) return res.status(403).json({ success: false, error: 'Explicit document-issuance permission is required.' });
    if (!uuid(req.params.id)) return res.status(400).json({ success: false, error: 'Invalid draft id' });
    try {
      const db = client(); if (!db) throw new Error('Storage unavailable');
      const { data, error } = await db.from('corporate_document_snapshots').select('snapshot').eq('id', req.params.id).maybeSingle();
      if (error) throw new Error('Draft lookup failed');
      const source: DocumentSnapshot = data?.snapshot; const binding = source?.document?.legal;
      if (!source || source.status !== 'draft' || !binding) return res.status(409).json({ success: false, error: 'A retained, unchanged master-template draft is required.' });
      const template = getLegalTemplate(binding.templateId);
      if (binding.templateVersion !== template.version) return res.status(409).json({ success: false, error: 'Master version changed. Regenerate for review.' });
      const rebuilt = buildLegalDocument(template.id, binding.values, source.settings, true, binding.organizationId);
      // PostgreSQL JSONB normalizes object key order. Compare content, not serialization order.
      if (!isDeepStrictEqual(JSON.parse(JSON.stringify(rebuilt)), source.document)) return res.status(409).json({ success: false, error: 'Draft differs from reviewed master wording. Regenerate from the approved version.' });
      if (missingCorporateFields(source.settings).length || !validCorporateSettings(source.settings) || source.settings.registrationExpiry < new Date().toISOString().slice(0, 10))
        return res.status(409).json({ success: false, error: 'Complete, approved and current corporate settings are required.' });
      const digest = legalTemplateDigest(template.id);
      const approval = (await events(db, template.id)).find((row: any) => row.snapshot?.status === 'legal_approved'
        && row.snapshot.workflow?.type === 'template_approval' && row.snapshot.workflow.templateDigest === digest);
      if (!approval) return res.status(409).json({ success: false, error: 'This exact master version has no recorded legal approval.' });
      if (req.body?.acknowledgedTerms !== true) return res.status(400).json({ success: false, error: 'Confirm the organization-specific terms have been checked.' });
      const hex = crypto.createHash('sha256').update(`issue:${req.params.id}:${digest}`).digest('hex');
      const issueId = `${hex.slice(0, 8)}-${hex.slice(8, 12)}-4${hex.slice(13, 16)}-8${hex.slice(17, 20)}-${hex.slice(20, 32)}`;
      const existing = await db.from('corporate_document_snapshots').select('snapshot').eq('id', issueId).maybeSingle();
      if (existing.error) throw new Error('Issue lookup failed');
      if (existing.data?.snapshot?.status === 'issued' && existing.data.snapshot.workflow?.sourceId === req.params.id)
        return res.json({ success: true, id: req.params.id, snapshot: existing.data.snapshot, duplicate: true });
      const issued: DocumentSnapshot = { ...source, status: 'issued', renderedHtml: undefined,
        workflow: { type: 'document_issue', templateId: template.id, templateVersion: template.version, templateDigest: digest,
          actor: (req as any).authUser.id, at: new Date().toISOString(), sourceId: req.params.id, approvalId: approval.id } };
      try {
        res.status(201).json({ success: true, ...(await store(db, issued, source.document.reference, (req as any).authUser.id, issueId)) });
      } catch (writeError) {
        const retry = await db.from('corporate_document_snapshots').select('snapshot').eq('id', issueId).maybeSingle();
        if (!retry.error && retry.data?.snapshot?.status === 'issued' && retry.data.snapshot.workflow?.sourceId === req.params.id)
          return res.json({ success: true, id: req.params.id, snapshot: retry.data.snapshot, duplicate: true });
        throw writeError;
      }
    } catch (e) { res.status(503).json({ success: false, error: (e as Error).message }); }
  });
}
