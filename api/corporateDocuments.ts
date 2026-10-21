import express from 'express';
import crypto from 'crypto';
import { blankCorporateSettings, normalizeCorporateSettings, validCorporateDocument, validCorporateSettings } from '../shared/corporateDocuments.js';
import { verifiedJagaCorporateSettings } from '../shared/jagaCorporateDefaults.js';
import { renderCorporateDocument } from '../src/lib/corporateLetterhead.js';
import { registerLegalDocumentRoutes } from './legalDocuments.js';
import { buildWorkforceFinancialDocument } from '../shared/workforceDocuments.js';
import { buildLegalDocument, validateLegalValues } from '../shared/legalTemplates.js';

const organizationId = (value: unknown): value is string => typeof value === 'string'
  && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value);

// Every route is behind the existing token + database admin verification middleware.
export function registerCorporateDocumentRoutes(router: express.Router, admin: express.RequestHandler, client: () => any) {
  registerLegalDocumentRoutes(router, admin, client);
  const unavailable = (res: express.Response) => res.status(503).json({ success: false, error: 'Document storage unavailable. Apply the approved Document Centre migration in an isolated environment first.' });
  router.get('/admin/document-settings', admin, async (_req, res) => {
    try {
      const db = client(); if (!db) return unavailable(res);
      const { data, error } = await db.from('corporate_document_settings').select('settings').eq('id', 1).maybeSingle();
      if (error) return unavailable(res);
      res.json({ success: true, persisted: !!data, settings: data?.settings ? normalizeCorporateSettings(data.settings) : verifiedJagaCorporateSettings });
    } catch { unavailable(res); }
  });
  router.put('/admin/document-settings', admin, async (req, res) => {
    if (req.body?.ssmNumber && /202503028247|003692557/i.test(req.body.ssmNumber)) {
      return res.status(400).json({ success: false, error: 'Customer registration numbers (such as SPS 202503028247) must never be used as JAGA issuer corporate settings.' });
    }
    if (!validCorporateSettings(req.body)) return res.status(400).json({ success: false, error: 'Invalid corporate settings. Use a PNG or JPEG logo (maximum 290 KB).' });
    // Whitelist keys, including logo bytes. No upload path or remote URL is accepted by the server.
    const settings = Object.fromEntries(Object.keys(blankCorporateSettings).map(key => [key, req.body[key]]));
    try {
      const db = client(); if (!db) return unavailable(res);
      const { error } = await db.from('corporate_document_settings').upsert({ id: 1, settings,
        updated_by: (req as any).authUser.id, updated_at: new Date().toISOString() });
      if (error) return unavailable(res);
      res.json({ success: true, settings });
    } catch { unavailable(res); }
  });
  router.get('/admin/documents', admin, async (_req, res) => {
    try {
      const db = client(); if (!db) return unavailable(res);
      const { data, error } = await db.from('corporate_document_snapshots')
        .select('id,reference,kind,created_at,organization_id:snapshot->document->legal->>organizationId,workforce_organization_id:snapshot->document->workforce->>organizationReference,status:snapshot->>status,version:snapshot->document->>version,title:snapshot->document->>title,recipient:snapshot->document->>recipient,language:snapshot->document->>language,total:snapshot->document->>total')
        .order('created_at', { ascending: false }).limit(100);
      if (error) return unavailable(res);
      res.json({ success: true, documents: (data || []).map((row: any) => ({ id: row.id, reference: row.reference,
        kind: row.kind, created_at: row.created_at, status: row.status || row.snapshot?.status,
        title: row.title || row.snapshot?.document?.title,
        recipient: row.recipient || row.snapshot?.document?.recipient,
        language: row.language || row.snapshot?.document?.language || 'en',
        total: row.total !== undefined ? Number(row.total) : (row.snapshot?.document?.total !== undefined ? Number(row.snapshot.document.total) : undefined),
        version: row.version || row.snapshot?.document?.version,
        organizationId: row.organization_id || row.workforce_organization_id
          || row.snapshot?.document?.legal?.organizationId || row.snapshot?.document?.workforce?.organizationReference })) });
    } catch { unavailable(res); }
  });
  router.post('/admin/documents', admin, async (req, res) => {
    if (!validCorporateDocument(req.body) || JSON.stringify(req.body).length > 180000) return res.status(400).json({ success: false, error: 'Invalid or oversized document.' });
    // This endpoint creates immutable DRAFTS only. No issued/signed state or payment status can be granted here.
    if (req.body.paymentStatus === 'paid') return res.status(400).json({ success: false, error: 'Paid financial documents require verified financial records; manual paid status is unavailable.' });
    try {
      const db = client(); if (!db) return unavailable(res);
      const { data, error } = await db.from('corporate_document_settings').select('settings').eq('id', 1).maybeSingle();
      if (error || !data) return unavailable(res);
      const settings = normalizeCorporateSettings(data.settings);
      if (!validCorporateSettings(settings)) return unavailable(res);
      if (req.body.legal) {
        const legal = req.body.legal;
        if (req.body.workforce || !validateLegalValues(legal.values))
          return res.status(400).json({ success: false, error: 'Legal drafts require validated variables.' });
        if (legal.organizationId) {
          if (!organizationId(legal.organizationId))
            return res.status(400).json({ success: false, error: 'Legal drafts require validated variables and an existing organization id.' });
          const found = await db.from('organizations').select('id').eq('id', legal.organizationId).maybeSingle();
          if (found.error) return unavailable(res);
          if (!found.data) return res.status(404).json({ success: false, error: 'Organization record not found' });
        }
        try {
          if ((legal as any).customized !== true) {
            const canonical = buildLegalDocument(legal.templateId, legal.values, settings, false, legal.organizationId);
            if (JSON.stringify(canonical) !== JSON.stringify(req.body)) throw new Error('Draft clauses must match the selected template and factual variables. Reload current corporate settings and retry.');
            req.body = canonical;
          }
        } catch (e) { return res.status(400).json({ success: false, error: (e as Error).message }); }
      }
      if (req.body.workforce) {
        const submittedRequest = req.body as typeof req.body & { billingSnapshotConfirmed?: unknown };
        if (req.body.kind === 'invoice' && submittedRequest.billingSnapshotConfirmed !== true) return res.status(400).json({ success: false, error: 'Confirm the billing snapshot against the agreed cutoff before saving.' });
        try {
          const reference = req.body.workforce.organizationReference;
          if (organizationId(reference)) {
            const found = await db.from('organizations').select('id').eq('id', reference).maybeSingle();
            if (found.error) return unavailable(res);
            if (!found.data) return res.status(404).json({ success: false, error: 'Organization record not found' });
          }
          const canonical = buildWorkforceFinancialDocument(req.body.workforce, settings);
          const { billingSnapshotConfirmed: _confirmation, ...submitted } = submittedRequest;
          if (JSON.stringify(canonical) !== JSON.stringify(submitted)) throw new Error('Financial rows must match the retained source snapshot');
          req.body = canonical;
        } catch (e) { return res.status(400).json({ success: false, error: (e as Error).message }); }
      }
      const snapshot = { schemaVersion: 1 as const, status: 'draft' as const, settings, document: req.body };
      const frozenSnapshot = { ...snapshot, renderedHtml: renderCorporateDocument(snapshot) };
      const id = crypto.randomUUID();
      const { error: writeError } = await db.from('corporate_document_snapshots').insert({ id, reference: req.body.reference,
        kind: req.body.kind, snapshot: frozenSnapshot, created_by: (req as any).authUser.id });
      if (writeError) return unavailable(res);
      res.status(201).json({ success: true, id, snapshot: frozenSnapshot });
    } catch { unavailable(res); }
  });
  router.get('/admin/documents/:id', admin, async (req, res) => {
    if (!/^[a-f0-9-]{36}$/i.test(req.params.id)) return res.status(400).json({ success: false, error: 'Invalid document id' });
    try {
      const db = client(); if (!db) return unavailable(res);
      const { data, error } = await db.from('corporate_document_snapshots').select('snapshot').eq('id', req.params.id).maybeSingle();
      if (error) return unavailable(res);
      if (!data) return res.status(404).json({ success: false, error: 'Document not found' });
      res.json({ success: true, snapshot: data.snapshot });
    } catch { unavailable(res); }
  });
}
