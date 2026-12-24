import React, { useState, useEffect } from 'react';
import {
  Building2,
  PlusCircle,
  Users,
  FileText,
  Printer,
  ExternalLink,
  Copy,
  Check,
  ArrowRight,
  AlertCircle,
  DollarSign,
  Tag,
  Calendar,
  RefreshCw,
  CheckCircle2,
  Clock,
  HardHat,
  Truck,
  Briefcase,
  X,
  QrCode,
  Search,
  Download,
  UserPlus,
  Pencil,
  Trash2,
  ShieldCheck
} from 'lucide-react';
import QRCode from 'qrcode';
import { AdminAddWorkersModal } from './AdminAddWorkersModal';
import { AdminEditWorkerModal } from './AdminEditWorkerModal';
import { AdminDocumentCentre } from './AdminDocumentCentre';
import { CorporateQuotationPreview } from './CorporateQuotationPreview';
import { getT, Language } from '../lib/translations';
import { Organization, Quotation, OrgCategory, QuotationStatus } from '../types';
import { db } from '../lib/db';
import { StickerQrModal, StickerQrData } from './StickerQrModal';

interface AdminOrganizationsViewProps {
  organizations: Organization[];
  lang: Language;
  userId: string;
  onRefresh: () => Promise<void>;
  onNavigateToReview: (orgId: string) => void;
  showToast: (msg: string, type?: 'success' | 'error' | 'info') => void;
}

export function AdminOrganizationsView({
  organizations,
  lang,
  userId,
  onRefresh,
  onNavigateToReview,
  showToast
}: AdminOrganizationsViewProps) {
  const t = getT(lang);

  // Modals state
  const [showCreateModal, setShowCreateModal] = useState<boolean>(false);
  const [isCreatingOrg, setIsCreatingOrg] = useState<boolean>(false);

  // New Org Form
  const [name, setName] = useState('');
  const [category, setCategory] = useState<OrgCategory>('construction_heavy_machinery');
  const [contactPerson, setContactPerson] = useState('');
  const [contactEmail, setContactEmail] = useState('');
  const [contactPhone, setContactPhone] = useState('');
  const [billingRate, setBillingRate] = useState<number>(3.99);
  const [stickerPrice, setStickerPrice] = useState<number>(5.00);

  // Quotation Generation Modal
  const [selectedOrgForQuotation, setSelectedOrgForQuotation] = useState<Organization | null>(null);
  const [qWorkerCount, setQWorkerCount] = useState<number>(0);
  const [qStickerPrice, setQStickerPrice] = useState<number>(5.00);
  const [qMonthlyRate, setQMonthlyRate] = useState<number>(3.99);
  const [qNotes, setQNotes] = useState<string>('');
  const [isSubmittingQuotation, setIsSubmittingQuotation] = useState<boolean>(false);

  // View Org Quotations History Modal
  const [historyOrg, setHistoryOrg] = useState<Organization | null>(null);
  const [orgQuotations, setOrgQuotations] = useState<Quotation[]>([]);
  const [isLoadingQuotations, setIsLoadingQuotations] = useState<boolean>(false);

  // Printable Quotation Modal
  const [printableQuotation, setPrintableQuotation] = useState<{ quotation: Quotation; org: Organization } | null>(null);

  // Workers & QR Stickers Modal
  const [workersOrg, setWorkersOrg] = useState<Organization | null>(null);
  const [orgWorkers, setOrgWorkers] = useState<any[]>([]);
  const [isLoadingWorkers, setIsLoadingWorkers] = useState<boolean>(false);
  const [selectedWorkerSticker, setSelectedWorkerSticker] = useState<StickerQrData | null>(null);
  const [isUpdatingStickerStatus, setIsUpdatingStickerStatus] = useState<boolean>(false);
  const [addWorkersOrg, setAddWorkersOrg] = useState<Organization | null>(null);
  const [editingWorker, setEditingWorker] = useState<{ org: Organization; worker: any } | null>(null);
  const [deletingWorker, setDeletingWorker] = useState<{ org: Organization; worker: any } | null>(null);
  const [deleteWorkerReason, setDeleteWorkerReason] = useState<string>('');
  const [isDeletingWorker, setIsDeletingWorker] = useState<boolean>(false);
  const [portalAccessOrg, setPortalAccessOrg] = useState<Organization | null>(null);
  const [portalMembers, setPortalMembers] = useState<any[]>([]);
  const [portalOwnerEmail, setPortalOwnerEmail] = useState<string>('');
  const [portalOwnerRole, setPortalOwnerRole] = useState<string>('company_owner');
  const [isSavingPortalAccess, setIsSavingPortalAccess] = useState<boolean>(false);

  // Main view tab (Organizations vs Workers Roster)
  const [activeMainTab, setActiveMainTab] = useState<'organizations' | 'workers' | 'documents'>('organizations');
  const [documentOrganizationId, setDocumentOrganizationId] = useState('');
  const [documentInitialFamilyId, setDocumentInitialFamilyId] = useState<string>('commercial-quotation');

  // Company Operations Workspace State
  const [workspaceOrg, setWorkspaceOrg] = useState<Organization | null>(null);
  const [workspaceOverview, setWorkspaceOverview] = useState<any | null>(null);
  const [isLoadingWorkspace, setIsLoadingWorkspace] = useState<boolean>(false);

  const [selectedRosterOrgId, setSelectedRosterOrgId] = useState<string>('');
  const [rosterWorkers, setRosterWorkers] = useState<any[]>([]);
  const [isLoadingRoster, setIsLoadingRoster] = useState<boolean>(false);
  const [rosterSearch, setRosterSearch] = useState<string>('');
  const [showPrintSheetModal, setShowPrintSheetModal] = useState<boolean>(false);
  const [printQrCodeUrls, setPrintQrCodeUrls] = useState<Record<string, string>>({});
  const [isGeneratingSheetQrs, setIsGeneratingSheetQrs] = useState<boolean>(false);

  const handleOpenWorkspace = async (org: Organization) => {
    setWorkspaceOrg(org);
    setIsLoadingWorkspace(true);
    try {
      const authHeaders = await db.getAuthHeaders();
      const res = await fetch(`/api/admin/organizations/${org.id}/billing-overview`, {
        headers: { ...authHeaders },
        cache: 'no-store'
      });
      const data = await res.json();
      if (res.ok && data.success) {
        setWorkspaceOverview(data.overview);
      } else {
        setWorkspaceOverview(null);
      }
    } catch (err) {
      console.error('Failed to load workspace overview:', err);
      setWorkspaceOverview(null);
    } finally {
      setIsLoadingWorkspace(false);
    }
  };


  useEffect(() => {
    if (!selectedRosterOrgId && organizations.length > 0) {
      setSelectedRosterOrgId(organizations[0].id);
    }
  }, [organizations, selectedRosterOrgId]);

  const loadRosterWorkers = async (orgId: string) => {
    if (!orgId) return;
    setIsLoadingRoster(true);
    try {
      const authHeaders = await db.getAuthHeaders();
      const res = await fetch(`/api/admin/organizations/${orgId}/workers`, {
        headers: { ...authHeaders },
        cache: 'no-store'
      });
      const data = await res.json();
      if (res.ok && data.success) {
        setRosterWorkers(data.workers || []);
      } else {
        showToast(data.error || 'Failed to load workers roster', 'error');
      }
    } catch (err) {
      console.error('Error loading workers roster:', err);
      showToast('Network error loading workers', 'error');
    } finally {
      setIsLoadingRoster(false);
    }
  };

  useEffect(() => {
    if (selectedRosterOrgId && activeMainTab === 'workers') {
      loadRosterWorkers(selectedRosterOrgId);
    }
  }, [selectedRosterOrgId, activeMainTab]);

  const handleOpenWorkersTab = (org: Organization) => {
    setSelectedRosterOrgId(org.id);
    setActiveMainTab('workers');
  };

  const handleOpenPrintSheetModal = async () => {
    const activeWorkers = rosterWorkers.filter(w => w.sticker?.pin);
    if (activeWorkers.length === 0) {
      showToast(lang === 'bm' ? 'Tiada pelekat pekerja aktif dijumpai untuk dicetak' : 'No active worker stickers found to print', 'info');
      return;
    }

    setIsGeneratingSheetQrs(true);
    setShowPrintSheetModal(true);

    try {
      const urls: Record<string, string> = {};
      for (const w of activeWorkers) {
        const pin = w.sticker.pin;
        const scanUrl = `${window.location.origin}/s/${pin}`;
        urls[pin] = await QRCode.toDataURL(scanUrl, {
          width: 320,
          margin: 2,
          color: {
            dark: '#070A12',
            light: '#ffffff'
          }
        });
      }
      setPrintQrCodeUrls(urls);
    } catch (err) {
      console.error('Error generating sheet QR codes:', err);
      showToast('Failed to generate all QR codes for sheet', 'error');
    } finally {
      setIsGeneratingSheetQrs(false);
    }
  };

  const handlePrintQrSheet = () => {
    const selectedOrg = organizations.find(o => o.id === selectedRosterOrgId);
    const orgName = selectedOrg?.name ? selectedOrg.name.trim() : '';
    const activeWorkers = rosterWorkers.filter(w => w.sticker?.pin);
    if (activeWorkers.length === 0) {
      showToast(lang === 'bm' ? 'Tiada pelekat aktif untuk dicetak' : 'No active stickers to print', 'error');
      return;
    }

    const printWin = window.open('', '_blank');
    if (!printWin) {
      showToast('Pop-up blocked. Please allow pop-ups to print.', 'error');
      return;
    }

    const escapeHtml = (str: string) => {
      return str
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;');
    };

    const stickersHtml = activeWorkers.map(w => {
      const pin = w.sticker.pin;
      const qrData = printQrCodeUrls[pin] || '';
      const workerName = (w.full_name || '').trim();
      return `
        <div class="sticker-card">
          <div class="emergency-bar">
            <svg width="10" height="10" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
              <path d="M19 3H5a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V5a2 2 0 0 0-2-2Zm-3 10.5h-2.5V16h-3v-2.5H8v-3h2.5V8h3v2.5H16v3Z"/>
            </svg>
            <span>EMERGENCY · KECEMASAN</span>
          </div>
          <div class="qr-body">
            <div class="qr-wrapper">
              <img src="${qrData}" alt="QR" />
            </div>
            <div class="instruction">SCAN FOR EMERGENCY INFO</div>
            <div class="pin">${escapeHtml(pin)}</div>
          </div>
          <div class="sticker-footer">
            <div class="worker-name">${escapeHtml(workerName)}</div>
            <div class="footer-meta">
              ${orgName ? `<div class="org-name">${escapeHtml(orgName)}</div>` : ''}
              <div class="brand">JAGA</div>
            </div>
          </div>
        </div>
      `;
    }).join('');

    printWin.document.write(`
      <!DOCTYPE html>
      <html>
        <head>
          <title>QR Sheet${orgName ? ` - ${escapeHtml(orgName)}` : ''}</title>
          <style>
            @page {
              size: A4 portrait;
              margin: 8mm;
            }
            * {
              box-sizing: border-box;
              margin: 0;
              padding: 0;
              -webkit-print-color-adjust: exact !important;
              print-color-adjust: exact !important;
            }
            body {
              font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
              color: #0f172a;
              background: #fff;
              padding: 0;
            }
            .sheet-header {
              text-align: center;
              margin-bottom: 4mm;
              padding-bottom: 2mm;
              border-bottom: 1.5px solid #0f172a;
            }
            .sheet-header h1 {
              font-size: 13pt;
              font-weight: 800;
              text-transform: uppercase;
              letter-spacing: 0.5px;
            }
            .sheet-header p {
              font-size: 7.5pt;
              color: #475569;
              margin-top: 1mm;
            }
            .grid {
              display: grid;
              grid-template-columns: repeat(3, 1fr);
              gap: 3.5mm;
            }
            .sticker-card {
              border: 1.5px dashed #4b5563;
              border-radius: 8px;
              padding: 0;
              text-align: center;
              page-break-inside: avoid;
              break-inside: avoid;
              display: flex;
              flex-direction: column;
              align-items: stretch;
              justify-content: space-between;
              min-height: 52mm;
              box-sizing: border-box;
              background: #fff;
              overflow: hidden;
            }
            .emergency-bar {
              background: #dc2626;
              color: #ffffff;
              padding: 1.6mm 2mm;
              display: flex;
              align-items: center;
              justify-content: center;
              gap: 1.4mm;
              font-size: 6.8pt;
              font-weight: 900;
              letter-spacing: 0.7px;
              text-transform: uppercase;
              line-height: 1;
            }
            .qr-body {
              flex: 1;
              display: flex;
              flex-direction: column;
              align-items: center;
              justify-content: center;
              padding: 1.4mm 2mm 1.2mm;
              background: #ffffff;
            }
            .qr-wrapper {
              margin: 0 0 0.8mm;
              display: flex;
              align-items: center;
              justify-content: center;
            }
            .qr-wrapper img {
              width: 25mm;
              height: 25mm;
              display: block;
              margin: 0 auto;
            }
            .instruction {
              font-size: 5.5pt;
              font-weight: 900;
              color: #0f172a;
              text-transform: uppercase;
              letter-spacing: 0.35px;
              line-height: 1.1;
            }
            .pin {
              font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
              font-size: 7.5pt;
              font-weight: 900;
              letter-spacing: 1px;
              color: #dc2626;
              margin-top: 0.6mm;
              line-height: 1;
            }
            .sticker-footer {
              background: #0f172a;
              color: #ffffff;
              padding: 1.6mm 2.2mm;
              display: flex;
              flex-direction: column;
              align-items: center;
              gap: 0.6mm;
            }
            .worker-name {
              font-size: 7.5pt;
              font-weight: 800;
              line-height: 1.15;
              word-break: break-word;
              color: #ffffff;
              text-transform: uppercase;
              max-height: 2.3em;
              overflow: hidden;
              display: -webkit-box;
              -webkit-line-clamp: 2;
              -webkit-box-orient: vertical;
            }
            .footer-meta {
              display: flex;
              align-items: center;
              justify-content: center;
              gap: 1.5mm;
              max-width: 100%;
            }
            .org-name {
              font-size: 6pt;
              font-weight: 800;
              color: #fbbf24;
              text-transform: uppercase;
              letter-spacing: 0.25px;
              line-height: 1.1;
              max-width: 36mm;
              white-space: nowrap;
              overflow: hidden;
              text-overflow: ellipsis;
            }
            .brand {
              font-size: 6pt;
              font-weight: 900;
              letter-spacing: 0.8px;
              color: #ffffff;
              text-transform: uppercase;
              line-height: 1;
              opacity: 0.9;
            }
          </style>
        </head>
        <body>
          <div class="sheet-header">
            <h1>${orgName ? `${escapeHtml(orgName)} - ` : ''}Sticker Sheet</h1>
            <p>Sistem Keselamatan Kecemasan Jaga | ${activeWorkers.length} Pelekat Aktif | Dicetak: ${new Date().toLocaleDateString('ms-MY')}</p>
          </div>
          <div class="grid">
            ${stickersHtml}
          </div>
          <script>
            window.onload = function() {
              window.print();
              window.close();
            };
          </script>
        </body>
      </html>
    `);
    printWin.document.close();
  };

  const handleExportCsv = () => {
    const selectedOrg = organizations.find(o => o.id === selectedRosterOrgId);
    const activeWorkers = rosterWorkers.filter(w => w.sticker?.pin);
    if (activeWorkers.length === 0) {
      showToast(lang === 'bm' ? 'Tiada data pelekat untuk dieksport' : 'No sticker data to export', 'error');
      return;
    }

    const header = 'Worker Name,PIN,Scan URL';
    const lines = activeWorkers.map(w => {
      const name = (w.full_name || '').replace(/"/g, '""');
      const pin = w.sticker.pin;
      const url = `${window.location.origin}/s/${pin}`;
      return `"${name}","${pin}","${url}"`;
    });

    const csvContent = 'data:text/csv;charset=utf-8,' + encodeURIComponent([header, ...lines].join('\n'));
    const link = document.createElement('a');
    link.setAttribute('href', csvContent);
    const sanitizedOrg = (selectedOrg?.name || 'organization').replace(/[^a-zA-Z0-9]/g, '_');
    link.setAttribute('download', `jaga_workers_${sanitizedOrg}_qrcodes.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    showToast(lang === 'bm' ? 'Fail CSV berjaya dimuat turun!' : 'CSV file downloaded successfully!', 'success');
  };

  // Copy status tracker
  const [copiedOrgId, setCopiedOrgId] = useState<string | null>(null);

  // Helper to copy field collect link
  const handleCopyFieldLink = (orgId: string) => {
    const url = `${window.location.origin}/field-collect/${orgId}`;
    navigator.clipboard.writeText(url);
    setCopiedOrgId(orgId);
    showToast(lang === 'bm' ? 'Pautan tapak disalin ke papan keratan!' : 'Worksite link copied to clipboard!', 'success');
    setTimeout(() => setCopiedOrgId(null), 3000);
  };

  // Create new organization handler
  const handleCreateOrg = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;

    setIsCreatingOrg(true);
    try {
      const authHeaders = await db.getAuthHeaders();
      const res = await fetch('/api/admin/organizations', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...authHeaders
        },
        body: JSON.stringify({
          name: name.trim(),
          category,
          contact_person: contactPerson.trim() || null,
          contact_email: contactEmail.trim() || null,
          contact_phone: contactPhone.trim() || null,
          billing_rate_per_worker: Number(billingRate),
          sticker_unit_price: Number(stickerPrice)
        })
      });

      const data = await res.json();
      if (res.ok && data.success) {
        showToast(lang === 'bm' ? 'Organisasi berjaya didaftarkan!' : 'Organization registered successfully!', 'success');
        setShowCreateModal(false);
        setName('');
        setContactPerson('');
        setContactEmail('');
        setContactPhone('');
        await onRefresh();
      } else {
        showToast(data.error || 'Failed to create organization', 'error');
      }
    } catch (err) {
      console.error('Create organization error:', err);
      showToast('Network error creating organization', 'error');
    } finally {
      setIsCreatingOrg(false);
    }
  };

  // Open quotation creation modal
  const handleOpenQuotationModal = (org: Organization) => {
    setSelectedOrgForQuotation(org);
    setQWorkerCount(org.worker_count || 0);
    setQStickerPrice(Number(org.sticker_unit_price) || 5.00);
    setQMonthlyRate(Number(org.billing_rate_per_worker) || 3.99);
    setQNotes('');
  };

  // Calculated quotation values
  const totalStickerCost = Number((qWorkerCount * qStickerPrice).toFixed(2));
  const totalMonthlyCost = Number((qWorkerCount * qMonthlyRate).toFixed(2));
  const grandTotal = Number((totalStickerCost + totalMonthlyCost).toFixed(2));

  // Submit new quotation
  const handleCreateQuotation = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedOrgForQuotation) return;

    setIsSubmittingQuotation(true);
    try {
      const authHeaders = await db.getAuthHeaders();
      const res = await fetch(`/api/admin/organizations/${selectedOrgForQuotation.id}/quotations`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...authHeaders
        },
        body: JSON.stringify({
          worker_count: Number(qWorkerCount),
          sticker_count: Number(qWorkerCount),
          sticker_unit_price: Number(qStickerPrice),
          monthly_rate_per_worker: Number(qMonthlyRate),
          sticker_cost: totalStickerCost,
          monthly_service_cost: totalMonthlyCost,
          total_amount: grandTotal,
          notes: qNotes.trim() || null
        })
      });


      const data = await res.json();
      if (res.ok && data.success) {
        showToast(lang === 'bm' ? 'Sebut harga berjaya dijana!' : 'Quotation generated successfully!', 'success');
        const createdQuotation = data.quotation;
        setSelectedOrgForQuotation(null);
        // Automatically open printable summary
        setPrintableQuotation({ quotation: createdQuotation, org: selectedOrgForQuotation });
      } else {
        showToast(data.error || 'Failed to generate quotation', 'error');
      }
    } catch (err) {
      console.error('Create quotation error:', err);
      showToast('Network error creating quotation', 'error');
    } finally {
      setIsSubmittingQuotation(false);
    }
  };

  // Load quotation history for an org
  const handleOpenHistoryModal = async (org: Organization) => {
    setHistoryOrg(org);
    setIsLoadingQuotations(true);
    try {
      const authHeaders = await db.getAuthHeaders();
      const res = await fetch(`/api/admin/organizations/${org.id}/quotations`, {
        headers: { ...authHeaders },
        cache: 'no-store'
      });
      const data = await res.json();
      if (res.ok && data.success) {
        setOrgQuotations(data.quotations || []);
      }
    } catch (err) {
      console.error('Load quotations error:', err);
    } finally {
      setIsLoadingQuotations(false);
    }
  };

  // Update quotation status
  const handleUpdateStatus = async (quotationId: string, newStatus: QuotationStatus) => {
    try {
      const authHeaders = await db.getAuthHeaders();
      const res = await fetch(`/api/admin/quotations/${quotationId}/status`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          ...authHeaders
        },
        body: JSON.stringify({ status: newStatus })
      });
      if (res.ok) {
        setOrgQuotations(prev => prev.map(q => q.id === quotationId ? { ...q, status: newStatus } : q));
        showToast(lang === 'bm' ? 'Status sebut harga dikemas kini.' : 'Quotation status updated.', 'success');
      }
    } catch (err) {
      console.error('Failed to update quotation status:', err);
    }
  };

  // Open Workers & QR Stickers modal
  const handleOpenWorkersModal = async (org: Organization) => {
    setWorkersOrg(org);
    setIsLoadingWorkers(true);
    setOrgWorkers([]);
    try {
      const authHeaders = await db.getAuthHeaders();
      const res = await fetch(`/api/admin/organizations/${org.id}/workers`, {
        headers: { ...authHeaders },
        cache: 'no-store'
      });
      const data = await res.json();
      if (res.ok && data.success) {
        setOrgWorkers(data.workers || []);
      } else {
        showToast(data.error || 'Failed to load workers', 'error');
      }
    } catch (err) {
      console.error('Error loading workers:', err);
      showToast('Network error loading workers', 'error');
    } finally {
      setIsLoadingWorkers(false);
    }
  };

  const handleUpdateStickerStatus = async (stickerId: string, newStatus: string) => {
    setIsUpdatingStickerStatus(true);
    try {
      const authHeaders = await db.getAuthHeaders();
      const res = await fetch(`/api/admin/stickers/${stickerId}/status`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          ...authHeaders
        },
        body: JSON.stringify({ status: newStatus })
      });
      const data = await res.json();
      if (res.ok && data.success) {
        setSelectedWorkerSticker(prev => prev ? { ...prev, status: newStatus } : null);
        setOrgWorkers(prev => prev.map(w => {
          if (w.sticker && w.sticker.id === stickerId) {
            return { ...w, sticker: { ...w.sticker, status: newStatus } };
          }
          return w;
        }));
        showToast(
          lang === 'bm'
            ? `Status pelekat dikemas kini ke: ${newStatus.toUpperCase()}`
            : `Sticker status updated to: ${newStatus.toUpperCase()}`,
          'success'
        );
      } else {
        showToast(data.error || 'Failed to update status', 'error');
      }
    } catch (err) {
      console.error('Failed to update sticker status:', err);
      showToast('Error updating sticker status', 'error');
    } finally {
      setIsUpdatingStickerStatus(false);
    }
  };

  const handleConfirmDeleteWorker = async () => {
    if (!deletingWorker || isDeletingWorker) return;
    const { org, worker } = deletingWorker;
    setIsDeletingWorker(true);
    try {
      const authHeaders = await db.getAuthHeaders();
      const res = await fetch(`/api/admin/organizations/${org.id}/workers/${worker.id}`, {
        method: 'DELETE',
        headers: {
          'Content-Type': 'application/json',
          ...authHeaders
        },
        body: JSON.stringify({
          reason: deleteWorkerReason.trim() || undefined
        })
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        showToast(data.error || (lang === 'bm' ? 'Gagal membuang pekerja' : 'Failed to remove worker'), 'error');
        return;
      }

      const unlinkedPins: string[] = Array.isArray(data.unassignedStickerPins) ? data.unassignedStickerPins : [];
      showToast(
        lang === 'bm'
          ? `Pekerja berjaya dikeluarkan${unlinkedPins.length > 0 ? ` (pelekat ${unlinkedPins.join(', ')} dinyahpautkan)` : ''}`
          : `Worker removed from roster${unlinkedPins.length > 0 ? ` (sticker ${unlinkedPins.join(', ')} unlinked)` : ''}`,
        'success'
      );

      if (selectedWorkerSticker?.profile?.id === worker.id) {
        setSelectedWorkerSticker(null);
      }
      setDeletingWorker(null);
      setDeleteWorkerReason('');

      await onRefresh();
      if (activeMainTab === 'workers' && selectedRosterOrgId === org.id) {
        await loadRosterWorkers(org.id);
      }
      if (workersOrg && workersOrg.id === org.id) {
        await handleOpenWorkersModal(org);
      }
    } catch (err) {
      console.error('Error deleting worker:', err);
      showToast(lang === 'bm' ? 'Ralat rangkaian semasa membuang pekerja' : 'Network error removing worker', 'error');
    } finally {
      setIsDeletingWorker(false);
    }
  };

  const handleOpenPortalAccess = async (org: Organization) => {
    setPortalAccessOrg(org);
    setPortalOwnerEmail('');
    setPortalOwnerRole('company_owner');
    setPortalMembers([]);
    try {
      const authHeaders = await db.getAuthHeaders();
      const res = await fetch(`/api/admin/organizations/${org.id}/members`, {
        headers: { ...authHeaders },
        cache: 'no-store'
      });
      const data = await res.json();
      if (res.ok && data.success) {
        setPortalMembers(data.members || []);
      }
    } catch {
      showToast('Failed to load portal members', 'error');
    }
  };

  const handleUpdatePlanTier = async (org: Organization, planTier: 'workforce_qr' | 'workforce_safety_pro') => {
    setIsSavingPortalAccess(true);
    try {
      const authHeaders = await db.getAuthHeaders();
      const res = await fetch(`/api/admin/organizations/${org.id}/plan-tier`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', ...authHeaders },
        body: JSON.stringify({ plan_tier: planTier })
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        showToast(data.error || 'Failed to update plan tier', 'error');
        return;
      }
      setPortalAccessOrg({ ...org, plan_tier: planTier });
      showToast(
        planTier === 'workforce_safety_pro'
          ? (lang === 'bm' ? 'Dinaik taraf ke Workforce Safety Pro' : 'Upgraded to Workforce Safety Pro')
          : (lang === 'bm' ? 'Ditetapkan kepada Workforce QR' : 'Set to Workforce QR'),
        'success'
      );
      await onRefresh();
    } catch {
      showToast('Network error updating plan tier', 'error');
    } finally {
      setIsSavingPortalAccess(false);
    }
  };

  const handleAssignPortalMember = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!portalAccessOrg || !portalOwnerEmail.trim() || isSavingPortalAccess) return;
    setIsSavingPortalAccess(true);
    try {
      const authHeaders = await db.getAuthHeaders();
      const res = await fetch(`/api/admin/organizations/${portalAccessOrg.id}/members`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...authHeaders },
        body: JSON.stringify({
          email: portalOwnerEmail.trim(),
          role: portalOwnerRole
        })
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        showToast(data.error || 'Failed to assign company portal user', 'error');
        return;
      }
      showToast(lang === 'bm' ? 'Akses portal syarikat diberikan' : 'Company portal access granted', 'success');
      setPortalOwnerEmail('');
      await handleOpenPortalAccess(portalAccessOrg);
    } catch {
      showToast('Network error assigning portal access', 'error');
    } finally {
      setIsSavingPortalAccess(false);
    }
  };

  const getCategoryBadge = (cat: OrgCategory) => {
    if (cat === 'construction_heavy_machinery') {
      return (
        <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[10px] font-mono font-bold bg-amber-500/15 text-amber-300 border border-amber-500/30">
          <HardHat size={12} />
          <span>{lang === 'bm' ? 'Pembinaan & Jentera Berat' : 'Construction & Heavy Machinery'}</span>
        </span>
      );
    }
    if (cat === 'fleet_gig_logistics') {
      return (
        <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[10px] font-mono font-bold bg-sky-500/15 text-sky-300 border border-sky-500/30">
          <Truck size={12} />
          <span>{lang === 'bm' ? 'Armada & Logistik Gig' : 'Fleet & Gig Logistics'}</span>
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[10px] font-mono font-bold bg-purple-500/15 text-purple-300 border border-purple-500/30">
        <Briefcase size={12} />
        <span>{lang === 'bm' ? 'Lain-lain / Korporat' : 'Other / Corporate'}</span>
      </span>
    );
  };

  return (
    <div className="space-y-6">
      {/* Top Action Header */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div>
          <h2 className="text-xl font-black text-white tracking-tight flex items-center gap-2">
            <Building2 size={24} className="text-amber-400" />
            <span>{t.b2bTitle}</span>
          </h2>
          <p className="text-xs text-white/60 pt-0.5">
            {t.b2bSubtitle}
          </p>
        </div>

        <button
          onClick={() => setShowCreateModal(true)}
          className="bg-amber-500 hover:bg-amber-600 text-slate-950 font-black text-xs px-5 py-2.5 rounded-2xl shadow-lg transition flex items-center gap-2 shrink-0"
        >
          <PlusCircle size={16} />
          <span>{lang === 'bm' ? 'Daftar Organisasi Baharu' : 'Register Organization'}</span>
        </button>
      </div>

      {/* View Switcher Tabs: Organizations vs Workers */}
      <div className="flex flex-wrap items-center gap-3 border-b border-white/10 pb-4">
        <button
          type="button"
          onClick={() => setActiveMainTab('organizations')}
          className={`px-5 py-2.5 rounded-2xl text-xs font-bold transition flex items-center gap-2 cursor-pointer ${activeMainTab === 'organizations'
              ? 'bg-amber-500 text-slate-950 font-black shadow-lg'
              : 'liquid-glass text-white/70 hover:text-white'
            }`}
        >
          <Building2 size={16} />
          <span>{lang === 'bm' ? 'Organisasi' : 'Organizations'}</span>
          <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-black/20 text-current ml-1">
            {organizations.length}
          </span>
        </button>

        <button
          type="button"
          onClick={() => {
            setActiveMainTab('workers');
            if (!selectedRosterOrgId && organizations.length > 0) {
              setSelectedRosterOrgId(organizations[0].id);
            }
          }}
          className={`px-5 py-2.5 rounded-2xl text-xs font-bold transition flex items-center gap-2 cursor-pointer ${activeMainTab === 'workers'
              ? 'bg-amber-500 text-slate-950 font-black shadow-lg'
              : 'liquid-glass text-white/70 hover:text-white'
            }`}
        >
          <Users size={16} />
          <span>{lang === 'bm' ? 'Pekerja & Pelekat QR' : 'Workers'}</span>
          {activeMainTab === 'workers' && (
            <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-black/20 text-current ml-1">
              {rosterWorkers.length}
            </span>
          )}
        </button>
        <button type="button" onClick={() => setActiveMainTab('documents')}
          className={`px-5 py-2.5 rounded-2xl text-xs font-bold flex items-center gap-2 ${activeMainTab === 'documents' ? 'bg-red-600 text-white' : 'liquid-glass text-white/70'}`}>
          <FileText size={16} /><span>{lang === 'bm' ? 'Pusat Dokumen' : 'Document Centre'}</span>
        </button>
      </div>

      {activeMainTab === 'documents' && (
        <AdminDocumentCentre
          language={lang}
          organizations={organizations}
          initialOrganizationId={documentOrganizationId}
          initialFamilyId={documentInitialFamilyId}
        />
      )}


      {/* Organizations Grid */}
      {activeMainTab === 'organizations' && (
        organizations.length === 0 ? (
          <div className="liquid-glass rounded-3xl p-12 text-center space-y-4 border border-white/10">
            <Building2 size={40} className="text-white/30 mx-auto" />
            <div className="space-y-1">
              <h3 className="text-base font-bold text-white">
                {lang === 'bm' ? 'Tiada Organisasi Didaftarkan' : 'No Organizations Registered'}
              </h3>
              <p className="text-xs text-white/60 max-w-md mx-auto">
                {lang === 'bm'
                  ? 'Daftarkan organisasi pelanggan pertama anda untuk mula mengumpul data pekerja di tapak kerja.'
                  : 'Register your first client organization to start worksite worker collections.'}
              </p>
            </div>
            <button
              onClick={() => setShowCreateModal(true)}
              className="bg-amber-500 hover:bg-amber-600 text-slate-950 font-bold text-xs px-5 py-2.5 rounded-2xl shadow-lg transition inline-flex items-center gap-2"
            >
              <PlusCircle size={16} />
              <span>{lang === 'bm' ? 'Daftar Sekarang' : 'Register Now'}</span>
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {organizations.map(org => {
              const workerCount = org.worker_count || 0;
              const pendingReviews = (org as any).pending_review_count || 0;

              return (
                <div
                  key={org.id}
                  className="liquid-glass-strong rounded-3xl p-6 border border-white/15 space-y-5 shadow-2xl flex flex-col justify-between"
                >
                  <div className="space-y-4">
                    {/* Card Header */}
                    <div className="flex items-start justify-between gap-3">
                      <div className="space-y-1.5">
                        <div className="flex items-center gap-2 flex-wrap">
                          <h3 className="text-lg font-black text-white tracking-tight">{org.name}</h3>
                          {getCategoryBadge(org.category)}
                        </div>
                        <p className="text-xs text-white/50 font-mono">
                          ID: {org.id.slice(0, 8)}... {org.ssm_number ? `· SSM: ${org.ssm_number} ` : ''}| {lang === 'bm' ? 'Kadar' : 'Rate'}: RM{Number(org.billing_rate_per_worker).toFixed(2)}{lang === 'bm' ? '/bln/pekerja' : '/mo/worker'} | {lang === 'bm' ? 'Pelekat' : 'Sticker'}: RM{Number(org.sticker_unit_price).toFixed(2)}
                        </p>
                      </div>

                      <span className={`px-2.5 py-1 rounded-full text-[10px] font-mono font-bold uppercase shrink-0 ${org.status === 'active'
                          ? 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/30'
                          : 'bg-red-500/20 text-red-400 border border-red-500/30'
                        }`}>
                        {org.status}
                      </span>
                    </div>

                    {/* Worker & Collection Metrics */}
                    <div className="grid grid-cols-2 gap-3 pt-1">
                      <div className="bg-white/5 border border-white/10 rounded-2xl p-3.5 space-y-1">
                        <span className="text-[10px] font-mono text-white/50 uppercase block">
                          {t.activeWorkerCount}
                        </span>
                        <div className="flex items-baseline gap-1.5">
                          <span className="text-2xl font-black text-white">{workerCount}</span>
                          <span className="text-[10px] text-emerald-400 font-semibold">{lang === 'bm' ? 'aktif' : 'active'}</span>
                        </div>
                      </div>

                      <div className="bg-white/5 border border-white/10 rounded-2xl p-3.5 space-y-1">
                        <span className="text-[10px] font-mono text-amber-400 uppercase block">
                          {lang === 'bm' ? 'Menunggu Semakan' : 'Pending Reviews'}
                        </span>
                        <div className="flex items-baseline gap-1.5">
                          <span className="text-2xl font-black text-amber-400">{pendingReviews}</span>
                          <span className="text-[10px] text-white/50">{lang === 'bm' ? 'pekerja' : 'workers'}</span>
                        </div>
                      </div>
                    </div>

                    {/* Contact Info */}
                    {(org.contact_person || org.contact_email || org.contact_phone) && (
                      <div className="text-xs text-white/70 space-y-0.5 pt-1">
                        {org.contact_person && (
                          <p><span className="text-white/40">{lang === 'bm' ? 'Wakil' : 'Contact'}:</span> {org.contact_person}</p>
                        )}
                        {org.contact_phone && (
                          <p><span className="text-white/40">{lang === 'bm' ? 'Tel' : 'Phone'}:</span> {org.contact_phone}</p>
                        )}
                      </div>
                    )}

                    {/* Field Access & Documents Strip (Compact) */}
                    <div className="bg-white/[0.04] border border-white/10 rounded-2xl p-3 space-y-2.5">
                      <div className="flex items-center justify-between gap-2">
                        <div className="min-w-0">
                          <span className="text-[10px] font-mono text-white/40 uppercase block">
                            {lang === 'bm' ? 'Pautan & Kod Tapak' : 'Field Collector & Code'}
                          </span>
                          <div className="flex items-center gap-2 mt-0.5 flex-wrap">
                            <span className="text-xs font-mono text-white/80 truncate">
                              /field-collect/{org.id.slice(0, 8)}...
                            </span>
                            {org.field_access_code && (
                              <span className="px-2 py-0.5 rounded-md bg-amber-500/15 border border-amber-500/30 text-[11px] font-mono font-black text-amber-300 tracking-wider">
                                {org.field_access_code}
                              </span>
                            )}
                          </div>
                        </div>

                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            onClick={() => handleCopyFieldLink(org.id)}
                            className="liquid-glass hover:bg-white/10 px-2.5 py-1.5 rounded-xl text-[11px] font-bold text-white flex items-center gap-1 transition border border-white/10 cursor-pointer"
                            title={lang === 'bm' ? 'Salin Pautan Tapak' : 'Copy Collector Link'}
                          >
                            {copiedOrgId === org.id ? (
                              <Check size={13} className="text-emerald-400" />
                            ) : (
                              <Copy size={13} />
                            )}
                            <span>{copiedOrgId === org.id ? (lang === 'bm' ? 'Disalin' : 'Copied') : (lang === 'bm' ? 'Pautan' : 'Link')}</span>
                          </button>

                          {org.field_access_code && (
                            <button
                              type="button"
                              onClick={() => {
                                navigator.clipboard.writeText(org.field_access_code!);
                                showToast(lang === 'bm' ? 'Kod akses tapak disalin!' : 'Field access code copied!', 'info');
                              }}
                              className="liquid-glass hover:bg-white/10 px-2.5 py-1.5 rounded-xl text-[11px] font-bold text-amber-300 flex items-center gap-1 transition border border-amber-500/20 cursor-pointer"
                              title={lang === 'bm' ? 'Salin Kod Akses' : 'Copy Access Code'}
                            >
                              <Copy size={13} />
                              <span>{lang === 'bm' ? 'Kod' : 'Code'}</span>
                            </button>
                          )}

                          <a
                            href={`/field-collect/${org.id}`}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="liquid-glass hover:bg-white/10 p-1.5 rounded-xl text-white/70 hover:text-white transition border border-white/10"
                            title={lang === 'bm' ? 'Buka Borang Tapak' : 'Open Field Form'}
                          >
                            <ExternalLink size={13} />
                          </a>
                        </div>
                      </div>

                      <div className="flex items-center justify-between pt-1.5 border-t border-white/5">
                        <button
                          type="button"
                          onClick={() => { setDocumentOrganizationId(org.id); setActiveMainTab('documents'); }}
                          className="text-xs text-red-200 hover:text-red-100 underline flex items-center gap-1.5 cursor-pointer"
                        >
                          <FileText size={13} />
                          <span>{lang === 'bm' ? 'Dokumen organisasi' : 'Organization documents'}</span>
                        </button>
                      </div>
                    </div>
                  </div>

                  {/* Bottom Actions */}
                  <div className="pt-4 border-t border-white/10 flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      disabled={org.status !== 'active'}
                      onClick={() => setAddWorkersOrg(org)}
                      className="flex-1 min-w-[130px] bg-emerald-500 hover:bg-emerald-400 disabled:opacity-40 text-slate-950 font-black text-xs py-2.5 px-3.5 rounded-xl shadow transition flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <UserPlus size={14} />
                      <span>{lang === 'bm' ? '+ Tambah Pekerja' : '+ Add Workers'}</span>
                    </button>

                    <button
                      onClick={() => onNavigateToReview(org.id)}
                      className="flex-1 min-w-[125px] bg-amber-500 hover:bg-amber-600 text-slate-950 font-black text-xs py-2.5 px-3.5 rounded-xl shadow transition flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <Users size={14} />
                      <span>{t.reviewQueueTitle}</span>
                      {pendingReviews > 0 && (
                        <span className="bg-slate-950 text-amber-400 text-[10px] px-1.5 py-0.2 rounded-full ml-0.5">
                          {pendingReviews}
                        </span>
                      )}
                    </button>

                    <button
                      onClick={() => handleOpenWorkersTab(org)}
                      className="liquid-glass hover:bg-white/10 text-white font-bold text-xs py-2.5 px-3.5 rounded-xl transition flex items-center gap-1.5 border border-white/10 cursor-pointer"
                      title={lang === 'bm' ? 'Pelekat Pekerja & Kod QR' : 'Worker Stickers & QR'}
                    >
                      <QrCode size={14} className="text-amber-400" />
                      <span>{t.workerStickersBtn}</span>
                    </button>

                    <button
                      onClick={() => handleOpenWorkspace(org)}
                      className="liquid-glass hover:bg-white/10 text-amber-300 font-bold text-xs py-2.5 px-3 rounded-xl transition flex items-center gap-1.5 border border-amber-500/20"
                      title={lang === 'bm' ? 'Ruang Kerja Perniagaan Syarikat' : 'Company Business Workspace'}
                    >
                      <Building2 size={14} className="text-amber-400" />
                      <span>{lang === 'bm' ? 'Ruang Kerja' : 'Workspace'}</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => handleOpenPortalAccess(org)}
                      className="liquid-glass hover:bg-white/10 text-emerald-300 font-bold text-xs py-2.5 px-3 rounded-xl transition flex items-center gap-1.5 border border-emerald-500/25 cursor-pointer"
                      title={lang === 'bm' ? 'Pelan Safety Pro & Akses Portal Syarikat' : 'Safety Pro Tier & Company Portal Access'}
                    >
                      <ShieldCheck size={14} className="text-emerald-400" />
                      <span>{org.plan_tier === 'workforce_safety_pro' ? 'Safety Pro' : 'Portal / Tier'}</span>
                    </button>

                    <button
                      onClick={() => handleOpenQuotationModal(org)}
                      className="liquid-glass hover:bg-white/10 text-white font-bold text-xs py-2.5 px-3.5 rounded-xl transition flex items-center gap-1.5 border border-white/10"
                    >
                      <DollarSign size={14} className="text-emerald-400" />
                      <span>{t.generateQuotationBtn}</span>
                    </button>

                    <button
                      onClick={() => handleOpenHistoryModal(org)}
                      className="liquid-glass hover:bg-white/10 text-white/80 hover:text-white text-xs py-2.5 px-3 rounded-xl transition border border-white/10"
                      title={lang === 'bm' ? 'Lihat Rekod Sebut Harga' : 'View Quotation Records'}
                    >
                      <FileText size={14} />
                    </button>
                  </div>

                </div>
              );
            })}
          </div>
        ))}

      {/* TAB 2: Workers Roster & QR Codes Table */}
      {activeMainTab === 'workers' && (
        <div className="space-y-6">
          {/* Controls Bar: Org select, search input, Print QR Sheet, Export CSV */}
          <div className="flex flex-col lg:flex-row items-stretch lg:items-center justify-between gap-4">
            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 flex-1">
              {/* Organization Selector */}
              <div className="sm:w-72 shrink-0">
                <select
                  value={selectedRosterOrgId}
                  onChange={(e) => setSelectedRosterOrgId(e.target.value)}
                  className="w-full bg-slate-900 border border-white/20 rounded-2xl px-4 py-2.5 text-xs text-white font-bold focus:outline-none focus:border-amber-400 cursor-pointer"
                >
                  {organizations.map(o => (
                    <option key={o.id} value={o.id}>
                      {o.name} ({o.worker_count || 0} {lang === 'bm' ? 'pekerja' : 'workers'})
                    </option>
                  ))}
                </select>
              </div>

              {/* Search Input */}
              <div className="relative flex-1">
                <Search size={15} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-white/40" />
                <input
                  type="text"
                  value={rosterSearch}
                  onChange={(e) => setRosterSearch(e.target.value)}
                  placeholder={lang === 'bm' ? 'Cari nama, PIN, darah, lokasi tapak...' : 'Search worker, PIN, blood type, site...'}
                  className="w-full bg-white/10 border border-white/20 rounded-2xl pl-10 pr-4 py-2.5 text-xs text-white placeholder-white/40 focus:outline-none focus:border-amber-400 transition"
                />
              </div>
            </div>

            {/* Quick Action Buttons */}
            <div className="flex flex-wrap items-center gap-2.5 shrink-0 justify-end">
              {(() => {
                const selectedOrg = organizations.find(o => o.id === selectedRosterOrgId);
                return (
                  <button
                    type="button"
                    disabled={!selectedOrg || selectedOrg.status !== 'active'}
                    onClick={() => selectedOrg && setAddWorkersOrg(selectedOrg)}
                    className="bg-emerald-500 hover:bg-emerald-400 disabled:opacity-40 text-slate-950 font-black text-xs px-4 py-2.5 rounded-2xl shadow flex items-center gap-2 transition cursor-pointer"
                  >
                    <UserPlus size={15} />
                    <span>{lang === 'bm' ? '+ Tambah Pekerja' : '+ Add Workers'}</span>
                  </button>
                );
              })()}

              <button
                type="button"
                onClick={handleOpenPrintSheetModal}
                disabled={isLoadingRoster || rosterWorkers.filter(w => w.sticker?.pin).length === 0}
                className="liquid-glass hover:bg-white/15 text-white font-bold text-xs px-4 py-2.5 rounded-2xl border border-white/15 flex items-center gap-2 transition disabled:opacity-40 cursor-pointer"
              >
                <Printer size={15} className="text-amber-400" />
                <span>{lang === 'bm' ? 'Cetak Helaian QR' : 'Print QR Sheet'}</span>
              </button>

              <button
                type="button"
                onClick={handleExportCsv}
                disabled={isLoadingRoster || rosterWorkers.filter(w => w.sticker?.pin).length === 0}
                className="liquid-glass hover:bg-white/15 text-white font-bold text-xs px-4 py-2.5 rounded-2xl border border-white/15 flex items-center gap-2 transition disabled:opacity-40 cursor-pointer"
              >
                <Download size={15} className="text-emerald-400" />
                <span>{lang === 'bm' ? 'Eksport CSV' : 'Export CSV'}</span>
              </button>
            </div>
          </div>

          {/* Roster Workers Table */}
          <div className="liquid-glass rounded-3xl overflow-hidden border border-white/10 shadow-2xl">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs text-white">
                <thead className="bg-white/5 border-b border-white/10 text-white/60 font-mono uppercase text-[10px]">
                  <tr>
                    <th className="py-4 px-6">{lang === 'bm' ? 'Nama Pekerja' : 'Worker Name'}</th>
                    <th className="py-4 px-6">{lang === 'bm' ? 'Darah' : 'Blood'}</th>
                    <th className="py-4 px-6">{lang === 'bm' ? 'Lokasi Tapak' : 'Site Location'}</th>
                    <th className="py-4 px-6">{lang === 'bm' ? 'Kontak Kecemasan' : 'Emergency Contact'}</th>
                    <th className="py-4 px-6">{lang === 'bm' ? 'Pegawai Keselamatan' : 'Safety Officer'}</th>
                    <th className="py-4 px-6">{lang === 'bm' ? 'Imbasan Terakhir' : 'Last Scan'}</th>
                    <th className="py-4 px-6">{lang === 'bm' ? 'Pelekat & PIN' : 'Sticker & PIN'}</th>
                    <th className="py-4 px-6 text-right">{lang === 'bm' ? 'Tindakan' : 'Actions'}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/5">
                  {isLoadingRoster ? (
                    <tr>
                      <td colSpan={8} className="py-12 text-center">
                        <div className="flex items-center justify-center gap-2 text-white/60 font-mono">
                          <RefreshCw size={16} className="animate-spin text-amber-400" />
                          <span>{lang === 'bm' ? 'Memuatkan senarai pekerja...' : 'Loading worker roster...'}</span>
                        </div>
                      </td>
                    </tr>
                  ) : rosterWorkers.length === 0 ? (
                    <tr>
                      <td colSpan={8} className="py-12 text-center space-y-3">
                        <p className="text-white/40">
                          {lang === 'bm'
                            ? 'Tiada pekerja berdaftar dijumpai untuk organisasi ini.'
                            : 'No registered workers found for this organization.'}
                        </p>
                        {(() => {
                          const selectedOrg = organizations.find(o => o.id === selectedRosterOrgId);
                          if (!selectedOrg || selectedOrg.status !== 'active') return null;
                          return (
                            <button
                              type="button"
                              onClick={() => setAddWorkersOrg(selectedOrg)}
                              className="bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-black text-xs px-4 py-2.5 rounded-xl inline-flex items-center gap-2 transition cursor-pointer"
                            >
                              <UserPlus size={15} />
                              <span>{lang === 'bm' ? 'Tambah Pekerja Pertama Sekarang' : 'Add First Workers Now'}</span>
                            </button>
                          );
                        })()}
                      </td>
                    </tr>
                  ) : (
                    rosterWorkers
                      .filter(w => {
                        if (!rosterSearch.trim()) return true;
                        const q = rosterSearch.toLowerCase();
                        const nameMatch = (w.full_name || '').toLowerCase().includes(q);
                        const pinMatch = (w.sticker?.pin || '').toLowerCase().includes(q);
                        const siteMatch = (w.site_location || '').toLowerCase().includes(q);
                        const bloodMatch = (w.blood_type || '').toLowerCase().includes(q);
                        const officerMatch = (w.safety_officer_name || '').toLowerCase().includes(q);
                        return nameMatch || pinMatch || siteMatch || bloodMatch || officerMatch;
                      })
                      .map(w => {
                        const sticker = w.sticker;
                        const org = organizations.find(o => o.id === selectedRosterOrgId);
                        return (
                          <tr key={w.id} className="hover:bg-white/5 transition">
                            <td className="py-4 px-6">
                              <span className="font-bold text-white block text-sm">{w.full_name}</span>
                              <span className="text-[10px] font-mono text-white/40">{w.id.slice(0, 8)}...</span>
                            </td>
                            <td className="py-4 px-6">
                              <span className="px-2 py-0.5 rounded-lg bg-red-500/20 text-red-400 border border-red-500/30 font-bold font-mono text-xs">
                                {w.blood_type || 'Unknown'}
                              </span>
                            </td>
                            <td className="py-4 px-6 text-white/70">
                              {w.site_location || '-'}
                            </td>
                            <td className="py-4 px-6">
                              {w.has_emergency_contact ? (
                                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-emerald-500/20 text-emerald-400 border border-emerald-500/30">
                                  <Check size={11} />
                                  <span>{lang === 'bm' ? 'Wujud' : 'Yes'}</span>
                                </span>
                              ) : (
                                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-white/10 text-white/40 border border-white/10">
                                  <X size={11} />
                                  <span>{lang === 'bm' ? 'Tiada' : 'No'}</span>
                                </span>
                              )}
                            </td>
                            <td className="py-4 px-6 text-white/70">
                              {w.safety_officer_name || '-'}
                            </td>
                            <td className="py-4 px-6 font-mono text-white/60">
                              {w.last_scan_date ? (
                                new Date(w.last_scan_date).toLocaleDateString(lang === 'bm' ? 'ms-MY' : 'en-US', {
                                  day: 'numeric',
                                  month: 'short',
                                  hour: '2-digit',
                                  minute: '2-digit'
                                })
                              ) : (
                                <span className="text-white/30 italic">{lang === 'bm' ? 'Belum diimbas' : 'Never scanned'}</span>
                              )}
                            </td>
                            <td className="py-4 px-6">
                              {sticker?.pin ? (
                                <div className="space-y-1">
                                  <span className="font-mono font-bold text-amber-400 text-sm block">
                                    {sticker.pin}
                                  </span>
                                  <span className={`inline-block px-2 py-0.2 rounded-full text-[9px] font-mono font-bold uppercase ${sticker.status === 'activated'
                                      ? 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/30'
                                      : 'bg-red-500/20 text-red-400 border border-red-500/30'
                                    }`}>
                                    {sticker.status}
                                  </span>
                                </div>
                              ) : (
                                <span className="text-white/30 italic text-xs">
                                  {lang === 'bm' ? 'Tiada pelekat' : 'No sticker'}
                                </span>
                              )}
                            </td>
                            <td className="py-4 px-6 text-right">
                              <div className="flex items-center justify-end gap-2">
                                {sticker?.pin && (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setSelectedWorkerSticker({
                                        id: sticker.id,
                                        pin: sticker.pin,
                                        status: sticker.status || 'activated',
                                        activated_at: sticker.activated_at,
                                        scan_url: sticker.scan_url || `/s/${sticker.pin}`,
                                        profile: {
                                          id: w.id,
                                          full_name: w.full_name,
                                          site_location: w.site_location
                                        },
                                        organization: org ? {
                                          id: org.id,
                                          name: org.name
                                        } : null
                                      });
                                    }}
                                    className="bg-amber-500 hover:bg-amber-400 text-slate-950 font-black text-xs py-1.5 px-3 rounded-xl shadow transition flex items-center gap-1.5 cursor-pointer"
                                  >
                                    <QrCode size={13} />
                                    <span>{t.showQrBtn}</span>
                                  </button>
                                )}

                                {org && (
                                  <>
                                    <button
                                      type="button"
                                      onClick={() => setEditingWorker({ org, worker: w })}
                                      className="liquid-glass hover:bg-white/10 text-amber-300 font-bold text-xs py-1.5 px-2.5 rounded-xl border border-amber-500/25 transition flex items-center gap-1 cursor-pointer"
                                      title={lang === 'bm' ? 'Edit Butiran Pekerja' : 'Edit Worker Details'}
                                    >
                                      <Pencil size={12} />
                                      <span>{lang === 'bm' ? 'Edit' : 'Edit'}</span>
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setDeleteWorkerReason('');
                                        setDeletingWorker({ org, worker: w });
                                      }}
                                      className="liquid-glass hover:bg-red-500/15 text-red-400 font-bold text-xs py-1.5 px-2.5 rounded-xl border border-red-500/25 transition flex items-center gap-1 cursor-pointer"
                                      title={lang === 'bm' ? 'Buang Pekerja' : 'Remove Worker'}
                                    >
                                      <Trash2 size={12} />
                                      <span>{lang === 'bm' ? 'Buang' : 'Delete'}</span>
                                    </button>
                                  </>
                                )}

                                <a
                                  href={`/p/${w.id}`}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="liquid-glass hover:bg-white/10 text-white font-bold text-xs py-1.5 px-2.5 rounded-xl border border-white/20 transition flex items-center gap-1"
                                  title={lang === 'bm' ? 'Laman Kecemasan' : 'Emergency Page'}
                                >
                                  <span>{lang === 'bm' ? 'Kecemasan' : 'Emergency'}</span>
                                  <ExternalLink size={12} />
                                </a>
                              </div>
                            </td>
                          </tr>
                        );
                      })
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* CREATE NEW ORGANIZATION MODAL */}
      {showCreateModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-md">
          <div className="max-w-lg w-full liquid-glass-strong rounded-3xl p-6 sm:p-8 border border-white/20 shadow-2xl space-y-6">
            <div className="flex justify-between items-center border-b border-white/10 pb-4">
              <h3 className="text-lg font-black text-white flex items-center gap-2">
                <Building2 size={20} className="text-amber-400" />
                <span>{lang === 'bm' ? 'Daftar Organisasi Baharu' : 'Register New Organization'}</span>
              </h3>
              <button
                onClick={() => setShowCreateModal(false)}
                className="text-white/50 hover:text-white transition"
              >
                <X size={20} />
              </button>
            </div>

            <form onSubmit={handleCreateOrg} className="space-y-4 text-left">
              <div className="space-y-1.5">
                <label className="text-[11px] font-mono text-white/70 uppercase">
                  {lang === 'bm' ? 'Nama Organisasi / Syarikat' : 'Organization Name'} *
                </label>
                <input
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="cth. Gamuda Berhad / Lalamove Fleet"
                  className="w-full bg-slate-900 border border-white/20 rounded-2xl py-3 px-4 text-sm text-white focus:outline-none focus:border-amber-400 transition"
                  required
                  autoFocus
                />
              </div>

              <div className="space-y-1.5">
                <label className="text-[11px] font-mono text-white/70 uppercase">
                  {lang === 'bm' ? 'Kategori Industri' : 'Industry Category'} *
                </label>
                <select
                  value={category}
                  onChange={(e) => setCategory(e.target.value as OrgCategory)}
                  className="w-full bg-slate-900 border border-white/20 rounded-2xl py-3 px-4 text-sm text-white focus:outline-none focus:border-amber-400 transition"
                >
                  <option value="construction_heavy_machinery">
                    {lang === 'bm' ? 'Pembinaan & Jentera Berat (Construction)' : 'Construction & Heavy Machinery'}
                  </option>
                  <option value="fleet_gig_logistics">
                    {lang === 'bm' ? 'Armada & Logistik Gig (Fleet / Logistics)' : 'Fleet & Gig Logistics'}
                  </option>
                  <option value="other">
                    {lang === 'bm' ? 'Lain-lain / Korporat (Other / Corporate)' : 'Other / Corporate'}
                  </option>
                </select>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <label className="text-[11px] font-mono text-white/70 uppercase">
                    {lang === 'bm' ? 'Nama Pegawai Dihubungi' : 'Contact Person'}
                  </label>
                  <input
                    type="text"
                    value={contactPerson}
                    onChange={(e) => setContactPerson(e.target.value)}
                    placeholder="cth. En. Razak"
                    className="w-full bg-slate-900 border border-white/20 rounded-2xl py-2.5 px-4 text-sm text-white focus:outline-none focus:border-amber-400 transition"
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="text-[11px] font-mono text-white/70 uppercase">
                    {lang === 'bm' ? 'No. Telefon' : 'Contact Phone'}
                  </label>
                  <input
                    type="tel"
                    value={contactPhone}
                    onChange={(e) => setContactPhone(e.target.value)}
                    placeholder="012-3456789"
                    className="w-full bg-slate-900 border border-white/20 rounded-2xl py-2.5 px-4 text-sm text-white focus:outline-none focus:border-amber-400 transition"
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="text-[11px] font-mono text-white/70 uppercase">
                  {lang === 'bm' ? 'Emel Pegawai / Bil' : 'Contact Email'}
                </label>
                <input
                  type="email"
                  value={contactEmail}
                  onChange={(e) => setContactEmail(e.target.value)}
                  placeholder="admin@company.com"
                  className="w-full bg-slate-900 border border-white/20 rounded-2xl py-2.5 px-4 text-sm text-white focus:outline-none focus:border-amber-400 transition"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                <div className="space-y-1.5">
                  <label className="text-[11px] font-mono text-white/70 uppercase">
                    {lang === 'bm' ? 'Kadar Servis / Pekerja (RM)' : 'Monthly Rate / Worker (RM)'}
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    value={billingRate}
                    onChange={(e) => setBillingRate(parseFloat(e.target.value) || 0)}
                    className="w-full bg-slate-900 border border-white/20 rounded-2xl py-2.5 px-4 text-sm text-white focus:outline-none focus:border-amber-400 transition font-mono"
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="text-[11px] font-mono text-white/70 uppercase">
                    {lang === 'bm' ? 'Harga Unit Pelekat (RM)' : 'Sticker Unit Price (RM)'}
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    value={stickerPrice}
                    onChange={(e) => setStickerPrice(parseFloat(e.target.value) || 0)}
                    className="w-full bg-slate-900 border border-white/20 rounded-2xl py-2.5 px-4 text-sm text-white focus:outline-none focus:border-amber-400 transition font-mono"
                  />
                </div>
              </div>

              <div className="pt-4 flex justify-end gap-3 border-t border-white/10">
                <button
                  type="button"
                  onClick={() => setShowCreateModal(false)}
                  className="px-5 py-2.5 rounded-2xl text-xs font-bold text-white/70 hover:text-white transition"
                >
                  {lang === 'bm' ? 'Batal' : 'Cancel'}
                </button>
                <button
                  type="submit"
                  disabled={isCreatingOrg}
                  className="bg-amber-500 hover:bg-amber-600 text-slate-950 font-black text-xs px-6 py-2.5 rounded-2xl shadow-lg transition flex items-center gap-2"
                >
                  {isCreatingOrg ? (
                    <>
                      <RefreshCw size={14} className="animate-spin" />
                      <span>{lang === 'bm' ? 'Mendaftar...' : 'Registering...'}</span>
                    </>
                  ) : (
                    <span>{lang === 'bm' ? 'Daftar Organisasi' : 'Register Org'}</span>
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* GENERATE QUOTATION MODAL */}
      {selectedOrgForQuotation && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/85 backdrop-blur-md">
          <div className="max-w-lg w-full liquid-glass-strong rounded-3xl p-6 sm:p-8 border border-white/20 shadow-2xl space-y-6">
            <div className="flex justify-between items-center border-b border-white/10 pb-4">
              <div>
                <h3 className="text-lg font-black text-white flex items-center gap-2">
                  <DollarSign size={20} className="text-emerald-400" />
                  <span>{t.generateQuotationBtn}</span>
                </h3>
                <p className="text-xs text-amber-400 font-bold">{selectedOrgForQuotation.name}</p>
              </div>
              <button
                onClick={() => setSelectedOrgForQuotation(null)}
                className="text-white/50 hover:text-white transition"
              >
                <X size={20} />
              </button>
            </div>

            <form onSubmit={handleCreateQuotation} className="space-y-4 text-left">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="space-y-1.5">
                  <label className="text-[10px] font-mono text-white/70 uppercase">
                    {t.activeWorkerCount}
                  </label>
                  <input
                    type="number"
                    min="1"
                    value={qWorkerCount}
                    onChange={(e) => setQWorkerCount(parseInt(e.target.value, 10) || 0)}
                    className="w-full bg-slate-900 border border-white/20 rounded-2xl py-2.5 px-3 text-sm text-white font-mono font-bold focus:outline-none focus:border-emerald-400"
                    required
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="text-[10px] font-mono text-white/70 uppercase">
                    {lang === 'bm' ? 'Kos/Pelekat (RM)' : 'Price/Sticker (RM)'}
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    value={qStickerPrice}
                    onChange={(e) => setQStickerPrice(parseFloat(e.target.value) || 0)}
                    className="w-full bg-slate-900 border border-white/20 rounded-2xl py-2.5 px-3 text-sm text-white font-mono focus:outline-none focus:border-emerald-400"
                    required
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="text-[10px] font-mono text-white/70 uppercase">
                    {lang === 'bm' ? 'Kadar/Pekerja (RM)' : 'Monthly/Worker (RM)'}
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    value={qMonthlyRate}
                    onChange={(e) => setQMonthlyRate(parseFloat(e.target.value) || 0)}
                    className="w-full bg-slate-900 border border-white/20 rounded-2xl py-2.5 px-3 text-sm text-white font-mono focus:outline-none focus:border-emerald-400"
                    required
                  />
                </div>
              </div>

              {/* Automatic Calculation Display */}
              <div className="liquid-glass border border-emerald-500/30 rounded-2xl p-4 space-y-2.5">
                <div className="flex justify-between items-center text-xs">
                  <span className="text-white/60">{t.stickerCostLabel} ({qWorkerCount} × RM{qStickerPrice.toFixed(2)}):</span>
                  <span className="font-mono font-bold text-white">RM {totalStickerCost.toFixed(2)}</span>
                </div>
                <div className="flex justify-between items-center text-xs">
                  <span className="text-white/60">{t.monthlyServiceCostLabel} ({qWorkerCount} × RM{qMonthlyRate.toFixed(2)}):</span>
                  <span className="font-mono font-bold text-white">RM {totalMonthlyCost.toFixed(2)}</span>
                </div>
                <div className="pt-2 border-t border-white/10 flex justify-between items-center text-sm font-black">
                  <span className="text-emerald-400 uppercase tracking-wide">{t.quotationTotalLabel}:</span>
                  <span className="text-xl font-mono text-emerald-400">RM {grandTotal.toFixed(2)}</span>
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="text-[11px] font-mono text-white/70 uppercase">
                  {lang === 'bm' ? 'Nota Tambahan (Pilihan)' : 'Notes / Remarks (Optional)'}
                </label>
                <textarea
                  value={qNotes}
                  onChange={(e) => setQNotes(e.target.value)}
                  placeholder="cth. Pakej Fasa 1 bagi 50 orang pemandu lori."
                  rows={2}
                  className="w-full bg-slate-900 border border-white/20 rounded-2xl py-2.5 px-4 text-xs text-white placeholder-white/30 focus:outline-none focus:border-emerald-400"
                />
              </div>

              <div className="pt-4 flex justify-end gap-3 border-t border-white/10">
                <button
                  type="button"
                  onClick={() => setSelectedOrgForQuotation(null)}
                  className="px-5 py-2.5 rounded-2xl text-xs font-bold text-white/70 hover:text-white transition"
                >
                  {lang === 'bm' ? 'Batal' : 'Cancel'}
                </button>
                <button
                  type="submit"
                  disabled={isSubmittingQuotation || qWorkerCount <= 0}
                  className="bg-emerald-500 hover:bg-emerald-600 disabled:opacity-40 text-slate-950 font-black text-xs px-6 py-2.5 rounded-2xl shadow-lg transition flex items-center gap-2"
                >
                  {isSubmittingQuotation ? (
                    <>
                      <RefreshCw size={14} className="animate-spin" />
                      <span>{lang === 'bm' ? 'Menjana...' : 'Generating...'}</span>
                    </>
                  ) : (
                    <span>{lang === 'bm' ? 'Sahkan & Jana Sebut Harga' : 'Confirm & Generate'}</span>
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* QUOTATIONS HISTORY MODAL */}
      {historyOrg && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/85 backdrop-blur-md">
          <div className="max-w-3xl w-full liquid-glass-strong rounded-3xl p-6 sm:p-8 border border-white/20 shadow-2xl space-y-6 max-h-[90vh] overflow-y-auto">
            <div className="flex justify-between items-center border-b border-white/10 pb-4">
              <div>
                <h3 className="text-lg font-black text-white flex items-center gap-2">
                  <FileText size={20} className="text-amber-400" />
                  <span>{t.quotationsTitle}</span>
                </h3>
                <p className="text-xs text-white/60">{historyOrg.name}</p>
              </div>
              <button
                onClick={() => setHistoryOrg(null)}
                className="text-white/50 hover:text-white transition"
              >
                <X size={20} />
              </button>
            </div>

            {isLoadingQuotations ? (
              <div className="py-12 text-center">
                <RefreshCw size={24} className="animate-spin text-amber-400 mx-auto" />
              </div>
            ) : orgQuotations.length === 0 ? (
              <div className="py-12 text-center text-white/50 space-y-2">
                <FileText size={32} className="mx-auto text-white/20" />
                <p className="text-xs">{lang === 'bm' ? 'Tiada rekod sebut harga untuk organisasi ini.' : 'No quotation records found for this organization.'}</p>
              </div>
            ) : (
              <div className="space-y-4">
                {orgQuotations.map(q => (
                  <div
                    key={q.id}
                    className="bg-white/5 border border-white/10 rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                  >
                    <div className="space-y-1">
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-mono font-bold text-white">#{q.id.slice(0, 8)}</span>
                        <span className="text-[10px] text-white/40">
                          {new Date(q.created_at).toLocaleDateString(lang === 'bm' ? 'ms-MY' : 'en-US')}
                        </span>
                      </div>
                      <p className="text-xs text-white/70">
                        {q.worker_count} {lang === 'bm' ? 'pekerja' : 'workers'} | {lang === 'bm' ? 'Pelekat' : 'Sticker'}: RM{Number(q.sticker_cost).toFixed(2)} | {lang === 'bm' ? 'Servis Bulanan' : 'Monthly Service'}: RM{Number(q.monthly_service_cost).toFixed(2)}
                      </p>
                      {q.notes && (
                        <p className="text-[11px] text-amber-300/80 italic">"{q.notes}"</p>
                      )}
                    </div>

                    <div className="flex items-center gap-3">
                      <div className="text-right">
                        <span className="text-[10px] font-mono text-white/40 uppercase block">Jumlah</span>
                        <span className="text-base font-black font-mono text-emerald-400">
                          RM {Number(q.total_amount).toFixed(2)}
                        </span>
                      </div>

                      <select
                        value={q.status}
                        onChange={(e) => handleUpdateStatus(q.id, e.target.value as QuotationStatus)}
                        className="bg-slate-900 border border-white/20 rounded-xl px-2.5 py-1.5 text-xs text-white font-bold focus:outline-none focus:border-amber-400 uppercase"
                      >
                        <option value="pending">Pending</option>
                        <option value="sent">Sent</option>
                        <option value="paid">Paid</option>
                        <option value="overdue">Overdue</option>
                        <option value="cancelled">Cancelled</option>
                      </select>

                      <button
                        onClick={() => setPrintableQuotation({ quotation: q, org: historyOrg })}
                        className="liquid-glass hover:bg-white/10 p-2 rounded-xl text-white transition border border-white/10"
                        title={t.printQuotationBtn}
                      >
                        <Printer size={16} />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* PRINTABLE / DOWNLOADABLE QUOTATION SUMMARY VIEW */}
      {printableQuotation && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-3 bg-black/90">
          <div className="max-w-5xl w-full bg-slate-900 text-white rounded-2xl p-4 max-h-[95vh] overflow-y-auto space-y-4">
            <div className="flex items-center justify-between"><h2 className="font-bold">Corporate quotation draft</h2>
              <button aria-label="Close quotation preview" onClick={() => setPrintableQuotation(null)}><X size={20} /></button>
            </div>
            <CorporateQuotationPreview quotation={printableQuotation.quotation} org={printableQuotation.org} language={lang} />
          </div>
        </div>
      )}

      {/* ORGANIZATION WORKERS & QR STICKERS MODAL */}
      {workersOrg && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/85 backdrop-blur-md">
          <div className="max-w-3xl w-full liquid-glass-strong rounded-3xl p-6 sm:p-8 border border-white/20 shadow-2xl space-y-5 text-left max-h-[90vh] overflow-y-auto">
            {/* Header */}
            <div className="flex items-center justify-between border-b border-white/10 pb-4">
              <div className="space-y-1">
                <div className="flex items-center gap-2">
                  <h3 className="text-xl font-black text-white">{workersOrg.name}</h3>
                  <span className="text-[10px] font-mono uppercase px-2.5 py-0.5 rounded-full bg-amber-500/20 text-amber-300 border border-amber-500/30">
                    {lang === 'bm' ? 'Pelekat Pekerja' : 'Worker Stickers'}
                  </span>
                </div>
                <p className="text-xs text-white/50 font-mono">
                  {lang === 'bm' ? 'Jumlah pekerja aktif:' : 'Total active workers:'} <strong className="text-white/80">{orgWorkers.length}</strong>
                </p>
              </div>

              <button
                onClick={() => setWorkersOrg(null)}
                className="text-white/50 hover:text-white p-1 rounded-xl transition"
              >
                <X size={20} />
              </button>
            </div>

            {/* Content List */}
            {isLoadingWorkers ? (
              <div className="py-12 flex flex-col items-center justify-center gap-3">
                <RefreshCw size={24} className="animate-spin text-amber-400" />
                <span className="text-xs text-white/60 font-mono">
                  {lang === 'bm' ? 'Memuatkan senarai pekerja...' : 'Loading workers list...'}
                </span>
              </div>
            ) : orgWorkers.length === 0 ? (
              <div className="py-12 text-center text-xs text-white/50">
                {lang === 'bm'
                  ? 'Tiada pekerja aktif dijumpai untuk organisasi ini. Lengkapkan pengumpulan dan luluskan di barisan semakan.'
                  : 'No active workers found for this organization. Complete collection and approve them in the review queue.'}
              </div>
            ) : (
              <div className="space-y-3">
                {orgWorkers.map(w => {
                  const sticker = w.sticker;
                  return (
                    <div
                      key={w.id}
                      className="bg-white/5 border border-white/10 rounded-2xl p-4 flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3 hover:border-white/20 transition"
                    >
                      <div className="space-y-1">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="text-sm font-bold text-white">
                            {w.full_name || w.profile_label}
                          </span>
                          {sticker?.pin && (
                            <span className="text-xs font-mono font-bold text-amber-400 px-2 py-0.5 rounded bg-amber-500/10 border border-amber-500/20">
                              {sticker.pin}
                            </span>
                          )}
                          {sticker?.status && (
                            <span className={`text-[10px] font-mono uppercase font-bold px-2 py-0.5 rounded-full ${sticker.status === 'activated'
                                ? 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/30'
                                : 'bg-red-500/20 text-red-400 border border-red-500/30'
                              }`}>
                              {sticker.status}
                            </span>
                          )}
                        </div>

                        <p className="text-[11px] text-white/50 font-mono">
                          {w.worker_phone ? `Tel: ${w.worker_phone}` : ''}
                          {w.site_location ? ` | Lokasi: ${w.site_location}` : ''}
                          {w.equipment_operated ? ` | Jentera: ${w.equipment_operated}` : ''}
                        </p>
                      </div>

                      <div className="flex items-center gap-2 shrink-0 w-full sm:w-auto justify-end">
                        {sticker?.pin ? (
                          <button
                            onClick={() => {
                              setSelectedWorkerSticker({
                                id: sticker.id,
                                pin: sticker.pin,
                                status: sticker.status || 'activated',
                                activated_at: sticker.activated_at,
                                scan_url: sticker.scan_url || `/s/${sticker.pin}`,
                                profile: {
                                  id: w.id,
                                  full_name: w.full_name || w.profile_label,
                                  site_location: w.site_location
                                },
                                organization: {
                                  id: workersOrg.id,
                                  name: workersOrg.name
                                }
                              });
                            }}
                            className="bg-amber-500 hover:bg-amber-400 text-slate-950 font-black text-xs py-2 px-3.5 rounded-xl shadow transition flex items-center gap-1.5 cursor-pointer hover:scale-105"
                          >
                            <QrCode size={14} />
                            <span>{t.showQrBtn}</span>
                          </button>
                        ) : (
                          <span className="text-[11px] text-white/40 italic">
                            {lang === 'bm' ? 'Tiada pelekat' : 'No sticker'}
                          </span>
                        )}

                        <button
                          type="button"
                          onClick={() => setEditingWorker({ org: workersOrg, worker: w })}
                          className="liquid-glass hover:bg-white/10 text-amber-300 font-bold text-xs py-2 px-3 rounded-xl border border-amber-500/25 transition flex items-center gap-1 cursor-pointer"
                          title={lang === 'bm' ? 'Edit Butiran Pekerja' : 'Edit Worker Details'}
                        >
                          <Pencil size={12} />
                          <span>{lang === 'bm' ? 'Edit' : 'Edit'}</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => {
                            setDeleteWorkerReason('');
                            setDeletingWorker({ org: workersOrg, worker: w });
                          }}
                          className="liquid-glass hover:bg-red-500/15 text-red-400 font-bold text-xs py-2 px-3 rounded-xl border border-red-500/25 transition flex items-center gap-1 cursor-pointer"
                          title={lang === 'bm' ? 'Buang Pekerja' : 'Remove Worker'}
                        >
                          <Trash2 size={12} />
                          <span>{lang === 'bm' ? 'Buang' : 'Delete'}</span>
                        </button>

                        <a
                          href={`/p/${w.id}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="liquid-glass hover:bg-white/10 text-white font-bold text-xs py-2 px-3 rounded-xl border border-white/20 transition flex items-center gap-1"
                        >
                          <span>{lang === 'bm' ? 'Kecemasan' : 'Emergency'}</span>
                          <ExternalLink size={12} />
                        </a>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {/* PRINTABLE QR SHEET MODAL */}
      {showPrintSheetModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6 bg-black/90 backdrop-blur-md">
          <div className="max-w-4xl w-full bg-slate-900 rounded-3xl border border-white/20 shadow-2xl flex flex-col max-h-[95vh] overflow-hidden">
            {/* Modal header */}
            <div className="p-4 sm:p-6 border-b border-white/10 flex items-center justify-between gap-4">
              <div className="space-y-1">
                <h3 className="text-base sm:text-lg font-bold text-white flex items-center gap-2">
                  <Printer size={18} className="text-amber-400" />
                  <span>{lang === 'bm' ? 'Helaian Cetakan Pelekat QR (A4)' : 'Print QR Sheet (A4)'}</span>
                </h3>
                <p className="text-xs text-white/60">
                  {organizations.find(o => o.id === selectedRosterOrgId)?.name ? `${organizations.find(o => o.id === selectedRosterOrgId)!.name} • ` : ''}{rosterWorkers.filter(w => w.sticker?.pin).length} {lang === 'bm' ? 'pelekat aktif' : 'active stickers'}
                </p>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handlePrintQrSheet}
                  className="bg-amber-500 hover:bg-amber-400 text-slate-950 font-black text-xs px-4 py-2.5 rounded-xl shadow-lg flex items-center gap-1.5 transition cursor-pointer"
                >
                  <Printer size={15} />
                  <span>{lang === 'bm' ? 'Cetak Helaian' : 'Print Sheet'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setShowPrintSheetModal(false)}
                  className="text-white/50 hover:text-white p-2 rounded-xl transition"
                >
                  <X size={20} />
                </button>
              </div>
            </div>

            {/* Preview Sheet Area */}
            <div className="flex-1 overflow-y-auto p-4 sm:p-6 bg-slate-950/60">
              <div className="max-w-[210mm] mx-auto bg-white text-slate-950 p-6 sm:p-8 rounded-xl shadow-2xl space-y-4">
                <div className="text-center border-b-2 border-slate-900 pb-3">
                  <h2 className="text-lg font-black tracking-tight uppercase text-slate-900">
                    {organizations.find(o => o.id === selectedRosterOrgId)?.name || ''}
                  </h2>
                  <p className="text-[11px] font-mono text-slate-600">
                    SISTEM KESELAMATAN KECEMASAN JAGA • HELAIAN PELEKAT QR PEKERJA (A4)
                  </p>
                </div>

                {isGeneratingSheetQrs ? (
                  <div className="py-16 text-center space-y-3">
                    <RefreshCw size={28} className="animate-spin text-amber-500 mx-auto" />
                    <p className="text-xs text-slate-600 font-mono">
                      {lang === 'bm' ? 'Menjana kod QR untuk semua pelekat...' : 'Generating QR codes for all stickers...'}
                    </p>
                  </div>
                ) : (
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                    {rosterWorkers.filter(w => w.sticker?.pin).map(w => {
                      const pin = w.sticker.pin;
                      const qrUrl = printQrCodeUrls[pin];
                      const selectedOrg = organizations.find(o => o.id === selectedRosterOrgId);
                      const orgName = selectedOrg?.name ? selectedOrg.name.trim() : '';
                      const workerName = (w.full_name || '').trim();
                      return (
                        <div
                          key={w.id}
                          className="border-2 border-dashed border-slate-500 rounded-xl overflow-hidden text-center flex flex-col justify-between min-h-[220px] bg-white shadow-sm"
                        >
                          <div className="bg-[#dc2626] text-white py-1.5 px-2 flex items-center justify-center gap-1.5">
                            <svg width="11" height="11" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                              <path d="M19 3H5a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V5a2 2 0 0 0-2-2Zm-3 10.5h-2.5V16h-3v-2.5H8v-3h2.5V8h3v2.5H16v3Z" />
                            </svg>
                            <span className="text-[9px] font-black tracking-wider uppercase leading-none">
                              EMERGENCY · KECEMASAN
                            </span>
                          </div>

                          <div className="flex-1 flex flex-col items-center justify-center px-3 py-2 bg-white">
                            <div className="p-1 bg-white">
                              {qrUrl ? (
                                <img src={qrUrl} alt={`QR for ${pin}`} className="w-24 h-24 block mx-auto object-contain" />
                              ) : (
                                <div className="w-24 h-24 flex items-center justify-center text-slate-300">
                                  <RefreshCw size={16} className="animate-spin" />
                                </div>
                              )}
                            </div>
                            <span className="text-[8px] font-black text-slate-900 uppercase tracking-wider block leading-tight mt-1">
                              SCAN FOR EMERGENCY INFO
                            </span>
                            <span className="font-mono text-[11px] font-black text-[#dc2626] tracking-widest block leading-none mt-0.5">
                              {pin}
                            </span>
                          </div>

                          <div className="bg-[#0f172a] text-white px-2.5 py-2 space-y-0.5">
                            <h4 className="text-[10.5px] font-black text-white uppercase leading-tight line-clamp-2 break-words" title={workerName}>
                              {workerName}
                            </h4>
                            <div className="flex items-center justify-center gap-1.5 text-[8.5px] font-extrabold uppercase tracking-wider">
                              {orgName && (
                                <span className="text-amber-400 truncate max-w-[130px]" title={orgName}>
                                  {orgName}
                                </span>
                              )}
                              {orgName && <span className="text-white/40">·</span>}
                              <span className="text-white/90">JAGA</span>
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* COMPANY OPERATIONS WORKSPACE MODAL */}
      {workspaceOrg && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/85 backdrop-blur-md">
          <div className="max-w-2xl w-full liquid-glass-strong rounded-3xl p-6 sm:p-8 border border-white/20 shadow-2xl space-y-6 text-left max-h-[90vh] overflow-y-auto">
            {/* Modal Header */}
            <div className="flex items-start justify-between border-b border-white/10 pb-4">
              <div className="space-y-1">
                <div className="flex items-center gap-2 flex-wrap">
                  <Building2 size={22} className="text-amber-400" />
                  <h3 className="text-xl font-black text-white">{workspaceOrg.name}</h3>
                  {getCategoryBadge(workspaceOrg.category)}
                </div>
                <p className="text-xs text-white/50 font-mono">
                  SSM: {(workspaceOrg as any).ssm_number || (workspaceOrg as any).registration_number || 'N/A'} · ID: {workspaceOrg.id.slice(0, 8)}...
                </p>
              </div>
              <button
                type="button"
                onClick={() => setWorkspaceOrg(null)}
                className="text-white/50 hover:text-white p-1 rounded-xl transition"
              >
                <X size={20} />
              </button>
            </div>

            {isLoadingWorkspace ? (
              <div className="py-12 flex flex-col items-center justify-center gap-3">
                <RefreshCw size={24} className="animate-spin text-amber-400" />
                <span className="text-xs text-white/60 font-mono">
                  {lang === 'bm' ? 'Memuatkan data ruang kerja syarikat...' : 'Loading authoritative company workspace...'}
                </span>
              </div>
            ) : (
              <div className="space-y-6">
                {/* 1. Contact & Commercial Rates */}
                <div className="rounded-2xl bg-white/5 border border-white/10 p-4 space-y-3">
                  <span className="text-[10px] font-mono uppercase text-slate-400 tracking-wider block">
                    {lang === 'bm' ? 'Maklumat Hubungan & Terma Kadar' : 'Contact Details & Commercial Rates'}
                  </span>
                  <div className="grid gap-3 sm:grid-cols-2 text-xs">
                    <div>
                      <span className="text-white/40 block">{lang === 'bm' ? 'No. Pendaftaran (SSM)' : 'SSM / Registration'}:</span>
                      <span className="font-semibold text-white font-mono">{workspaceOrg.ssm_number || (workspaceOrg as any).registration_number || '—'}</span>
                    </div>
                    <div>
                      <span className="text-white/40 block">{lang === 'bm' ? 'Pegawai Dihubungi' : 'Contact Person'}:</span>
                      <span className="font-semibold text-white">{workspaceOrg.contact_person || '—'}</span>
                    </div>
                    <div>
                      <span className="text-white/40 block">{lang === 'bm' ? 'Emel Rasmi' : 'Email'}:</span>
                      <span className="font-semibold text-white">{workspaceOrg.contact_email || '—'}</span>
                    </div>
                    <div>
                      <span className="text-white/40 block">{lang === 'bm' ? 'No. Telefon' : 'Phone'}:</span>
                      <span className="font-semibold text-white">{workspaceOrg.contact_phone || '—'}</span>
                    </div>
                    <div className="sm:col-span-2">
                      <span className="text-white/40 block">{lang === 'bm' ? 'Kadar Dipersetujui' : 'Agreed Rates'}:</span>
                      <span className="font-semibold text-amber-400 font-mono">
                        RM {Number(workspaceOrg.billing_rate_per_worker || 3.99).toFixed(2)}/pekerja/bln · RM {Number(workspaceOrg.sticker_unit_price || 5.0).toFixed(2)}/pelekat
                      </span>
                    </div>
                  </div>
                </div>

                {/* 2. Worker Submissions & Approval Status */}
                <div className="grid gap-3 sm:grid-cols-2">
                  <div className="rounded-2xl bg-white/5 border border-white/10 p-4 space-y-1">
                    <span className="text-[10px] font-mono uppercase text-emerald-400 block font-bold">
                      {lang === 'bm' ? 'Pekerja Aktif Berdaftar' : 'Approved Active Workers'}
                    </span>
                    <div className="flex items-baseline gap-2">
                      <span className="text-3xl font-black text-white">{workspaceOverview?.worker_count ?? workspaceOrg.worker_count ?? 0}</span>
                      <span className="text-xs text-emerald-400 font-semibold">{lang === 'bm' ? 'profil diluluskan' : 'profiles approved'}</span>
                    </div>
                  </div>
                  <div className="rounded-2xl bg-white/5 border border-white/10 p-4 space-y-1">
                    <span className="text-[10px] font-mono uppercase text-amber-400 block font-bold">
                      {lang === 'bm' ? 'Menunggu Semakan Pentadbir' : 'Pending Review Queue'}
                    </span>
                    <div className="flex items-baseline gap-2">
                      <span className="text-3xl font-black text-amber-400">{workspaceOverview?.pending_reviews ?? (workspaceOrg as any).pending_review_count ?? 0}</span>
                      <span className="text-xs text-white/50">{lang === 'bm' ? 'menunggu kelulusan' : 'awaiting approval'}</span>
                    </div>
                  </div>
                </div>

                {/* 3. Sticker Inventory Breakdown (Printed, Activated, Unused, Previously Billed, Billable Uninvoiced) */}
                <div className="rounded-2xl bg-slate-950/80 border border-white/10 p-4 space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-white flex items-center gap-1.5">
                      <Tag size={14} className="text-amber-400" />
                      <span>{lang === 'bm' ? 'Pecahan Inventori Pelekat QR Fizikal' : 'QR Sticker Inventory Breakdown'}</span>
                    </span>
                    <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-white/10 text-white/70">
                      Authoritative Records
                    </span>
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 text-xs">
                    <div className="rounded-xl bg-white/5 p-3">
                      <span className="text-[10px] text-white/50 uppercase block">{lang === 'bm' ? 'Jumlah Diperuntukkan' : 'Total Assigned'}</span>
                      <span className="text-xl font-bold font-mono text-white">{workspaceOverview?.stickers?.total ?? 0}</span>
                    </div>
                    <div className="rounded-xl bg-white/5 p-3">
                      <span className="text-[10px] text-emerald-400 uppercase block font-semibold">{lang === 'bm' ? 'Diaktifkan' : 'Activated'}</span>
                      <span className="text-xl font-bold font-mono text-emerald-400">{workspaceOverview?.stickers?.activated ?? 0}</span>
                    </div>
                    <div className="rounded-xl bg-white/5 p-3">
                      <span className="text-[10px] text-white/50 uppercase block">{lang === 'bm' ? 'Belum Tuntut / Stok' : 'Unclaimed / Stock'}</span>
                      <span className="text-xl font-bold font-mono text-white/80">{workspaceOverview?.stickers?.unclaimed ?? 0}</span>
                    </div>
                    <div className="rounded-xl bg-white/5 p-3">
                      <span className="text-[10px] text-blue-400 uppercase block">{lang === 'bm' ? 'Dicetak' : 'Printed'}</span>
                      <span className="text-xl font-bold font-mono text-blue-400">{workspaceOverview?.stickers?.printed ?? 0}</span>
                      <span className="text-[10px] text-white/40 block">Unprinted: {workspaceOverview?.stickers?.unprinted ?? 0}</span>
                    </div>
                    <div className="rounded-xl bg-white/5 p-3">
                      <span className="text-[10px] text-slate-400 uppercase block">{lang === 'bm' ? 'Telah Dibilkan' : 'Previously Billed'}</span>
                      <span className="text-xl font-bold font-mono text-slate-300">{workspaceOverview?.stickers?.previously_billed ?? 0}</span>
                    </div>
                    <div className="rounded-xl bg-emerald-500/10 border border-emerald-500/30 p-3">
                      <span className="text-[10px] text-emerald-300 uppercase block font-bold">{lang === 'bm' ? 'Boleh Dibil (Belum Invois)' : 'Billable Uninvoiced'}</span>
                      <span className="text-xl font-black font-mono text-emerald-300">{workspaceOverview?.stickers?.billable_uninvoiced ?? 0}</span>
                    </div>
                  </div>
                </div>

                {/* 4. Action Buttons */}
                <div className="border-t border-white/10 pt-4 flex flex-wrap items-center gap-3">
                  <button
                    type="button"
                    onClick={() => {
                      setDocumentOrganizationId(workspaceOrg.id);
                      setDocumentInitialFamilyId('commercial-quotation');
                      setWorkspaceOrg(null);
                      setActiveMainTab('documents');
                    }}
                    className="flex-1 min-w-[140px] bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs py-3 px-4 rounded-xl shadow-lg transition flex items-center justify-center gap-2"
                  >
                    <DollarSign size={15} />
                    <span>{lang === 'bm' ? 'Cipta Sebut Harga' : 'Draft Quotation'}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setDocumentOrganizationId(workspaceOrg.id);
                      setDocumentInitialFamilyId('workforce-invoice');
                      setWorkspaceOrg(null);
                      setActiveMainTab('documents');
                    }}
                    className="flex-1 min-w-[140px] bg-red-600 hover:bg-red-500 text-white font-bold text-xs py-3 px-4 rounded-xl shadow-lg transition flex items-center justify-center gap-2"
                  >
                    <FileText size={15} />
                    <span>{lang === 'bm' ? 'Cipta Invois Bulanan' : 'Draft Monthly Invoice'}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setDocumentOrganizationId(workspaceOrg.id);
                      setWorkspaceOrg(null);
                      setActiveMainTab('documents');
                    }}
                    className="liquid-glass hover:bg-white/10 text-white font-semibold text-xs py-3 px-4 rounded-xl border border-white/20 transition flex items-center gap-1.5"
                  >
                    <ExternalLink size={14} />
                    <span>{lang === 'bm' ? 'Pusat Dokumen Penuh' : 'Full Document Centre'}</span>
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* STICKER QR DISPLAY MODAL */}
      <StickerQrModal
        isOpen={!!selectedWorkerSticker}
        onClose={() => setSelectedWorkerSticker(null)}
        sticker={selectedWorkerSticker}
        lang={lang}
        onStatusChange={handleUpdateStickerStatus}
        isUpdatingStatus={isUpdatingStickerStatus}
      />

      {/* QUICK ADD / IMPORT WORKERS MODAL */}
      {addWorkersOrg && (
        <AdminAddWorkersModal
          org={addWorkersOrg}
          lang={lang}
          onClose={() => {
            const targetId = addWorkersOrg.id;
            setAddWorkersOrg(null);
            if (activeMainTab === 'workers' && selectedRosterOrgId === targetId) {
              loadRosterWorkers(targetId);
            }
          }}
          onSuccess={async () => {
            const targetId = addWorkersOrg.id;
            await onRefresh();
            if (selectedRosterOrgId === targetId) {
              await loadRosterWorkers(targetId);
            }
          }}
          showToast={showToast}
        />
      )}

      {/* EDIT WORKER MODAL */}
      {editingWorker && (
        <AdminEditWorkerModal
          org={editingWorker.org}
          worker={editingWorker.worker}
          lang={lang}
          onClose={() => setEditingWorker(null)}
          onSaved={async () => {
            const targetOrgId = editingWorker.org.id;
            await onRefresh();
            if (activeMainTab === 'workers' && selectedRosterOrgId === targetOrgId) {
              await loadRosterWorkers(targetOrgId);
            }
            if (workersOrg && workersOrg.id === targetOrgId) {
              await handleOpenWorkersModal(editingWorker.org);
            }
          }}
          showToast={showToast}
        />
      )}

      {/* CONFIRM DELETE WORKER MODAL */}
      {deletingWorker && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm">
          <div className="liquid-glass rounded-3xl border border-red-500/30 w-full max-w-md p-6 shadow-2xl space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-2xl bg-red-500/15 border border-red-500/30 flex items-center justify-center text-red-400 shrink-0">
                  <Trash2 size={20} />
                </div>
                <div>
                  <h3 className="text-lg font-black text-white">
                    {lang === 'bm' ? 'Buang Pekerja daripada Senarai' : 'Remove Worker from Roster'}
                  </h3>
                  <p className="text-xs text-white/50 font-mono">
                    {deletingWorker.org.name}
                  </p>
                </div>
              </div>
              <button
                type="button"
                disabled={isDeletingWorker}
                onClick={() => {
                  setDeletingWorker(null);
                  setDeleteWorkerReason('');
                }}
                className="text-white/50 hover:text-white p-1 rounded-lg transition cursor-pointer disabled:opacity-40"
              >
                <X size={18} />
              </button>
            </div>

            <div className="rounded-2xl bg-white/5 border border-white/10 p-4 space-y-2 text-xs text-white/80">
              <p>
                {lang === 'bm'
                  ? 'Adakah anda pasti mahu membuang pekerja ini daripada senarai aktif?'
                  : 'Are you sure you want to remove this worker from the active organization roster?'}
              </p>
              <p className="font-bold text-white text-sm">
                {deletingWorker.worker.full_name || deletingWorker.worker.profile_label || deletingWorker.worker.id}
              </p>
              {deletingWorker.worker.sticker?.pin && (
                <div className="rounded-xl bg-amber-500/10 border border-amber-500/25 p-2.5 text-amber-200 text-[11px] flex items-start gap-2">
                  <AlertCircle size={14} className="shrink-0 mt-0.5 text-amber-400" />
                  <span>
                    {lang === 'bm'
                      ? `Pelekat QR (${deletingWorker.worker.sticker.pin}) akan dinyahpautkan dengan selamat dan ditetapkan kepada "unclaimed" tanpa memadam rekod pelekat.`
                      : `Linked QR sticker (${deletingWorker.worker.sticker.pin}) will be safely unlinked and reset to "unclaimed" without deleting the sticker record.`}
                  </span>
                </div>
              )}
              <p className="text-[11px] text-white/50">
                {lang === 'bm'
                  ? 'Profil pekerja akan dinyahaktifkan (soft-delete) dan direkodkan dalam log audit.'
                  : 'The worker profile is safely soft-deleted from active views and recorded in the admin audit log.'}
              </p>
            </div>

            <div>
              <label className="block text-[11px] font-mono uppercase tracking-wider text-white/60 mb-1.5">
                {lang === 'bm' ? 'Sebab (Pilihan)' : 'Reason (Optional)'}
              </label>
              <input
                type="text"
                value={deleteWorkerReason}
                onChange={(e) => setDeleteWorkerReason(e.target.value)}
                disabled={isDeletingWorker}
                placeholder={lang === 'bm' ? 'cth: Pekerja berhenti / rekod pendua' : 'e.g. Worker resigned / duplicate entry'}
                className="w-full rounded-xl bg-slate-950/70 border border-white/15 px-3 py-2.5 text-xs text-white placeholder:text-white/30 focus:outline-none focus:border-red-400/50"
              />
            </div>

            <div className="flex items-center justify-end gap-2.5 pt-2">
              <button
                type="button"
                disabled={isDeletingWorker}
                onClick={() => {
                  setDeletingWorker(null);
                  setDeleteWorkerReason('');
                }}
                className="liquid-glass hover:bg-white/10 text-white/80 font-bold text-xs py-2.5 px-4 rounded-xl border border-white/15 transition cursor-pointer disabled:opacity-40"
              >
                {lang === 'bm' ? 'Batal' : 'Cancel'}
              </button>
              <button
                type="button"
                disabled={isDeletingWorker}
                onClick={handleConfirmDeleteWorker}
                className="bg-red-600 hover:bg-red-500 text-white font-bold text-xs py-2.5 px-4 rounded-xl shadow-lg transition flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
              >
                <Trash2 size={14} />
                <span>
                  {isDeletingWorker
                    ? (lang === 'bm' ? 'Membuang...' : 'Removing...')
                    : (lang === 'bm' ? 'Buang Pekerja' : 'Remove Worker')}
                </span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* WORKFORCE SAFETY PRO TIER & PORTAL ACCESS MODAL */}
      {portalAccessOrg && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm">
          <div className="liquid-glass rounded-3xl border border-emerald-500/30 w-full max-w-lg p-6 shadow-2xl space-y-5 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-lg font-black text-white">{portalAccessOrg.name}</h3>
                <p className="text-xs text-white/55">
                  {lang === 'bm' ? 'Pelan B2B & Akses Pemilik Syarikat' : 'B2B Plan Tier & Company Portal Access'}
                </p>
              </div>
              <button type="button" onClick={() => setPortalAccessOrg(null)} className="text-white/50 hover:text-white cursor-pointer">
                <X size={18} />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                disabled={isSavingPortalAccess}
                onClick={() => handleUpdatePlanTier(portalAccessOrg, 'workforce_qr')}
                className={`p-3 rounded-2xl border text-left text-xs cursor-pointer ${(portalAccessOrg.plan_tier || 'workforce_qr') === 'workforce_qr'
                    ? 'border-amber-400 bg-amber-500/15 text-white'
                    : 'border-white/15 bg-white/5 text-white/70'
                  }`}
              >
                <div className="font-black">Essential</div>
                <div className="text-[11px] opacity-75">Up to 10 workers · 1 site · QR Identity & Dashboard</div>
              </button>
              <button
                type="button"
                disabled={isSavingPortalAccess}
                onClick={() => handleUpdatePlanTier(portalAccessOrg, 'workforce_safety_pro')}
                className={`p-3 rounded-2xl border text-left text-xs cursor-pointer ${portalAccessOrg.plan_tier === 'workforce_safety_pro'
                    ? 'border-emerald-400 bg-emerald-500/15 text-white'
                    : 'border-white/15 bg-white/5 text-white/70'
                  }`}
              >
                <div className="font-black">Professional / Enterprise</div>
                <div className="text-[11px] opacity-75">Multi-site · Incidents, CAPA & Monthly PDF Reports</div>
              </button>
            </div>

            <form onSubmit={handleAssignPortalMember} className="space-y-3 border-t border-white/10 pt-4">
              <h4 className="text-xs font-mono uppercase text-white/60">
                {lang === 'bm' ? 'Beri Akses Portal Syarikat' : 'Grant Company Portal Access'}
              </h4>
              <div className="flex flex-wrap gap-2">
                <input
                  type="email"
                  required
                  value={portalOwnerEmail}
                  onChange={(e) => setPortalOwnerEmail(e.target.value)}
                  placeholder="owner@company.com"
                  className="flex-1 min-w-[180px] rounded-xl bg-slate-950/70 border border-white/15 px-3 py-2 text-xs text-white"
                />
                <select
                  value={portalOwnerRole}
                  onChange={(e) => setPortalOwnerRole(e.target.value)}
                  className="rounded-xl bg-slate-950 border border-white/15 px-3 py-2 text-xs text-white"
                >
                  <option value="company_owner">Company Owner</option>
                  <option value="safety_manager">Safety Manager</option>
                  <option value="site_safety_officer">Site Safety Officer</option>
                  <option value="site_supervisor">Site Supervisor</option>
                </select>
                <button
                  type="submit"
                  disabled={isSavingPortalAccess}
                  className="bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-black text-xs px-4 py-2 rounded-xl cursor-pointer disabled:opacity-50"
                >
                  Add
                </button>
              </div>
            </form>

            {portalMembers.length > 0 && (
              <div className="space-y-2">
                {portalMembers.map((m) => (
                  <div key={m.id} className="rounded-xl bg-white/5 border border-white/10 px-3 py-2 flex items-center justify-between text-xs">
                    <div>
                      <span className="font-bold text-white">{m.users?.full_name || m.users?.email}</span>
                      <span className="text-white/50 font-mono ml-2">{m.users?.email}</span>
                    </div>
                    <span className="text-[10px] font-mono uppercase px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-300">
                      {m.role}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
