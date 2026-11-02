import type { Request, Response } from 'express';

export const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const actions = ['grant_annual', 'grant_monthly', 'grant_complimentary', 'custom_duration', 'activate', 'extend_days', 'shorten_days', 'correct_expiry', 'suspend', 'revoke'];
const message = 'Operasi pentadbiran tidak tersedia. Sila cuba semula / Administrative operation unavailable. Please retry.';
const deletionErrors: Record<string, string> = {
  DELETE_CONFIRMATION_REQUIRED: 'Pratonton dan pengesahan diperlukan / A current preview and confirmation are required.',
  DELETE_REQUEST_CONFLICT: 'ID permintaan telah digunakan / Request ID already used for another operation.',
  DELETE_NOT_FOUND: 'Organisasi tidak ditemui / Organization no longer exists.',
  DELETE_NAME_MISMATCH: 'Nama organisasi tidak sepadan / Organization name must match exactly.',
  DELETE_PLAN_CHANGED: 'Rekod berkaitan berubah. Semak pratonton baharu dan sahkan semula / Dependencies changed. Review the updated preview and confirm again.',
  DELETE_DEPENDENCIES_BLOCKED: 'Rujukan yang dikekalkan menghalang pemadaman / Retained references prevent deletion. Review the listed blockers.',
  DELETE_CONSTRAINT_BLOCKED: 'Kekangan pangkalan data menghalang pemadaman. Tiada perubahan disimpan / A database constraint prevents deletion. All changes were rolled back.',
  DELETE_TRANSACTION_BLOCKED: 'Pencetus pangkalan data menolak operasi pada jadual yang disenaraikan. Semua perubahan dibatalkan / A database trigger rejected the operation on the listed table. All changes were rolled back.'
};

/** All mutations and their audit evidence must commit in the same DB transaction. */
export async function masterControlRpc(db: any, name: string, args: Record<string, unknown>, res: Response) {
  const result = await db.rpc(name, args);
  if (result.error) {
    const code = result.error.code;
    if (name === 'jaga_master_organization_deletion_plan' && code === 'P0002')
      return res.status(404).json({ success: false, code: 'DELETE_NOT_FOUND', error: deletionErrors.DELETE_NOT_FOUND });
    const missing = ['PGRST202', '42883'].includes(code);
    const conflict = ['P0001', '23505', '23503', '40001', '55P03'].includes(code);
    return res.status(missing ? 503 : code === '42501' ? 403 : conflict ? 409 : 503).json({
      success: false, code: missing ? 'MASTER_DATABASE_UPGRADE_REQUIRED' : conflict ? 'MASTER_CONFLICT' : 'MASTER_OPERATION_FAILED',
      error: missing ? 'Fungsi transaksi belum tersedia / Required transactional database functions are not installed.' : message
    });
  }
  if (!result.data?.success) {
    const code = result.data?.code;
    if (name === 'jaga_master_delete_organization' && Object.hasOwn(deletionErrors, code)) {
      return res.status(code === 'DELETE_NOT_FOUND' ? 404 : 409).json({
        success: false, code, error: deletionErrors[code],
        ...(result.data.plan?.planVersion === 2 ? { plan: result.data.plan } : {}),
        ...(Array.isArray(result.data.blockers) ? { blockers: result.data.blockers } : {})
      });
    }
    return res.status(409).json({ success: false, code: 'MASTER_CONFLICT', error: message });
  }
  if (name === 'jaga_master_organization_deletion_plan' && (!Array.isArray(result.data.steps) || !Array.isArray(result.data.profiles) || !Array.isArray(result.data.retainedReferences)))
    return res.status(503).json({ success: false, code: 'MASTER_DATABASE_UPGRADE_REQUIRED', error: 'Reviewed dependency analysis required / Analisis kebergantungan yang disemak diperlukan' });
  return res.json(result.data);
}

export function actorArguments(req: Request) {
  return { p_actor: (req as any).user.id, p_actor_auth: (req as any).authUser.id };
}

export function validMasterMutation(req: Request, res: Response, target: string) {
  if (!uuid.test(target) || !uuid.test(req.body?.requestId || '') || typeof req.body?.reason !== 'string' || !req.body.reason.trim() || req.body.reason.length > 1000) {
    res.status(400).json({ success: false, error: 'ID permintaan dan sebab yang sah diperlukan / A valid request ID and administrative reason are required.' });
    return false;
  }
  return true;
}

export function subscriptionGrantHandler(getDatabase: () => any) {
  return async (req: Request, res: Response) => {
    const db = getDatabase();
    if (!db) return res.status(503).json({ success: false, error: message });
    if (!validMasterMutation(req, res, req.params.userId)) return;
    const { adjustmentType, days, exactExpiryDate, requestId, reason } = req.body;
    if (!actions.includes(adjustmentType) || (['extend_days', 'shorten_days', 'custom_duration', 'grant_complimentary'].includes(adjustmentType) && (!Number.isSafeInteger(days) || days < 1 || days > 3650))) {
      return res.status(400).json({ success: false, error: 'Tempoh atau tindakan tidak sah / Invalid entitlement action or duration.' });
    }
    const expected = req.body.expectedUpdatedAt;
    if (expected != null && (typeof expected !== 'string' || expected.length > 64 || !/^\d{4}-\d{2}-\d{2}T/.test(expected) || !Number.isFinite(Date.parse(expected))))
      return res.status(400).json({ success: false, error: 'Versi rekod tidak sah / Invalid record version.' });
    let expiry: string | null = null;
    if (adjustmentType === 'correct_expiry') {
      if (typeof exactExpiryDate !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(exactExpiryDate) || !Number.isFinite(Date.parse(exactExpiryDate)) || new Date(exactExpiryDate).toISOString().slice(0, 10) !== exactExpiryDate) {
        return res.status(400).json({ success: false, error: 'Tarikh luput tidak sah / Invalid expiration date.' });
      }
      expiry = exactExpiryDate + 'T23:59:59.999Z';
    }
    try {
      return await masterControlRpc(db, 'jaga_master_adjust_subscription', {
        ...actorArguments(req), p_user: req.params.userId, p_action: adjustmentType,
        p_expected_updated_at: req.body.expectedUpdatedAt ?? null,
        p_days: days ?? null, p_expiry: expiry, p_reason: reason.trim(), p_request_id: requestId
      }, res);
    } catch { return res.status(503).json({ success: false, error: message }); }
  };
}
