import React, { useState, useEffect, useRef } from 'react';
import {
  Crown,
  Shield,
  ShieldCheck,
  Users,
  Tag,
  CreditCard,
  Building2,
  Activity,
  Search,
  RefreshCw,
  PlusCircle,
  AlertTriangle,
  Trash2,
  UserX,
  X,
  Download,
  Info,
  Sliders,
  ArrowLeft,
  Edit,
  Phone,
  HardHat,
  Truck,
  Eye,
  CheckCircle2,
  Clock,
  Archive,
  RotateCcw
} from 'lucide-react';
import { AdminPagination } from './AdminPagination';
import { db } from '../lib/db';
import { Language, getT } from '../lib/translations';

interface MasterControlViewProps {
  lang: Language;
  userId: string;
  showToast: (msg: string, type?: 'success' | 'error' | 'info') => void;
}

type MasterTab = 'users' | 'stickers' | 'subscriptions' | 'organizations' | 'system';

export function MasterControlView({ lang, userId, showToast }: MasterControlViewProps) {
  const t = getT(lang);
  const pendingRequests = useRef(new Map<string, { signature: string; id: string }>());
  const mutationBody = (scope: string, payload: Record<string, unknown>) => {
    const signature = JSON.stringify(payload);
    let entry = pendingRequests.current.get(scope);
    if (!entry || entry.signature !== signature) {
      entry = { signature, id: crypto.randomUUID() }; pendingRequests.current.set(scope, entry);
    }
    return JSON.stringify({ ...payload, requestId: entry.id });
  };
  const statusLabel = (value: string) => ({ active: t.masterSubStatusFilterActive, no_subscription: t.masterSubStatusFilterNoSub,
    past_due: t.masterSubStatusFilterPastDue, grace_period: t.masterGraceStatus, expired: t.masterSubStatusFilterExpired,
    cancelled: t.masterSubStatusFilterCancelled, suspended: t.masterSubStatusFilterSuspended, revoked: t.masterSubStatusFilterRevoked,
    archived: t.masterArchivedStatus, ended: t.masterEndedStatus }[value] || value);
  const dependencyLabels: Record<string, string> = { workersCount:t.masterDependencyWorkers, stickersCount:t.masterDependencyStickers,
    documentsCount:t.masterDependencyDocuments, quotationsCount:t.masterDependencyQuotations, fieldCollectionsCount:t.masterDependencyCollections,
    ordersCount:t.masterDependencyOrders, paymentsCount:t.masterDependencyPayments, additionalDependenciesCount:t.masterDependencyOther };
  const operationError = (data: any) => data.code === 'MASTER_DATABASE_UPGRADE_REQUIRED' ? t.masterDatabaseUpgradeRequired
    : data.code === 'MASTER_CONFLICT' ? t.masterConflict : data.blockers?.length
    ? data.blockers.map((b:any)=>`${b.table}${b.column?'.'+b.column:''}${b.constraint?' ['+b.constraint+']':''}: ${t.masterDeleteRequiredReference}`).join('; ')
    : data.error || t.toastOperationFailed;
  const [activeTab, setActiveTab] = useState<MasterTab>('users');
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [actionProcessing, setActionProcessing] = useState<boolean>(false);

  // --------------------------------------------------------------------------
  // STATE: USER MANAGEMENT
  // --------------------------------------------------------------------------
  const [userOffset,setUserOffset] = useState(0);
  const [userTotal,setUserTotal] = useState(0);
  const [usersList, setUsersList] = useState<any[]>([]);
  const [userSearch, setUserSearch] = useState<string>('');
  const [userRoleFilter, setUserRoleFilter] = useState<string>('all');
  const [selectedUserImpact, setSelectedUserImpact] = useState<any | null>(null);
  const [userToDelete, setUserToDelete] = useState<any | null>(null);
  const [deletePermanent, setDeletePermanent] = useState<boolean>(false);
  const [deleteConfirmText, setDeleteConfirmText] = useState<string>('');
  const [deleteReason, setDeleteReason] = useState<string>('');

  // --------------------------------------------------------------------------
  // STATE: QR STICKER & PIN CONTROL
  // --------------------------------------------------------------------------
  const [stickersList, setStickersList] = useState<any[]>([]);
  const [stickerSearch, setStickerSearch] = useState<string>('');
  const [stickerStatusFilter, setStickerStatusFilter] = useState<string>('all');
  const [selectedStickerHistory, setSelectedStickerHistory] = useState<any | null>(null);
  const [showProvisionModal, setShowProvisionModal] = useState<boolean>(false);
  const [provisionQty, setProvisionQty] = useState<number>(10);
  const [provisionOrgId, setProvisionOrgId] = useState<string>('');
  const [stickerToReassign, setStickerToReassign] = useState<any | null>(null);
  const [reassignProfileId, setReassignProfileId] = useState<string>('');
  const [reassignOrgId, setReassignOrgId] = useState<string>('');
  const [reassignReason, setReassignReason] = useState<string>('');
  const [stickerToDelete, setStickerToDelete] = useState<any | null>(null);
  const [stickerDeleteConfirmText, setStickerDeleteConfirmText] = useState<string>('');
  const [stickerDeleteReason, setStickerDeleteReason] = useState<string>('');

  // --------------------------------------------------------------------------
  // STATE: SUBSCRIPTION CONTROL
  // --------------------------------------------------------------------------
  const [subscriptionsList, setSubscriptionsList] = useState<any[]>([]);
  const [subOffset,setSubOffset] = useState(0);
  const [subTotal,setSubTotal] = useState(0);
  const [subSearch, setSubSearch] = useState<string>('');
  const [subStatusFilter, setSubStatusFilter] = useState<string>('all');
  const [selectedSubForAdjust, setSelectedSubForAdjust] = useState<any | null>(null);
  const [adjustType, setAdjustType] = useState<string>('grant_annual');
  const [adjustDays, setAdjustDays] = useState<number>(30);
  const [adjustExactExpiry, setAdjustExactExpiry] = useState<string>('');
  const [adjustReason, setAdjustReason] = useState<string>('');
  const [selectedChipEvidence, setSelectedChipEvidence] = useState<any | null>(null);

  // --------------------------------------------------------------------------
  // STATE: B2B ORGANIZATIONS & WORKFORCE MANAGEMENT
  // --------------------------------------------------------------------------
  const [orgsList, setOrgsList] = useState<any[]>([]);
  const [selectedOrgForEdit, setSelectedOrgForEdit] = useState<any | null>(null);
  const [orgEditName, setOrgEditName] = useState<string>('');
  const [orgEditCategory, setOrgEditCategory] = useState<string>('construction_heavy_machinery');
  const [orgEditContact, setOrgEditContact] = useState<string>('');
  const [orgEditEmail, setOrgEditEmail] = useState<string>('');
  const [orgEditPhone, setOrgEditPhone] = useState<string>('');
  const [orgEditBillingRate, setOrgEditBillingRate] = useState<number>(3.99);
  const [orgEditStickerPrice, setOrgEditStickerPrice] = useState<number>(5.00);
  const [orgEditFieldCode, setOrgEditFieldCode] = useState<string>('');

  // Organization Archiving & Deletion state
  const [orgStatusFilter, setOrgStatusFilter] = useState<string>('all');
  const [orgToArchive, setOrgToArchive] = useState<any | null>(null);
  const [archiveReason, setArchiveReason] = useState<string>('');
  const [orgToRestore, setOrgToRestore] = useState<any | null>(null);
  const [restoreReason, setRestoreReason] = useState<string>('');
  const [orgToDelete, setOrgToDelete] = useState<any | null>(null);
  const [deleteOrgConfirmName, setDeleteOrgConfirmName] = useState<string>('');
  const [deleteOrgReason, setDeleteOrgReason] = useState<string>('');
  const [deleteOrgError, setDeleteOrgError] = useState<string>('');
  const [orgDependencyReport, setOrgDependencyReport] = useState<any | null>(null);
  const [isLoadingReport, setIsLoadingReport] = useState<boolean>(false);

  const renderDeletionPlan = () => {
    if (!orgDependencyReport) return null;
    if (orgDependencyReport.planVersion !== 2) return <p role="alert">{t.masterDatabaseUpgradeRequired}</p>;
    const actions: Record<string, string> = { delete:t.masterDeleteActionDelete, detach:t.masterDeleteActionDetach,
      archive:t.masterDeleteActionArchive, preserve:t.masterDeleteActionPreserve, revoke:t.masterDeleteActionRevoke, retain:t.masterDeleteActionRetain };
    const reasons: Record<string, string> = { required_reference:t.masterDeleteRequiredReference, unknown_dependency:t.masterDeleteUnknownDependency,
      identity_review:t.masterDeleteIdentityReview, other_organization:t.masterDeleteOtherOrganization, legacy_qr_review:t.masterDeleteLegacyQr, constraint_review:t.masterDeleteConstraintReview };
    return <section aria-label={t.masterDeletePlanTitle} className="space-y-3 text-sm">
      <h4 className="font-bold">{t.masterDeletePlanTitle}</h4>
      <ul className="space-y-2">{orgDependencyReport.steps?.map((step: any, index: number) => <li key={index}>
        <code>{step.table}</code>: {step.count} — {actions[step.action] || step.action}
      </li>)}</ul>
      {orgDependencyReport.blockers?.length > 0 && <div role="alert">
        <h4 className="font-bold">{t.masterDeleteBlockers}</h4>
        <ul className="space-y-2">{orgDependencyReport.blockers.map((blocker: any, index: number) => <li key={index}>
          <code>{blocker.table}{blocker.column ? '.' + blocker.column : ''}</code> {blocker.count != null ? `(${blocker.count})` : ''}
          {blocker.constraint && <span> [{blocker.constraint}]</span>}: {reasons[blocker.reason] || t.masterDeleteConstraintReview}
        </li>)}</ul>
      </div>}
    </section>;
  };

  // Selected organization for viewing its workers
  const [selectedOrgForWorkers, setSelectedOrgForWorkers] = useState<any | null>(null);
  const [workersList, setWorkersList] = useState<any[]>([]);
  const [workerSearch, setWorkerSearch] = useState<string>('');
  const [workerStatusFilter, setWorkerStatusFilter] = useState<string>('all');
  const [workerTotal, setWorkerTotal] = useState<number>(0);
  const [isWorkersLoading, setIsWorkersLoading] = useState<boolean>(false);

  // Worker edit state
  const [workerToEdit, setWorkerToEdit] = useState<any | null>(null);
  const [newWorkerName, setNewWorkerName] = useState<string>('');
  const [workerEditReason, setWorkerEditReason] = useState<string>('');

  // Worker delete state
  const [workerToDelete, setWorkerToDelete] = useState<any | null>(null);
  const [workerDeleteReason, setWorkerDeleteReason] = useState<string>('');
  const [selectedWorkerImpact, setSelectedWorkerImpact] = useState<any | null>(null);

  // Worker full details state
  const [selectedWorkerDetails, setSelectedWorkerDetails] = useState<any | null>(null);

  // --------------------------------------------------------------------------
  // STATE: SYSTEM & AUDIT LOGS
  // --------------------------------------------------------------------------
  const [systemHealth, setSystemHealth] = useState<any | null>(null);
  const [auditLogs, setAuditLogs] = useState<any[]>([]);
  const [auditActionFilter, setAuditActionFilter] = useState<string>('');
  const [auditEntityFilter, setAuditEntityFilter] = useState<string>('');
  const [adminsList, setAdminsList] = useState<any[]>([]);
  const [selectedAuditLog, setSelectedAuditLog] = useState<any | null>(null);

  // Helper for authenticated master API fetch
  const masterFetch = async (endpoint: string, options: RequestInit = {}) => {
    const authHeaders = await db.getAuthHeaders();
    const res = await fetch(`/api/admin/master${endpoint}`, {
      ...options,
      headers: {
        'Content-Type': 'application/json',
        ...authHeaders,
        ...(options.headers || {})
      }
    });
    return res;
  };

  // --------------------------------------------------------------------------
  // DATA LOADERS
  // --------------------------------------------------------------------------
  const loadUsers = async (search = userSearch, role = userRoleFilter, offset=0) => {
    setIsLoading(true);
    try {
      const res = await masterFetch(`/users?q=${encodeURIComponent(search)}&role=${role}&limit=50&offset=${offset}`);
      if (res.ok) {
        const data = await res.json();
        setUsersList(data.users || []);
        setUserOffset(offset);setUserTotal(data.total || 0);
      } else {
        showToast(t.toastFailedLoadUsers, 'error');
      }
    } catch {
      showToast(t.toastConnectionError, 'error');
    } finally {
      setIsLoading(false);
    }
  };

  const loadStickers = async (search = stickerSearch, status = stickerStatusFilter) => {
    setIsLoading(true);
    try {
      const res = await masterFetch(`/stickers?q=${encodeURIComponent(search)}&status=${status}`);
      if (res.ok) {
        const data = await res.json();
        setStickersList(data.stickers || []);
      } else {
        showToast(t.toastFailedLoadStickers, 'error');
      }
    } catch {
      showToast(t.toastConnectionError, 'error');
    } finally {
      setIsLoading(false);
    }
  };

  const loadSubscriptions = async (search = subSearch, status = subStatusFilter, offset = 0) => {
    setIsLoading(true);
    try {
      const res = await masterFetch(`/subscriptions?q=${encodeURIComponent(search)}&status=${status}&limit=50&offset=${offset}`);
      if (res.ok) {
        const data = await res.json();
        setSubscriptionsList(data.subscriptions || []);
        setSubOffset(offset);setSubTotal(data.total || 0);
      } else {
        showToast(t.toastFailedLoadSubs, 'error');
      }
    } catch {
      showToast(t.toastConnectionError, 'error');
    } finally {
      setIsLoading(false);
    }
  };

  const loadOrganizations = async (status = orgStatusFilter) => {
    setIsLoading(true);
    try {
      const res = await masterFetch('/organizations');
      if (res.ok) {
        const data = await res.json();
        let list = data.organizations || [];
        if (status !== 'all') {
          list = list.filter((o: any) => o.status === status);
        }
        setOrgsList(list);
      } else {
        showToast(t.toastFailedLoadOrgs, 'error');
      }
    } catch {
      showToast(t.toastConnectionError, 'error');
    } finally {
      setIsLoading(false);
    }
  };

  const loadOrgWorkers = async (orgId: string, search = workerSearch, status = workerStatusFilter) => {
    setIsWorkersLoading(true);
    try {
      const res = await masterFetch(`/organizations/${orgId}/workers?q=${encodeURIComponent(search)}&status=${status}`);
      if (res.ok) {
        const data = await res.json();
        setWorkersList(data.workers || []);
        setWorkerTotal(data.total || (data.workers || []).length);
      } else {
        showToast(t.toastFailedLoadWorkers, 'error');
      }
    } catch {
      showToast(t.toastConnectionError, 'error');
    } finally {
      setIsWorkersLoading(false);
    }
  };

  const loadSystem = async () => {
    setIsLoading(true);
    try {
      const [hRes, aRes, admRes] = await Promise.all([
        masterFetch('/system/health'),
        masterFetch(`/system/audit-logs?action=${encodeURIComponent(auditActionFilter)}&entity=${encodeURIComponent(auditEntityFilter)}`),
        masterFetch('/system/admins')
      ]);

      if (hRes.ok) {
        const hData = await hRes.json();
        setSystemHealth(hData.health);
      }
      if (aRes.ok) {
        const aData = await aRes.json();
        setAuditLogs(aData.logs || []);
      }
      if (admRes.ok) {
        const admData = await admRes.json();
        setAdminsList(admData.admins || []);
      }
    } catch {
      showToast(t.toastFailedLoadSystem, 'error');
    } finally {
      setIsLoading(false);
    }
  };

  // Main Tab Effect
  useEffect(() => {
    if (activeTab === 'users') loadUsers();
    else if (activeTab === 'stickers') loadStickers();
    else if (activeTab === 'subscriptions') loadSubscriptions();
    else if (activeTab === 'organizations') {
      loadOrganizations();
      if (selectedOrgForWorkers) {
        loadOrgWorkers(selectedOrgForWorkers.id);
      }
    }
    else if (activeTab === 'system') loadSystem();
  }, [activeTab]);

  // Workers Tab Effect
  useEffect(() => {
    if (selectedOrgForWorkers) {
      loadOrgWorkers(selectedOrgForWorkers.id, workerSearch, workerStatusFilter);
    }
  }, [selectedOrgForWorkers, workerStatusFilter]);

  // --------------------------------------------------------------------------
  // USER ACTIONS
  // --------------------------------------------------------------------------
  const inspectUserImpact = async (userIdToInspect: string) => {
    setActionProcessing(true);
    try {
      const res = await masterFetch(`/users/${userIdToInspect}/impact`);
      if (res.ok) {
        const data = await res.json();
        setSelectedUserImpact(data);
      } else {
        showToast(t.toastOperationFailed, 'error');
      }
    } catch {
      showToast(t.toastConnectionError, 'error');
    } finally {
      setActionProcessing(false);
    }
  };

  const toggleAdminRole = async (targetUser: any) => {
    const newStatus = !targetUser.isAdmin;
    const promptMsg = newStatus
      ? (lang === 'bm' ? `Lantik ${targetUser.email} sebagai Pentadbir?` : `Promote ${targetUser.email} to Administrator?`)
      : (lang === 'bm' ? `Batal status pentadbir bagi ${targetUser.email}?` : `Revoke admin privileges from ${targetUser.email}?`);

    if (!window.confirm(promptMsg)) return;

    setActionProcessing(true);
    try {
      const res = await masterFetch(`/users/${targetUser.id}/admin-role`, {
        method: 'PUT',
        body: JSON.stringify({ isAdmin: newStatus, reason: `Master Admin role toggle` })
      });
      const data = await res.json();
      if (res.ok && data.success) {
        showToast(data.message, 'success');
        await loadUsers();
      } else {
        showToast(operationError(data), 'error');
      }
    } catch {
      showToast(t.toastConnectionError, 'error');
    } finally {
      setActionProcessing(false);
    }
  };

  const handleSuspendUser = async (targetUser: any) => {
    const reason = window.prompt(
      lang === 'bm'
        ? `Masukkan sebab penggantungan akaun ${targetUser.email}:`
        : `Enter reason for suspending account ${targetUser.email}:`
    );
    if (!reason || !reason.trim()) return;

    setActionProcessing(true);
    try {
      const res = await masterFetch(`/users/${targetUser.id}/suspend`, {
        method: 'PUT',
        body: JSON.stringify({ reason: reason.trim() })
      });
      const data = await res.json();
      if (res.ok && data.success) {
        showToast(data.message, 'success');
        await loadUsers();
      } else {
        showToast(operationError(data), 'error');
      }
    } catch {
      showToast(t.toastConnectionError, 'error');
    } finally {
      setActionProcessing(false);
    }
  };

  const handleReactivateUser = async (targetUser: any) => {
    if (!window.confirm(lang === 'bm' ? `Aktifkan semula akaun ${targetUser.email}?` : `Reactivate account ${targetUser.email}?`)) return;

    setActionProcessing(true);
    try {
      const res = await masterFetch(`/users/${targetUser.id}/reactivate`, {
        method: 'PUT',
        body: JSON.stringify({ reason: 'Master Admin account reactivation' })
      });
      const data = await res.json();
      if (res.ok && data.success) {
        showToast(data.message, 'success');
        await loadUsers();
      } else {
        showToast(operationError(data), 'error');
      }
    } catch {
      showToast(t.toastConnectionError, 'error');
    } finally {
      setActionProcessing(false);
    }
  };

  const executeDeleteUser = async () => {
    if (!userToDelete) return;
    if (deletePermanent && deleteConfirmText.trim() !== 'DELETE') {
      showToast(t.toastTypeDeleteConfirm, 'error');
      return;
    }
    if (!deleteReason.trim()) {
      showToast(t.toastProvideReason, 'error');
      return;
    }

    setActionProcessing(true);
    try {
      const res = await masterFetch(`/users/${userToDelete.id}`, {
        method: 'DELETE',
        body: JSON.stringify({
          permanent: deletePermanent,
          confirmText: deleteConfirmText.trim(),
          reason: deleteReason.trim()
        })
      });
      const data = await res.json();
      if (res.ok && data.success) {
        showToast(data.message, 'success');
        setUserToDelete(null);
        setSelectedUserImpact(null);
        setDeleteConfirmText('');
        setDeleteReason('');
        await loadUsers();
      } else {
        showToast(operationError(data), 'error');
      }
    } catch {
      showToast(t.toastConnectionError, 'error');
    } finally {
      setActionProcessing(false);
    }
  };

  // --------------------------------------------------------------------------
  // STICKER ACTIONS
  // --------------------------------------------------------------------------
  const inspectStickerHistory = async (pinOrId: string) => {
    setActionProcessing(true);
    try {
      const res = await masterFetch(`/stickers/${pinOrId}/history`);
      if (res.ok) {
        const data = await res.json();
        setSelectedStickerHistory(data);
      } else {
        showToast(t.toastOperationFailed, 'error');
      }
    } catch {
      showToast(t.toastConnectionError, 'error');
    } finally {
      setActionProcessing(false);
    }
  };

  const executeProvisionStickers = async () => {
    setActionProcessing(true);
    try {
      const res = await masterFetch('/stickers/provision', {
        method: 'POST',
        body: JSON.stringify({
          quantity: provisionQty,
          organizationId: provisionOrgId || null,
          reason: 'Master Admin batch provision'
        })
      });
      const data = await res.json();
      if (res.ok && data.success) {
        showToast(t.toastStickersProvisioned.replace('{count}', String(data.count)), 'success');
        setShowProvisionModal(false);
        await loadStickers();
      } else {
        showToast(operationError(data), 'error');
      }
    } catch {
      showToast(t.toastConnectionError, 'error');
    } finally {
      setActionProcessing(false);
    }
  };

  const handleRevokeSticker = async (sticker: any) => {
    const reason = window.prompt(
      lang === 'bm'
        ? `Masukkan sebab pembatalan pelekat ${sticker.pin}:`
        : `Enter reason for revoking sticker ${sticker.pin}:`
    );
    if (!reason || !reason.trim()) return;

    setActionProcessing(true);
    try {
      const res = await masterFetch(`/stickers/${sticker.id}/revoke`, {
        method: 'PUT',
        body: JSON.stringify({ reason: reason.trim() })
      });
      const data = await res.json();
      if (res.ok && data.success) {
        showToast(data.message, 'success');
        await loadStickers();
      } else {
        showToast(operationError(data), 'error');
      }
    } catch {
      showToast(t.toastConnectionError, 'error');
    } finally {
      setActionProcessing(false);
    }
  };

  const handleUnassignSticker = async (sticker: any) => {
    if (!window.confirm(lang === 'bm' ? `Nyahpautkan pelekat ${sticker.pin}?` : `Unassign sticker ${sticker.pin}?`)) return;

    setActionProcessing(true);
    try {
      const res = await masterFetch(`/stickers/${sticker.id}/unassign`, {
        method: 'PUT',
        body: JSON.stringify({ reason: 'Master Admin unassign' })
      });
      const data = await res.json();
      if (res.ok && data.success) {
        showToast(data.message, 'success');
        await loadStickers();
      } else {
        showToast(operationError(data), 'error');
      }
    } catch {
      showToast(t.toastConnectionError, 'error');
    } finally {
      setActionProcessing(false);
    }
  };

  const executeReassignSticker = async () => {
    if (!stickerToReassign) return;
    if (!reassignProfileId.trim() && !reassignOrgId.trim()) {
      showToast(lang === 'bm' ? 'Sila nyatakan ID Profil atau ID Organisasi' : 'Provide Profile ID or Org ID', 'error');
      return;
    }
    if (!reassignReason.trim()) {
      showToast(t.toastProvideReason, 'error');
      return;
    }

    setActionProcessing(true);
    try {
      const res = await masterFetch(`/stickers/${stickerToReassign.id}/reassign`, {
        method: 'PUT',
        body: JSON.stringify({
          profileId: reassignProfileId.trim() || null,
          organizationId: reassignOrgId.trim() || null,
          reason: reassignReason.trim()
        })
      });
      const data = await res.json();
      if (res.ok && data.success) {
        showToast(data.message, 'success');
        setStickerToReassign(null);
        setReassignProfileId('');
        setReassignOrgId('');
        setReassignReason('');
        await loadStickers();
      } else {
        showToast(operationError(data), 'error');
      }
    } catch {
      showToast(t.toastConnectionError, 'error');
    } finally {
      setActionProcessing(false);
    }
  };

  const executeDeleteSticker = async () => {
    if (!stickerToDelete) return;
    if (stickerToDelete.status === 'activated' && stickerDeleteConfirmText.trim() !== stickerToDelete.pin) {
      showToast(`Type ${stickerToDelete.pin} to confirm`, 'error');
      return;
    }
    if (!stickerDeleteReason.trim()) {
      showToast(t.toastProvideReason, 'error');
      return;
    }

    setActionProcessing(true);
    try {
      const res = await masterFetch(`/stickers/${stickerToDelete.id}`, {
        method: 'DELETE',
        body: JSON.stringify({
          confirmText: stickerDeleteConfirmText.trim(),
          reason: stickerDeleteReason.trim()
        })
      });
      const data = await res.json();
      if (res.ok && data.success) {
        showToast(data.message, 'success');
        setStickerToDelete(null);
        setStickerDeleteConfirmText('');
        setStickerDeleteReason('');
        await loadStickers();
      } else {
        showToast(operationError(data), 'error');
      }
    } catch {
      showToast(t.toastConnectionError, 'error');
    } finally {
      setActionProcessing(false);
    }
  };

  // --------------------------------------------------------------------------
  // SUBSCRIPTION ACTIONS
  // --------------------------------------------------------------------------
  const openSubscriptionAdjustment = (record: any) => {
    setSelectedSubForAdjust(record); setAdjustType('grant_annual'); setAdjustDays(365);
    setAdjustExactExpiry(''); setAdjustReason('');
  };

  const executeSubscriptionAdjustment = async () => {
    if (!selectedSubForAdjust) return;
    if (!adjustReason.trim()) {
      showToast(t.toastProvideReason, 'error');
      return;
    }

    setActionProcessing(true);
    try {
      const res = await masterFetch(`/subscriptions/${selectedSubForAdjust.userId}/adjust`, {
        method: 'POST',
        body: mutationBody('subscription:' + selectedSubForAdjust.userId, {
          expectedUpdatedAt: selectedSubForAdjust.updatedAt || null,
          adjustmentType: adjustType,
          days: adjustDays,
          exactExpiryDate: adjustExactExpiry || undefined,
          reason: adjustReason.trim()
        })
      });
      const data = await res.json();
      if (res.ok && data.success) {
        showToast(data.message || t.toastSubGranted, 'success');
        pendingRequests.current.delete('subscription:' + selectedSubForAdjust.userId);
        setSelectedSubForAdjust(null);
        setAdjustReason('');
        if (activeTab === 'subscriptions') await loadSubscriptions();
        else await loadUsers();
      } else {
        showToast(operationError(data), 'error');
      }
    } catch {
      showToast(t.toastConnectionError, 'error');
    } finally {
      setActionProcessing(false);
    }
  };

  // --------------------------------------------------------------------------
  // B2B ORGANIZATION ACTIONS
  // --------------------------------------------------------------------------
  const openEditOrgModal = (org: any) => {
    setSelectedOrgForEdit(org);
    setOrgEditName(org.name);
    setOrgEditCategory(org.category);
    setOrgEditContact(org.contact_person || '');
    setOrgEditEmail(org.contact_email || '');
    setOrgEditPhone(org.contact_phone || '');
    setOrgEditBillingRate(org.billing_rate_per_worker || 3.99);
    setOrgEditStickerPrice(org.sticker_unit_price || 5.00);
    setOrgEditFieldCode(org.field_access_code || '');
  };

  const executeUpdateOrg = async () => {
    if (!selectedOrgForEdit) return;
    setActionProcessing(true);
    try {
      const res = await masterFetch(`/organizations/${selectedOrgForEdit.id}`, {
        method: 'PUT',
        body: JSON.stringify({
          name: orgEditName.trim(),
          category: orgEditCategory,
          contactPerson: orgEditContact.trim(),
          contactEmail: orgEditEmail.trim(),
          contactPhone: orgEditPhone.trim(),
          billingRate: orgEditBillingRate,
          stickerPrice: orgEditStickerPrice,
          fieldAccessCode: orgEditFieldCode.trim().toUpperCase(),
          reason: 'Master Admin organization record update'
        })
      });
      const data = await res.json();
      if (res.ok && data.success) {
        showToast(data.message, 'success');
        setSelectedOrgForEdit(null);
        await loadOrganizations();
      } else {
        showToast(operationError(data), 'error');
      }
    } catch {
      showToast(t.toastConnectionError, 'error');
    } finally {
      setActionProcessing(false);
    }
  };

  const handleToggleOrgStatus = async (org: any) => {
    const nextStatus = org.status === 'active' ? 'suspended' : 'active';
    const reason = window.prompt(
      lang === 'bm'
        ? `Masukkan sebab penukaran status organisasi ${org.name} kepada ${nextStatus}:`
        : `Enter reason for changing org ${org.name} status to ${nextStatus}:`
    );
    if (!reason || !reason.trim()) return;

    setActionProcessing(true);
    try {
      const res = await masterFetch(`/organizations/${org.id}/status`, {
        method: 'PUT',
        body: JSON.stringify({ status: nextStatus, reason: reason.trim() })
      });
      const data = await res.json();
      if (res.ok && data.success) {
        showToast(data.message, 'success');
        await loadOrganizations();
      } else {
        showToast(operationError(data), 'error');
      }
    } catch {
      showToast(t.toastConnectionError, 'error');
    } finally {
      setActionProcessing(false);
    }
  };

  const fetchDependencyReport = async (orgId: string) => {
    setIsLoadingReport(true);
    try {
      const res = await masterFetch(`/organizations/${orgId}/dependency-report`);
      const data = await res.json();
      if (res.ok && data.success) {
        setOrgDependencyReport(data);
        return data;
      } else {
        setOrgDependencyReport(null);
        setDeleteOrgError(operationError(data));
        showToast(operationError(data), 'error');
      }
    } catch {
      showToast(t.toastConnectionError, 'error');
    } finally {
      setIsLoadingReport(false);
    }
    return null;
  };

  const handleOpenArchiveModal = async (org: any) => {
    setOrgDependencyReport(null);
    setOrgToArchive(org);
    setArchiveReason('');
    await fetchDependencyReport(org.id);
  };

  const executeArchiveOrg = async () => {
    if (!orgToArchive) return;
    if (!archiveReason.trim()) {
      showToast(t.toastProvideReason, 'error');
      return;
    }
    setActionProcessing(true);
    try {
      const res = await masterFetch(`/organizations/${orgToArchive.id}/archive`, {
        method: 'POST',
        body: mutationBody('archive:' + orgToArchive.id, { reason: archiveReason.trim(), confirmName: orgToArchive.name, expectedName: orgToArchive.name })
      });
      const data = await res.json();
      if (res.ok && data.success) {
        showToast(t.toastOrgArchived, 'success');
        setOrgToArchive(null);
        setOrgDependencyReport(null);
        pendingRequests.current.delete('archive:' + orgToArchive.id);
        setArchiveReason('');
        await loadOrganizations();
      } else {
        showToast(operationError(data), 'error');
      }
    } catch {
      showToast(t.toastConnectionError, 'error');
    } finally {
      setActionProcessing(false);
    }
  };

  const handleOpenRestoreModal = (org: any) => {
    setOrgToRestore(org);
    setRestoreReason('');
  };

  const executeRestoreOrg = async () => {
    if (!orgToRestore) return;
    if (!restoreReason.trim()) {
      showToast(t.toastProvideReason, 'error');
      return;
    }
    setActionProcessing(true);
    try {
      const res = await masterFetch(`/organizations/${orgToRestore.id}/restore`, {
        method: 'POST',
        body: mutationBody('restore:' + orgToRestore.id, { reason: restoreReason.trim(), confirmName: orgToRestore.name, expectedName: orgToRestore.name })
      });
      const data = await res.json();
      if (res.ok && data.success) {
        showToast(t.toastOrgRestored, 'success');
        setOrgToRestore(null);
        setOrgDependencyReport(null);
        pendingRequests.current.delete('restore:' + orgToRestore.id);
        setRestoreReason('');
        await loadOrganizations();
      } else {
        showToast(operationError(data), 'error');
      }
    } catch {
      showToast(t.toastConnectionError, 'error');
    } finally {
      setActionProcessing(false);
    }
  };

  const handleOpenDeleteOrgModal = (org: any) => {
    setOrgToDelete(org);
    setDeleteOrgError('');
    setDeleteOrgReason('');
    setOrgDependencyReport(null);
  };

  const executePermanentlyDeleteOrg = async () => {
    if (!orgToDelete) return;
    setActionProcessing(true);
    setDeleteOrgError('');
    try {
      // Dependency analysis is internal. The founder confirms once in this dialog.
      // Retain the exact request across lost-response retries.
      const key='delete-org:'+orgToDelete.id;
      let payload=pendingRequests.current.get(key) as any;
      if (!payload) {
        const previewResponse=await masterFetch(`/organizations/${orgToDelete.id}/dependency-report`);
        const preview=await previewResponse.json();
        if (!previewResponse.ok || !preview.success || !preview.canPermanentlyDelete) {
          setDeleteOrgError(operationError(preview));return;
        }
        payload={requestId:crypto.randomUUID(),confirmName:orgToDelete.name,previewToken:preview.previewToken,
          reason:deleteOrgReason.trim() || 'Founder confirmed permanent organization removal'};
        pendingRequests.current.set(key,payload);
      }
      const res = await masterFetch(`/organizations/${orgToDelete.id}`, {method:'DELETE',body:JSON.stringify(payload)});
      const data = await res.json();
      if (res.ok && data.success) {
        showToast(
          lang === 'bm'
            ? `Organisasi "${orgToDelete.name}" telah berjaya dipadamkan secara kekal.`
            : `Organization "${orgToDelete.name}" permanently deleted.`,
          'success'
        );
        pendingRequests.current.delete('delete-org:'+orgToDelete.id);
        setOrgToDelete(null);
        setDeleteOrgReason('');
        await loadOrganizations();
      } else {
        if (data.code === 'DELETE_PLAN_CHANGED') pendingRequests.current.delete('delete-org:'+orgToDelete.id);
        const errMsg = data.error || (lang === 'bm' ? 'Gagal memadam organisasi.' : 'Failed to delete organization.');
        setDeleteOrgError(errMsg);
        showToast(errMsg, 'error');
      }
    } catch {
      setDeleteOrgError(t.toastConnectionError);
      showToast(t.toastConnectionError, 'error');
    } finally {
      setActionProcessing(false);
    }
  };

  // --------------------------------------------------------------------------
  // B2B WORKER ACTIONS
  // --------------------------------------------------------------------------
  const inspectWorkerImpact = async (orgId: string, workerId: string) => {
    setActionProcessing(true);
    try {
      const res = await masterFetch(`/organizations/${orgId}/workers/${workerId}/impact`);
      if (res.ok) {
        const data = await res.json();
        setSelectedWorkerImpact(data);
      }
    } catch {
      showToast(t.toastConnectionError, 'error');
    } finally {
      setActionProcessing(false);
    }
  };

  const executeEditWorker = async () => {
    if (!workerToEdit || !selectedOrgForWorkers) return;
    const nameVal = newWorkerName.trim();
    if (!nameVal || nameVal.length < 2 || nameVal.length > 100) {
      showToast(t.toastWorkerNameLength, 'error');
      return;
    }

    setActionProcessing(true);
    try {
      const res = await masterFetch(`/organizations/${selectedOrgForWorkers.id}/workers/${workerToEdit.id}`, {
        method: 'PATCH',
        body: JSON.stringify({
          fullName: nameVal,
          reason: workerEditReason.trim() || 'Master Admin updated worker name'
        })
      });
      const data = await res.json();
      if (res.ok && data.success) {
        showToast(t.toastWorkerNameUpdated, 'success');
        setWorkerToEdit(null);
        setNewWorkerName('');
        setWorkerEditReason('');
        await loadOrgWorkers(selectedOrgForWorkers.id);
        await loadOrganizations();
      } else {
        showToast(operationError(data), 'error');
      }
    } catch {
      showToast(t.toastConnectionError, 'error');
    } finally {
      setActionProcessing(false);
    }
  };

  const executeDeleteWorker = async () => {
    if (!workerToDelete || !selectedOrgForWorkers) return;
    if (!workerDeleteReason.trim()) {
      showToast(t.toastProvideReason, 'error');
      return;
    }

    setActionProcessing(true);
    try {
      const res = await masterFetch(`/organizations/${selectedOrgForWorkers.id}/workers/${workerToDelete.id}`, {
        method: 'DELETE',
        body: JSON.stringify({
          reason: workerDeleteReason.trim()
        })
      });
      const data = await res.json();
      if (res.ok && data.success) {
        showToast(t.toastWorkerDeleted, 'success');
        setWorkerToDelete(null);
        setSelectedWorkerImpact(null);
        setWorkerDeleteReason('');
        await loadOrgWorkers(selectedOrgForWorkers.id);
        await loadOrganizations();
      } else {
        showToast(operationError(data), 'error');
      }
    } catch {
      showToast(t.toastConnectionError, 'error');
    } finally {
      setActionProcessing(false);
    }
  };

  // Export audit logs as JSON file
  const exportAuditLogsJson = () => {
    const dataStr = 'data:text/json;charset=utf-8,' + encodeURIComponent(JSON.stringify(auditLogs, null, 2));
    const downloadAnchor = document.createElement('a');
    downloadAnchor.setAttribute('href', dataStr);
    downloadAnchor.setAttribute('download', `jaga_audit_logs_${new Date().toISOString().slice(0, 10)}.json`);
    document.body.appendChild(downloadAnchor);
    downloadAnchor.click();
    downloadAnchor.remove();
    showToast(t.toastAuditLogsExported, 'success');
  };

  return (
    <div className="space-y-8 animate-fadeIn">
      {/* MASTER ADMIN HEADER BANNER */}
      <div className="relative overflow-hidden rounded-3xl p-5 md:p-6 bg-gradient-to-r from-amber-950/60 via-slate-900 to-amber-950/40 border border-amber-500/30 shadow-2xl">
        <div className="relative z-10 flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
          <div className="space-y-2">
            <div className="flex items-center gap-3">
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-black uppercase tracking-wider bg-amber-500/20 text-amber-300 border border-amber-500/40 shadow-sm">
                <Crown size={13} className="text-amber-400" />
                <span>{t.masterRoleBadge}</span>
              </span>
              <span className="text-white/40 text-xs font-mono">• {t.masterFounderTierBadge}</span>
            </div>
            <h2 className="text-2xl md:text-3xl font-black text-white tracking-tight">
              {t.masterControlTitle}
            </h2>
            <p className="text-white/70 text-xs md:text-sm max-w-2xl leading-relaxed">
              {t.masterControlSubtitle}
            </p>
          </div>

          <button
            onClick={() => {
              if (activeTab === 'users') loadUsers();
              else if (activeTab === 'stickers') loadStickers();
              else if (activeTab === 'subscriptions') loadSubscriptions();
              else if (activeTab === 'organizations') {
                loadOrganizations();
                if (selectedOrgForWorkers) loadOrgWorkers(selectedOrgForWorkers.id);
              }
              else if (activeTab === 'system') loadSystem();
            }}
            disabled={isLoading || actionProcessing || isWorkersLoading}
            className="liquid-glass hover:bg-amber-500/15 border border-amber-500/30 text-amber-300 px-4 py-2.5 rounded-2xl text-xs font-bold flex items-center gap-2 transition shrink-0 shadow-lg"
          >
            <RefreshCw size={14} className={isLoading || isWorkersLoading ? 'animate-spin' : ''} />
            <span>{t.masterRefreshModuleBtn}</span>
          </button>
        </div>
      </div>

      {/* SUB-NAVIGATION TABS */}
      <div className="flex items-center gap-2 overflow-x-auto pb-2 border-b border-white/10">
        <button
          onClick={() => { setActiveTab('users'); setSelectedOrgForWorkers(null); }}
          className={`px-5 py-2.5 rounded-2xl text-xs font-bold transition flex items-center gap-2 shrink-0 ${
            activeTab === 'users' ? 'bg-amber-500 text-slate-950 shadow-lg font-black' : 'liquid-glass text-white/80 hover:text-white'
          }`}
        >
          <Users size={16} />
          <span>{t.masterTabUsers}</span>
        </button>

        <button
          onClick={() => { setActiveTab('stickers'); setSelectedOrgForWorkers(null); }}
          className={`px-5 py-2.5 rounded-2xl text-xs font-bold transition flex items-center gap-2 shrink-0 ${
            activeTab === 'stickers' ? 'bg-amber-500 text-slate-950 shadow-lg font-black' : 'liquid-glass text-white/80 hover:text-white'
          }`}
        >
          <Tag size={16} />
          <span>{t.masterTabStickers}</span>
        </button>

        <button
          onClick={() => { setActiveTab('subscriptions'); setSelectedOrgForWorkers(null); }}
          className={`px-5 py-2.5 rounded-2xl text-xs font-bold transition flex items-center gap-2 shrink-0 ${
            activeTab === 'subscriptions' ? 'bg-amber-500 text-slate-950 shadow-lg font-black' : 'liquid-glass text-white/80 hover:text-white'
          }`}
        >
          <CreditCard size={16} />
          <span>{t.masterTabSubscriptions}</span>
        </button>

        <button
          onClick={() => { setActiveTab('organizations'); }}
          className={`px-5 py-2.5 rounded-2xl text-xs font-bold transition flex items-center gap-2 shrink-0 ${
            activeTab === 'organizations' ? 'bg-amber-500 text-slate-950 shadow-lg font-black' : 'liquid-glass text-white/80 hover:text-white'
          }`}
        >
          <Building2 size={16} />
          <span>{t.masterTabOrganizations}</span>
        </button>

        <button
          onClick={() => { setActiveTab('system'); setSelectedOrgForWorkers(null); }}
          className={`px-5 py-2.5 rounded-2xl text-xs font-bold transition flex items-center gap-2 shrink-0 ${
            activeTab === 'system' ? 'bg-amber-500 text-slate-950 shadow-lg font-black' : 'liquid-glass text-white/80 hover:text-white'
          }`}
        >
          <Activity size={16} />
          <span>{t.masterTabSystem}</span>
        </button>
      </div>

      {/* ==================================================================== */}
      {/* TAB 1: USERS MANAGEMENT */}
      {/* ==================================================================== */}
      {activeTab === 'users' && (
        <div className="space-y-6">
          {/* Controls Bar */}
          <div className="flex flex-col md:flex-row items-stretch md:items-center justify-between gap-4">
            <div className="flex items-center gap-2 flex-wrap">
              {(['all', 'admin', 'user'] as const).map(role => (
                <button
                  key={role}
                  onClick={() => {
                    setUserRoleFilter(role);
                    loadUsers(userSearch, role);
                  }}
                  className={`px-4 py-2 rounded-2xl text-xs font-bold border transition uppercase ${
                    userRoleFilter === role ? 'bg-amber-500 text-slate-950 border-amber-400 font-black' : 'liquid-glass text-white/70 border-white/10 hover:bg-white/10'
                  }`}
                >
                  {role === 'all' ? t.masterAllUsers : role === 'admin' ? t.masterAdminsOnly : t.masterRegularUsers}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-3">
              <div className="relative">
                <Search size={14} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-white/40" />
                <input
                  type="text"
                  value={userSearch}
                  onChange={(e) => setUserSearch(e.target.value)}
                  onKeyDown={(e) => e.key === 'Enter' && loadUsers(userSearch, userRoleFilter)}
                  placeholder={t.masterSearchUserPlaceholder}
                  className="w-64 bg-white/10 border border-white/20 rounded-2xl pl-9 pr-3.5 py-2.5 text-xs text-white placeholder-white/40 focus:outline-none focus:border-amber-400 transition"
                />
              </div>
              <button
                onClick={() => loadUsers(userSearch, userRoleFilter)}
                className="bg-amber-500 hover:bg-amber-400 text-slate-950 font-black text-xs px-4 py-2.5 rounded-2xl transition"
              >
                {t.masterSearchBtn}
              </button>
            </div>
          </div>

          {/* Users Table */}
          <div className="liquid-glass rounded-3xl overflow-hidden border border-white/10 shadow-2xl">
            <AdminPagination offset={userOffset} total={userTotal} busy={isLoading} language={lang} label={lang==='bm'?'Halaman pelanggan':'Customer pages'} onChange={offset=>loadUsers(userSearch,userRoleFilter,offset)}/>
          <div className="overflow-x-auto">
              <table className="w-full text-left text-xs text-white">
                <thead className="bg-white/5 border-b border-white/10 text-white/60 font-mono uppercase text-[10px]">
                  <tr>
                    <th className="py-4 px-6">{t.masterUserColUser}</th>
                    <th className="py-4 px-6">{t.masterUserColRole}</th>
                    <th className="py-4 px-6">{t.masterUserColProfiles}</th>
                    <th className="py-4 px-6">{t.masterUserColSubscription}</th>
                    <th className="py-4 px-6">{t.masterUserColB2B}</th>
                    <th className="py-4 px-6">{t.masterUserColRegistered}</th>
                    <th className="py-4 px-6 text-right">{t.masterUserColActions}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/5">
                  {usersList.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="py-12 text-center text-white/40">
                        {isLoading ? t.masterLoadingData : t.masterNoUsersFound}
                      </td>
                    </tr>
                  ) : (
                    usersList.map(u => (
                      <tr key={u.id} className="hover:bg-white/5 transition">
                        <td className="py-4 px-6">
                          <div className="font-bold text-white flex items-center gap-2">
                            <span>{u.fullName || t.masterUnsetUserName}</span>
                            {u.isMasterAdmin && (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-black bg-amber-400 text-slate-950 shadow-sm">
                                <Crown size={10} /> {t.masterFounderBadge}
                              </span>
                            )}
                          </div>
                          <div className="text-white/60 text-[11px] font-mono">{u.email}</div>
                          {u.phone && <div className="text-white/40 text-[10px] font-mono">{u.phone}</div>}
                        </td>
                        <td className="py-4 px-6">
                          {u.isAdmin ? (
                            <span className="px-2.5 py-1 rounded-full text-[10px] font-bold bg-amber-500/20 text-amber-300 border border-amber-500/30 uppercase">
                              {t.masterAdminBadge}
                            </span>
                          ) : (
                            <span className="px-2.5 py-1 rounded-full text-[10px] font-bold bg-white/10 text-white/60 border border-white/10 uppercase">
                              {t.masterRegularUserBadge}
                            </span>
                          )}
                        </td>
                        <td className="py-4 px-6 font-mono text-white/80">
                          {u.profileCount} ({u.activeProfileCount} {t.masterActiveProfiles})
                        </td>
                        <td className="py-4 px-6">
                          {u.subscription ? (
                            <span className={`px-2.5 py-1 rounded-full text-[10px] font-bold uppercase ${
                              u.subscription.status === 'active' && !u.subscription.isPastDue
                                ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30'
                                : 'bg-red-500/20 text-red-300 border border-red-500/30'
                            }`}>
                              {u.subscription.status} (RM{u.subscription.monthlyAmount}/mo)
                            </span>
                          ) : (
                            <span className="text-white/40 text-[11px] italic">{t.masterNoSubscription}</span>
                          )}
                        </td>
                        <td className="py-4 px-6">
                          {u.hasB2BWorkerRecord ? (
                            <span className="text-amber-300 font-semibold text-[11px] flex items-center gap-1">
                              <Building2 size={12} /> {t.masterB2BActive}
                            </span>
                          ) : (
                            <span className="text-white/40 text-[11px]">-</span>
                          )}
                        </td>
                        <td className="py-4 px-6 text-white/60 text-[11px]">
                          {new Date(u.createdAt).toLocaleDateString(lang === 'bm' ? 'ms-MY' : 'en-US')}
                        </td>
                        <td className="py-4 px-6 text-right">
                          <div className="flex items-center justify-end gap-1.5 flex-wrap">
                            <button
                              onClick={() => inspectUserImpact(u.id)}
                              title={t.masterImpactBtn}
                              className="liquid-glass hover:bg-white/10 text-white/80 px-2.5 py-1.5 rounded-xl text-xs font-bold transition flex items-center gap-1"
                            >
                              <Eye size={12} />
                              <span>{t.masterImpactBtn}</span>
                            </button>

                            {!u.isMasterAdmin && (
                              <button
                                onClick={() => toggleAdminRole(u)}
                                title={u.isAdmin ? t.masterDemoteBtn : t.masterPromoteBtn}
                                className={`px-2.5 py-1.5 rounded-xl text-xs font-bold transition flex items-center gap-1 border ${
                                  u.isAdmin
                                    ? 'bg-amber-500/10 text-amber-300 border-amber-500/30 hover:bg-amber-500/20'
                                    : 'liquid-glass text-white/60 border-white/10 hover:text-white'
                                }`}
                              >
                                <Shield size={12} />
                                <span>{u.isAdmin ? t.masterDemoteBtn : t.masterPromoteBtn}</span>
                              </button>
                            )}

                            {!u.isMasterAdmin && (
                              <button
                                onClick={() => handleSuspendUser(u)}
                                title={t.masterSuspendBtn}
                                className="liquid-glass hover:bg-yellow-500/20 text-yellow-300 px-2.5 py-1.5 rounded-xl text-xs font-bold transition border border-yellow-500/30"
                              >
                                <UserX size={12} />
                              </button>
                            )}

                            {!u.isMasterAdmin && (
                              <button
                                onClick={() => {
                                  setUserToDelete(u);
                                  setDeletePermanent(false);
                                  setDeleteConfirmText('');
                                  setDeleteReason('');
                                  inspectUserImpact(u.id);
                                }}
                                title={t.masterDeleteBtn}
                                className="liquid-glass hover:bg-red-500/20 text-red-400 px-2.5 py-1.5 rounded-xl text-xs font-bold transition border border-red-500/30"
                              >
                                <Trash2 size={12} />
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* ==================================================================== */}
      {/* TAB 2: QR STICKER & PIN CONTROL */}
      {/* ==================================================================== */}
      {activeTab === 'stickers' && (
        <div className="space-y-6">
          <div className="flex flex-col md:flex-row items-stretch md:items-center justify-between gap-4">
            <div className="flex items-center gap-2 flex-wrap">
              {(['all', 'unclaimed', 'activated', 'disabled', 'assigned'] as const).map(st => (
                <button
                  key={st}
                  onClick={() => {
                    setStickerStatusFilter(st);
                    loadStickers(stickerSearch, st);
                  }}
                  className={`px-4 py-2 rounded-2xl text-xs font-bold border transition uppercase ${
                    stickerStatusFilter === st ? 'bg-amber-500 text-slate-950 border-amber-400 font-black' : 'liquid-glass text-white/70 border-white/10 hover:bg-white/10'
                  }`}
                >
                  {st === 'all' ? t.masterAllStickers : st === 'unclaimed' ? t.masterUnclaimedStickers : st === 'activated' ? t.masterActivatedStickers : st === 'disabled' ? t.masterDisabledStickers : t.masterAssignedStickers}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-3">
              <div className="relative">
                <Search size={14} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-white/40" />
                <input
                  type="text"
                  value={stickerSearch}
                  onChange={(e) => setStickerSearch(e.target.value)}
                  onKeyDown={(e) => e.key === 'Enter' && loadStickers(stickerSearch, stickerStatusFilter)}
                  placeholder={t.masterSearchPinPlaceholder}
                  className="w-56 bg-white/10 border border-white/20 rounded-2xl pl-9 pr-3.5 py-2.5 text-xs text-white placeholder-white/40 font-mono focus:outline-none focus:border-amber-400 transition"
                />
              </div>

              <button
                onClick={() => setShowProvisionModal(true)}
                className="bg-amber-500 hover:bg-amber-400 text-slate-950 font-black text-xs px-5 py-2.5 rounded-2xl shadow-lg flex items-center gap-2 transition shrink-0"
              >
                <PlusCircle size={16} />
                <span>{t.masterProvisionStickersBtn}</span>
              </button>
            </div>
          </div>

          {/* Stickers Table */}
          <div className="liquid-glass rounded-3xl overflow-hidden border border-white/10 shadow-2xl">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs text-white">
                <thead className="bg-white/5 border-b border-white/10 text-white/60 font-mono uppercase text-[10px]">
                  <tr>
                    <th className="py-4 px-6">{t.masterStickerColPin}</th>
                    <th className="py-4 px-6">{t.masterStickerColStatus}</th>
                    <th className="py-4 px-6">{t.masterStickerColOwner}</th>
                    <th className="py-4 px-6">{t.masterStickerColOrg}</th>
                    <th className="py-4 px-6">{t.masterStickerColCreated}</th>
                    <th className="py-4 px-6 text-right">{t.masterStickerColActions}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/5">
                  {stickersList.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="py-12 text-center text-white/40">
                        {isLoading ? t.masterLoadingStickers : t.masterNoStickersFound}
                      </td>
                    </tr>
                  ) : (
                    stickersList.map(s => (
                      <tr key={s.userId} className="hover:bg-white/5 transition">
                        <td className="py-4 px-6 font-mono font-bold text-amber-300 text-sm">
                          {s.pin}
                        </td>
                        <td className="py-4 px-6">
                          <span className={`px-2.5 py-1 rounded-full text-[10px] font-bold uppercase ${
                            s.status === 'activated'
                              ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30'
                              : s.status === 'unclaimed'
                              ? 'bg-amber-500/20 text-amber-300 border border-amber-500/30'
                              : s.status === 'assigned'
                              ? 'bg-blue-500/20 text-blue-300 border border-blue-500/30'
                              : 'bg-red-500/20 text-red-300 border border-red-500/30'
                          }`}>
                            {statusLabel(s.effectiveStatus || s.status)}
                          </span>
                        </td>
                        <td className="py-4 px-6">
                          {s.profileId ? (
                            <div>
                              <div className="font-semibold text-white">{s.profileLabel || 'Profile'}</div>
                              <div className="text-white/50 text-[10px] font-mono">{s.ownerEmail || s.profileId}</div>
                            </div>
                          ) : (
                            <span className="text-white/40 italic text-[11px]">{t.masterUnlinkedSticker}</span>
                          )}
                        </td>
                        <td className="py-4 px-6">
                          {s.organizationName ? (
                            <span className="font-semibold text-blue-300 flex items-center gap-1">
                              <Building2 size={12} /> {s.organizationName}
                            </span>
                          ) : (
                            <span className="text-white/40">-</span>
                          )}
                        </td>
                        <td className="py-4 px-6 text-white/60 text-[11px]">
                          {new Date(s.createdAt).toLocaleDateString(lang === 'bm' ? 'ms-MY' : 'en-US')}
                        </td>
                        <td className="py-4 px-6 text-right">
                          <div className="flex items-center justify-end gap-1.5 flex-wrap">
                            <button
                              onClick={() => inspectStickerHistory(s.pin)}
                              title={t.masterStickerHistoryBtn}
                              className="liquid-glass hover:bg-white/10 text-white/80 px-2.5 py-1.5 rounded-xl text-xs font-bold transition flex items-center gap-1"
                            >
                              <Activity size={12} />
                              <span>{t.masterStickerHistoryBtn}</span>
                            </button>

                            {s.status === 'activated' && (
                              <button
                                onClick={() => handleRevokeSticker(s)}
                                title={t.masterRevokeStickerBtn}
                                className="liquid-glass hover:bg-red-500/20 text-red-300 border border-red-500/30 px-2.5 py-1.5 rounded-xl text-xs font-bold transition"
                              >
                                {t.masterRevokeStickerBtn}
                              </button>
                            )}

                            {(s.profileId || s.organizationId) && (
                              <button
                                onClick={() => handleUnassignSticker(s)}
                                title={t.masterUnassignStickerBtn}
                                className="liquid-glass hover:bg-yellow-500/20 text-yellow-300 border border-yellow-500/30 px-2.5 py-1.5 rounded-xl text-xs font-bold transition"
                              >
                                {t.masterUnassignStickerBtn}
                              </button>
                            )}

                            <button
                              onClick={() => {
                                setStickerToReassign(s);
                                setReassignProfileId(s.profileId || '');
                                setReassignOrgId(s.organizationId || '');
                                setReassignReason('');
                              }}
                              title={t.masterReassignStickerBtn}
                              className="liquid-glass hover:bg-blue-500/20 text-blue-300 border border-blue-500/30 px-2.5 py-1.5 rounded-xl text-xs font-bold transition"
                            >
                              {t.masterReassignStickerBtn}
                            </button>

                            <button
                              onClick={() => {
                                setStickerToDelete(s);
                                setStickerDeleteConfirmText('');
                                setStickerDeleteReason('');
                              }}
                              title={t.masterDeleteStickerBtn}
                              className="liquid-glass hover:bg-red-500/20 text-red-400 border border-red-500/30 px-2.5 py-1.5 rounded-xl text-xs font-bold transition"
                            >
                              <Trash2 size={12} />
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* ==================================================================== */}
      {/* TAB 3: SUBSCRIPTION CONTROL */}
      {/* ==================================================================== */}
      {activeTab === 'subscriptions' && (
        <div className="space-y-6">
          <div className="flex flex-col md:flex-row items-stretch md:items-center justify-between gap-4">
            <div className="flex items-center gap-2 flex-wrap">
              {(['all', 'active', 'no_subscription', 'past_due', 'grace_period', 'expired', 'cancelled', 'suspended', 'revoked'] as const).map(st => (
                <button
                  key={st}
                  onClick={() => {
                    setSubStatusFilter(st);
                    loadSubscriptions(subSearch, st);
                  }}
                  className={`px-4 py-2 rounded-2xl text-xs font-bold border transition uppercase ${
                    subStatusFilter === st ? 'bg-amber-500 text-slate-950 border-amber-400 font-black' : 'liquid-glass text-white/70 border-white/10 hover:bg-white/10'
                  }`}
                >
                  {st === 'all' ? t.masterAllSubs : statusLabel(st)}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-3">
              <div className="relative">
                <Search size={14} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-white/40" />
                <input
                  type="text"
                  value={subSearch}
                  onChange={(e) => setSubSearch(e.target.value)}
                  onKeyDown={(e) => e.key === 'Enter' && loadSubscriptions(subSearch, subStatusFilter)}
                  placeholder={t.masterSearchSubPlaceholder}
                  className="w-64 bg-white/10 border border-white/20 rounded-2xl pl-9 pr-3.5 py-2.5 text-xs text-white placeholder-white/40 focus:outline-none focus:border-amber-400 transition"
                />
              </div>
              <button
                onClick={() => loadSubscriptions(subSearch, subStatusFilter)}
                className="bg-amber-500 hover:bg-amber-400 text-slate-950 font-black text-xs px-4 py-2.5 rounded-2xl transition"
              >
                {t.masterSearchBtn}
              </button>
            </div>
          </div>

          <AdminPagination offset={subOffset} total={subTotal} busy={isLoading} language={lang} label={lang==='bm'?'Halaman langganan':'Subscription pages'} onChange={offset=>loadSubscriptions(subSearch,subStatusFilter,offset)}/>
          {/* Subscriptions Table */}
          <div className="liquid-glass rounded-3xl overflow-hidden border border-white/10 shadow-2xl">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs text-white">
                <thead className="bg-white/5 border-b border-white/10 text-white/60 font-mono uppercase text-[10px]">
                  <tr>
                    <th className="py-4 px-6">{t.masterSubColSubscriber}</th>
                    <th className="py-4 px-6">{t.masterSubColStatus}</th>
                    <th className="py-4 px-6">{t.masterSubColExpiry}</th>
                    <th className="py-4 px-6">{t.masterReferencePrice}</th>
                    <th className="py-4 px-6">{t.masterSubColGrace}</th>
                    <th className="py-4 px-6">{t.masterSubColChip}</th>
                    <th className="py-4 px-6 text-right">{t.masterSubColActions}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/5">
                  {subscriptionsList.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="py-12 text-center text-white/40">
                        {isLoading ? t.masterLoadingSubs : t.masterNoSubsFound}
                      </td>
                    </tr>
                  ) : (
                    subscriptionsList.map(s => (
                      <tr key={s.userId} className="hover:bg-white/5 transition">
                        <td className="py-4 px-6">
                          <div className="font-bold text-white">{s.userName || t.masterUnsetUserName}</div>
                          <div className="text-white/60 text-[11px] font-mono">{s.userEmail}</div>
                          <div>{t.masterEntitlementSourceLabel} {s.entitlementSource === 'admin_grant' ? t.masterSourceAdminGrant : s.entitlementSource === 'complimentary_grant' ? t.masterSourceComplimentary : s.entitlementSource === 'none' ? t.masterSourceNone : t.masterSourceGateway}</div>
                          <div>{t.masterPaymentStatusLabel} {s.paymentStatus === 'paid' ? t.masterPaymentPaid : s.paymentStatus === 'failed' ? t.masterPaymentFailed : s.paymentStatus === 'unpaid' ? t.masterPaymentUnpaid : t.masterPaymentNoPayment}</div>
                        </td>
                        <td className="py-4 px-6">
                          <span className={`px-2.5 py-1 rounded-full text-[10px] font-bold uppercase ${
                            s.status === 'active' && !s.isPastDue
                              ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30'
                              : s.status === 'past_due' || s.isPastDue
                              ? 'bg-amber-500/20 text-amber-300 border border-amber-500/30'
                              : 'bg-red-500/20 text-red-300 border border-red-500/30'
                          }`}>
                            {statusLabel(s.effectiveStatus || s.status)}
                          </span>
                        </td>
                        <td className="py-4 px-6 font-mono text-xs">
                          <div>{s.currentPeriodEnd ? new Date(s.currentPeriodEnd).toLocaleDateString(lang === 'bm' ? 'ms-MY' : 'en-MY') : t.masterNoExpiry}</div>
                          <div className={`text-[10px] ${s.daysRemaining > 0 ? 'text-emerald-400' : 'text-red-400 font-bold'}`}>
                            {!s.currentPeriodEnd ? t.masterNoSubscriptionBadge : s.daysRemaining > 0
                              ? `${s.daysRemaining} ${t.masterDaysRemaining}`
                              : t.masterExpiredDaysAgo.replace('{days}', String(Math.abs(s.daysRemaining)))}
                          </div>
                        </td>
                        <td className="py-4 px-6 font-mono font-bold text-amber-300">
                          RM {Number(s.monthlyAmount ?? 0).toFixed(2)}
                          <div className="text-[10px] text-white/50 font-normal">
                            {parseFloat(s.monthlyAmount) === 39.90 ? t.masterPlanAnnual : parseFloat(s.monthlyAmount) === 0 ? t.masterPlanComplimentary : t.masterPlanMonthly}
                          </div>
                        </td>
                        <td className="py-4 px-6">
                          {s.gracePeriodDay != null ? (
                            <span className={`px-2 py-0.5 rounded text-[10px] font-mono font-bold ${
                              s.gracePeriodDay < (s.graceDays || 14)
                                ? 'bg-amber-500/20 text-amber-300 border border-amber-500/30'
                                : 'bg-red-500/20 text-red-300 border border-red-500/30'
                            }`}>
                              {s.gracePeriodDay < (s.graceDays || 14)
                                ? t.masterGraceActive.replace('{day}', String(s.gracePeriodDay))
                                : t.masterGraceExpired}
                            </span>
                          ) : (
                            <span className="text-emerald-400 text-[10px] font-mono flex items-center gap-1">
                              <CheckCircle2 size={12} /> {s.status === 'no_subscription' ? t.masterNoSubscriptionBadge : statusLabel(s.effectiveStatus || s.status)}
                            </span>
                          )}
                        </td>
                        <td className="py-4 px-6">
                          {s.chipPayments && s.chipPayments.length > 0 ? (
                            <button
                              onClick={() => setSelectedChipEvidence(s.chipPayments)}
                              className="text-amber-400 hover:text-amber-300 text-xs font-semibold underline flex items-center gap-1"
                            >
                              <CreditCard size={12} />
                              <span>{s.chipPayments.length} {t.masterChipTransactionsBtn}</span>
                            </button>
                          ) : (
                            <span className="text-white/40 text-[10px] italic">{t.masterNoChipTransactions}</span>
                          )}
                        </td>
                        <td className="py-4 px-6 text-right">
                          <button
                            onClick={() => {
                              openSubscriptionAdjustment(s);
                            }}
                            className="bg-amber-500/10 hover:bg-amber-500/20 text-amber-300 border border-amber-500/30 px-3 py-1.5 rounded-xl text-xs font-bold transition flex items-center gap-1.5 ml-auto"
                          >
                            <Sliders size={12} />
                            <span>{s.status === 'no_subscription' ? t.masterConfirmGrantBtn : t.masterAdjustSubBtn}</span>
                          </button>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* ==================================================================== */}
      {/* TAB 4: B2B ORGANIZATIONS & WORKFORCE MANAGEMENT */}
      {/* ==================================================================== */}
      {activeTab === 'organizations' && (
        <div className="space-y-6">
          <label className="text-sm">{t.masterOrgStatusFilter}<select aria-label={t.masterOrgStatusFilter} value={orgStatusFilter} onChange={e => { setOrgStatusFilter(e.target.value); void loadOrganizations(e.target.value); }} className="ml-3 bg-slate-900 p-2 rounded-xl">
            {['all','active','suspended','ended','archived'].map(status => <option key={status} value={status}>{status === 'all' ? t.masterAllSubs : statusLabel(status)}</option>)}
          </select></label>
          {selectedOrgForWorkers ? (
            /* DETAILED WORKER DIRECTORY FOR SELECTED ORGANIZATION */
            <div className="space-y-6 animate-fadeIn">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-5 rounded-3xl bg-white/5 border border-white/10">
                <div className="flex items-center gap-3">
                  <button
                    onClick={() => {
                      setSelectedOrgForWorkers(null);
                      loadOrganizations();
                    }}
                    className="p-2 rounded-xl bg-white/10 hover:bg-white/20 text-white transition flex items-center justify-center shrink-0"
                    title={t.masterBackToOrgsBtn}
                  >
                    <ArrowLeft size={18} />
                  </button>
                  <div>
                    <div className="flex items-center gap-2">
                      <h3 className="text-xl font-bold text-white">{selectedOrgForWorkers.name}</h3>
                      <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-amber-500/20 text-amber-300 border border-amber-500/30 uppercase">
                        {selectedOrgForWorkers.category}
                      </span>
                    </div>
                    <p className="text-white/60 text-xs">
                      {t.masterWorkerMgmtSubtitle}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <span className="px-3 py-1 rounded-2xl bg-white/10 text-white text-xs font-bold font-mono">
                    {workerTotal} {t.masterWorkersCountUnit}
                  </span>
                </div>
              </div>

              {/* Worker Search & Filters */}
              <div className="flex flex-col md:flex-row items-stretch md:items-center justify-between gap-4">
                <div className="flex items-center gap-2 flex-wrap">
                  {(['all', 'active', 'suspended'] as const).map(st => (
                    <button
                      key={st}
                      onClick={() => {
                        setWorkerStatusFilter(st);
                        loadOrgWorkers(selectedOrgForWorkers.id, workerSearch, st);
                      }}
                      className={`px-4 py-2 rounded-2xl text-xs font-bold border transition uppercase ${
                        workerStatusFilter === st ? 'bg-amber-500 text-slate-950 border-amber-400 font-black' : 'liquid-glass text-white/70 border-white/10 hover:bg-white/10'
                      }`}
                    >
                      {st === 'all' ? t.masterWorkerStatusFilterAll : st === 'active' ? t.masterWorkerStatusFilterActive : t.masterWorkerStatusFilterSuspended}
                    </button>
                  ))}
                </div>

                <div className="flex items-center gap-3">
                  <div className="relative">
                    <Search size={14} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-white/40" />
                    <input
                      type="text"
                      value={workerSearch}
                      onChange={(e) => setWorkerSearch(e.target.value)}
                      onKeyDown={(e) => e.key === 'Enter' && loadOrgWorkers(selectedOrgForWorkers.id, workerSearch, workerStatusFilter)}
                      placeholder={t.masterSearchWorkerPlaceholder}
                      className="w-64 bg-white/10 border border-white/20 rounded-2xl pl-9 pr-3.5 py-2.5 text-xs text-white placeholder-white/40 focus:outline-none focus:border-amber-400 transition"
                    />
                  </div>
                  <button
                    onClick={() => loadOrgWorkers(selectedOrgForWorkers.id, workerSearch, workerStatusFilter)}
                    className="bg-amber-500 hover:bg-amber-400 text-slate-950 font-black text-xs px-4 py-2.5 rounded-2xl transition"
                  >
                    {t.masterSearchBtn}
                  </button>
                </div>
              </div>

              {/* Workers Table */}
              <div className="liquid-glass rounded-3xl overflow-hidden border border-white/10 shadow-2xl">
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs text-white">
                    <thead className="bg-white/5 border-b border-white/10 text-white/60 font-mono uppercase text-[10px]">
                      <tr>
                        <th className="py-4 px-6">{t.masterWorkerColName}</th>
                        <th className="py-4 px-6">{t.masterWorkerColId}</th>
                        <th className="py-4 px-6">{t.masterWorkerColProfile}</th>
                        <th className="py-4 px-6">{t.masterWorkerColSticker}</th>
                        <th className="py-4 px-6">{t.masterWorkerColStatus}</th>
                        <th className="py-4 px-6">{t.masterWorkerColRegistered}</th>
                        <th className="py-4 px-6 text-right">{t.masterWorkerColActions}</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-white/5">
                      {workersList.length === 0 ? (
                        <tr>
                          <td colSpan={7} className="py-12 text-center text-white/40">
                            {isWorkersLoading ? t.masterLoadingWorkers : t.masterNoWorkersFound}
                          </td>
                        </tr>
                      ) : (
                        workersList.map(w => (
                          <tr key={w.id} className="hover:bg-white/5 transition">
                            <td className="py-4 px-6 font-bold text-white">
                              <div>{w.fullName}</div>
                              {w.workerPhone && (
                                <div className="text-white/50 text-[10px] font-mono">{w.workerPhone}</div>
                              )}
                            </td>
                            <td className="py-4 px-6 font-mono text-white/50 text-[11px]">
                              {w.id.slice(0, 8)}...
                            </td>
                            <td className="py-4 px-6">
                              <div className="font-semibold text-emerald-400">
                                Blood: {w.bloodType}
                              </div>
                              {w.siteLocation && (
                                <div className="text-white/50 text-[10px] truncate max-w-xs">{w.siteLocation}</div>
                              )}
                            </td>
                            <td className="py-4 px-6">
                              {w.sticker ? (
                                <span className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[10px] font-mono font-bold uppercase ${
                                  w.sticker.status === 'activated'
                                    ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30'
                                    : 'bg-blue-500/20 text-blue-300 border border-blue-500/30'
                                }`}>
                                  <Tag size={10} /> {w.sticker.pin}
                                </span>
                              ) : (
                                <span className="text-white/40 text-[11px] italic">{t.masterUnlinkedSticker}</span>
                              )}
                            </td>
                            <td className="py-4 px-6">
                              <span className={`px-2.5 py-1 rounded-full text-[10px] font-bold uppercase ${
                                w.isActive
                                  ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30'
                                  : 'bg-red-500/20 text-red-300 border border-red-500/30'
                              }`}>
                                {w.isActive ? t.masterWorkerStatusActive : t.masterWorkerStatusSuspended}
                              </span>
                            </td>
                            <td className="py-4 px-6 text-white/60 text-[11px]">
                              {new Date(w.createdAt).toLocaleDateString(lang === 'bm' ? 'ms-MY' : 'en-US')}
                            </td>
                            <td className="py-4 px-6 text-right">
                              <div className="flex items-center justify-end gap-1.5 flex-wrap">
                                <button
                                  onClick={() => setSelectedWorkerDetails(w)}
                                  className="liquid-glass hover:bg-white/10 text-white/80 px-2.5 py-1.5 rounded-xl text-xs font-bold transition flex items-center gap-1"
                                  title={t.masterViewWorkerDetailsBtn}
                                >
                                  <Eye size={12} />
                                  <span>{t.masterViewWorkerDetailsBtn}</span>
                                </button>

                                <button
                                  onClick={() => {
                                    setWorkerToEdit(w);
                                    setNewWorkerName(w.fullName);
                                    setWorkerEditReason('');
                                  }}
                                  className="bg-amber-500/10 hover:bg-amber-500/20 text-amber-300 border border-amber-500/30 px-2.5 py-1.5 rounded-xl text-xs font-bold transition flex items-center gap-1"
                                  title={t.masterEditWorkerBtn}
                                >
                                  <Edit size={12} />
                                  <span>{t.masterEditWorkerBtn}</span>
                                </button>

                                <button
                                  onClick={() => {
                                    setWorkerToDelete(w);
                                    inspectWorkerImpact(selectedOrgForWorkers.id, w.id);
                                    setWorkerDeleteReason('');
                                  }}
                                  className="liquid-glass hover:bg-red-500/20 text-red-400 border border-red-500/30 px-2.5 py-1.5 rounded-xl text-xs font-bold transition"
                                  title={t.masterDeleteWorkerBtn}
                                >
                                  <Trash2 size={12} />
                                </button>
                              </div>
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          ) : (
            /* ORGANIZATIONS LIST TABLE */
            <div className="space-y-6">
              <div className="flex items-center justify-between">
                <h3 className="text-lg font-bold text-white">
                  {t.masterOrgsTitle}
                </h3>
              </div>

              <div className="liquid-glass rounded-3xl overflow-hidden border border-white/10 shadow-2xl">
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs text-white">
                    <thead className="bg-white/5 border-b border-white/10 text-white/60 font-mono uppercase text-[10px]">
                      <tr>
                        <th className="py-4 px-6">{t.masterOrgColName}</th>
                        <th className="py-4 px-6">{t.masterOrgColCategory}</th>
                        <th className="py-4 px-6">{t.masterOrgColContact}</th>
                        <th className="py-4 px-6">{t.masterOrgColRates}</th>
                        <th className="py-4 px-6">{t.masterOrgColWorkers}</th>
                        <th className="py-4 px-6">{t.masterOrgColFieldCode}</th>
                        <th className="py-4 px-6">{t.masterOrgColStatus}</th>
                        <th className="py-4 px-6 text-right">{t.masterOrgColActions}</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-white/5">
                      {orgsList.length === 0 ? (
                        <tr>
                          <td colSpan={8} className="py-12 text-center text-white/40">
                            {isLoading ? t.masterLoadingOrgs : t.masterNoOrgsFound}
                          </td>
                        </tr>
                      ) : (
                        orgsList.map(o => (
                          <tr key={o.id} className="hover:bg-white/5 transition">
                            <td className="py-4 px-6 font-bold text-white">
                              <div>{o.name}</div>
                              <div className="text-white/40 text-[10px] font-mono">{o.id}</div>
                            </td>
                            <td className="py-4 px-6">
                              <span className="px-2.5 py-1 rounded-full text-[10px] font-bold bg-white/10 text-white/70 uppercase">
                                {o.category}
                              </span>
                            </td>
                            <td className="py-4 px-6">
                              <div className="font-semibold text-white">{o.contact_person || '-'}</div>
                              <div className="text-white/50 text-[10px] font-mono">{o.contact_email || '-'}</div>
                            </td>
                            <td className="py-4 px-6 font-mono text-[11px]">
                              <div>RM {parseFloat(o.billing_rate_per_worker || 3.99).toFixed(2)}{t.masterPerWorkerUnit}</div>
                              <div className="text-white/50">RM {parseFloat(o.sticker_unit_price || 5.00).toFixed(2)}{t.masterPerStickerUnit}</div>
                            </td>
                            <td className="py-4 px-6 font-mono font-bold text-amber-300">
                              <button
                                onClick={() => {
                                  setSelectedOrgForWorkers(o);
                                  setWorkerSearch('');
                                  setWorkerStatusFilter('all');
                                }}
                                className="underline hover:text-amber-200 transition"
                              >
                                {o.workersCount} {t.masterWorkersCountUnit}
                              </button>
                            </td>
                            <td className="py-4 px-6 font-mono font-bold text-emerald-400">
                              {o.field_access_code || '-'}
                            </td>
                            <td className="py-4 px-6">
                              <span className={`px-2.5 py-1 rounded-full text-[10px] font-bold uppercase ${
                                o.status === 'active'
                                  ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30'
                                  : 'bg-red-500/20 text-red-300 border border-red-500/30'
                              }`}>
                                {statusLabel(o.status)}
                              </span>
                            </td>
                            <td className="py-4 px-6 text-right">
                              <div className="flex items-center justify-end gap-1.5 flex-wrap">
                                <button
                                  onClick={() => {
                                    setSelectedOrgForWorkers(o);
                                    setWorkerSearch('');
                                    setWorkerStatusFilter('all');
                                  }}
                                  className="bg-amber-500/20 hover:bg-amber-500/30 text-amber-300 border border-amber-500/40 px-3 py-1.5 rounded-xl text-xs font-bold transition flex items-center gap-1"
                                >
                                  <Users size={12} />
                                  <span>{t.masterManageWorkersBtn}</span>
                                </button>
                                <button
                                  onClick={() => openEditOrgModal(o)}
                                  className="liquid-glass hover:bg-white/10 text-white/80 px-3 py-1.5 rounded-xl text-xs font-bold transition"
                                >
                                  {t.masterEditOrgBtn}
                                </button>
                                {o.status === 'archived'
                                  ? <button disabled={actionProcessing} onClick={() => handleOpenRestoreModal(o)} className="liquid-glass px-3 py-1.5 rounded-xl text-xs flex items-center gap-1"><RotateCcw size={12} /><span>{t.masterRestoreOrgBtn}</span></button>
                                  : <button disabled={actionProcessing} onClick={() => void handleOpenArchiveModal(o)} className="liquid-glass px-3 py-1.5 rounded-xl text-xs flex items-center gap-1"><Archive size={12} /><span>{t.masterArchiveOrgBtn}</span></button>}
                                <button
                                  disabled={actionProcessing}
                                  onClick={() => handleOpenDeleteOrgModal(o)}
                                  className="bg-red-500/20 hover:bg-red-500/30 text-red-300 border border-red-500/40 px-3 py-1.5 rounded-xl text-xs font-bold transition flex items-center gap-1"
                                  title={t.masterPermanentlyDeleteOrgBtn}
                                >
                                  <Trash2 size={12} />
                                  <span>{t.masterPermanentlyDeleteOrgBtn}</span>
                                </button>
                                <button
                                  disabled={o.status === 'archived' || actionProcessing}
                                  onClick={() => handleToggleOrgStatus(o)}
                                  className={`px-3 py-1.5 rounded-xl text-xs font-bold transition border ${
                                    o.status === 'active'
                                      ? 'bg-yellow-500/10 text-yellow-300 border-yellow-500/30 hover:bg-yellow-500/20'
                                      : 'bg-emerald-500/10 text-emerald-300 border-emerald-500/30 hover:bg-emerald-500/20'
                                  }`}
                                >
                                  {o.status === 'active' ? t.masterSuspendOrgBtn : t.masterReactivateOrgBtn}
                                </button>
                              </div>
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* ==================================================================== */}
      {/* TAB 5: HEALTH & AUDIT LOGS */}
      {/* ==================================================================== */}
      {activeTab === 'system' && (
        <div className="space-y-8">
          {/* Health Metrics Grid */}
          {systemHealth && (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              <div className="liquid-glass rounded-2xl p-5 border border-white/10 space-y-2">
                <div className="flex items-center justify-between text-white/60 text-xs">
                  <span>{t.masterSystemDbStatus}</span>
                  <Activity size={16} className={systemHealth.database?.connected ? 'text-emerald-400' : 'text-red-400'} />
                </div>
                <div className="text-xl font-bold text-white flex items-center gap-2">
                  <span className={`w-2.5 h-2.5 rounded-full ${systemHealth.database?.connected ? 'bg-emerald-400 animate-pulse' : 'bg-red-500'}`} />
                  <span>{systemHealth.database?.connected ? t.masterSystemDbConnected : t.masterSystemDbDisconnected}</span>
                </div>
                <div className="text-white/40 text-[10px] font-mono">
                  {t.masterSystemDbLatency} {systemHealth.database?.latencyMs}ms
                </div>
              </div>

              <div className="liquid-glass rounded-2xl p-5 border border-white/10 space-y-2">
                <div className="flex items-center justify-between text-white/60 text-xs">
                  <span>{t.masterSystemChipMode}</span>
                  <CreditCard size={16} className="text-amber-400" />
                </div>
                <div className="text-xl font-bold text-amber-300 uppercase">
                  {t.masterMode}: {systemHealth.services?.chipMode}
                </div>
                <div className="text-white/40 text-[10px]">
                  {t.masterSystemChipSignatures} {systemHealth.services?.chipSignatureVerification ? t.masterEnabled : t.masterDisabled}
                </div>
              </div>

              <div className="liquid-glass rounded-2xl p-5 border border-white/10 space-y-2">
                <div className="flex items-center justify-between text-white/60 text-xs">
                  <span>{t.masterSystemEmergencyAlerts}</span>
                  <Info size={16} className="text-blue-400" />
                </div>
                <div className="text-sm font-bold text-white">
                  {t.masterSystemEmailResend} {systemHealth.services?.resendEmailEnabled ? t.masterEnabled : t.masterDisabled}
                </div>
                <div className="text-white/40 text-[10px]">
                  {t.masterSystemSmsGateway} {systemHealth.services?.smsGatewayConfigured ? t.masterEnabled : t.masterPending}
                </div>
              </div>

              <div className="liquid-glass rounded-2xl p-5 border border-amber-500/30 bg-amber-500/5 space-y-2">
                <div className="flex items-center justify-between text-amber-300 text-xs">
                  <span>{t.masterSystemMasterIdentity}</span>
                  <Crown size={16} className="text-amber-400" />
                </div>
                <div className="text-sm font-bold text-white">
                  {t.masterSystemFounderVerified} {systemHealth.masterAdmin?.configured ? t.masterEnabled : t.masterUnconfigured}
                </div>
                <div className="text-white/50 text-[10px] font-mono truncate">
                  {systemHealth.masterAdmin?.designatedEmailMasked}
                </div>
              </div>
            </div>
          )}

          {/* Administrators Roster */}
          <div className="liquid-glass rounded-3xl p-6 border border-white/10 space-y-4">
            <h4 className="text-sm font-bold text-white uppercase tracking-wider flex items-center gap-2">
              <ShieldCheck size={16} className="text-amber-400" />
              <span>{t.masterAdminsRosterTitle}</span>
            </h4>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
              {adminsList.map(adm => (
                <div key={adm.id} className="p-3.5 rounded-2xl bg-white/5 border border-white/10 flex items-center justify-between">
                  <div>
                    <div className="font-bold text-white text-xs flex items-center gap-1.5">
                      <span>{adm.fullName || 'Admin'}</span>
                      {adm.isMasterAdmin && <Crown size={12} className="text-amber-400" />}
                    </div>
                    <div className="text-white/50 text-[11px] font-mono">{adm.email}</div>
                  </div>
                  <span className={`px-2 py-0.5 rounded-full text-[10px] font-black uppercase ${adm.isMasterAdmin ? 'bg-amber-400 text-slate-950' : 'bg-white/10 text-white/70'}`}>
                    {adm.isMasterAdmin ? t.masterFounderBadge : t.masterAdminBadge}
                  </span>
                </div>
              ))}
            </div>
          </div>

          {/* Audit Logs Table */}
          <div className="space-y-4">
            <div className="flex flex-col md:flex-row items-stretch md:items-center justify-between gap-4">
              <div>
                <h3 className="text-lg font-bold text-white">
                  {t.masterAuditTrailTitle}
                </h3>
                <p className="text-white/60 text-xs">
                  {t.masterAuditTrailSubtitle}
                </p>
              </div>

              <button
                onClick={exportAuditLogsJson}
                className="liquid-glass hover:bg-white/10 text-white px-4 py-2 rounded-2xl text-xs font-bold flex items-center gap-2 border border-white/10 shadow-lg"
              >
                <Download size={14} />
                <span>{t.masterExportAuditBtn}</span>
              </button>
            </div>

            <div className="liquid-glass rounded-3xl overflow-hidden border border-white/10 shadow-2xl">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs text-white">
                  <thead className="bg-white/5 border-b border-white/10 text-white/60 font-mono uppercase text-[10px]">
                    <tr>
                      <th className="py-4 px-6">{t.masterAuditColTime}</th>
                      <th className="py-4 px-6">{t.masterAuditColActor}</th>
                      <th className="py-4 px-6">{t.masterAuditColAction}</th>
                      <th className="py-4 px-6">{t.masterAuditColTarget}</th>
                      <th className="py-4 px-6">{t.masterAuditColReason}</th>
                      <th className="py-4 px-6 text-right">{t.masterAuditColDetails}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/5">
                    {auditLogs.length === 0 ? (
                      <tr>
                        <td colSpan={6} className="py-12 text-center text-white/40">
                          {isLoading ? t.masterLoadingData : t.masterNoAuditRecords}
                        </td>
                      </tr>
                    ) : (
                      auditLogs.map(log => (
                        <tr key={log.id} className="hover:bg-white/5 transition">
                          <td className="py-4 px-6 font-mono text-[11px] text-white/70">
                            {new Date(log.created_at || log.timestamp).toLocaleString(lang === 'bm' ? 'ms-MY' : 'en-US')}
                          </td>
                          <td className="py-4 px-6 font-mono text-white/90 text-[11px]">
                            {log.details?.actor_email || log.original_admin_email || log.admin_user_id?.slice(0, 8)}
                          </td>
                          <td className="py-4 px-6">
                            <span className="px-2 py-0.5 rounded-md text-[10px] font-mono font-bold bg-white/10 text-amber-300">
                              {log.action || (log.searched_pin ? `LOOKUP: ${log.searched_pin}` : 'EVENT')}
                            </span>
                          </td>
                          <td className="py-4 px-6 font-mono text-white/60 text-[11px]">
                            {log.details?.target_entity ? `${log.details.target_entity}: ` : ''}
                            {log.target_user_id || log.details?.target_id || log.searched_pin || '-'}
                          </td>
                          <td className="py-4 px-6 text-white/80 max-w-xs truncate">
                            {log.details?.reason || '-'}
                          </td>
                          <td className="py-4 px-6 text-right">
                            {log.details && (
                              <button
                                onClick={() => setSelectedAuditLog(log)}
                                className="text-amber-400 hover:text-amber-300 text-xs font-semibold underline"
                              >
                                {t.masterViewJsonBtn}
                              </button>
                            )}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ==================================================================== */}
      {/* MODAL: USER IMPACT & DETAILS DRAWER */}
      {/* ==================================================================== */}
      {selectedUserImpact && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm animate-fadeIn">
          <div role="dialog" aria-modal="true" aria-label={t.masterImpactTitle} className="liquid-glass rounded-3xl p-6 md:p-8 max-w-2xl w-full border border-white/20 shadow-2xl space-y-6 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-white/10 pb-4">
              <div>
                <span className="text-[10px] font-mono uppercase tracking-wider text-amber-400 font-black">
                  {t.masterImpactTitle}
                </span>
                <h3 className="text-xl font-bold text-white">{selectedUserImpact.user.fullName || t.masterUnsetUserName}</h3>
                <p className="text-white/60 text-xs font-mono">{selectedUserImpact.user.email} (ID: {selectedUserImpact.user.id})</p>
              </div>
              <button onClick={() => setSelectedUserImpact(null)} className="text-white/40 hover:text-white p-2">
                <X size={20} />
              </button>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-center">
              <div className="p-3 rounded-2xl bg-white/5 border border-white/10">
                <div className="text-xs text-white/60">{t.masterImpactEmergencyProfiles}</div>
                <div className="text-xl font-bold text-white mt-1">{selectedUserImpact.impact.profilesCount}</div>
              </div>
              <div className="p-3 rounded-2xl bg-white/5 border border-white/10">
                <div className="text-xs text-white/60">{t.masterImpactStickers}</div>
                <div className="text-xl font-bold text-amber-300 mt-1">{selectedUserImpact.impact.stickersCount}</div>
              </div>
              <div className="p-3 rounded-2xl bg-white/5 border border-white/10">
                <div className="text-xs text-white/60">{t.masterImpactOrders}</div>
                <div className="text-xl font-bold text-white mt-1">{selectedUserImpact.impact.ordersCount}</div>
              </div>
              <div className="p-3 rounded-2xl bg-white/5 border border-white/10">
                <div className="text-xs text-white/60">{t.masterImpactB2BWorkers}</div>
                <div className="text-xl font-bold text-blue-300 mt-1">{selectedUserImpact.impact.b2bWorkersCount}</div>
              </div>
            </div>

            <section className="border border-amber-400/25 rounded-2xl p-4 space-y-2">
              <p>{t.masterCurrentStatusLabel} {statusLabel(selectedUserImpact.impact.subscription?.status || 'no_subscription')}</p>
              <button className="bg-amber-400 text-slate-950 font-bold rounded-xl px-4 py-2" onClick={() => {
                const detail = selectedUserImpact;
                openSubscriptionAdjustment({userId:detail.user.id,userName:detail.user.fullName,userEmail:detail.user.email,
                  status:detail.impact.subscription?.status || 'no_subscription',updatedAt:detail.impact.subscription?.updated_at || null,
                  currentPeriodEnd:detail.impact.subscription?.current_period_end || null});
                setSelectedUserImpact(null);
              }}>{selectedUserImpact.impact.subscription ? t.masterAdjustSubBtn : t.masterGrantSubBtn}</button>
            </section>

            {selectedUserImpact.impact.profiles && selectedUserImpact.impact.profiles.length > 0 && (
              <div className="space-y-2">
                <div className="text-xs font-bold text-white uppercase">{t.masterImpactLinkedProfiles}</div>
                <div className="space-y-1.5">
                  {selectedUserImpact.impact.profiles.map((p: any) => (
                    <div key={p.id} className="p-2.5 rounded-xl bg-white/5 border border-white/10 text-xs flex items-center justify-between font-mono">
                      <span>Label: {p.profile_label || 'Me'} ({p.blood_type})</span>
                      <span className="text-white/50">{p.id}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {selectedUserImpact.impact.stickers && selectedUserImpact.impact.stickers.length > 0 && (
              <div className="space-y-2">
                <div className="text-xs font-bold text-white uppercase">{t.masterImpactPhysicalStickers}</div>
                <div className="flex flex-wrap gap-2">
                  {selectedUserImpact.impact.stickers.map((s: any) => (
                    <span key={s.id} className="px-2.5 py-1 rounded-xl bg-amber-500/20 text-amber-300 border border-amber-500/30 text-xs font-mono font-bold">
                      {s.pin} ({statusLabel(s.effectiveStatus || s.status)})
                    </span>
                  ))}
                </div>
              </div>
            )}

            <div className="flex justify-end pt-4 border-t border-white/10">
              <button
                onClick={() => setSelectedUserImpact(null)}
                className="bg-white/10 hover:bg-white/20 text-white font-bold px-5 py-2.5 rounded-2xl text-xs transition"
              >
                {t.masterCloseBtn}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ==================================================================== */}
      {/* MODAL: DELETE USER CONFIRMATION WITH SAFEGUARDS */}
      {/* ==================================================================== */}
      {userToDelete && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/85 backdrop-blur-md animate-fadeIn">
          <div className="liquid-glass rounded-3xl p-6 md:p-8 max-w-lg w-full border border-red-500/40 shadow-2xl space-y-6">
            <div className="flex items-center gap-3 text-red-400">
              <AlertTriangle size={24} />
              <h3 className="text-xl font-bold text-white">
                {t.masterDeleteUserTitle}
              </h3>
            </div>

            <p className="text-white/80 text-xs leading-relaxed">
              {t.masterDeleteUserPrompt} <strong className="text-white font-mono">{userToDelete.email}</strong>.
            </p>

            <div className="grid grid-cols-2 gap-2 p-1 bg-black/40 rounded-2xl border border-white/10 text-xs">
              <button
                type="button"
                onClick={() => setDeletePermanent(false)}
                className={`py-2 px-3 rounded-xl font-bold transition ${!deletePermanent ? 'bg-amber-500 text-slate-950 shadow' : 'text-white/60 hover:text-white'}`}
              >
                {t.masterSoftDeleteMode}
              </button>
              <button
                type="button"
                onClick={() => setDeletePermanent(true)}
                className={`py-2 px-3 rounded-xl font-bold transition ${deletePermanent ? 'bg-red-600 text-white shadow' : 'text-white/60 hover:text-white'}`}
              >
                {t.masterPermanentPurgeMode}
              </button>
            </div>

            <div className={`p-4 rounded-2xl border text-xs leading-relaxed ${deletePermanent ? 'bg-red-950/40 border-red-500/40 text-red-200' : 'bg-amber-950/40 border-amber-500/40 text-amber-200'}`}>
              {deletePermanent ? (
                <p>{t.masterPermanentPurgeNotice}</p>
              ) : (
                <p>{t.masterSoftDeleteNotice}</p>
              )}
            </div>

            <div className="space-y-1.5 text-xs">
              <label className="text-white/80 font-bold block">{t.masterDeleteReasonLabel}</label>
              <input
                type="text"
                value={deleteReason}
                onChange={(e) => setDeleteReason(e.target.value)}
                placeholder={t.masterDeleteReasonPlaceholder}
                className="w-full bg-white/10 border border-white/20 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-red-400"
              />
            </div>

            {deletePermanent && (
              <div className="space-y-1.5 text-xs">
                <label className="text-red-300 font-bold block">{t.masterTypeDeleteToConfirm}</label>
                <input
                  type="text"
                  value={deleteConfirmText}
                  onChange={(e) => setDeleteConfirmText(e.target.value)}
                  placeholder="DELETE"
                  className="w-full bg-red-950/60 border border-red-500/60 rounded-xl px-3 py-2 text-xs text-white font-mono focus:outline-none focus:border-red-400"
                />
              </div>
            )}

            <div className="flex items-center justify-end gap-3 pt-4 border-t border-white/10">
              <button
                type="button"
                onClick={() => setUserToDelete(null)}
                className="liquid-glass hover:bg-white/10 px-4 py-2.5 rounded-xl text-xs font-semibold text-white/80"
              >
                {t.masterCancelBtn}
              </button>

              <button
                type="button"
                disabled={actionProcessing || (deletePermanent && deleteConfirmText.trim() !== 'DELETE')}
                onClick={executeDeleteUser}
                className={`px-5 py-2.5 rounded-xl text-xs font-bold transition flex items-center gap-2 shadow-lg ${
                  deletePermanent
                    ? 'bg-red-600 hover:bg-red-500 text-white disabled:opacity-40 disabled:cursor-not-allowed'
                    : 'bg-amber-500 hover:bg-amber-400 text-slate-950 disabled:opacity-40'
                }`}
              >
                {actionProcessing ? t.masterProcessingBtn : (deletePermanent ? t.masterConfirmPermanentPurgeBtn : t.masterConfirmSoftDeleteBtn)}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ==================================================================== */}
      {/* MODAL: STICKER LIFECYCLE HISTORY */}
      {/* ==================================================================== */}
      {selectedStickerHistory && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm animate-fadeIn">
          <div className="liquid-glass rounded-3xl p-6 md:p-8 max-w-xl w-full border border-white/20 shadow-2xl space-y-6 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-white/10 pb-4">
              <div>
                <span className="text-[10px] font-mono uppercase tracking-wider text-amber-400 font-black">
                  {t.masterStickerHistoryTitle}
                </span>
                <h3 className="text-xl font-bold font-mono text-amber-300">{selectedStickerHistory.sticker?.pin}</h3>
                <span className="text-white/60 text-xs uppercase">{selectedStickerHistory.sticker?.status}</span>
              </div>
              <button onClick={() => setSelectedStickerHistory(null)} className="text-white/40 hover:text-white p-2">
                <X size={20} />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-3 text-xs">
              <div className="p-3 rounded-2xl bg-white/5 border border-white/10 space-y-1">
                <div className="text-white/50">{t.masterStickerHistoryActivationDate}:</div>
                <div className="font-semibold text-white">
                  {selectedStickerHistory.sticker?.activated_at
                    ? new Date(selectedStickerHistory.sticker.activated_at).toLocaleString(lang === 'bm' ? 'ms-MY' : 'en-US')
                    : '-'}
                </div>
              </div>
              <div className="p-3 rounded-2xl bg-white/5 border border-white/10 space-y-1">
                <div className="text-white/50">{t.masterStickerHistoryScans}:</div>
                <div className="font-semibold text-amber-300 text-lg">
                  {selectedStickerHistory.scansCount || (selectedStickerHistory.scans || []).length}
                </div>
              </div>
            </div>

            {selectedStickerHistory.profile && (
              <div className="p-3.5 rounded-2xl bg-white/5 border border-white/10 text-xs space-y-1.5">
                <div className="text-white/60 uppercase text-[10px] font-bold">{t.masterStickerHistoryOwner}</div>
                <div className="font-bold text-white text-sm">{selectedStickerHistory.profile.full_name || selectedStickerHistory.profile.profile_label}</div>
                <div className="text-white/50 text-[11px] font-mono">Profile ID: {selectedStickerHistory.profile.id}</div>
              </div>
            )}

            {selectedStickerHistory.auditLogs && selectedStickerHistory.auditLogs.length > 0 && (
              <div className="space-y-2">
                <div className="text-xs font-bold text-white uppercase">{t.masterStickerHistoryAuditTrail}</div>
                <div className="space-y-2 max-h-48 overflow-y-auto pr-1">
                  {selectedStickerHistory.auditLogs.map((log: any) => (
                    <div key={log.id} className="p-2.5 rounded-xl bg-white/5 border border-white/10 text-[11px] space-y-1">
                      <div className="flex items-center justify-between text-white/70">
                        <span className="font-mono font-bold text-amber-300">{log.action}</span>
                        <span className="text-[10px] text-white/40">{new Date(log.created_at || log.timestamp).toLocaleDateString()}</span>
                      </div>
                      <div className="text-white/80">{log.details?.reason || '-'}</div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            <div className="flex justify-end pt-4 border-t border-white/10">
              <button
                onClick={() => setSelectedStickerHistory(null)}
                className="bg-white/10 hover:bg-white/20 text-white font-bold px-5 py-2.5 rounded-2xl text-xs transition"
              >
                {t.masterCloseBtn}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ==================================================================== */}
      {/* MODAL: PROVISION NEW STICKERS BATCH */}
      {/* ==================================================================== */}
      {showProvisionModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm animate-fadeIn">
          <div className="liquid-glass rounded-3xl p-6 md:p-8 max-w-md w-full border border-amber-500/30 shadow-2xl space-y-6">
            <div className="flex items-center justify-between border-b border-white/10 pb-4">
              <div className="flex items-center gap-2 text-amber-400">
                <PlusCircle size={20} />
                <h3 className="text-lg font-bold text-white">{t.masterProvisionModalTitle}</h3>
              </div>
              <button onClick={() => setShowProvisionModal(false)} className="text-white/40 hover:text-white p-2">
                <X size={18} />
              </button>
            </div>

            <div className="space-y-4 text-xs">
              <div>
                <label className="text-white/80 font-bold block mb-1.5">{t.masterProvisionQtyLabel}</label>
                <input
                  type="number"
                  min="1"
                  max="500"
                  value={provisionQty}
                  onChange={(e) => setProvisionQty(parseInt(e.target.value, 10) || 1)}
                  className="w-full bg-white/10 border border-white/20 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-amber-400 font-mono"
                />
              </div>

              <div>
                <label className="text-white/80 font-bold block mb-1.5">{t.masterProvisionOrgLabel}</label>
                <select
                  value={provisionOrgId}
                  onChange={(e) => setProvisionOrgId(e.target.value)}
                  className="w-full bg-slate-900 border border-white/20 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-amber-400"
                >
                  <option value="">{t.masterGeneralB2COption}</option>
                  {orgsList.map(o => (
                    <option key={o.id} value={o.id}>{o.name}</option>
                  ))}
                </select>
              </div>
            </div>

            <div className="flex justify-end gap-3 pt-4 border-t border-white/10">
              <button
                onClick={() => setShowProvisionModal(false)}
                className="liquid-glass hover:bg-white/10 px-4 py-2 rounded-xl text-xs font-semibold text-white/80"
              >
                {t.masterCancelBtn}
              </button>
              <button
                disabled={actionProcessing}
                onClick={executeProvisionStickers}
                className="bg-amber-500 hover:bg-amber-400 text-slate-950 font-black px-5 py-2 rounded-xl text-xs transition shadow-lg"
              >
                {actionProcessing ? t.masterProcessingBtn : `${t.masterProvisionSubmitBtn} (${provisionQty})`}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ==================================================================== */}
      {/* MODAL: REASSIGN QR STICKER */}
      {/* ==================================================================== */}
      {stickerToReassign && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm animate-fadeIn">
          <div className="liquid-glass rounded-3xl p-6 md:p-8 max-w-md w-full border border-blue-500/30 shadow-2xl space-y-6">
            <div className="flex items-center justify-between border-b border-white/10 pb-4">
              <div>
                <span className="text-[10px] font-mono uppercase tracking-wider text-blue-400 font-black">
                  {t.masterReassignModalTitle}
                </span>
                <h3 className="text-xl font-bold font-mono text-white mt-1">{stickerToReassign.pin}</h3>
              </div>
              <button onClick={() => setStickerToReassign(null)} className="text-white/40 hover:text-white p-2">
                <X size={18} />
              </button>
            </div>

            <div className="space-y-4 text-xs">
              <div>
                <label className="text-white/80 font-bold block mb-1.5">{t.masterReassignProfileIdLabel}</label>
                <input
                  type="text"
                  value={reassignProfileId}
                  onChange={(e) => setReassignProfileId(e.target.value)}
                  placeholder="UUID Profile (Optional)"
                  className="w-full bg-white/10 border border-white/20 rounded-xl px-3 py-2 text-xs text-white font-mono focus:outline-none focus:border-blue-400"
                />
              </div>

              <div>
                <label className="text-white/80 font-bold block mb-1.5">{t.masterReassignOrgIdLabel}</label>
                <select
                  value={reassignOrgId}
                  onChange={(e) => setReassignOrgId(e.target.value)}
                  className="w-full bg-slate-900 border border-white/20 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-blue-400"
                >
                  <option value="">{t.masterGeneralB2COption}</option>
                  {orgsList.map(o => (
                    <option key={o.id} value={o.id}>{o.name}</option>
                  ))}
                </select>
              </div>

              <div>
                <label className="text-white/80 font-bold block mb-1.5">{t.masterReassignReasonLabel}</label>
                <input
                  type="text"
                  value={reassignReason}
                  onChange={(e) => setReassignReason(e.target.value)}
                  placeholder={t.masterReassignReasonPlaceholder}
                  className="w-full bg-white/10 border border-white/20 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-blue-400"
                />
              </div>
            </div>

            <div className="flex justify-end gap-3 pt-4 border-t border-white/10">
              <button
                onClick={() => setStickerToReassign(null)}
                className="liquid-glass hover:bg-white/10 px-4 py-2 rounded-xl text-xs font-semibold text-white/80"
              >
                {t.masterCancelBtn}
              </button>
              <button
                disabled={actionProcessing}
                onClick={executeReassignSticker}
                className="bg-blue-600 hover:bg-blue-500 text-white font-bold px-5 py-2 rounded-xl text-xs transition shadow-lg"
              >
                {actionProcessing ? t.masterProcessingBtn : t.masterConfirmReassignBtn}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ==================================================================== */}
      {/* MODAL: DELETE STICKER CONFIRMATION */}
      {/* ==================================================================== */}
      {stickerToDelete && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/85 backdrop-blur-md animate-fadeIn">
          <div className="liquid-glass rounded-3xl p-6 md:p-8 max-w-md max-h-[90vh] overflow-y-auto w-full border border-red-500/40 shadow-2xl space-y-6">
            <div className="flex items-center gap-3 text-red-400">
              <AlertTriangle size={24} />
              <h3 className="text-xl font-bold text-white">
                {t.masterDeleteStickerModalTitle}
              </h3>
            </div>

            <div className="p-4 rounded-2xl bg-red-950/40 border border-red-500/40 text-xs text-red-200 leading-relaxed">
              <p className="mb-2">
                <strong className="text-white font-mono">{stickerToDelete.pin}</strong>
              </p>
              <p>{t.masterDeleteStickerWarning}</p>
            </div>

            {stickerToDelete.status === 'activated' && (
              <div className="space-y-1.5 text-xs">
                <label className="text-red-300 font-bold block">{t.masterActiveStickerConfirmationPrompt}</label>
                <input
                  type="text"
                  value={stickerDeleteConfirmText}
                  onChange={(e) => setStickerDeleteConfirmText(e.target.value)}
                  placeholder={stickerToDelete.pin}
                  className="w-full bg-red-950/60 border border-red-500/60 rounded-xl px-3 py-2 text-xs text-white font-mono focus:outline-none focus:border-red-400"
                />
              </div>
            )}

            <div className="space-y-1.5 text-xs">
              <label className="text-white/80 font-bold block">{t.masterDeleteStickerReasonLabel}</label>
              <input
                type="text"
                value={stickerDeleteReason}
                onChange={(e) => setStickerDeleteReason(e.target.value)}
                placeholder={t.masterDeleteStickerReasonPlaceholder}
                className="w-full bg-white/10 border border-white/20 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-red-400"
              />
            </div>

            <div className="flex items-center justify-end gap-3 pt-4 border-t border-white/10">
              <button
                type="button"
                onClick={() => setStickerToDelete(null)}
                className="liquid-glass hover:bg-white/10 px-4 py-2.5 rounded-xl text-xs font-semibold text-white/80"
              >
                {t.masterCancelBtn}
              </button>
              <button
                type="button"
                disabled={actionProcessing || (stickerToDelete.status === 'activated' && stickerDeleteConfirmText.trim() !== stickerToDelete.pin)}
                onClick={executeDeleteSticker}
                className="bg-red-600 hover:bg-red-500 text-white font-bold px-5 py-2.5 rounded-xl text-xs transition shadow-lg disabled:opacity-40"
              >
                {actionProcessing ? t.masterProcessingBtn : t.masterConfirmDeleteStickerBtn}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ==================================================================== */}
      {/* MODAL: SUBSCRIPTION ADJUSTMENT */}
      {/* ==================================================================== */}
      {selectedSubForAdjust && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/85 backdrop-blur-md animate-fadeIn">
          <div role="dialog" aria-modal="true" aria-label={t.masterAdjustSubModalTitle} className="liquid-glass rounded-3xl p-6 md:p-8 max-w-lg w-full border border-amber-500/40 shadow-2xl space-y-6">
            <div className="flex items-center justify-between border-b border-white/10 pb-4">
              <div className="flex items-center gap-2.5 text-amber-400">
                <Sliders size={20} />
                <h3 className="text-lg font-bold text-white">{t.masterAdjustSubModalTitle}</h3>
              </div>
              <button onClick={() => setSelectedSubForAdjust(null)} className="text-white/40 hover:text-white p-2">
                <X size={18} />
              </button>
            </div>

            <div className="p-3.5 rounded-2xl bg-white/5 border border-white/10 text-xs space-y-1 font-mono">
              <div><strong className="text-white">{t.masterSubscriberLabel}</strong> {selectedSubForAdjust.userName} ({selectedSubForAdjust.userEmail})</div>
              <div><strong className="text-white">{t.masterCurrentStatusLabel}</strong> <span className="uppercase text-amber-300">{statusLabel(selectedSubForAdjust.status)}</span></div>
              <div><strong className="text-white">{t.masterCurrentExpiryLabel}</strong> {selectedSubForAdjust.currentPeriodEnd ? new Date(selectedSubForAdjust.currentPeriodEnd).toLocaleDateString(lang === 'bm' ? 'ms-MY' : 'en-MY') : t.masterNoExpiry}</div>
              <div><strong className="text-white">{t.masterReferencePrice}</strong> RM {Number(selectedSubForAdjust.monthlyAmount ?? 0).toFixed(2)}</div>
            </div>

            <p className="text-xs text-amber-200">{t.masterSubAccountingNotice}</p>
            <div className="space-y-4 text-xs">
              <div>
                <label className="text-white/80 font-bold block mb-1.5">{t.masterSelectAdjustmentTypeLabel}</label>
                <select
                  aria-label={t.masterSelectAdjustmentTypeLabel}
                  value={adjustType}
                  onChange={(e) => setAdjustType(e.target.value)}
                  className="w-full bg-slate-900 border border-white/20 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-amber-400 font-semibold"
                >
                  <option value="grant_annual">{t.masterOptGrantAnnual}</option>
                  <option value="grant_monthly">{t.masterOptGrantMonthly}</option>
                  <option value="grant_complimentary">{t.masterOptGrantComplimentary}</option>
                  <option value="custom_duration">{t.masterOptCustomDuration}</option>
                  <option value="activate">{t.masterOptActivateExisting}</option>
                  <option value="extend_days">{t.masterOptExtendDays}</option>
                  <option value="shorten_days">{t.masterOptShortenDays}</option>
                  <option value="correct_expiry">{t.masterOptCorrectExpiry}</option>
                  <option value="suspend">{t.masterOptSuspend}</option>
                  <option value="revoke">{t.masterOptRevoke}</option>
                </select>
              </div>

              {(adjustType === 'extend_days' || adjustType === 'shorten_days' || adjustType === 'grant_complimentary' || adjustType === 'custom_duration') && (
                <div>
                  <label className="text-white/80 font-bold block mb-1.5">{t.masterDaysCountLabel}</label>
                  <input
                    type="number"
                    min="1"
                    max="1000"
                    aria-label={t.masterDaysCountLabel}
                    value={adjustDays}
                    onChange={(e) => setAdjustDays(parseInt(e.target.value, 10) || 1)}
                    className="w-full bg-white/10 border border-white/20 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-amber-400 font-mono"
                  />
                </div>
              )}

              {adjustType === 'correct_expiry' && (
                <div>
                  <label className="text-white/80 font-bold block mb-1.5">{t.masterExactExpiryLabel}</label>
                  <input
                    type="date"
                    aria-label={t.masterExactExpiryLabel}
                    value={adjustExactExpiry}
                    onChange={(e) => setAdjustExactExpiry(e.target.value)}
                    className="w-full bg-white/10 border border-white/20 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-amber-400 font-mono"
                  />
                </div>
              )}

              <div>
                <label className="text-white/80 font-bold block mb-1.5">{t.masterAdjustReasonLabel}</label>
                <input
                  type="text"
                  aria-label={t.masterAdjustReasonLabel}
                  value={adjustReason}
                  onChange={(e) => setAdjustReason(e.target.value)}
                  placeholder={t.masterAdjustReasonPlaceholder}
                  className="w-full bg-white/10 border border-white/20 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-amber-400"
                />
              </div>
            </div>

            <div className="flex justify-end gap-3 pt-4 border-t border-white/10">
              <button
                onClick={() => setSelectedSubForAdjust(null)}
                className="liquid-glass hover:bg-white/10 px-4 py-2 rounded-xl text-xs font-semibold text-white/80"
              >
                {t.masterCancelBtn}
              </button>
              <button
                disabled={actionProcessing}
                onClick={executeSubscriptionAdjustment}
                className="bg-amber-500 hover:bg-amber-400 text-slate-950 font-black px-5 py-2 rounded-xl text-xs transition shadow-lg"
              >
                {actionProcessing ? t.masterProcessingBtn : t.masterConfirmAdjustmentBtn}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ==================================================================== */}
      {/* MODAL: CHIP EVIDENCE INSPECTOR (READ-ONLY) */}
      {/* ==================================================================== */}
      {selectedChipEvidence && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm animate-fadeIn">
          <div className="liquid-glass rounded-3xl p-6 md:p-8 max-w-xl w-full border border-white/20 shadow-2xl space-y-4">
            <div className="flex items-center justify-between border-b border-white/10 pb-4">
              <h3 className="text-lg font-bold text-white flex items-center gap-2">
                <CreditCard size={18} className="text-amber-400" />
                <span>{t.masterChipEvidenceModalTitle}</span>
              </h3>
              <button onClick={() => setSelectedChipEvidence(null)} className="text-white/40 hover:text-white p-2">
                <X size={18} />
              </button>
            </div>

            <div className="space-y-3 max-h-[60vh] overflow-y-auto pr-1">
              {selectedChipEvidence.map((cp: any) => (
                <div key={cp.id} className="p-3.5 rounded-2xl bg-white/5 border border-white/10 text-xs font-mono space-y-1">
                  <div className="flex items-center justify-between">
                    <span className="text-amber-300 font-bold">RM {(cp.amount_cents / 100).toFixed(2)}</span>
                    <span className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase ${cp.status === 'paid' ? 'bg-emerald-500/20 text-emerald-300' : 'bg-white/10 text-white/60'}`}>
                      {cp.status === 'paid' ? t.masterPaymentPaid : cp.status === 'failed' ? t.masterPaymentFailed : cp.status === 'cancelled' ? t.masterSubStatusFilterCancelled : cp.status === 'refunded' ? t.masterPaymentRefunded : t.masterPending}
                    </span>
                  </div>
                  <p>{cp.environment === 'test' ? t.masterTestPayment : cp.environment === 'live' ? t.masterLivePayment : t.masterUnknownPaymentEnvironment}</p>
                  <div className="text-white/70">{t.masterChipPurposeLabel} {cp.purpose === 'sticker' ? t.masterPurposeSticker : cp.purpose === 'renewal' ? t.masterPurposeRenewal : t.masterPurposeSubscription}</div>
                  <div className="text-white/40 text-[10px] truncate">{t.masterChipPurchaseIdLabel} {cp.chip_purchase_id || 'N/A'}</div>
                  <div className="text-white/40 text-[10px]">{t.masterChipProcessedLabel} {cp.processed_at ? new Date(cp.processed_at).toLocaleString() : t.masterPending}</div>
                </div>
              ))}
            </div>

            <div className="flex justify-end pt-4 border-t border-white/10">
              <button
                onClick={() => setSelectedChipEvidence(null)}
                className="bg-white/10 hover:bg-white/20 text-white font-bold px-4 py-2 rounded-xl text-xs"
              >
                {t.masterCloseBtn}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ==================================================================== */}
      {/* MODAL: EDIT ORGANIZATION */}
      {/* ==================================================================== */}
      {selectedOrgForEdit && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm animate-fadeIn">
          <div className="liquid-glass rounded-3xl p-6 md:p-8 max-w-lg w-full border border-white/20 shadow-2xl space-y-6 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-white/10 pb-4">
              <h3 className="text-lg font-bold text-white flex items-center gap-2">
                <Building2 size={18} className="text-amber-400" />
                <span>{t.masterEditOrgModalTitle}</span>
              </h3>
              <button onClick={() => setSelectedOrgForEdit(null)} className="text-white/40 hover:text-white p-2">
                <X size={18} />
              </button>
            </div>

            <div className="space-y-4 text-xs">
              <div>
                <label className="text-white/80 font-bold block mb-1.5">{t.masterOrgNameLabel}</label>
                <input
                  type="text"
                  value={orgEditName}
                  onChange={(e) => setOrgEditName(e.target.value)}
                  className="w-full bg-white/10 border border-white/20 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-amber-400 font-semibold"
                />
              </div>

              <div>
                <label className="text-white/80 font-bold block mb-1.5">{t.masterOrgCategoryLabel}</label>
                <select
                  value={orgEditCategory}
                  onChange={(e) => setOrgEditCategory(e.target.value)}
                  className="w-full bg-slate-900 border border-white/20 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-amber-400"
                >
                  <option value="construction_heavy_machinery">{t.masterCategoryConstruction}</option>
                  <option value="logistics_fleet">{t.masterCategoryLogistics}</option>
                  <option value="manufacturing_factory">{t.masterCategoryManufacturing}</option>
                  <option value="plantation_agriculture">{t.masterCategoryPlantation}</option>
                  <option value="oil_gas_energy">{t.masterCategoryEnergy}</option>
                  <option value="general_commercial">{t.masterCategoryGeneral}</option>
                </select>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-white/80 font-bold block mb-1.5">{t.masterOrgContactNameLabel}</label>
                  <input
                    type="text"
                    value={orgEditContact}
                    onChange={(e) => setOrgEditContact(e.target.value)}
                    className="w-full bg-white/10 border border-white/20 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-amber-400"
                  />
                </div>
                <div>
                  <label className="text-white/80 font-bold block mb-1.5">{t.masterOrgContactPhoneLabel}</label>
                  <input
                    type="text"
                    value={orgEditPhone}
                    onChange={(e) => setOrgEditPhone(e.target.value)}
                    className="w-full bg-white/10 border border-white/20 rounded-xl px-3 py-2 text-xs text-white font-mono focus:outline-none focus:border-amber-400"
                  />
                </div>
              </div>

              <div>
                <label className="text-white/80 font-bold block mb-1.5">{t.masterOrgContactEmailLabel}</label>
                <input
                  type="email"
                  value={orgEditEmail}
                  onChange={(e) => setOrgEditEmail(e.target.value)}
                  className="w-full bg-white/10 border border-white/20 rounded-xl px-3 py-2 text-xs text-white font-mono focus:outline-none focus:border-amber-400"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-white/80 font-bold block mb-1.5">{t.masterOrgBillingRateLabel}</label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    value={orgEditBillingRate}
                    onChange={(e) => setOrgEditBillingRate(parseFloat(e.target.value) || 0)}
                    className="w-full bg-white/10 border border-white/20 rounded-xl px-3 py-2 text-xs text-white font-mono focus:outline-none focus:border-amber-400"
                  />
                </div>
                <div>
                  <label className="text-white/80 font-bold block mb-1.5">{t.masterOrgStickerPriceLabel}</label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    value={orgEditStickerPrice}
                    onChange={(e) => setOrgEditStickerPrice(parseFloat(e.target.value) || 0)}
                    className="w-full bg-white/10 border border-white/20 rounded-xl px-3 py-2 text-xs text-white font-mono focus:outline-none focus:border-amber-400"
                  />
                </div>
              </div>

              <div>
                <label className="text-white/80 font-bold block mb-1.5">{t.masterOrgFieldCodeLabel}</label>
                <input
                  type="text"
                  value={orgEditFieldCode}
                  onChange={(e) => setOrgEditFieldCode(e.target.value.toUpperCase())}
                  className="w-full bg-white/10 border border-white/20 rounded-xl px-3 py-2 text-xs text-emerald-400 font-mono font-bold focus:outline-none focus:border-emerald-400"
                />
              </div>
            </div>

            <div className="flex justify-end gap-3 pt-4 border-t border-white/10">
              <button
                onClick={() => setSelectedOrgForEdit(null)}
                className="liquid-glass hover:bg-white/10 px-4 py-2 rounded-xl text-xs font-semibold text-white/80"
              >
                {t.masterCancelBtn}
              </button>
              <button
                disabled={actionProcessing}
                onClick={executeUpdateOrg}
                className="bg-amber-500 hover:bg-amber-400 text-slate-950 font-black px-5 py-2 rounded-xl text-xs transition shadow-lg"
              >
                {actionProcessing ? t.masterProcessingBtn : t.masterSaveOrgChangesBtn}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ==================================================================== */}
      {/* MODAL: EDIT WORKER NAME */}
      {/* ==================================================================== */}
      {workerToEdit && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/85 backdrop-blur-md animate-fadeIn">
          <div className="liquid-glass rounded-3xl p-6 md:p-8 max-w-md w-full border border-amber-500/40 shadow-2xl space-y-6">
            <div className="flex items-center justify-between border-b border-white/10 pb-4">
              <div className="flex items-center gap-2.5 text-amber-400">
                <Edit size={20} />
                <h3 className="text-lg font-bold text-white">{t.masterEditWorkerModalTitle}</h3>
              </div>
              <button onClick={() => setWorkerToEdit(null)} className="text-white/40 hover:text-white p-2">
                <X size={18} />
              </button>
            </div>

            <div className="p-3 rounded-2xl bg-white/5 border border-white/10 text-xs font-mono space-y-1">
              <div><strong className="text-white/60">{t.masterWorkerCurrentNameLabel}</strong> <span className="text-white font-bold">{workerToEdit.fullName}</span></div>
              <div><strong className="text-white/60">{t.masterWorkerColId}:</strong> <span className="text-white/50">{workerToEdit.id}</span></div>
            </div>

            <div className="space-y-4 text-xs">
              <div>
                <label className="text-white/80 font-bold block mb-1.5">{t.masterWorkerNewNameLabel}</label>
                <input
                  type="text"
                  value={newWorkerName}
                  onChange={(e) => setNewWorkerName(e.target.value)}
                  placeholder="e.g. Sandra Prakash a/l Ramesh"
                  className="w-full bg-white/10 border border-white/20 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-amber-400 font-semibold"
                />
              </div>

              <div>
                <label className="text-white/80 font-bold block mb-1.5">{t.masterWorkerEditReasonLabel}</label>
                <input
                  type="text"
                  value={workerEditReason}
                  onChange={(e) => setWorkerEditReason(e.target.value)}
                  placeholder={t.masterWorkerEditReasonPlaceholder}
                  className="w-full bg-white/10 border border-white/20 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-amber-400"
                />
              </div>
            </div>

            <div className="flex justify-end gap-3 pt-4 border-t border-white/10">
              <button
                onClick={() => setWorkerToEdit(null)}
                className="liquid-glass hover:bg-white/10 px-4 py-2 rounded-xl text-xs font-semibold text-white/80"
              >
                {t.masterCancelBtn}
              </button>
              <button
                disabled={actionProcessing || !newWorkerName.trim() || newWorkerName.trim().length < 2}
                onClick={executeEditWorker}
                className="bg-amber-500 hover:bg-amber-400 text-slate-950 font-black px-5 py-2 rounded-xl text-xs transition shadow-lg disabled:opacity-40"
              >
                {actionProcessing ? t.masterProcessingBtn : t.masterSaveWorkerChangesBtn}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ==================================================================== */}
      {/* MODAL: DELETE WORKER CONFIRMATION WITH IMPACT */}
      {/* ==================================================================== */}
      {workerToDelete && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/85 backdrop-blur-md animate-fadeIn">
          <div className="liquid-glass rounded-3xl p-6 md:p-8 max-w-lg w-full border border-red-500/40 shadow-2xl space-y-6 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center gap-3 text-red-400">
              <AlertTriangle size={24} />
              <h3 className="text-xl font-bold text-white">
                {t.masterDeleteWorkerModalTitle}
              </h3>
            </div>

            <p className="text-white/80 text-xs leading-relaxed">
              {t.masterDeleteWorkerWarning}
            </p>

            {/* Impact Summary */}
            {selectedWorkerImpact && (
              <div className="p-4 rounded-2xl bg-red-950/40 border border-red-500/40 text-xs space-y-2">
                <div className="text-red-300 font-bold uppercase text-[10px] tracking-wider">
                  {t.masterWorkerImpactSummary}
                </div>
                <div className="grid grid-cols-2 gap-2 text-white/80">
                  <div>
                    <span className="text-white/50">{t.masterWorkerImpactStickerPin}</span>{' '}
                    <span className="font-mono font-bold text-amber-300">
                      {selectedWorkerImpact.sticker?.pin || 'None'}
                    </span>
                  </div>
                  <div>
                    <span className="text-white/50">{t.masterWorkerImpactContacts}</span>{' '}
                    <span className="font-bold text-white">
                      {selectedWorkerImpact.contactsCount}
                    </span>
                  </div>
                  <div>
                    <span className="text-white/50">{t.masterWorkerImpactEmergencyScans}</span>{' '}
                    <span className="font-bold text-white">
                      {selectedWorkerImpact.scansCount}
                    </span>
                  </div>
                  <div>
                    <span className="text-white/50">{t.masterUserAccountLabel}</span>{' '}
                    <span className="font-mono text-[10px]">
                      {selectedWorkerImpact.isOrgPlaceholderUser ? t.masterPlaceholderAccount : t.masterPersonalAccount}
                    </span>
                  </div>
                </div>
              </div>
            )}

            <div className="space-y-1.5 text-xs">
              <label className="text-white/80 font-bold block">{t.masterWorkerDeleteReasonLabel}</label>
              <input
                type="text"
                value={workerDeleteReason}
                onChange={(e) => setWorkerDeleteReason(e.target.value)}
                placeholder={t.masterWorkerDeleteReasonPlaceholder}
                className="w-full bg-white/10 border border-white/20 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-red-400"
              />
            </div>

            <div className="flex items-center justify-end gap-3 pt-4 border-t border-white/10">
              <button
                type="button"
                onClick={() => setWorkerToDelete(null)}
                className="liquid-glass hover:bg-white/10 px-4 py-2.5 rounded-xl text-xs font-semibold text-white/80"
              >
                {t.masterCancelBtn}
              </button>
              <button
                type="button"
                disabled={actionProcessing || !workerDeleteReason.trim()}
                onClick={executeDeleteWorker}
                className="bg-red-600 hover:bg-red-500 text-white font-bold px-5 py-2.5 rounded-xl text-xs transition shadow-lg disabled:opacity-40"
              >
                {actionProcessing ? t.masterProcessingBtn : t.masterConfirmDeleteWorkerBtn}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ==================================================================== */}
      {/* MODAL: FULL WORKER DETAILS */}
      {/* ==================================================================== */}
      {selectedWorkerDetails && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm animate-fadeIn">
          <div className="liquid-glass rounded-3xl p-6 md:p-8 max-w-lg w-full border border-white/20 shadow-2xl space-y-6 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-white/10 pb-4">
              <div>
                <span className="text-[10px] font-mono uppercase tracking-wider text-amber-400 font-black">
                  {t.masterWorkerDetailsModalTitle}
                </span>
                <h3 className="text-xl font-bold text-white mt-1">{selectedWorkerDetails.fullName}</h3>
                <span className="text-white/50 text-[11px] font-mono">ID: {selectedWorkerDetails.id}</span>
              </div>
              <button onClick={() => setSelectedWorkerDetails(null)} className="text-white/40 hover:text-white p-2">
                <X size={20} />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-3 text-xs">
              <div className="p-3 rounded-2xl bg-white/5 border border-white/10">
                <div className="text-white/50">{t.bloodTypeLabel}</div>
                <div className="font-bold text-emerald-400 text-sm mt-0.5">{selectedWorkerDetails.bloodType}</div>
              </div>

              <div className="p-3 rounded-2xl bg-white/5 border border-white/10">
                <div className="text-white/50">{t.masterWorkerImpactStickerPin}</div>
                <div className="font-mono font-bold text-amber-300 text-sm mt-0.5">
                  {selectedWorkerDetails.sticker?.pin || t.masterSourceNone}
                </div>
              </div>
            </div>

            <div className="p-4 rounded-2xl bg-white/5 border border-white/10 text-xs space-y-2">
              <div>
                <span className="text-white/50">{t.masterWorkerSiteLocationLabel}</span>{' '}
                <span className="text-white font-semibold">{selectedWorkerDetails.siteLocation || '-'}</span>
              </div>
              <div>
                <span className="text-white/50">{t.masterWorkerEquipmentLabel}</span>{' '}
                <span className="text-white">{selectedWorkerDetails.equipmentOperated || '-'}</span>
              </div>
              <div>
                <span className="text-white/50">{t.masterWorkerVehiclePlateLabel}</span>{' '}
                <span className="text-white font-mono">{selectedWorkerDetails.vehiclePlate || selectedWorkerDetails.vehicleType || '-'}</span>
              </div>
              <div>
                <span className="text-white/50">{t.masterWorkerSafetyOfficerLabel}</span>{' '}
                <span className="text-white">{selectedWorkerDetails.safetyOfficerName || '-'}</span>
              </div>
              <div>
                <span className="text-white/50">{t.masterWorkerSafetyPhoneLabel}</span>{' '}
                <span className="text-white font-mono">{selectedWorkerDetails.safetyOfficerPhone || '-'}</span>
              </div>
              <div>
                <span className="text-white/50">{t.masterWorkerEmergencyContacts}</span>{' '}
                <span className="text-white font-bold">{selectedWorkerDetails.contactsCount}</span>
              </div>
            </div>

            <div className="flex justify-end pt-4 border-t border-white/10">
              <button
                onClick={() => setSelectedWorkerDetails(null)}
                className="bg-white/10 hover:bg-white/20 text-white font-bold px-5 py-2.5 rounded-2xl text-xs transition"
              >
                {t.masterCloseBtn}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ==================================================================== */}
      {/* MODAL: PERMANENTLY DELETE ORGANIZATION (ONE-CLICK CONFIRMATION) */}
      {/* ==================================================================== */}
      {orgToDelete && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/85 backdrop-blur-md animate-fadeIn">
          <div role="dialog" aria-modal="true" aria-label={t.masterPermanentlyDeleteOrgModalTitle} className="liquid-glass rounded-3xl p-6 md:p-8 max-w-md max-h-[90vh] overflow-y-auto w-full border border-red-500/40 shadow-2xl space-y-6">
            <div className="flex items-center justify-between border-b border-white/10 pb-4">
              <div className="flex items-center gap-2.5 text-red-400">
                <Trash2 size={22} />
                <h3 className="text-lg font-bold text-white">{t.masterPermanentlyDeleteOrgModalTitle}</h3>
              </div>
              <button onClick={() => setOrgToDelete(null)} className="text-white/40 hover:text-white p-2">
                <X size={18} />
              </button>
            </div>

            <div className="p-4 rounded-2xl bg-red-950/30 border border-red-500/30 space-y-1.5">
              <div className="text-white/50 text-[10px] font-mono uppercase tracking-wider">{t.masterOrgColName}</div>
              <div className="text-base font-bold text-white">{orgToDelete.name}</div>
              <div className="text-[11px] font-mono text-white/40">ID: {orgToDelete.id}</div>
            </div>

            <p className="text-xs text-white/80 leading-relaxed">
              {lang === 'bm'
                ? 'Adakah anda pasti mahu memadamkan organisasi ini secara kekal? Tindakan ini akan memadam rekod organisasi, mengeluarkan keahlian pekerja, dan menyahaktifkan pelekat QR berkaitan tanpa menjejaskan akaun peribadi pelanggan.'
                : 'Are you sure you want to permanently delete this organization? This will remove the organization record, detach worker memberships, and disable associated QR stickers without affecting personal customer accounts.'}
            </p>

            <div className="space-y-1.5 text-xs">
              <label className="text-white/80 font-bold block">{t.masterDeleteOrgReasonLabel}</label>
              <input
                type="text"
                aria-label={t.masterDeleteOrgReasonLabel}
                value={deleteOrgReason}
                onChange={(e) => setDeleteOrgReason(e.target.value)}
                placeholder={t.masterDeleteOrgReasonPlaceholder}
                className="w-full bg-white/10 border border-white/20 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-red-400"
              />
            </div>

            {deleteOrgError && (
              <div role="alert" className="p-3 rounded-xl bg-red-500/20 border border-red-500/40 text-red-200 text-xs">
                {deleteOrgError}
              </div>
            )}

            <div className="flex justify-end gap-3 pt-4 border-t border-white/10">
              <button
                type="button"
                disabled={actionProcessing}
                onClick={() => setOrgToDelete(null)}
                className="liquid-glass hover:bg-white/10 px-4 py-2.5 rounded-xl text-xs font-semibold text-white/80 transition"
              >
                {t.masterCancelBtn}
              </button>
              <button
                type="button"
                disabled={actionProcessing}
                onClick={executePermanentlyDeleteOrg}
                className="bg-red-600 hover:bg-red-500 text-white font-bold px-5 py-2.5 rounded-xl text-xs transition shadow-lg flex items-center gap-2"
              >
                <Trash2 size={14} />
                <span>{actionProcessing ? t.masterProcessingBtn : t.masterConfirmDeleteOrgPermanentBtn}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ==================================================================== */}
      {/* MODAL: ARCHIVE / RESTORE ORGANIZATION */}
      {/* ==================================================================== */}
      {(orgToArchive || orgToRestore) && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/85 backdrop-blur-md animate-fadeIn">
          <div role="dialog" aria-modal="true" aria-label={orgToArchive ? t.masterArchiveOrgModalTitle : t.masterRestoreOrgModalTitle} className="liquid-glass rounded-3xl p-6 md:p-8 max-w-md w-full border border-white/20 shadow-2xl space-y-6">
            <div className="flex items-center justify-between border-b border-white/10 pb-4">
              <div className="flex items-center gap-2.5 text-amber-400">
                {orgToArchive ? <Archive size={20} /> : <RotateCcw size={20} />}
                <h3 className="text-lg font-bold text-white">{orgToArchive ? t.masterArchiveOrgModalTitle : t.masterRestoreOrgModalTitle}</h3>
              </div>
              <button onClick={() => { setOrgToArchive(null); setOrgToRestore(null); }} className="text-white/40 hover:text-white p-2">
                <X size={18} />
              </button>
            </div>

            <div className="p-3.5 rounded-2xl bg-white/5 border border-white/10 space-y-1">
              <div className="text-xs font-bold text-white">{(orgToArchive || orgToRestore).name}</div>
              <div className="text-[10px] font-mono text-white/40">ID: {(orgToArchive || orgToRestore).id}</div>
            </div>

            <p className="text-xs text-white/80 leading-relaxed">
              {orgToArchive ? t.masterArchiveOrgNotice : t.masterRestorePriorStatus}
            </p>

            <div className="space-y-1.5 text-xs">
              <label className="text-white/80 font-bold block">{t.masterAdjustReasonLabel}</label>
              <input
                type="text"
                aria-label={t.masterAdjustReasonLabel}
                value={orgToArchive ? archiveReason : restoreReason}
                onChange={(e) => orgToArchive ? setArchiveReason(e.target.value) : setRestoreReason(e.target.value)}
                placeholder={t.masterAdjustReasonPlaceholder}
                className="w-full bg-white/10 border border-white/20 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-amber-400"
              />
            </div>

            <div className="flex justify-end gap-3 pt-4 border-t border-white/10">
              <button
                type="button"
                disabled={actionProcessing}
                onClick={() => { setOrgToArchive(null); setOrgToRestore(null); }}
                className="liquid-glass hover:bg-white/10 px-4 py-2.5 rounded-xl text-xs font-semibold text-white/80 transition"
              >
                {t.masterCancelBtn}
              </button>
              <button
                type="button"
                disabled={actionProcessing || (orgToArchive ? !archiveReason.trim() : !restoreReason.trim())}
                onClick={() => void (orgToArchive ? executeArchiveOrg() : executeRestoreOrg())}
                className="bg-amber-500 hover:bg-amber-400 text-slate-950 font-black px-5 py-2.5 rounded-xl text-xs transition shadow-lg disabled:opacity-40"
              >
                {actionProcessing ? t.masterProcessingBtn : orgToArchive ? t.masterConfirmArchiveOrgBtn : t.masterConfirmRestoreOrgBtn}
              </button>
            </div>
          </div>
        </div>
      )}
      {/* MODAL: AUDIT LOG JSON VIEWER */}
      {/* ==================================================================== */}
      {selectedAuditLog && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/85 backdrop-blur-md animate-fadeIn">
          <div className="liquid-glass rounded-3xl p-6 md:p-8 max-w-xl w-full border border-white/20 shadow-2xl space-y-4">
            <div className="flex items-center justify-between border-b border-white/10 pb-4">
              <h3 className="text-sm font-mono font-bold text-amber-300">
                {t.masterAuditJsonModalTitle} {selectedAuditLog.action}
              </h3>
              <button onClick={() => setSelectedAuditLog(null)} className="text-white/40 hover:text-white p-2">
                <X size={18} />
              </button>
            </div>

            <pre className="p-4 rounded-2xl bg-black/60 border border-white/10 text-[11px] font-mono text-emerald-300 overflow-x-auto max-h-[60vh]">
              {JSON.stringify(selectedAuditLog, null, 2)}
            </pre>

            <div className="flex justify-end pt-2">
              <button
                onClick={() => setSelectedAuditLog(null)}
                className="bg-white/10 hover:bg-white/20 text-white font-bold px-4 py-2 rounded-xl text-xs"
              >
                {t.masterCloseBtn}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
