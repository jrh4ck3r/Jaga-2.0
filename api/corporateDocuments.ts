import express from 'express';
import { registerDocumentLifecycleRoutes, documentSettingsWithoutSignature } from './documentLifecycle.js';
import { isMasterAdminIdentity } from './masterAdmin.js';
import { blankCorporateSettings, normalizeCorporateSettings, validCorporateSettings } from '../shared/corporateDocuments.js';
import { verifiedJagaCorporateSettings } from '../shared/jagaCorporateDefaults.js';
import { registerLegalDocumentRoutes } from './legalDocuments.js';

// Every route is behind the existing token + database admin verification middleware.
export function registerCorporateDocumentRoutes(router: express.Router, admin: express.RequestHandler, client: () => any) {
  registerLegalDocumentRoutes(router, admin, client);
  const unavailable = (res: express.Response) => res.status(503).json({ success: false, error: 'Document storage unavailable. Apply the approved Document Centre migration in an isolated environment first.' });
  router.get('/admin/document-settings', admin, async (req, res) => {
    try {
      const db = client(); if (!db) return unavailable(res);
      const { data, error } = await db.from('corporate_document_settings').select('settings').eq('id', 1).maybeSingle();
      if (error) return unavailable(res);
      const founderId=(process.env.JAGA_MASTER_ADMIN_USER_ID || '').trim();
      const asset=founderId ? await db.from('corporate_document_signature_assets').select('auth_user_id').eq('auth_user_id',founderId).maybeSingle() : null;
      res.json({ success: true, persisted: !!data, signatureConfigured:!!asset?.data && !asset?.error,
        permissions:{canManageSignature:isMasterAdminIdentity((req as any).authUser,(req as any).user)},
        settings: data?.settings ? documentSettingsWithoutSignature(normalizeCorporateSettings(data.settings)) : verifiedJagaCorporateSettings });
    } catch { unavailable(res); }
  });
  router.put('/admin/document-settings', admin, async (req, res) => {
    if (req.body?.ssmNumber && /202503028247|003692557/i.test(req.body.ssmNumber)) {
      return res.status(400).json({ success: false, error: 'Customer registration numbers (such as SPS 202503028247) must never be used as JAGA issuer corporate settings.' });
    }
    if (['signatureAssetDataUrl','signatureAssetUpdatedBy','signatureAssetUpdatedAt'].some(key => req.body?.[key])) return res.status(400).json({success:false,error:'Use the founder-only signature asset endpoint.'});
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
  registerDocumentLifecycleRoutes(router, admin, client);
  router.post('/admin/signature-asset', admin, async (req, res) => {
    if (!isMasterAdminIdentity((req as any).authUser, (req as any).user))
      return res.status(403).json({ success:false, error:'Founder authorization required / Kebenaran pengasas diperlukan.' });
    const image = req.body?.signatureAssetDataUrl || req.body?.signatureDataUrl;
    if (typeof image !== 'string' || image.length > 275000 ||
      !/^data:image\/(png|jpeg);base64,[A-Za-z0-9+/]+={0,2}$/.test(image) ||
      (!image.startsWith('data:image/png;base64,iVBORw0KGgo') && !image.startsWith('data:image/jpeg;base64,/9j/')))
      return res.status(400).json({success:false,error:'A valid PNG/JPEG signature under 200 KB is required.'});
    try {
      const db=client(); if(!db)return unavailable(res);
      const result=await db.rpc('jaga_document_signature',{p_actor:(req as any).authUser.id,p_data:image});
      if(result.error)return res.status(403).json({success:false,error:'Approved database signatory binding required.'});
      res.json({success:true,message:'Signature asset retained privately; individual finalization still requires authorization.'});
    } catch {unavailable(res);}
  });
}
