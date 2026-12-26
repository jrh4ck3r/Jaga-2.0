import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  FileText,
  Building2,
  FolderOpen,
  PlusCircle,
  Settings,
  BookOpen,
  Search,
  Filter,
  Download,
  Printer,
  Eye,
  CheckCircle2,
  Clock,
  AlertCircle,
  ChevronRight,
  ShieldCheck,
  RefreshCw,
  Sparkles,
  ArrowRight,
  Building,
  UserCheck,
  Calendar,
  DollarSign,
  Copy,
  Sliders,
  ExternalLink,
  Trash2,
  CreditCard,
  Lock,
  Check,
  X,
  Upload
} from 'lucide-react';
import {
  CorporateDocument,
  CorporateSettings,
  DocumentKind,
  DocumentSection,
  DocumentSnapshot,
  FinancialRow,
  QuotationSignatureMode,
  computeQuotationValidityDate,
  missingCorporateFields,
  normalizeCorporateSettings,
  validCorporateSettings
} from '../../shared/corporateDocuments';
import { verifiedJagaCorporateSettings } from '../../shared/jagaCorporateDefaults';
import {
  bindCorporateValues,
  buildLegalDocument,
  getLegalTemplate,
  legalTemplates,
  legalVariables,
  LegalValues,
  missingLegalFields
} from '../../shared/legalTemplates';
import { buildWorkforceFinancialDocument, WorkforceBillingSnapshot } from '../../shared/workforceDocuments';
import { buildServiceOverviewDocument } from '../../shared/serviceOverviewDocument';
import { buildB2BQuotationLineItems, B2BBillingCycle, B2BPlanId } from '../../shared/b2bPricing';
import {
  calculateLineItem,
  computeFinancialSummary,
  formatMYR,
  centsToRm,
  rmToCents
} from '../../shared/financialCalculations';
import { db } from '../lib/db';
import { officialLogoDataUrl } from '../lib/corporateLetterhead';
import { CorporateDocumentPreview } from './CorporateDocumentPreview';
import { downloadCorporatePdfs } from '../lib/corporatePdfExport';
import { Organization } from '../types';
import { DocumentRecordDetails } from './DocumentRecordDetails';
import { documentStateLabel, paymentStateLabel } from '../../shared/documentLabels';
import { documentUiText } from '../lib/documentUiText';

export type DocumentTab = 'dashboard' | 'create' | 'saved' | 'companies' | 'templates' | 'settings';

export interface DocumentMeta {
  id: string;
  reference: string;
  kind: DocumentKind;
  title?: string;
  recipient?: string;
  language?: 'en' | 'bm';
  total?: number;
  created_at?: string;
  status?: string;
  version?: string;
  organizationId?: string;
  paymentStatus?: string;
  acceptanceStatus?: string;
  signatureMode?: string;
  revision?: number;
  balance?: number;
  validityDays?: number;
  validUntil?: string;
}

export interface DocumentFamily {
  id: string;
  title: string;
  category: 'commercial' | 'legal' | 'privacy' | 'operations';
  kind: DocumentKind;
  language: 'en' | 'bm' | 'both';
  version: string;
  description: string;
  legalTemplateId?: string;
}

export const documentFamilies: DocumentFamily[] = [
  {
    id: 'commercial-quotation',
    title: 'Commercial Quotation',
    category: 'commercial',
    kind: 'quotation',
    language: 'en',
    version: '2.0.0',
    description: 'B2B commercial quotation for Essential, Professional, and Enterprise 12-Month or 6-Month plans (direct bank transfer).'
  },
  {
    id: 'workforce-invoice',
    title: 'Monthly Workforce Invoice',
    category: 'commercial',
    kind: 'invoice',
    language: 'en',
    version: '1.0.0',
    description: 'Monthly workforce subscription billing invoice linked to an administrator-confirmed active worker cutoff snapshot.'
  },
  {
    id: 'b2b-service-overview',
    title: 'B2B Service Overview',
    category: 'commercial',
    kind: 'letter',
    language: 'both',
    version: '1.0.0',
    description: 'Executive service overview detailing Jaga platform architecture, QR emergency response flow, PDPA compliance, and deployment steps.'
  },
  {
    id: 'jaga-b2b-service',
    title: 'Master Service Agreement',
    category: 'legal',
    kind: 'agreement',
    language: 'en',
    version: '1.1.0',
    description: 'Core B2B service master contract. Features dynamic per-worker recurring pricing, 12-month term, 7-day termination, and month-to-month continuation.',
    legalTemplateId: 'jaga-b2b-service'
  },
  {
    id: 'jaga-mutual-nda',
    title: 'Mutual Non-Disclosure Agreement',
    category: 'legal',
    kind: 'nda',
    language: 'en',
    version: '1.0.0',
    description: 'Reciprocal confidentiality agreement covering commercial pricing, worksite security materials, worker records, and technical trade secrets.',
    legalTemplateId: 'jaga-mutual-nda'
  },
  {
    id: 'jaga-data-processing',
    title: 'Data Processing Agreement',
    category: 'legal',
    kind: 'dpa',
    language: 'en',
    version: '1.0.0',
    description: 'PDPA 2010 controller-processor roles, sensitive medical data security safeguards, subprocessor disclosures, and incident cooperation duties.',
    legalTemplateId: 'jaga-data-processing'
  },
  {
    id: 'jaga-worker-privacy-en',
    title: 'Worker Privacy Notice (English)',
    category: 'privacy',
    kind: 'letter',
    language: 'en',
    version: '1.0.0',
    description: 'Full English statutory privacy notice explaining voluntary emergency information, public QR scanner visibility, recipient categories, and worker rights.',
    legalTemplateId: 'jaga-worker-privacy-en'
  },
  {
    id: 'jaga-worker-privacy-bm',
    title: 'Notis Privasi Pekerja (Bahasa Melayu)',
    category: 'privacy',
    kind: 'letter',
    language: 'bm',
    version: '1.0.0',
    description: 'Notis privasi pekerja statutory Bahasa Melayu menerangkan pemprosesan QR kecemasan, hak subjek data, dan saluran aduan Pesuruhjaya APDP.',
    legalTemplateId: 'jaga-worker-privacy-bm'
  },
  {
    id: 'jaga-worker-info',
    title: 'Worker Information Collection Form',
    category: 'privacy',
    kind: 'worker_form',
    language: 'en',
    version: '1.0.0',
    description: 'Structured field collection sheet for worker identification, employer/worksite references, voluntary emergency medical data, and next-of-kin contacts.',
    legalTemplateId: 'jaga-worker-consent'
  },
  {
    id: 'jaga-worker-consent',
    title: 'Worker Personal Data & Medical Consent Form',
    category: 'privacy',
    kind: 'worker_form',
    language: 'en',
    version: '1.0.0',
    description: 'Bilingual explicit sensitive-data processing choices, per-category public QR disclosure authorizations, and individual signature records.',
    legalTemplateId: 'jaga-worker-consent'
  },
  {
    id: 'jaga-qr-disclosure',
    title: 'Emergency QR Disclosure Acknowledgement',
    category: 'privacy',
    kind: 'consent',
    language: 'en',
    version: '1.0.0',
    description: 'Official acknowledgement explaining public QR accessibility, medical visibility limits, emergency 999 boundary, and withdrawal rights.',
    legalTemplateId: 'jaga-qr-disclosure'
  },
  {
    id: 'jaga-company-authorization',
    title: 'Company Authorization Letter',
    category: 'operations',
    kind: 'letter',
    language: 'en',
    version: '1.0.0',
    description: 'Official organization delegation letter appointing authorized site collectors and platform administrators with explicit permitted scopes.',
    legalTemplateId: 'jaga-company-authorization'
  },
  {
    id: 'jaga-handover-acceptance',
    title: 'Handover & Acceptance Certificate',
    category: 'operations',
    kind: 'handover',
    language: 'en',
    version: '1.0.0',
    description: 'Physical QR sticker delivery, profile provisioning audit, inspected conditions, outstanding exceptions, and formal receiving officer sign-off.',
    legalTemplateId: 'jaga-handover-acceptance'
  }
];

export interface DynamicLineItem {
  id: string;
  description: string;
  quantity: number;
  unitPrice: string; // RM as string
}

const inputClasses = 'w-full rounded-xl border border-white/15 bg-[#0B1120]/85 px-3.5 py-2.5 text-sm text-white placeholder-slate-500 focus:border-red-500 focus:outline-none focus:ring-1 focus:ring-red-500';
const labelClasses = 'block text-xs font-semibold uppercase tracking-wider text-slate-300 mb-1.5';

export function AdminDocumentCentre({
  language,
  organizations = [],
  initialOrganizationId = '',
  initialTab = 'dashboard',
  initialFamilyId = 'commercial-quotation'
}: {
  language: 'en' | 'bm';
  organizations?: Organization[];
  initialOrganizationId?: string;
  initialTab?: DocumentTab;
  initialFamilyId?: string;
}) {
  const ui = (text: string) => documentUiText(text, language);
  const [activeTab, setActiveTab] = useState<DocumentTab>(initialOrganizationId ? 'create' : initialTab);
  const [settings, setSettings] = useState<CorporateSettings>({ ...verifiedJagaCorporateSettings });
  const [settingsLoaded, setSettingsLoaded] = useState(false);
  const [documents, setDocuments] = useState<DocumentMeta[]>([]);
  const [selectedFamilyId, setSelectedFamilyId] = useState<string>(initialFamilyId || documentFamilies[0].id);
  const [selectedOrgId, setSelectedOrgId] = useState<string>(initialOrganizationId);
  const [customerOwnerId, setCustomerOwnerId] = useState('');

  // Responsive mobile mode: 'editor' | 'preview'
  const [mobileMode, setMobileMode] = useState<'editor' | 'preview'>('editor');
  const [editorStep, setEditorStep] = useState<1 | 2 | 3 | 4 | 5>(1);
  const [showAllSteps, setShowAllSteps] = useState(false);

  // Authoritative organization billing overview
  const [orgOverview, setOrgOverview] = useState<any | null>(null);
  const [loadingOverview, setLoadingOverview] = useState(false);

  // Form State
  const [docReference, setDocReference] = useState('');
  const [docDate, setDocDate] = useState(new Date().toISOString().slice(0, 10));
  const [docLanguage, setDocLanguage] = useState<'en' | 'bm'>('en');
  const [recipientText, setRecipientText] = useState('');
  const [customerOrgSsm, setCustomerOrgSsm] = useState('');
  const [orgVerified, setOrgVerified] = useState(false);

  // Commercial / Terms fields
  const [workerRate, setWorkerRate] = useState('3.99');
  const [stickerUnitPrice, setStickerUnitPrice] = useState('5.00');
  const [initialWorkers, setInitialWorkers] = useState('10');
  const [initialStickers, setInitialStickers] = useState('10');
  const [commencementDate, setCommencementDate] = useState('');
  const [paymentTerms, setPaymentTerms] = useState('Direct bank transfer (7-day invoice term; 14-day renewal grace period)');
  const [taxTreatment, setTaxTreatment] = useState('Exclusive of any applicable sales and service tax (SST)');
  const [worksiteName, setWorksiteName] = useState('');
  const [billingCutoff, setBillingCutoff] = useState('Last business day of each calendar month at 17:00 MYT');
  const [supportTerms, setSupportTerms] = useState('Standard business hours (Monday to Friday, 9:00 AM - 6:00 PM MYT)');
  const [supportContact, setSupportContact] = useState('jagamybiz@gmail.com');

  // Invoice Specific Snapshot fields
  const [billingPeriodStart, setBillingPeriodStart] = useState(() => {
    const d = new Date();
    return new Date(d.getFullYear(), d.getMonth(), 1).toISOString().slice(0, 10);
  });
  const [billingPeriodEnd, setBillingPeriodEnd] = useState(() => {
    const d = new Date();
    return new Date(d.getFullYear(), d.getMonth() + 1, 0).toISOString().slice(0, 10);
  });
  const [billingSnapshotConfirmed, setBillingSnapshotConfirmed] = useState(false);
  const [billingCutoffAt, setBillingCutoffAt] = useState('');
  const [billingConfirmedAt, setBillingConfirmedAt] = useState('');

  // Dynamic Editable Line Items
  const [lineItems, setLineItems] = useState<DynamicLineItem[]>([]);
  const [financialAdjustmentReason, setFinancialAdjustmentReason] = useState('');

  // Custom Clauses & Sections
  const [clauses, setClauses] = useState<DocumentSection[]>([]);
  const [customizedClauses, setCustomizedClauses] = useState(false);

  // Signatures
  const [jagaSignatory, setJagaSignatory] = useState('');
  const [clientSignatory, setClientSignatory] = useState('');
  const [clientDesignation, setClientDesignation] = useState('');
  const [signatureRecipientName, setSignatureRecipientName] = useState('');
  const appliedInitialOrganization = useRef('');

  // Quotation Signature & Acceptance Settings
  const [quotationSignatureMode, setQuotationSignatureMode] = useState<QuotationSignatureMode>('no_signature');
  const [quotationAcceptanceInstruction, setQuotationAcceptanceInstruction] = useState('');
  const [issuerSignatureApproved, setIssuerSignatureApproved] = useState(false);
  const [quotationValidityDays, setQuotationValidityDays] = useState(30);

  // Quotation Acceptance Action Modal State
  const [acceptanceDoc, setAcceptanceDoc] = useState<DocumentMeta | null>(null);
  const [acceptanceAction, setAcceptanceAction] = useState<'sent' | 'accept' | 'reject' | 'expire'>('accept');
  const [acceptanceMethod, setAcceptanceMethod] = useState<'purchase_order' | 'signed_document' | 'email_confirmation' | 'written_contract'>('purchase_order');
  const [acceptanceEvidenceRef, setAcceptanceEvidenceRef] = useState('');
  const [acceptanceEvidenceNotes, setAcceptanceEvidenceNotes] = useState('');
  const [isSubmittingAcceptance, setIsSubmittingAcceptance] = useState(false);

  // Quotation Acceptance History Modal State
  const [historyDoc, setHistoryDoc] = useState<DocumentMeta | null>(null);
  const [historyData, setHistoryData] = useState<any | null>(null);
  const [loadingHistory, setLoadingHistory] = useState(false);

  // Handwritten Signature Asset Upload State in Settings Tab
  const [isUploadingSignature, setIsUploadingSignature] = useState(false);
  const [signatureConfigured, setSignatureConfigured] = useState(false);
  const [canManageSignature, setCanManageSignature] = useState(false);
  const signatureFileInputRef = useRef<HTMLInputElement | null>(null);

  // Legal template raw variables
  const [legalValues, setLegalValues] = useState<LegalValues>({});

  // Preview & Operation State
  const [previewSnapshot, setPreviewSnapshot] = useState<DocumentSnapshot | null>(null);
  const [savedSnapshotId, setSavedSnapshotId] = useState('');
  const [editorRevision, setEditorRevision] = useState(0);
  const [detailId, setDetailId] = useState('');
  const restoringEditor = useRef(false);
  const loadedDocument = useRef<CorporateDocument | null>(null);
  const [documentStats, setDocumentStats] = useState<any>(null);
  const [documentsLoaded, setDocumentsLoaded] = useState(false);
  const [documentPage, setDocumentPage] = useState(1);
  const [documentTotal, setDocumentTotal] = useState(0);
  const [legacyCount, setLegacyCount] = useState(0);
  const requestKeys = useRef(new Map<string, string>());
  const mutationHeaders = async (payload: unknown) => {
    const fingerprint = (paymentDoc?.id || acceptanceDoc?.id || savedSnapshotId || docReference) + JSON.stringify(payload);
    if (!requestKeys.current.has(fingerprint)) requestKeys.current.set(fingerprint, crypto.randomUUID());
    return { ...await db.getAuthHeaders(), 'Content-Type': 'application/json', 'Idempotency-Key': requestKeys.current.get(fingerprint)! };
  };
  const [isBusy, setIsBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [noticeMsg, setNoticeMsg] = useState('');

  // Payment Recording Modal State
  const [paymentDoc, setPaymentDoc] = useState<DocumentMeta | null>(null);
  const [paymentMethod, setPaymentMethod] = useState<'bank_transfer' | 'cheque' | 'cash' | 'credit_card'>('bank_transfer');
  const [paymentReference, setPaymentReference] = useState('');
  const [paymentPaidAt, setPaymentPaidAt] = useState(new Date().toISOString().slice(0, 10));
  const [paymentNotes, setPaymentNotes] = useState('');
  const [paymentAmount, setPaymentAmount] = useState('');
  const [paymentReconciled, setPaymentReconciled] = useState(false);
  const [isRecordingPayment, setIsRecordingPayment] = useState(false);

  // Saved tab search & filters
  const [searchQuery, setSearchQuery] = useState('');
  const [filterOrg, setFilterOrg] = useState(initialOrganizationId);
  const [filterKind, setFilterKind] = useState('');
  const [filterStatus, setFilterStatus] = useState('');

  // Active Family
  const activeFamily = useMemo(() => {
    return documentFamilies.find(f => f.id === selectedFamilyId) || documentFamilies[0];
  }, [selectedFamilyId]);

  // Load Settings and History on mount
  const listRequest = useRef(0);
  const overviewRequest = useRef(0);
  const loadData = async () => {
    const requestNumber = ++listRequest.current;
    setIsBusy(true);
    setErrorMsg('');
    try {
      const headers = await db.getAuthHeaders();

      // 1. Load Settings
      const settingsRes = await fetch('/api/admin/document-settings', { headers });
      const settingsData = await settingsRes.json();
      if (settingsRes.ok && settingsData.success) {
        const norm = normalizeCorporateSettings(settingsData.settings);
        if (!norm.logoDataUrl) {
          try { norm.logoDataUrl = await officialLogoDataUrl(); } catch { /* ignore logo fallback */ }
        }
        setSettings(norm); setSignatureConfigured(settingsData.signatureConfigured === true); setCanManageSignature(settingsData.permissions?.canManageSignature === true);
        setJagaSignatory(norm.signatory || '');
        setSettingsLoaded(true);
      } else {
        throw new Error(settingsData.error || 'Corporate settings could not be loaded; saving is unavailable.');
      }

      // 2. Load Documents History
      const query = new URLSearchParams({ page: String(documentPage), search: searchQuery });
      if (filterOrg) query.set('organizationId', filterOrg);
      if (filterKind) query.set('kind', filterKind);
      if (filterStatus) query.set('status', filterStatus);
      const docsRes = await fetch('/api/admin/documents?' + query, { headers });
      const docsData = await docsRes.json();
      if (requestNumber !== listRequest.current) return;
      if (docsRes.ok && docsData.success) {
        setDocuments(docsData.documents || []);
        setDocumentStats(docsData.stats); setDocumentTotal(docsData.total); setLegacyCount(docsData.legacySnapshots || 0); setDocumentsLoaded(true);
      } else {
        setDocumentsLoaded(false); setDocumentStats(null);
        throw new Error(docsData.error || 'Saved documents could not be loaded. Retry; zero is not confirmed.');
      }
    } catch (e: any) {
      if (requestNumber === listRequest.current) setErrorMsg(e.message || 'Error connecting to Document Centre API');
    } finally {
      if (requestNumber === listRequest.current) setIsBusy(false);
    }
  };

  useEffect(() => {
    void loadData();
  }, [documentPage, filterOrg, filterKind, filterStatus, searchQuery]);

  // Fetch Authoritative Billing Overview when an organization is selected
  const fetchOrganizationOverview = async (orgId: string) => {
    const requestNumber = ++overviewRequest.current;
    if (!orgId) {
      setOrgOverview(null);
      return;
    }
    setLoadingOverview(true);
    try {
      const headers = await db.getAuthHeaders();
      const res = await fetch(`/api/admin/organizations/${orgId}/billing-overview`, { headers });
      const data = await res.json();
      if (requestNumber !== overviewRequest.current) return;
      if (res.ok && data.success) {
        const overview = data.overview || { worker_count: data.workers?.activeCount || 0, stickers: { ...data.stickers, billable_uninvoiced: data.stickers?.billableUninvoiced || 0 }, rates: { billing_rate_per_worker: data.organization?.billing_rate_per_worker, sticker_unit_price: data.organization?.sticker_unit_price } };
        setOrgOverview(overview);
        // Automatically default rates from authoritative org settings
        if (overview.rates?.billing_rate_per_worker) {
          setWorkerRate(Number(overview.rates.billing_rate_per_worker).toFixed(2));
        }
        if (overview.rates?.sticker_unit_price) {
          setStickerUnitPrice(Number(overview.rates.sticker_unit_price).toFixed(2));
        }
      } else {
        setOrgOverview(null);
      }
    } catch (err) {
      console.warn('Could not load billing overview:', err);
      setOrgOverview(null);
    } finally {
      if (requestNumber === overviewRequest.current) setLoadingOverview(false);
    }
  };

  // Update company fields when selectedOrgId changes
  const applyOrganization = (orgId: string) => {
    setSelectedOrgId(orgId);
    setFilterOrg(orgId); setDocumentPage(1);
    const org = organizations.find(o => o.id === orgId);
    if (org) {
      const orgSsm = (org as any).ssm_number || (org as any).registration_number || '';
      setCustomerOrgSsm(orgSsm);
      const formattedRecipient = [
        org.name,
        orgSsm && `SSM / Registration: ${orgSsm}`,
        org.contact_person && `Attn: ${org.contact_person}`,
        org.contact_email && `Email: ${org.contact_email}`,
        org.contact_phone && `Tel: ${org.contact_phone}`
      ].filter(Boolean).join('\n');
      setRecipientText(formattedRecipient);
      setClientSignatory(org.contact_person || 'Authorized Representative');
      if (org.billing_rate_per_worker) setWorkerRate(Number(org.billing_rate_per_worker).toFixed(2));
      if (org.sticker_unit_price) setStickerUnitPrice(Number(org.sticker_unit_price).toFixed(2));
      setOrgVerified(true);
      void fetchOrganizationOverview(orgId);
    } else {
      setCustomerOrgSsm('');
      setOrgVerified(false);
      setOrgOverview(null);
    }
  };

  useEffect(() => {
    if (initialOrganizationId && appliedInitialOrganization.current !== initialOrganizationId && organizations.some(o => o.id === initialOrganizationId)) {
      appliedInitialOrganization.current = initialOrganizationId;
      applyOrganization(initialOrganizationId);
    }
  }, [initialOrganizationId, organizations]);

  // Synchronize Line Items whenever Family or Initial rates/counts change
  const resetLineItemsForFamily = (family: DocumentFamily, customStickerCount?: number, customWorkerCount?: number) => {
    const sCount = customStickerCount !== undefined ? customStickerCount : (parseInt(initialStickers, 10) || 0);
    const wCount = customWorkerCount !== undefined ? customWorkerCount : (parseInt(initialWorkers, 10) || 0);
    const sRate = stickerUnitPrice || '5.00';
    const wRate = workerRate || '3.99';

    if (family.kind === 'quotation') {
      setLineItems([
        {
          id: 'item-stickers',
          description: `Initial physical QR stickers: one-off at RM ${parseFloat(sRate || '0').toFixed(2)} per unit`,
          quantity: Math.max(0, sCount),
          unitPrice: sRate
        },
        {
          id: 'item-workers',
          description: `Initial one-month workforce subscription estimate: RM ${parseFloat(wRate || '0').toFixed(2)} per active enrolled worker`,
          quantity: Math.max(0, wCount),
          unitPrice: wRate
        }
      ]);
    } else if (family.kind === 'invoice') {
      setLineItems([
        {
          id: 'item-invoice-workers',
          description: `Active enrolled workforce subscription: RM ${parseFloat(wRate || '0').toFixed(2)} per worker per month (${billingPeriodStart} to ${billingPeriodEnd})`,
          quantity: Math.max(0, wCount),
          unitPrice: wRate
        }
      ]);
    } else {
      setLineItems([]);
    }
  };

  // Reset Template Clauses and Line Items
  const resetTemplateClauses = (family: DocumentFamily) => {
    if (family.legalTemplateId) {
      try {
        const tmpl = getLegalTemplate(family.legalTemplateId);
        setClauses(tmpl.clauses.map(c => ({ heading: c.heading, paragraphs: [...c.paragraphs] })));
        setDocLanguage(tmpl.language);
      } catch {
        setClauses([]);
      }
    } else if (family.id === 'b2b-service-overview') {
      const dummy = buildServiceOverviewDocument({
        reference: 'DRAFT',
        date: docDate,
        recipient: recipientText,
        organizationName: organizations.find(o => o.id === selectedOrgId)?.name || 'Client Organization',
        language: docLanguage
      }, settings);
      setClauses(dummy.sections.map(s => ({ heading: s.heading, paragraphs: [...s.paragraphs] })));
    } else if (family.id === 'commercial-quotation') {
      const dummy = buildWorkforceFinancialDocument({
        kind: 'quotation',
        reference: 'DRAFT',
        date: docDate,
        organizationReference: selectedOrgId || 'CLIENT',
        recipient: recipientText || 'Client Organization',
        commencementDate,
        paymentTerms,
        taxTreatment,
        recurringRate: workerRate,
        stickerUnitPrice,
        initialWorkers: Number(initialWorkers) || 0,
        initialStickers: Number(initialStickers) || 0
      }, settings);
      setClauses(dummy.sections.map(s => ({ heading: s.heading, paragraphs: [...s.paragraphs] })));
    }
    setCustomizedClauses(false);
    resetLineItemsForFamily(family);
  };

  useEffect(() => {
    if (restoringEditor.current) { restoringEditor.current = false; return; }
    loadedDocument.current = null; setEditorRevision(0); setIssuerSignatureApproved(false); setQuotationSignatureMode('no_signature');
    // Generate fresh reference
    const prefix = activeFamily.kind === 'quotation' ? 'QUOT' : activeFamily.kind === 'invoice' ? 'INV' : activeFamily.kind === 'agreement' ? 'AGR' : 'DOC';
    setDocReference(`JAGA-${prefix}-${new Date().getFullYear()}-${crypto.randomUUID().slice(0, 8).toUpperCase()}`);
    resetTemplateClauses(activeFamily);
    setPreviewSnapshot(null);
    setSavedSnapshotId('');
  }, [selectedFamilyId]);

  // Compute Financial Summary strictly using integer cents math
  const financialSummary = useMemo(() => {
    const rows = lineItems.map(item => {
      const calc = calculateLineItem(item.quantity, item.unitPrice || 0);
      return {
        id: item.id,
        description: item.description,
        quantity: item.quantity,
        unitPrice: item.unitPrice,
        amountCents: calc.cents,
        amountRm: calc.amount,
        formatted: calc.formatted
      };
    });
    const summary = computeFinancialSummary(rows.map(r => ({ quantity: r.quantity, amount: r.amountRm })));
    return { rows, summary };
  }, [lineItems]);


  // Apply Authoritative Quantities from Organization Overview
  const handleApplyAuthoritativeQuantities = () => {
    if (!orgOverview) return;
    const billableStickers = orgOverview.stickers?.billable_uninvoiced ?? orgOverview.worker_count ?? 0;
    const activeWorkers = orgOverview.worker_count ?? 0;
    setInitialStickers(String(billableStickers));
    setInitialWorkers(String(activeWorkers));
    resetLineItemsForFamily(activeFamily, billableStickers, activeWorkers);
    setNoticeMsg(language === 'bm'
      ? `Kuantiti rasmi digunakan: ${activeWorkers} pekerja aktif, ${billableStickers} pelekat belum diinvois.`
      : `Confirmed quantities applied: ${activeWorkers} active workers, ${billableStickers} billable uninvoiced stickers.`);
  };

  // Add / Remove Line Items
  const handleAddLineItem = () => {
    const newItem: DynamicLineItem = {
      id: `item-${Date.now()}`,
      description: 'Custom Service / Additional QR Units',
      quantity: 1,
      unitPrice: '5.00'
    };
    setLineItems([...lineItems, newItem]);
  };

  const handleUpdateLineItem = (id: string, field: keyof DynamicLineItem, value: any) => {
    if (field === 'quantity') { if (id === 'item-stickers') setInitialStickers(String(value)); if (id === 'item-workers' || id === 'item-invoice-workers') setInitialWorkers(String(value)); }
    setLineItems(lineItems.map(item => {
      if (item.id === id) {
        return { ...item, [field]: value };
      }
      return item;
    }));
  };

  const handleRemoveLineItem = (id: string) => {
    setLineItems(lineItems.filter(item => item.id !== id));
  };

  // Construct Document
  const constructBaseDocument = (): CorporateDocument => {
    const org = organizations.find(o => o.id === selectedOrgId);
    const orgName = org?.name || recipientText.split('\n')[0] || 'Client Organization';

    // 1. Commercial Quotation
    if (activeFamily.id === 'commercial-quotation') {
      const stickersCount = parseInt(initialStickers, 10) || 0;
      const workersCount = parseInt(initialWorkers, 10) || 0;
      const baseDoc = buildWorkforceFinancialDocument({
        kind: 'quotation',
        reference: docReference,
        date: docDate,
        organizationReference: selectedOrgId || 'CLIENT-ORG',
        recipient: recipientText || orgName,
        commencementDate,
        paymentTerms,
        taxTreatment,
        recurringRate: workerRate,
        stickerUnitPrice,
        initialWorkers: workersCount,
        initialStickers: stickersCount,
        signatureSettings: {
          mode: quotationSignatureMode,
          issuerSignatureApproved: (quotationSignatureMode === 'issuer_only' || quotationSignatureMode === 'both') ? issuerSignatureApproved : false,
          acceptanceInstruction: quotationAcceptanceInstruction.trim() || undefined
        }
      }, settings);

      baseDoc.validityDays = quotationValidityDays;
      baseDoc.signatureSettings = {
        mode: quotationSignatureMode,
        issuerSignatureApproved: (quotationSignatureMode === 'issuer_only' || quotationSignatureMode === 'both') ? issuerSignatureApproved : false,
        acceptanceInstruction: quotationAcceptanceInstruction.trim() || undefined
      };

      // If user edited custom line items, override financialRows and total
      if (lineItems.length > 0) {
        baseDoc.financialRows = financialSummary.rows.map(r => ({
          description: r.description,
          quantity: r.quantity,
          amount: r.amountRm
        }));
        baseDoc.total = financialSummary.summary.total;
      }

      if (customizedClauses) {
        baseDoc.sections = clauses;
      }
      return baseDoc;
    }

    // 2. Workforce Invoice
    if (activeFamily.id === 'workforce-invoice') {
      const workersCount = parseInt(initialWorkers, 10) || 0;
      const baseDoc = buildWorkforceFinancialDocument({
        kind: 'invoice',
        reference: docReference,
        date: docDate,
        organizationReference: selectedOrgId || 'CLIENT-ORG',
        recipient: recipientText || orgName,
        commencementDate,
        paymentTerms,
        taxTreatment,
        billingSnapshot: {
          reference: `SNAP-${docReference}`,
          organizationReference: selectedOrgId || 'CLIENT-ORG',
          periodStart: billingPeriodStart,
          periodEnd: billingPeriodEnd,
          cutoffRule: billingCutoff,
          cutoffAt: billingCutoffAt,
          confirmedAt: billingConfirmedAt,
          billableWorkers: workersCount,
          unitRate: workerRate
        }
      }, settings);

      if (lineItems.length > 0) {
        baseDoc.financialRows = financialSummary.rows.map(r => ({
          description: r.description,
          quantity: r.quantity,
          amount: r.amountRm
        }));
        baseDoc.total = financialSummary.summary.total;
      }

      if (customizedClauses) {
        baseDoc.sections = clauses;
      }
      return baseDoc;
    }

    // 3. Service Overview
    if (activeFamily.id === 'b2b-service-overview') {
      return buildServiceOverviewDocument({
        reference: docReference,
        date: docDate,
        recipient: recipientText || orgName,
        organizationName: orgName,
        organizationSsm: customerOrgSsm.trim() || undefined,
        language: docLanguage,
        recurringWorkerRate: workerRate,
        stickerUnitPrice,
        supportContact,
        worksiteName,
        customSections: customizedClauses ? clauses : undefined
      }, settings);
    }

    // 4. Standard Legal Masters
    if (activeFamily.legalTemplateId) {
      const tmpl = getLegalTemplate(activeFamily.legalTemplateId);
      const values: LegalValues = {
        agreement_reference: docReference,
        agreement_date: docDate,
        organization_name: orgName,
        organization_ssm: customerOrgSsm.trim(),
        organization_address: recipientText,
        organization_representative: clientSignatory,
        organization_representative_title: 'Authorized Representative',
        organization_business_email: org?.contact_email || '',
        organization_business_phone: org?.contact_phone || '',
        organization_privacy_contact: `${clientSignatory} (${org?.contact_email || 'Contact pending confirmation'})`,
        organization_verified: orgVerified ? 'yes' : '',
        worksite_name: worksiteName || 'Designated worksite facilities',
        administrator_names: clientSignatory,
        administrator_scope: 'Workforce emergency profile collection and sticker management',
        recurring_worker_rate: workerRate,
        initial_sticker_unit_price: stickerUnitPrice,
        billing_cutoff: billingCutoff,
        billing_frequency: 'monthly',
        payment_terms: paymentTerms,
        agreed_price: `RM ${workerRate} per active enrolled worker/month + RM ${stickerUnitPrice} per sticker unit`,
        contract_duration: '12 months with automatic month-to-month continuation',
        agreement_start_date: commencementDate,
        agreement_end_date: '',
        service_scope: 'Workforce emergency QR platform, medical profile hosting, and safety sticker management',
        support_terms: supportTerms,
        support_contact: supportContact,
        privacy_notice_version: '1.0.0',
        processing_schedule: 'Collection, validation, emergency profile hosting, and emergency QR scanning',
        hosting_and_subprocessors: 'Supabase PostgreSQL (Singapore/Southeast Asia), Vercel infrastructure',
        cross_border_details: 'Secure cloud hosting infrastructure with strict data isolation and TLS 1.3 encryption',
        retention_schedule: 'Duration of client agreement plus 7 years statutory accounting record retention',
        qr_sticker_quantity: String(initialStickers),
        worker_profiles_provisioned: String(initialWorkers),
        activation_status: 'Pre-issuance checking',
        delivery_date: '',
        outstanding_issues: '',
        responsible_officer: clientSignatory,
        ...legalValues
      };

      const doc = buildLegalDocument(
        tmpl.id,
        values,
        settings,
        false,
        selectedOrgId || undefined
      );

      if (customizedClauses) {
        doc.sections = clauses;
        if (doc.legal) {
          (doc.legal as any).customized = true;
        }
      }

      return doc;
    }

    // 5. Generic fallback
    return {
      kind: 'letter',
      language: docLanguage,
      reference: docReference,
      date: docDate,
      recipient: recipientText || orgName,
      version: '1.0.0',
      title: activeFamily.title,
      sections: clauses,
      signatures: [settings.signatory, clientSignatory || 'Authorized Representative']
    };
  };

  // Preview Action
  const handlePreview = () => {
    setErrorMsg('');
    try {
      const doc = constructDocument();
      setPreviewSnapshot({
        schemaVersion: 1,
        status: 'draft',
        settings,
        document: doc
      });
      setNoticeMsg(language === 'bm' ? 'Dokumen dikompilasikan dan bersedia untuk pratonton.' : 'Document compiled and ready for preview.');
      // On mobile, automatically show the preview tab
      setMobileMode('preview');
    } catch (e: any) {
      setErrorMsg(e.message || 'Error compiling preview');
    }
  };

  const constructDocument = (): CorporateDocument => {
    const flatFinancial = ['invoice', 'quotation'].includes(activeFamily.kind) &&
      ((!selectedOrgId && !!customerOwnerId) || (!!savedSnapshotId && !!loadedDocument.current && !loadedDocument.current.workforce));
    const d: CorporateDocument = flatFinancial ? {
      ...(loadedDocument.current || {}), kind: activeFamily.kind, reference: docReference, date: docDate, version: loadedDocument.current?.version || '1',
      language: docLanguage, recipient: recipientText, title: activeFamily.kind === 'invoice' ? (docLanguage === 'bm' ? 'Invois' : 'Invoice') : (docLanguage === 'bm' ? 'Sebut harga' : 'Quotation'),
      signatures: [], sections: customizedClauses ? clauses : loadedDocument.current?.sections || [],
      financialRows: financialSummary.rows.map((r, index) => ({ description: r.description, quantity: r.quantity, unitPrice: Number(lineItems[index].unitPrice), amount: r.amountRm })), total: financialSummary.summary.total
    } as CorporateDocument : constructBaseDocument();
    d.organizationId = selectedOrgId || undefined; d.customerId = selectedOrgId ? undefined : customerOwnerId || undefined;
    d.signatureSettings = {
      mode: quotationSignatureMode, clientSignatoryName: signatureRecipientName || (['worker_form', 'consent'].includes(d.kind) ? '' : clientSignatory), clientSignatoryDesignation: clientDesignation || undefined,
      acceptanceInstruction: activeFamily.kind === 'quotation' ? quotationAcceptanceInstruction : undefined
    };
    d.language = docLanguage; d.financialAdjustmentReason = financialAdjustmentReason || undefined;
    if (!selectedOrgId && customerOwnerId && ['invoice', 'quotation'].includes(d.kind)) { delete d.workforce; d.title = d.kind === 'invoice' ? (docLanguage === 'bm' ? 'Invois' : 'Invoice') : (docLanguage === 'bm' ? 'Sebut harga' : 'Quotation'); if (!customizedClauses) d.sections = []; }
    return d;
  };

  // Save Draft Action
  const handleSaveDraft = async () => {
    if (activeFamily.kind === 'invoice' && !billingSnapshotConfirmed) {
      setErrorMsg(language === 'bm'
        ? 'Sahkan salinan pengebilan sebelum menyimpan invois.'
        : 'Please confirm the billing snapshot before saving the invoice.');
      return;
    }

    setIsBusy(true);
    setErrorMsg('');
    setNoticeMsg('');
    try {
      const doc = constructDocument();
      const payload = { ...doc, billingSnapshotConfirmed: billingSnapshotConfirmed, expectedRevision: editorRevision };
      const res = await fetch(savedSnapshotId ? `/api/admin/documents/${savedSnapshotId}/revise` : '/api/admin/documents', {
        method: 'POST', headers: await mutationHeaders(payload), body: JSON.stringify(payload)
      });

      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || 'Failed to save document snapshot');
      }

      setSavedSnapshotId(data.id); setEditorRevision(data.revision); loadedDocument.current = data.snapshot.document;
      setPreviewSnapshot(data.snapshot);
      setNoticeMsg(language === 'bm'
        ? `Dokumen disimpan sebagai salinan draf kekal (${data.id.slice(0, 8)}).`
        : `Document saved as immutable draft snapshot (${data.id.slice(0, 8)}).`);

      // Refresh list
      void loadData();
    } catch (e: any) {
      setErrorMsg(e.message || 'Error saving document snapshot');
    } finally {
      setIsBusy(false);
    }
  };

  // Finalize Document Action
  const handleFinalize = async () => {
    setIsBusy(true); setErrorMsg(''); setNoticeMsg('');
    try {
      const draft = { ...constructDocument(), billingSnapshotConfirmed, expectedRevision: editorRevision };
      const r = await fetch(savedSnapshotId ? `/api/admin/documents/${savedSnapshotId}/revise` : '/api/admin/documents', {
        method: 'POST', headers: await mutationHeaders(draft), body: JSON.stringify(draft)
      });
      const saved = await r.json(); if (!r.ok || !saved.success) throw new Error(saved.error || 'Draft save failed');
      setSavedSnapshotId(saved.id); setEditorRevision(saved.revision);
      const body = { expectedRevision: saved.revision, issuerSignatureApproved };
      const issued = await fetch(`/api/admin/documents/${saved.id}/finalize`, { method: 'POST', headers: await mutationHeaders(body), body: JSON.stringify(body) });
      const result = await issued.json(); if (!issued.ok || !result.success) throw new Error(result.error || 'Finalization failed');
      setEditorRevision(result.revision); setPreviewSnapshot(result.snapshot); setIssuerSignatureApproved(false);
      setNoticeMsg(language === 'bm' ? 'Dokumen dimuktamadkan; bukan bukti tandatangan penerima.' : 'Document finalized; recipient execution is not implied.');
      await loadData();
    } catch (e: any) { setErrorMsg(e.message); } finally { setIsBusy(false); }
  };

  // Direct PDF Download
  const handleDownloadPdf = async () => {
    setIsBusy(true);
    setErrorMsg('');
    try {
      const snapshot = previewSnapshot || {
        schemaVersion: 1 as const,
        status: 'draft' as const,
        settings,
        document: constructDocument()
      };
      const safeFilename = `${docReference || 'JAGA-DOCUMENT'}.pdf`;
      await downloadCorporatePdfs([snapshot], safeFilename);
      setNoticeMsg(`PDF downloaded successfully: ${safeFilename}`);
    } catch (e: any) {
      setErrorMsg(e.message || 'Error generating PDF');
    } finally {
      setIsBusy(false);
    }
  };

  // Record Manual Payment Evidence
  const handleRecordPaymentSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!paymentDoc) return;
    setIsRecordingPayment(true);
    setErrorMsg('');
    try {
      const payload = {
        paymentMethod, paymentReference: paymentReference.trim(), paymentDate: paymentPaidAt,
        paymentAmount: Number(paymentAmount), notes: paymentNotes.trim(), expectedRevision: paymentDoc.revision, reconciled: paymentReconciled
      };
      const res = await fetch(`/api/admin/documents/${paymentDoc.id}/record-payment`, {
        method: 'POST', headers: await mutationHeaders(payload), body: JSON.stringify(payload)
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || 'Failed to record payment');
      }

      setNoticeMsg(language === 'bm'
        ? `Bukti pembayaran berjaya direkodkan untuk ${paymentDoc.reference}.`
        : `Payment evidence recorded successfully for ${paymentDoc.reference}.`);
      setPaymentDoc(null);
      void loadData();
    } catch (err: any) {
      setErrorMsg(err.message || 'Error recording payment');
    } finally {
      setIsRecordingPayment(false);
    }
  };

  // Record Quotation Acceptance / Transition Action
  const handleRecordAcceptanceSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!acceptanceDoc) return;
    setIsSubmittingAcceptance(true);
    setErrorMsg('');
    try {
      const payload = {
        action: acceptanceAction, method: acceptanceMethod, evidenceReference: acceptanceEvidenceRef.trim(),
        evidenceNotes: acceptanceEvidenceNotes.trim(), expectedRevision: acceptanceDoc.revision
      };
      const res = await fetch(`/api/admin/quotations/${acceptanceDoc.id}/transition`, {
        method: 'POST', headers: await mutationHeaders(payload), body: JSON.stringify(payload)
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || 'Failed to update quotation acceptance status');
      }

      setNoticeMsg(language === 'bm'
        ? `Status sebut harga ${acceptanceDoc.reference} berjaya dikemas kini kepada ${data.record.status.toUpperCase()}.`
        : `Quotation ${acceptanceDoc.reference} status updated to ${data.record.status.toUpperCase()}.`);
      setAcceptanceDoc(null);
      void loadData();
    } catch (err: any) {
      setErrorMsg(err.message || 'Error updating quotation acceptance');
    } finally {
      setIsSubmittingAcceptance(false);
    }
  };

  // View Quotation Acceptance History
  const handleViewAcceptanceHistory = async (doc: DocumentMeta) => {
    setHistoryDoc(doc);
    setLoadingHistory(true);
    setHistoryData(null);
    try {
      const authHeaders = await db.getAuthHeaders();
      const res = await fetch(`/api/admin/quotations/${encodeURIComponent(doc.id)}/acceptance`, {
        headers: authHeaders
      });
      const data = await res.json();
      if (res.ok && data.success) {
        setHistoryData(data);
      } else {
        throw new Error(data.error || 'Failed to load acceptance history');
      }
    } catch (err: any) {
      setErrorMsg(err.message || 'Error loading acceptance history');
    } finally {
      setLoadingHistory(false);
    }
  };

  // Upload Authorized Handwritten Signature Asset
  const handleUploadSignatureAsset = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (!['image/png', 'image/jpeg', 'image/jpg'].includes(file.type)) {
      setErrorMsg('Signature asset must be a raster image (PNG or JPEG). SVG and vector files are rejected for security.');
      return;
    }
    if (file.size > 200 * 1024) {
      setErrorMsg(`Signature image file is too large (${(file.size / 1024).toFixed(1)} KB). Maximum allowed size is 200 KB.`);
      return;
    }

    setIsUploadingSignature(true);
    setErrorMsg('');
    try {
      const reader = new FileReader();
      reader.onload = async () => {
        try {
          const dataUrl = reader.result as string;
          const authHeaders = await db.getAuthHeaders();
          const res = await fetch('/api/admin/signature-asset', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              ...authHeaders
            },
            body: JSON.stringify({ signatureAssetDataUrl: dataUrl })
          });
          const data = await res.json();
          if (!res.ok || !data.success) {
            throw new Error(data.error || 'Failed to upload signature asset');
          }

          setSettings(prev => ({
            ...prev,
            signatureAssetDataUrl: dataUrl,
            signatureAssetUpdatedAt: new Date().toISOString(),
            signatureAssetUpdatedBy: 'Authorized Administrator'
          }));
          setNoticeMsg(language === 'bm'
            ? 'Imej tandatangan tulisan tangan yang disahkan berjaya dimuat naik dan disimpan dengan selamat.'
            : 'Authorized handwritten signature image uploaded and securely stored.');
        } catch (err: any) {
          setErrorMsg(err.message || 'Error saving signature asset');
        } finally {
          setIsUploadingSignature(false);
        }
      };
      reader.readAsDataURL(file);
    } catch (err: any) {
      setErrorMsg(err.message || 'Error reading signature file');
      setIsUploadingSignature(false);
    }
  };

  // Clone saved document into editor as revision
  const handleReviseSaved = async (docId: string) => {
    setIsBusy(true);
    setErrorMsg('');
    try {
      const headers = await db.getAuthHeaders();
      const res = await fetch(`/api/admin/documents/${encodeURIComponent(docId)}`, { headers });
      const data = await res.json();
      if (!res.ok || !data.success) throw new Error(data.error || 'Failed to load document');

      const snap: DocumentSnapshot = data.snapshot;
      const d = snap.document; loadedDocument.current = d;

      const fam = documentFamilies.find(f => d.legal?.templateId ? f.legalTemplateId === d.legal.templateId : f.title === d.title) || documentFamilies.find(f => f.kind === d.kind) || documentFamilies[0];
      restoringEditor.current = fam.id !== selectedFamilyId;
      setSelectedFamilyId(fam.id);
      setDocReference(d.reference);
      setSavedSnapshotId(data.legacy ? '' : docId); setEditorRevision(data.document?.revision || 0);
      setDocDate(new Date().toISOString().slice(0, 10));
      setRecipientText(d.recipient);
      setClauses(d.sections.map(s => ({ heading: s.heading, paragraphs: [...s.paragraphs] })));
      setCustomizedClauses(true);

      if (d.financialRows && d.financialRows.length > 0) {
        setLineItems(d.financialRows.map((r, idx) => ({
          id: `item-rev-${idx}`,
          description: r.description,
          quantity: r.quantity,
          unitPrice: r.quantity > 0 ? (r.amount / r.quantity).toFixed(2) : r.amount.toFixed(2)
        })));
      }

      if (d.signatureSettings) {
        setQuotationSignatureMode(d.signatureSettings.mode || 'no_signature');
        setQuotationAcceptanceInstruction(d.signatureSettings.acceptanceInstruction || '');
        setIssuerSignatureApproved(false); setSignatureRecipientName(d.signatureSettings.clientSignatoryName || ''); setClientDesignation(d.signatureSettings.clientSignatoryDesignation || '');
      }
      if (d.validityDays) {
        setQuotationValidityDays(d.validityDays);
      }

      if (data.document?.organization_id || d.organizationId) {
        applyOrganization(data.document?.organization_id || d.organizationId);
      } else if (d.legal?.organizationId) {
        applyOrganization(d.legal.organizationId);
      } else if (d.workforce?.organizationReference) {
        applyOrganization(d.workforce.organizationReference);
      }

      setFinancialAdjustmentReason(d.financialAdjustmentReason || '');
      if (d.legal?.values.organization_representative) setClientSignatory(d.legal.values.organization_representative); setSignatureRecipientName(d.signatureSettings?.clientSignatoryName || ''); setClientDesignation(d.signatureSettings?.clientSignatoryDesignation || '');
      setCustomerOwnerId(data.document?.customer_id || d.customerId || '');
      setRecipientText(d.recipient); setDocDate(d.date); setDocLanguage(d.language);
      setLegalValues(d.legal?.values || {});
      const w = d.workforce;
      if (w) { setInitialWorkers(String(w.initialWorkers ?? w.billingSnapshot?.billableWorkers ?? 0)); setInitialStickers(String(w.initialStickers ?? 0)); setWorkerRate(w.recurringRate || w.billingSnapshot?.unitRate || '3.99'); setStickerUnitPrice(w.stickerUnitPrice || '5.00'); setPaymentTerms(w.paymentTerms); setTaxTreatment(w.taxTreatment); setCommencementDate(w.commencementDate); if (w.billingSnapshot) { setBillingPeriodStart(w.billingSnapshot.periodStart); setBillingPeriodEnd(w.billingSnapshot.periodEnd); setBillingCutoff(w.billingSnapshot.cutoffRule); setBillingCutoffAt(w.billingSnapshot.cutoffAt); setBillingConfirmedAt(w.billingSnapshot.confirmedAt); } }
      setPreviewSnapshot(null);
      setActiveTab('create');
      setMobileMode('editor');
      setNoticeMsg(`Loaded ${d.reference}. Saving creates an immutable new version; earlier versions remain unchanged.`);
    } catch (e: any) {
      setErrorMsg(e.message || 'Error loading document');
    } finally {
      setIsBusy(false);
    }
  };

  // Filtered saved documents
  const filteredDocuments = useMemo(() => {
    return documents.filter(doc => {
      const q = searchQuery.toLowerCase().trim();
      const matchesQuery = !q ||
        doc.reference.toLowerCase().includes(q) ||
        (doc.title && doc.title.toLowerCase().includes(q)) ||
        (doc.recipient && doc.recipient.toLowerCase().includes(q)) ||
        doc.kind.toLowerCase().includes(q);

      const matchesOrg = !filterOrg || doc.organizationId === filterOrg;
      const matchesKind = !filterKind || doc.kind === filterKind;
      const matchesStatus = !filterStatus || doc.status === filterStatus;

      return matchesQuery && matchesOrg && matchesKind && matchesStatus;
    });
  }, [documents, searchQuery, filterOrg, filterKind, filterStatus]);

  // Counts are computed transactionally over persisted document heads, never from this page.
  const stats = documentStats || { total: '—', drafts: '—', issued: '—', paid: '—', companies: '—' };


  const beginDraft = (familyId = selectedFamilyId) => {
    restoringEditor.current = false; loadedDocument.current = null; setSavedSnapshotId(''); setEditorRevision(0); setPreviewSnapshot(null);
    setDocReference(`JAGA-${familyId === 'commercial-quotation' ? 'QUOT' : 'DOC'}-${new Date().getFullYear()}-${crypto.randomUUID().slice(0, 8).toUpperCase()}`);
    setSelectedFamilyId(familyId); setActiveTab('create'); setMobileMode('editor'); setIssuerSignatureApproved(false);
  };

  return (
    <div className="space-y-6">
      {detailId && <DocumentRecordDetails id={detailId} language={language} onClose={() => setDetailId('')} onChanged={loadData} />}
      {isBusy && !documentsLoaded && <p role="status" className="text-xs text-slate-400">{language === 'bm' ? 'Memuatkan rekod tersimpan…' : 'Loading saved records…'}</p>}
      {legacyCount > 0 && <p role="status" className="text-amber-300 text-xs">{legacyCount} legacy snapshots require explicit identity reconciliation. <a href="#" onClick={async e => { e.preventDefault(); try { const r = await fetch('/api/admin/documents/reconciliation', { headers: await db.getAuthHeaders() }); const d = await r.json(); if (!r.ok) throw new Error(d.error); setNoticeMsg(d.snapshots.map((s: any) => `${s.id}: ${s.reference}`).join(' | ')); } catch (e: any) { setErrorMsg(e.message); } }}>Read-only inventory</a></p>}
      {/* Top Header */}
      <div className="flex flex-col gap-4 rounded-3xl border border-white/10 bg-gradient-to-br from-slate-900 via-slate-950 to-slate-900 p-6 sm:flex-row sm:items-center sm:justify-between shadow-2xl">
        <div className="flex items-center gap-4">
          <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-gradient-to-tr from-red-600 to-amber-500 shadow-lg shadow-red-500/20">
            <FileText className="text-white" size={24} />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <span className="text-[10px] font-mono uppercase tracking-widest text-red-400">Jaga Enterprise B2B</span>
              <span className="inline-flex items-center rounded-full bg-emerald-500/10 px-2 py-0.5 text-[10px] font-medium text-emerald-400 border border-emerald-500/20">
                Official Letterhead Active
              </span>
            </div>
            <h1 className="text-2xl font-bold tracking-tight text-white sm:text-3xl">Admin Document Centre</h1>
          </div>
        </div>

        {/* Global Action Buttons */}
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => {
              beginDraft();
            }}
            className="flex items-center gap-2 rounded-2xl bg-gradient-to-r from-red-600 to-red-700 px-4 py-2.5 text-xs font-bold text-white shadow-lg shadow-red-600/30 hover:from-red-500 hover:to-red-600 transition"
          >
            <PlusCircle size={16} />
            <span>{ui('Create Document')}</span>
          </button>
          <button
            type="button"
            onClick={loadData}
            disabled={isBusy}
            className="flex items-center gap-2 rounded-2xl border border-white/10 bg-white/5 px-3.5 py-2.5 text-xs font-semibold text-white hover:bg-white/10 transition disabled:opacity-50"
            title="Refresh documents"
          >
            <RefreshCw size={14} className={isBusy ? 'animate-spin' : ''} />
          </button>
        </div>
      </div>

      {/* Navigation Tabs Bar */}
      <div className="flex flex-wrap gap-2 border-b border-white/10 pb-3">
        {[
          { id: 'dashboard' as const, label: ui('Dashboard'), icon: Sliders, badge: undefined },
          { id: 'create' as const, label: ui('Create Document'), icon: PlusCircle, badge: undefined },
          { id: 'saved' as const, label: ui('Saved Documents'), icon: FolderOpen, badge: documentTotal },
          { id: 'companies' as const, label: ui('Company Information'), icon: Building2, badge: organizations.length },
          { id: 'templates' as const, label: ui('Document Templates'), icon: BookOpen, badge: documentFamilies.length },
          { id: 'settings' as const, label: ui('Corporate Settings'), icon: Settings, badge: undefined }
        ].map(tab => {
          const Icon = tab.icon;
          const isActive = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`flex items-center gap-2 rounded-2xl px-4 py-2.5 text-xs font-bold transition ${isActive
                  ? 'bg-red-600 text-white shadow-lg shadow-red-600/20'
                  : 'liquid-glass text-white/70 hover:bg-white/[0.08] hover:text-white border border-white/10'
                }`}
            >
              <Icon size={16} />
              <span>{tab.label}</span>
              {tab.badge !== undefined && (
                <span className={`rounded-full px-2 py-0.5 text-[10px] font-mono ${isActive ? 'bg-white/20 text-white' : 'bg-black/30 text-white/50'}`}>
                  {tab.badge}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* Status Alerts */}
      {errorMsg && (
        <div role="alert" className="flex items-center gap-3 rounded-2xl border border-red-500/30 bg-red-950/60 p-4 text-sm text-red-200 shadow-lg">
          <AlertCircle className="shrink-0 text-red-400" size={20} />
          <div className="flex-1">{errorMsg}</div>
          <button type="button" onClick={() => setErrorMsg('')} className="text-xs font-bold text-red-400 hover:text-red-300">
            Dismiss
          </button>
        </div>
      )}

      {noticeMsg && (
        <div role="status" className="flex items-center gap-3 rounded-2xl border border-emerald-500/30 bg-emerald-950/60 p-4 text-sm text-emerald-200 shadow-lg">
          <CheckCircle2 className="shrink-0 text-emerald-400" size={20} />
          <div className="flex-1">{noticeMsg}</div>
          <button type="button" onClick={() => setNoticeMsg('')} className="text-xs font-bold text-emerald-400 hover:text-emerald-300">
            Dismiss
          </button>
        </div>
      )}

      {/* ========================================================================= */}
      {/* 1. DASHBOARD AREA */}
      {/* ========================================================================= */}
      {activeTab === 'dashboard' && (
        <div className="space-y-6">
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
            <div className="liquid-glass-card rounded-3xl border border-white/10 p-5 shadow-lg">
              <span className="text-[10px] font-mono uppercase tracking-widest text-slate-400">Total Saved</span>
              <div className="mt-2 text-3xl font-extrabold text-white" data-testid="document-total-count">{stats.total}</div>
              <p className="mt-1 text-xs text-slate-500">Immutable document snapshots</p>
            </div>
            <div className="liquid-glass-card rounded-3xl border border-white/10 p-5 shadow-lg">
              <span className="text-[10px] font-mono uppercase tracking-widest text-amber-400">Active Drafts</span>
              <div className="mt-2 text-3xl font-extrabold text-amber-400">{stats.drafts}</div>
              <p className="mt-1 text-xs text-slate-500">Editable proposals</p>
            </div>
            <div className="liquid-glass-card rounded-3xl border border-white/10 p-5 shadow-lg">
              <span className="text-[10px] font-mono uppercase tracking-widest text-emerald-400">Issued / Finalized</span>
              <div className="mt-2 text-3xl font-extrabold text-emerald-400">{stats.issued}</div>
              <p className="mt-1 text-xs text-slate-500">Official execution records</p>
            </div>
            <div className="liquid-glass-card rounded-3xl border border-white/10 p-5 shadow-lg">
              <span className="text-[10px] font-mono uppercase tracking-widest text-blue-400">Paid Invoices</span>
              <div className="mt-2 text-3xl font-extrabold text-blue-400">{stats.paid}</div>
              <p className="mt-1 text-xs text-slate-500">With verified payment evidence</p>
            </div>
            <div className="liquid-glass-card rounded-3xl border border-white/10 p-5 shadow-lg">
              <span className="text-[10px] font-mono uppercase tracking-widest text-purple-400">Client Companies</span>
              <div className="mt-2 text-3xl font-extrabold text-purple-400">{stats.companies}</div>
              <p className="mt-1 text-xs text-slate-500">Companies with saved documents in this scope</p>
            </div>
          </div>

          <div className="grid gap-6 lg:grid-cols-3">
            {/* Corporate Identity Card */}
            <div className="liquid-glass-card rounded-3xl border border-white/10 p-6 shadow-xl space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-bold text-white flex items-center gap-2">
                  <ShieldCheck className="text-emerald-400" size={18} />
                  Official Jaga Letterhead
                </h3>
                <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300">
                  Verified
                </span>
              </div>
              <div className="space-y-2 text-xs text-slate-300">
                <div className="flex justify-between border-b border-white/5 pb-1.5">
                  <span className="text-slate-500">Business:</span>
                  <span className="font-semibold text-white">{settings.businessName}</span>
                </div>
                <div className="flex justify-between border-b border-white/5 pb-1.5">
                  <span className="text-slate-500">SSM Registration:</span>
                  <span className="font-mono text-white">{settings.ssmNumber}</span>
                </div>
                <div className="flex justify-between border-b border-white/5 pb-1.5">
                  <span className="text-slate-500">Signatory:</span>
                  <span className="text-white">{settings.signatory}</span>
                </div>
                <div className="flex justify-between border-b border-white/5 pb-1.5">
                  <span className="text-slate-500">Designation:</span>
                  <span className="text-white">{settings.signatoryDesignation}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">Reg. Expiry:</span>
                  <span className="font-mono text-white">{settings.registrationExpiry || '2027-09-30'}</span>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setActiveTab('settings')}
                className="w-full flex items-center justify-center gap-2 rounded-2xl border border-white/10 bg-white/5 px-4 py-2 text-xs font-semibold text-white hover:bg-white/10 transition"
              >
                <Settings size={14} />
                <span>Configure Corporate Settings</span>
              </button>
            </div>

            {/* Quick Create Launchers */}
            <div className="lg:col-span-2 liquid-glass-card rounded-3xl border border-white/10 p-6 shadow-xl space-y-4">
              <h3 className="text-sm font-bold text-white flex items-center gap-2">
                <Sparkles className="text-amber-400" size={18} />
                Generate Business Documents
              </h3>
              <p className="text-xs text-slate-400">
                Instantly start creating standardized, professional commercial and legal contracts with auto-filled corporate details.
              </p>
              <div className="grid gap-3 sm:grid-cols-2">
                {[
                  { id: 'commercial-quotation', title: 'Commercial Quotation', desc: 'Essential, Professional & Enterprise 12m/6m B2B plans' },
                  { id: 'workforce-invoice', title: 'Monthly Workforce Invoice', desc: 'Active enrolled worker subscription invoice' },
                  { id: 'b2b-service-overview', title: 'B2B Service Overview', desc: 'Architecture, QR workflow, and PDPA compliance' },
                  { id: 'jaga-b2b-service', title: 'Master Service Agreement', desc: 'Full 12-month commercial terms and service scope' },
                  { id: 'jaga-mutual-nda', title: 'Mutual NDA', desc: 'Reciprocal confidentiality and trade secret protection' },
                  { id: 'jaga-worker-privacy-en', title: 'Worker Privacy Notice', desc: 'Statutory PDPA 2010 worker emergency notice' }
                ].map(item => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      beginDraft(item.id);
                    }}
                    className="flex flex-col text-left rounded-2xl border border-white/10 bg-white/[0.04] p-3.5 hover:border-red-500/50 hover:bg-white/[0.08] transition group"
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold text-white group-hover:text-red-400 transition">{item.title}</span>
                      <ArrowRight size={14} className="text-slate-600 group-hover:text-red-400 transition" />
                    </div>
                    <span className="text-[11px] text-slate-400 mt-1">{item.desc}</span>
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Recent Saved Documents Table */}
          <div className="liquid-glass-card rounded-3xl border border-white/10 p-6 shadow-xl space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-white flex items-center gap-2">
                <Clock className="text-blue-400" size={18} />
                Recent Saved Documents
              </h3>
              <button
                type="button"
                onClick={() => setActiveTab('saved')}
                className="text-xs font-bold text-red-400 hover:text-red-300 flex items-center gap-1"
              >
                <span>View all ({documentTotal})</span>
                <ChevronRight size={14} />
              </button>
            </div>

            {documents.length === 0 ? (
              <div className="text-center py-8 text-slate-500 text-xs">
                {documentsLoaded ? 'No documents saved in this scope.' : 'Saved documents unavailable. Retry using refresh.'}
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-white/10 text-[10px] uppercase font-mono tracking-wider text-slate-400">
                    <tr>
                      <th className="pb-3 font-semibold">Reference</th>
                      <th className="pb-3 font-semibold">Title</th>
                      <th className="pb-3 font-semibold">Company / Recipient</th>
                      <th className="pb-3 font-semibold">Status</th>
                      <th className="pb-3 font-semibold">Total</th>
                      <th className="pb-3 font-semibold text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/5 text-slate-300">
                    {documents.slice(0, 5).map(doc => (
                      <tr key={doc.id} className="hover:bg-white/[0.02]">
                        <td className="py-3 font-mono font-bold text-white">{doc.reference}</td>
                        <td className="py-3 text-slate-200">{doc.title || doc.kind}</td>
                        <td className="py-3 max-w-[200px] truncate text-slate-400">{doc.recipient ? doc.recipient.split('\n')[0] : '—'}</td>
                        <td className="py-3">
                          <span className={`inline-flex items-center rounded-full px-2 py-0.5 text-[10px] font-mono ${doc.status === 'issued' ? 'bg-emerald-500/20 text-emerald-400' :
                              doc.status === 'legal_approved' ? 'bg-purple-500/20 text-purple-400' :
                                doc.status === 'review_requested' ? 'bg-blue-500/20 text-blue-400' :
                                  'bg-amber-500/20 text-amber-300'
                            }`}>
                            {documentStateLabel(doc.status || 'draft', language)}
                          </span>
                        </td>
                        <td className="py-3 font-mono text-emerald-400">{doc.total ? `RM ${doc.total.toFixed(2)}` : '—'}</td>
                        <td className="py-3 text-right">
                          <button
                            type="button"
                            onClick={() => handleReviseSaved(doc.id)}
                            className="rounded-lg bg-white/5 px-2.5 py-1 text-[11px] font-medium text-white hover:bg-white/10 transition"
                          >
                            Open / Revise
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* 2. CREATE DOCUMENT AREA (Two-Panel Responsive Workspace) */}
      {/* ========================================================================= */}
      {activeTab === 'create' && (
        <div className="space-y-4">
          {/* Mobile View Toggle Bar (Only visible on screens < lg) */}
          <div className="flex lg:hidden items-center justify-between rounded-2xl border border-white/10 liquid-glass p-1.5">
            <button
              type="button"
              onClick={() => setMobileMode('editor')}
              className={`flex-1 py-2 text-xs font-bold rounded-xl transition ${mobileMode === 'editor' ? 'bg-red-600 text-white shadow' : 'text-slate-400 hover:text-white'
                }`}
            >
              ✏️ {ui('Editor')}
            </button>
            <button
              type="button"
              onClick={() => {
                handlePreview();
                setMobileMode('preview');
              }}
              className={`flex-1 py-2 text-xs font-bold rounded-xl transition ${mobileMode === 'preview' ? 'bg-red-600 text-white shadow' : 'text-slate-400 hover:text-white'
                }`}
            >
              👁️ {ui('Live Preview')}
            </button>
          </div>

          <div className="grid gap-6 lg:grid-cols-12">
            {/* Left Panel: Editor (7 cols) */}
            <div className={`space-y-6 lg:col-span-7 ${mobileMode === 'preview' ? 'hidden lg:block' : 'block'}`}>
              <div className="liquid-glass-card rounded-3xl border border-white/10 p-6 shadow-2xl space-y-6">
                {/* Guided Stepper Bar */}
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 pb-4">
                  <div className="flex flex-wrap items-center gap-1.5">
                    {[
                      { step: 1 as const, label: ui('1. Template') },
                      { step: 2 as const, label: ui('2. Client') },
                      { step: 3 as const, label: ui('3. Items & Terms') },
                      { step: 4 as const, label: ui('4. Clauses') },
                      { step: 5 as const, label: ui('5. Sign & Export') },
                    ].map(item => {
                      const active = !showAllSteps && editorStep === item.step;
                      return (
                        <button
                          key={item.step}
                          type="button"
                          onClick={() => {
                            setShowAllSteps(false);
                            setEditorStep(item.step);
                            if (item.step === 5) handlePreview();
                          }}
                          className={`rounded-xl px-3 py-1.5 text-[11px] font-bold transition ${active
                              ? 'bg-red-600 text-white shadow shadow-red-600/30'
                              : 'bg-white/[0.04] text-slate-300 hover:bg-white/[0.08] hover:text-white border border-white/10'
                            }`}
                        >
                          {item.label}
                        </button>
                      );
                    })}
                  </div>
                  <button
                    type="button"
                    onClick={() => setShowAllSteps(v => !v)}
                    className="text-[11px] font-semibold text-slate-400 hover:text-white underline shrink-0"
                  >
                    {showAllSteps ? ui('Guided Mode (1 Step)') : ui('Show All Steps')}
                  </button>
                </div>

                {/* Step 1: Document Family */}
                {(showAllSteps || editorStep === 1) && (
                  <div className="space-y-4">
                    <div className="border-b border-white/10 pb-3">
                      <span className="text-[10px] font-mono uppercase tracking-widest text-red-400">Step 1</span>
                      <h2 className="text-xl font-bold text-white mt-0.5">{ui('Select Document Family')}</h2>
                      <p className="text-xs text-slate-400 mt-1">
                        Choose from {documentFamilies.length} official JAGA commercial quotations, monthly invoices, legal agreements, and worker forms.
                      </p>
                    </div>

                    <div>
                      <label className={labelClasses} htmlFor="doc-family-select">{ui('Document Template')}</label>
                      <select
                        id="doc-family-select"
                        className={inputClasses}
                        value={selectedFamilyId}
                        onChange={e => beginDraft(e.target.value)}
                      >
                        <optgroup label="Commercial & Billing">
                          {documentFamilies.filter(f => f.category === 'commercial').map(f => (
                            <option key={f.id} value={f.id}>{f.title} · v{f.version}</option>
                          ))}
                        </optgroup>
                        <optgroup label="Legal Master Agreements">
                          {documentFamilies.filter(f => f.category === 'legal').map(f => (
                            <option key={f.id} value={f.id}>{f.title} · v{f.version}</option>
                          ))}
                        </optgroup>
                        <optgroup label="Worker Privacy & Consent">
                          {documentFamilies.filter(f => f.category === 'privacy').map(f => (
                            <option key={f.id} value={f.id}>{f.title} · v{f.version}</option>
                          ))}
                        </optgroup>
                        <optgroup label="Operations & Handover">
                          {documentFamilies.filter(f => f.category === 'operations').map(f => (
                            <option key={f.id} value={f.id}>{f.title} · v{f.version}</option>
                          ))}
                        </optgroup>
                      </select>
                    </div>

                    <div className="rounded-2xl border border-white/10 bg-white/[0.04] p-4 text-xs space-y-1.5">
                      <div className="flex items-center justify-between">
                        <span className="font-bold text-white">{activeFamily.title}</span>
                        <span className="font-mono text-[10px] px-2 py-0.5 rounded-full bg-red-500/10 text-red-300">
                          Version {activeFamily.version}
                        </span>
                      </div>
                      <p className="text-slate-400">{activeFamily.description}</p>
                    </div>
                  </div>
                )}

                {/* Step 2: Client Company & Authoritative Database Overview */}
                {(showAllSteps || editorStep === 2) && (
                  <div className={`${showAllSteps ? 'border-t border-white/10 pt-5 ' : ''}space-y-4`}>
                    <span className="text-[10px] font-mono uppercase tracking-widest text-red-400">Step 2</span>
                    <h3 className="text-base font-bold text-white">{ui('Client Company / Organization')}</h3>

                    <div className="grid gap-4 sm:grid-cols-2">
                      <div>
                        <label className={labelClasses} htmlFor="doc-org-select">{ui('Select Organization')}</label>
                        <select
                          id="doc-org-select"
                          className={inputClasses}
                          value={selectedOrgId}
                          onChange={e => { applyOrganization(e.target.value); beginDraft(); }}
                        >
                          <option value="">Custom / Prospective Customer</option>
                          {organizations.map(org => (
                            <option key={org.id} value={org.id}>{org.name}</option>
                          ))}
                        </select>
                      </div>

                      <div>
                        <label className={labelClasses} htmlFor="doc-lang-select">{ui('Document Language')}</label>
                        <select
                          id="doc-lang-select"
                          className={inputClasses}
                          value={docLanguage}
                          onChange={e => setDocLanguage(e.target.value as 'en' | 'bm')}
                        >
                          <option value="en">English (Official Commercial)</option>
                          <option value="bm">Bahasa Melayu (Rasmi)</option>
                        </select>
                      </div>
                    </div>

                    {/* Company Authoritative Overview Box */}
                    {!selectedOrgId && <label className="block text-xs text-slate-300">{language === 'bm' ? 'ID pelanggan sedia ada (dokumen individu)' : 'Existing customer ID (standalone document)'}<input aria-label="Existing customer ID" className={inputClasses} value={customerOwnerId} onChange={e => setCustomerOwnerId(e.target.value.trim())} /><span>{language === 'bm' ? 'Pilih organisasi atau pelanggan sedia ada; tiada akaun baharu dicipta.' : 'Select an organization or an existing customer; no account is created.'}</span></label>}
                    {selectedOrgId && orgOverview && (
                      <div className="rounded-2xl border border-amber-500/20 bg-amber-500/5 p-4 space-y-3">
                        <div className="flex items-center justify-between">
                          <div className="flex items-center gap-2">
                            <Building className="text-amber-400" size={16} />
                            <span className="text-xs font-bold text-amber-300">
                              {ui('Company Billing & Sticker Inventory')}
                            </span>
                          </div>
                          <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-amber-500/10 text-amber-300">
                            {ui('Authoritative Database Records')}
                          </span>
                        </div>

                        <div className="grid gap-2 sm:grid-cols-3 text-xs">
                          <div className="rounded-xl bg-black/30 p-2.5">
                            <span className="text-slate-400 text-[10px] block uppercase">{ui('Active Workers')}</span>
                            <span className="text-lg font-bold text-white">{orgOverview.worker_count ?? 0}</span>
                            <span className="text-[10px] text-slate-500 block">Review queue: {orgOverview.pending_reviews ?? 0}</span>
                          </div>
                          <div className="rounded-xl bg-black/30 p-2.5">
                            <span className="text-slate-400 text-[10px] block uppercase">{ui('Total Stickers')}</span>
                            <span className="text-lg font-bold text-white">{orgOverview.stickers?.total ?? 0}</span>
                            <span className="text-[10px] text-slate-500 block">
                              {orgOverview.stickers?.activated ?? 0} active, {orgOverview.stickers?.unclaimed ?? 0} stock
                            </span>
                          </div>
                          <div className="rounded-xl bg-black/30 p-2.5 border border-emerald-500/30">
                            <span className="text-emerald-400 text-[10px] block uppercase font-bold">{ui('Billable Uninvoiced')}</span>
                            <span className="text-lg font-bold text-emerald-400">{orgOverview.stickers?.billable_uninvoiced ?? 0}</span>
                            <span className="text-[10px] text-slate-400 block">
                              {orgOverview.stickers?.previously_billed ?? 0} already billed
                            </span>
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-white/5">
                          <div className="text-[11px] text-slate-400">
                            Agreed: RM {Number(orgOverview.rates?.billing_rate_per_worker ?? 3.99).toFixed(2)}/worker · RM {Number(orgOverview.rates?.sticker_unit_price ?? 5.0).toFixed(2)}/sticker
                          </div>
                          <button
                            type="button"
                            onClick={handleApplyAuthoritativeQuantities}
                            className="rounded-xl bg-amber-500/20 border border-amber-500/40 px-3 py-1.5 text-xs font-bold text-amber-200 hover:bg-amber-500 hover:text-slate-950 transition"
                          >
                            ⚡ {ui('Auto-fill Billable Quantities')}
                          </button>
                        </div>
                      </div>
                    )}

                    <div>
                      <label className={labelClasses} htmlFor="doc-recipient-input">{ui('Recipient Details (Name, SSM, Address, Contact)')}</label>
                      <textarea
                        id="doc-recipient-input"
                        rows={3}
                        className={inputClasses}
                        value={recipientText}
                        onChange={e => setRecipientText(e.target.value)}
                        placeholder="Enter customer company name, registration number, address, and attention..."
                      />
                    </div>

                    <div>
                      <label className={labelClasses} htmlFor="doc-ssm-input">{ui('Customer Organization SSM / Registration Number')}</label>
                      <input
                        id="doc-ssm-input"
                        type="text"
                        className={inputClasses}
                        value={customerOrgSsm}
                        onChange={e => {
                          const val = e.target.value;
                          if (val.trim() && val.trim() === settings.ssmNumber.trim()) {
                            setErrorMsg('Corporate identity violation: Customer registration cannot be set to JAGA Technologies SSM registration.');
                          } else {
                            setErrorMsg('');
                          }
                          setCustomerOrgSsm(val);
                        }}
                        placeholder="Customer SSM / registration number"
                      />
                      <p className="text-[11px] text-slate-400 mt-1">
                        Issuer SSM is strictly JAGA TECHNOLOGIES ({settings.ssmNumber}). Customer SSM applies strictly to the client/recipient.
                      </p>
                    </div>

                    <label className="flex items-center gap-3 text-xs text-slate-300 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={orgVerified}
                        onChange={e => setOrgVerified(e.target.checked)}
                        className="h-4 w-4 rounded border-slate-700 bg-slate-950 text-red-600 focus:ring-red-500"
                      />
                      <span>Verified organization identity and authorized signing authority.</span>
                    </label>
                  </div>
                )}

                {/* Step 3: Commercial Terms, Dates & Dynamic Line Items */}
                {(showAllSteps || editorStep === 3) && (
                  <div className={`${showAllSteps ? 'border-t border-white/10 pt-5 ' : ''}space-y-4`}>
                    <span className="text-[10px] font-mono uppercase tracking-widest text-red-400">Step 3</span>
                    <h3 className="text-base font-bold text-white">{ui('Line Items & Commercial Terms')}</h3>

                    <div className="grid gap-4 sm:grid-cols-3">
                      <div>
                        <label className={labelClasses} htmlFor="doc-ref-input">{ui('Document Reference')}</label>
                        <input
                          id="doc-ref-input"
                          type="text"
                          className={inputClasses}
                          readOnly={!!savedSnapshotId} value={docReference}
                          onChange={e => setDocReference(e.target.value)}
                        />
                      </div>
                      <div>
                        <label className={labelClasses} htmlFor="doc-date-input">{ui('Document Date')}</label>
                        <input
                          id="doc-date-input"
                          type="date"
                          className={inputClasses}
                          value={docDate}
                          onChange={e => setDocDate(e.target.value)}
                        />
                      </div>
                      <div>
                        <label className={labelClasses} htmlFor="doc-commence-input">{ui('Commencement Date')}</label>
                        <input
                          id="doc-commence-input"
                          type="date"
                          className={inputClasses}
                          value={commencementDate}
                          onChange={e => setCommencementDate(e.target.value)}
                        />
                      </div>
                    </div>

                    {/* Monthly Invoice Specific Billing Period & Snapshot Check */}
                    {activeFamily.kind === 'invoice' && !customerOwnerId && !(savedSnapshotId && loadedDocument.current && !loadedDocument.current.workforce) && (
                      <div className="rounded-2xl border border-blue-500/30 bg-blue-500/5 p-4 space-y-4">
                        <div className="flex items-center gap-2">
                          <Calendar className="text-blue-400" size={16} />
                          <span className="text-xs font-bold text-blue-300">{ui('Billing Period')} & Cutoff Snapshot</span>
                        </div>

                        <div className="grid gap-3 sm:grid-cols-3">
                          <div>
                            <label className={labelClasses} htmlFor="period-start-input">{ui('Period Start')}</label>
                            <input
                              id="period-start-input"
                              type="date"
                              className={inputClasses}
                              value={billingPeriodStart}
                              onChange={e => setBillingPeriodStart(e.target.value)}
                            />
                          </div>
                          <div>
                            <label className={labelClasses} htmlFor="period-end-input">{ui('Period End')}</label>
                            <input
                              id="period-end-input"
                              type="date"
                              className={inputClasses}
                              value={billingPeriodEnd}
                              onChange={e => setBillingPeriodEnd(e.target.value)}
                            />
                          </div>
                          <div>
                            <label className={labelClasses} htmlFor="cutoff-rule-input">{ui('Billing Cutoff Rule')}</label>
                            <input
                              id="cutoff-rule-input"
                              type="text"
                              className={inputClasses}
                              value={billingCutoff}
                              onChange={e => setBillingCutoff(e.target.value)}
                            />
                          </div>
                        </div>

                        <label className="block text-xs text-blue-200">{language === 'bm' ? 'Masa tutup sebenar (UTC)' : 'Actual billing cutoff timestamp (UTC)'}<input aria-label="Actual billing cutoff timestamp" className={inputClasses} value={billingCutoffAt} onChange={e => setBillingCutoffAt(e.target.value)} placeholder="YYYY-MM-DDTHH:mm:ss.sssZ" /></label>
                        <label className="flex items-start gap-3 text-xs text-blue-200 cursor-pointer border-t border-white/10 pt-3">
                          <input
                            id="doc-confirm-snapshot"
                            type="checkbox"
                            checked={billingSnapshotConfirmed}
                            onChange={e => { setBillingSnapshotConfirmed(e.target.checked); setBillingConfirmedAt(e.target.checked ? new Date().toISOString() : ''); }}
                            className="mt-0.5 h-4 w-4 rounded border-blue-400 bg-slate-950 text-blue-600 focus:ring-blue-500"
                          />
                          <span>
                            <strong>{ui('Confirm Billing Snapshot')}:</strong> I confirm that the active workforce headcount and unbilled inventory for this billing cycle have been reviewed against authoritative records.
                          </span>
                        </label>
                      </div>
                    )}

                    {/* Dynamic Editable Line Items Table */}
                    {(activeFamily.kind === 'quotation' || activeFamily.kind === 'invoice') && (
                      <div className="rounded-2xl border border-white/10 bg-white/[0.04] p-4 space-y-4">
                        <div className="flex items-center justify-between border-b border-white/10 pb-2">
                          <span className="text-xs font-bold text-amber-300 flex items-center gap-1.5">
                            <DollarSign size={14} /> Financial Line Items
                          </span>
                          <button
                            type="button"
                            onClick={handleAddLineItem}
                            className="flex items-center gap-1 rounded-xl bg-white/5 border border-white/10 px-3 py-1 text-xs font-semibold text-white hover:bg-white/10 transition"
                          >
                            <PlusCircle size={12} />
                            <span>{ui('Add Line Item')}</span>
                          </button>
                        </div>

                        {activeFamily.kind === 'quotation' && (
                          <div className="flex flex-wrap items-center gap-2 rounded-xl border border-white/10 bg-black/25 p-2.5">
                            <span className="text-[10px] font-mono uppercase tracking-wider text-slate-400 mr-1">
                              {language === 'bm' ? 'Praset Pakej B2B:' : 'B2B Package Presets:'}
                            </span>
                            {(
                              [
                                { label: 'Essential 12m (RM800)', tier: 'essential', cycle: '12m' },
                                { label: 'Essential 6m (RM580)', tier: 'essential', cycle: '6m' },
                                { label: 'Professional 12m (RM3,000)', tier: 'professional', cycle: '12m' },
                                { label: 'Professional 6m (RM2,050)', tier: 'professional', cycle: '6m' },
                                { label: 'Enterprise 12m (From RM6,000)', tier: 'enterprise', cycle: '12m' },
                              ] as { label: string; tier: B2BPlanId; cycle: B2BBillingCycle }[]
                            ).map((preset) => (
                              <button
                                key={`${preset.tier}-${preset.cycle}`}
                                type="button"
                                onClick={() => {
                                  setLineItems(buildB2BQuotationLineItems(preset.tier, preset.cycle));
                                  setNoticeMsg(
                                    language === 'bm'
                                      ? `Praset digunakan: ${preset.label}`
                                      : `Applied preset: ${preset.label}`
                                  );
                                }}
                                className="rounded-lg border border-white/15 bg-white/[0.05] hover:bg-white/[0.12] px-2.5 py-1 text-[11px] font-semibold text-white transition"
                              >
                                {preset.label}
                              </button>
                            ))}
                          </div>
                        )}

                        {lineItems.length === 0 ? (
                          <div className="py-4 text-center text-xs text-slate-500">
                            No line items configured. Click "Add Line Item" to enter items.
                          </div>
                        ) : (
                          <div className="space-y-3">
                            {lineItems.map((item, idx) => {
                              const calc = calculateLineItem(item.quantity, item.unitPrice || 0);
                              return (
                                <div key={item.id} className="rounded-xl border border-white/10 bg-white/[0.03] p-3 space-y-2">
                                  <div className="flex items-center justify-between gap-2">
                                    <span className="text-[10px] font-mono text-slate-400">Line {idx + 1}</span>
                                    {lineItems.length > 1 && (
                                      <button
                                        type="button"
                                        onClick={() => handleRemoveLineItem(item.id)}
                                        className="text-slate-500 hover:text-red-400 transition"
                                        title="Remove line"
                                      >
                                        <Trash2 size={13} />
                                      </button>
                                    )}
                                  </div>
                                  <div className="grid gap-2 sm:grid-cols-12">
                                    <div className="sm:col-span-6">
                                      <input
                                        type="text"
                                        className={inputClasses}
                                        value={item.description}
                                        placeholder="Description"
                                        onChange={e => handleUpdateLineItem(item.id, 'description', e.target.value)}
                                      />
                                    </div>
                                    <div className="sm:col-span-2">
                                      <input
                                        type="number"
                                        min="0"
                                        className={inputClasses}
                                        value={item.quantity}
                                        placeholder="Qty"
                                        onChange={e => handleUpdateLineItem(item.id, 'quantity', parseInt(e.target.value, 10) || 0)}
                                      />
                                    </div>
                                    <div className="sm:col-span-2">
                                      <input
                                        type="number"
                                        step="0.01"
                                        min="0"
                                        className={inputClasses}
                                        value={item.unitPrice}
                                        placeholder="Unit RM"
                                        onChange={e => handleUpdateLineItem(item.id, 'unitPrice', e.target.value)}
                                      />
                                    </div>
                                    <div className="sm:col-span-2 flex items-center justify-end px-2">
                                      <span className="font-mono text-xs font-bold text-white">
                                        RM {calc.amount.toFixed(2)}
                                      </span>
                                    </div>
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        )}

                        <label className="block text-xs text-slate-300">{language === 'bm' ? 'Sebab pelarasan komersial (jika jumlah berbeza daripada asas)' : 'Commercial adjustment reason (if amounts differ from source basis)'}<input aria-label="Commercial adjustment reason" className={inputClasses} value={financialAdjustmentReason} onChange={e => setFinancialAdjustmentReason(e.target.value)} /></label>
                        {/* Calculated Financial Summary */}
                        <div className="rounded-xl border border-white/10 bg-white/[0.04] p-3 text-xs space-y-1.5">
                          <div className="flex justify-between text-slate-400">
                            <span>{ui('Subtotal')}:</span>
                            <span className="font-mono text-white">RM {financialSummary.summary.subtotal.toFixed(2)}</span>
                          </div>
                          <div className="flex justify-between border-t border-white/10 pt-1.5 font-bold text-white text-sm">
                            <span>{ui('Total Amount (RM)')}:</span>
                            <span className="font-mono text-emerald-400">RM {financialSummary.summary.total.toFixed(2)}</span>
                          </div>
                        </div>

                      </div>
                    )}

                    <div className="grid gap-4 sm:grid-cols-2">
                      <div>
                        <label className={labelClasses} htmlFor="doc-worksite-input">{ui('Worksite / Project Name')}</label>
                        <input
                          id="doc-worksite-input"
                          type="text"
                          className={inputClasses}
                          value={worksiteName}
                          placeholder="e.g. Pasir Gudang Terminal, Site Alpha"
                          onChange={e => setWorksiteName(e.target.value)}
                        />
                      </div>
                      <div>
                        <label className={labelClasses} htmlFor="doc-payment-terms-input">{ui('Payment Terms')}</label>
                        <input
                          id="doc-payment-terms-input"
                          type="text"
                          className={inputClasses}
                          value={paymentTerms}
                          onChange={e => setPaymentTerms(e.target.value)}
                        />
                      </div>
                    </div>
                  </div>
                )}

                {/* Step 4: Clauses Customizer */}
                {(showAllSteps || editorStep === 4) && (
                  <div className={`${showAllSteps ? 'border-t border-white/10 pt-5 ' : ''}space-y-4`}>
                    <div className="flex items-center justify-between">
                      <div>
                        <span className="text-[10px] font-mono uppercase tracking-widest text-red-400">Step 4</span>
                        <h3 className="text-base font-bold text-white">Clauses & Content Editor</h3>
                      </div>
                      <button
                        type="button"
                        onClick={() => resetTemplateClauses(activeFamily)}
                        className="text-xs font-semibold text-red-400 hover:text-red-300 underline"
                      >
                        Reset to Master Clauses
                      </button>
                    </div>

                    <div className="space-y-3">
                      {clauses.map((clause, idx) => (
                        <details key={idx} className="rounded-2xl border border-white/10 bg-white/[0.04] p-3.5">
                          <summary className="cursor-pointer text-xs font-bold text-slate-200">
                            {idx + 1}. {clause.heading}
                          </summary>
                          <div className="mt-3 space-y-2">
                            <input
                              type="text"
                              className={inputClasses}
                              value={clause.heading}
                              onChange={e => {
                                setCustomizedClauses(true);
                                const next = [...clauses];
                                next[idx].heading = e.target.value;
                                setClauses(next);
                              }}
                            />
                            <textarea
                              rows={4}
                              className={inputClasses}
                              value={clause.paragraphs.join('\n\n')}
                              onChange={e => {
                                setCustomizedClauses(true);
                                const next = [...clauses];
                                next[idx].paragraphs = e.target.value.split('\n\n').filter(Boolean);
                                setClauses(next);
                              }}
                            />
                          </div>
                        </details>
                      ))}

                      <button
                        type="button"
                        onClick={() => {
                          setCustomizedClauses(true);
                          setClauses([...clauses, { heading: 'Additional Terms & Conditions', paragraphs: ['Enter custom clause terms here...'] }]);
                        }}
                        className="w-full flex items-center justify-center gap-2 rounded-2xl border border-dashed border-white/20 py-2.5 text-xs font-semibold text-slate-400 hover:border-red-500 hover:text-white transition"
                      >
                        <PlusCircle size={14} />
                        <span>{ui('Add Custom Section')}</span>
                      </button>
                    </div>
                  </div>
                )}

                {/* Step 5: Signatures & Action Toolbar */}
                {(showAllSteps || editorStep === 5) && (
                  <div className={`${showAllSteps ? 'border-t border-white/10 pt-5 ' : ''}space-y-4`}>
                    <span className="text-[10px] font-mono uppercase tracking-widest text-red-400">Step 5</span>
                    <h3 className="text-base font-bold text-white">{ui('Signatures & Actions')}</h3>

                    <div className="space-y-4 rounded-2xl border border-white/10 bg-white/[0.04] p-4">
                      <div className="flex items-center justify-between">
                        <label className="text-xs font-semibold uppercase tracking-wider text-slate-300">
                          {language === 'bm' ? 'Tetapan Tandatangan Dokumen' : 'Quotation Signature Settings'}
                        </label>
                        <span className="text-[11px] font-mono text-red-400 font-bold">
                          {quotationSignatureMode === 'no_signature' ? 'Default: Computer-Generated' : quotationSignatureMode.toUpperCase()}
                        </span>
                      </div>

                      {/* 4 Choices */}
                      <div className="grid gap-3 sm:grid-cols-2">
                        {/* Choice A: no_signature */}
                        <div
                          onClick={() => setQuotationSignatureMode('no_signature')}
                          className={`cursor-pointer rounded-xl border p-3.5 transition ${quotationSignatureMode === 'no_signature'
                              ? 'border-red-500 bg-red-950/30 ring-1 ring-red-500'
                              : 'border-white/10 bg-white/[0.02] hover:border-white/20'
                            }`}
                        >
                          <div className="flex items-center gap-2">
                            <input
                              type="radio"
                              name="quotationSignatureMode"
                              checked={quotationSignatureMode === 'no_signature'}
                              onChange={() => setQuotationSignatureMode('no_signature')}
                              className="text-red-600 focus:ring-red-500"
                            />
                            <span className="text-xs font-bold text-white">{language === 'bm' ? 'Pilihan A: Tiada tandatangan (lalai)' : 'Choice A: No Signatures (Default)'}</span>
                          </div>
                          <p className="mt-1.5 text-[11px] text-slate-400 leading-relaxed">
                            {language === 'bm' ? 'Tiada blok tandatangan. Persetujuan atau pelaksanaan yang diperlukan mesti direkodkan secara berasingan.' : 'No signature blocks. Required consent or execution must be recorded separately.'}
                          </p>
                        </div>

                        {/* Choice B: issuer_only */}
                        <div
                          onClick={() => setQuotationSignatureMode('issuer_only')}
                          className={`cursor-pointer rounded-xl border p-3.5 transition ${quotationSignatureMode === 'issuer_only'
                              ? 'border-red-500 bg-red-950/30 ring-1 ring-red-500'
                              : 'border-white/10 bg-white/[0.02] hover:border-white/20'
                            }`}
                        >
                          <div className="flex items-center gap-2">
                            <input
                              type="radio"
                              name="quotationSignatureMode"
                              checked={quotationSignatureMode === 'issuer_only'}
                              onChange={() => setQuotationSignatureMode('issuer_only')}
                              className="text-red-600 focus:ring-red-500"
                            />
                            <span className="text-xs font-bold text-white">{language === 'bm' ? 'Pilihan B: Tandatangan JAGA diberi kuasa' : 'Choice B: Authorized JAGA Signature'}</span>
                          </div>
                          <p className="mt-1.5 text-[11px] text-slate-400 leading-relaxed">
                            Authorized JAGA handwritten signature is applied only upon finalization. Editable drafts display a placeholder notice.
                          </p>
                        </div>

                        {/* Choice C: customer_only */}
                        <div
                          onClick={() => setQuotationSignatureMode('customer_only')}
                          className={`cursor-pointer rounded-xl border p-3.5 transition ${quotationSignatureMode === 'customer_only'
                              ? 'border-red-500 bg-red-950/30 ring-1 ring-red-500'
                              : 'border-white/10 bg-white/[0.02] hover:border-white/20'
                            }`}
                        >
                          <div className="flex items-center gap-2">
                            <input
                              type="radio"
                              name="quotationSignatureMode"
                              checked={quotationSignatureMode === 'customer_only'}
                              onChange={() => setQuotationSignatureMode('customer_only')}
                              className="text-red-600 focus:ring-red-500"
                            />
                            <span className="text-xs font-bold text-white">{activeFamily.kind === 'quotation' ? (language === 'bm' ? 'Pilihan C: Penerimaan pelanggan' : 'Choice C: Customer Acceptance Only') : (language === 'bm' ? 'Pilihan C: Pengakuan penerima' : 'Choice C: Recipient Acknowledgement')}</span>
                          </div>
                          <p className="mt-1.5 text-[11px] text-slate-400 leading-relaxed">
                            {language === 'bm' ? 'Pengakuan mengikut tujuan dokumen, dengan nama, jawatan, tarikh dan tandatangan.' : 'Recipient acknowledgement for this document, with name, designation, date and signature.'}
                          </p>
                        </div>

                        {/* Choice D: both */}
                        <div
                          onClick={() => setQuotationSignatureMode('both')}
                          className={`cursor-pointer rounded-xl border p-3.5 transition ${quotationSignatureMode === 'both'
                              ? 'border-red-500 bg-red-950/30 ring-1 ring-red-500'
                              : 'border-white/10 bg-white/[0.02] hover:border-white/20'
                            }`}
                        >
                          <div className="flex items-center gap-2">
                            <input
                              type="radio"
                              name="quotationSignatureMode"
                              checked={quotationSignatureMode === 'both'}
                              onChange={() => setQuotationSignatureMode('both')}
                              className="text-red-600 focus:ring-red-500"
                            />
                            <span className="text-xs font-bold text-white">{language === 'bm' ? 'Pilihan D: Kedua-dua tandatangan' : 'Choice D: Both Signatures'}</span>
                          </div>
                          <p className="mt-1.5 text-[11px] text-slate-400 leading-relaxed">
                            {language === 'bm' ? 'Tandatangan JAGA yang dibenarkan dan pengakuan penerima.' : 'Authorized JAGA signature and recipient acknowledgement.'}
                          </p>
                        </div>
                      </div>

                      {activeFamily.kind === 'quotation' && <>
                        {/* Optional Acceptance Instruction */}
                        <div>
                          <label className={labelClasses} htmlFor="quotation-acceptance-instruction">
                            {language === 'bm' ? 'Arahan Penerimaan Pelanggan (Pilihan)' : 'Customer Acceptance Instruction (Optional)'}
                          </label>
                          <input
                            id="quotation-acceptance-instruction"
                            type="text"
                            placeholder={language === 'bm'
                              ? 'cth. Sila kemukakan Pesanan Pembelian (PO) rasmi atau tandatangan dan emelkan ke jagamybiz@gmail.com.'
                              : 'e.g. To accept this quotation, please issue an official Purchase Order or sign and return via email to jagamybiz@gmail.com.'}
                            className={inputClasses}
                            value={quotationAcceptanceInstruction}
                            onChange={e => setQuotationAcceptanceInstruction(e.target.value)}
                          />
                        </div>

                        {/* Validity Period in Days */}
                        <div className="grid gap-4 sm:grid-cols-2">
                          <div>
                            <label className={labelClasses} htmlFor="quotation-validity-days">
                              {language === 'bm' ? 'Tempoh Sah Sebut Harga (Hari)' : 'Quotation Validity (Days)'}
                            </label>
                            <input
                              id="quotation-validity-days"
                              type="number"
                              min="1"
                              max="365"
                              className={inputClasses}
                              value={quotationValidityDays}
                              onChange={e => setQuotationValidityDays(Math.max(1, parseInt(e.target.value, 10) || 30))}
                            />
                          </div>
                          <div className="flex flex-col justify-end">
                            <p className="text-xs text-slate-400 pb-2">
                              {language === 'bm' ? 'Tarikh Sah Hingga:' : 'Quotation Valid Until:'}{' '}
                              <strong className="font-mono text-emerald-400 font-bold">
                                {computeQuotationValidityDate(docDate, quotationValidityDays)}
                              </strong>
                            </p>
                          </div>
                        </div>

                      </>}
                      <div className="grid gap-3 sm:grid-cols-2"><label className="text-xs text-slate-300">{language === 'bm' ? 'Nama penerima' : 'Recipient name'}<input aria-label="Recipient signatory name" className={inputClasses} value={signatureRecipientName} onChange={e => setSignatureRecipientName(e.target.value)} /></label><label className="text-xs text-slate-300">{language === 'bm' ? 'Jawatan penerima' : 'Recipient designation'}<input aria-label="Recipient designation" className={inputClasses} value={clientDesignation} onChange={e => setClientDesignation(e.target.value)} /></label></div>
                      {/* Signature Approval Checkbox for Choice B & D */}
                      {(quotationSignatureMode === 'issuer_only' || quotationSignatureMode === 'both') && (
                        <div className="rounded-xl border border-amber-500/30 bg-amber-950/20 p-3.5 space-y-2">
                          <label className="flex items-start gap-2.5 cursor-pointer text-xs text-amber-200">
                            <input
                              type="checkbox"
                              checked={issuerSignatureApproved}
                              onChange={e => setIssuerSignatureApproved(e.target.checked)}
                              className="mt-0.5 h-4 w-4 rounded border-amber-500 bg-slate-950 text-amber-500 focus:ring-amber-500"
                            />
                            <span>
                              <strong>Approve official JAGA signature for this document:</strong> I confirm that I am the designated founder authorized to apply the approved signature to this version, and approve applying the handwritten signature image to the finalized document.
                            </span>
                          </label>
                          <div className="flex items-center gap-2 text-[11px] text-slate-400 pt-1">
                            <ShieldCheck size={14} className={signatureConfigured ? 'text-emerald-400' : 'text-amber-400'} />
                            <span>
                              {signatureConfigured
                                ? 'Handwritten signature image is configured in Corporate Settings.'
                                : 'The server checks the private signature asset and approved founder binding at finalization.'}
                            </span>
                          </div>
                        </div>
                      )}
                    </div>
                    {/* Primary Action Buttons */}
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-2">
                      <button
                        type="button"
                        onClick={handlePreview}
                        className="flex items-center justify-center gap-2 rounded-2xl border border-white/10 bg-white/5 py-3 text-xs font-bold text-white hover:bg-white/10 transition shadow-lg"
                      >
                        <Eye size={16} />
                        <span>{ui('Preview Document')}</span>
                      </button>
                      <button
                        type="button"
                        onClick={handleSaveDraft}
                        disabled={isBusy}
                        className="flex items-center justify-center gap-2 rounded-2xl bg-amber-600/80 hover:bg-amber-600 py-3 text-xs font-bold text-white transition shadow-lg disabled:opacity-50"
                      >
                        <CheckCircle2 size={16} />
                        <span>{ui(isBusy ? 'Saving...' : 'Save Draft Snapshot')}</span>
                      </button>
                      <button
                        type="button"
                        onClick={handleFinalize}
                        disabled={isBusy}
                        className="flex items-center justify-center gap-2 rounded-2xl bg-emerald-600 hover:bg-emerald-500 py-3 text-xs font-bold text-white transition shadow-lg shadow-emerald-600/30 disabled:opacity-50"
                      >
                        <Lock size={16} />
                        <span>{ui('Finalize Document')}</span>
                      </button>
                      <button
                        type="button"
                        onClick={handleDownloadPdf}
                        disabled={isBusy}
                        className="flex items-center justify-center gap-2 rounded-2xl border border-red-500/50 bg-red-950/30 py-3 text-xs font-bold text-red-300 hover:bg-red-900/50 transition disabled:opacity-50"
                      >
                        <Download size={16} />
                        <span>{ui('Export PDF')}</span>
                      </button>
                    </div>
                  </div>
                )}

                {/* Guided Wizard Navigation + Persistent Quick Actions */}
                {!showAllSteps && (
                  <div className="flex flex-wrap items-center justify-between gap-3 border-t border-white/10 pt-4">
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        disabled={editorStep === 1}
                        onClick={() => setEditorStep(s => (s > 1 ? ((s - 1) as 1 | 2 | 3 | 4 | 5) : s))}
                        className="rounded-xl border border-white/15 bg-white/5 px-4 py-2 text-xs font-bold text-white hover:bg-white/10 disabled:opacity-40 transition"
                      >
                        ← {ui('Back')}
                      </button>
                      {editorStep < 5 && (
                        <button
                          type="button"
                          onClick={() => {
                            const next = (editorStep + 1) as 1 | 2 | 3 | 4 | 5;
                            setEditorStep(next);
                            if (next === 5) handlePreview();
                          }}
                          className="rounded-xl bg-red-600 hover:bg-red-500 px-4 py-2 text-xs font-bold text-white transition shadow"
                        >
                          {ui('Next Step')} →
                        </button>
                      )}
                    </div>
                    {editorStep < 5 && (
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={handlePreview}
                          className="rounded-xl border border-white/15 bg-white/5 px-3 py-2 text-xs font-semibold text-white hover:bg-white/10 transition flex items-center gap-1.5"
                        >
                          <Eye size={14} />
                          <span>{ui('Preview')}</span>
                        </button>
                        <button
                          type="button"
                          onClick={handleDownloadPdf}
                          disabled={isBusy}
                          className="rounded-xl border border-red-500/40 bg-red-950/30 px-3 py-2 text-xs font-semibold text-red-300 hover:bg-red-900/40 transition flex items-center gap-1.5 disabled:opacity-50"
                        >
                          <Download size={14} />
                          <span>{ui('Export PDF')}</span>
                        </button>
                      </div>
                    )}
                  </div>
                )}
              </div>
            </div>

            {/* Right Panel: Sticky Live A4 Preview Surface (5 cols) */}
            <div className={`space-y-4 lg:col-span-5 ${mobileMode === 'editor' ? 'hidden lg:block' : 'block'}`}>
              <div className="sticky top-6 liquid-glass-card rounded-3xl border border-white/10 p-5 shadow-2xl">
                <div className="flex items-center justify-between border-b border-white/10 pb-3 mb-4">
                  <span className="text-xs font-bold text-white flex items-center gap-2">
                    <FileText className="text-red-400" size={16} />
                    {ui('Live A4 Document Preview')}
                  </span>
                  <div className="flex items-center gap-2">
                    <span className="text-[10px] font-mono text-slate-400">
                      {previewSnapshot ? (previewSnapshot.status === 'issued' ? 'Issued Record' : 'Rendered Draft') : 'Pending'}
                    </span>
                    <button
                      type="button"
                      onClick={handlePreview}
                      className="text-xs text-red-400 hover:text-red-300 font-bold flex items-center gap-1"
                    >
                      <RefreshCw size={12} />
                    </button>
                  </div>
                </div>

                {previewSnapshot ? (
                  <CorporateDocumentPreview snapshot={previewSnapshot} controls={true} />
                ) : (
                  <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-white/10 bg-white/[0.03] py-24 px-6 text-center text-slate-500">
                    <FileText size={40} className="text-white/20 mb-3" />
                    <p className="text-xs font-semibold text-slate-400">{ui('Preview not yet generated')}</p>
                    <p className="text-[11px] text-slate-500 mt-1 max-w-xs">
                      Click "Preview Document" to compile the document into an authentic paginated A4 sheet with official letterhead.
                    </p>
                    <button
                      type="button"
                      onClick={handlePreview}
                      className="mt-4 rounded-xl bg-white/5 px-4 py-2 text-xs font-bold text-white hover:bg-white/10 transition"
                    >
                      {ui('Generate Preview Now')}
                    </button>
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* 3. SAVED DOCUMENTS AREA */}
      {/* ========================================================================= */}
      {activeTab === 'saved' && (
        <div className="space-y-6">
          <div className="liquid-glass-card rounded-3xl border border-white/10 p-5 shadow-xl space-y-4">
            <div className="grid gap-3 sm:grid-cols-4">
              <div className="sm:col-span-2 relative">
                <Search size={16} className="absolute left-3.5 top-3 text-slate-400" />
                <input
                  type="text"
                  placeholder="Search by reference, company name, document title..."
                  className={`${inputClasses} pl-10`}
                  value={searchQuery}
                  onChange={e => setSearchQuery(e.target.value)}
                />
              </div>

              <div>
                <select
                  className={inputClasses}
                  value={filterOrg}
                  onChange={e => setFilterOrg(e.target.value)}
                >
                  <option value="">All Companies</option>
                  {organizations.map(o => (
                    <option key={o.id} value={o.id}>{o.name}</option>
                  ))}
                </select>
              </div>

              <div>
                <select
                  className={inputClasses}
                  value={filterKind}
                  onChange={e => setFilterKind(e.target.value)}
                >
                  <option value="">All Categories</option>
                  <option value="quotation">Quotations</option>
                  <option value="invoice">Invoices</option>
                  <option value="agreement">Agreements (MSA)</option>
                  <option value="nda">NDAs</option>
                  <option value="dpa">DPAs</option>
                  <option value="letter">Letters & Overviews</option>
                  <option value="worker_form">Worker Forms</option>
                  <option value="consent">Consent Acknowledgements</option>
                  <option value="handover">Handover Certificates</option>
                  <option value="receipt">Receipts</option>
                </select>
              </div>
            </div>
          </div>

          <div className="liquid-glass-card rounded-3xl border border-white/10 p-6 shadow-xl space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 pb-4">
              <div>
                <h3 className="text-base font-bold text-white">Saved Documents & Version History</h3>
                <p className="text-xs text-slate-400">
                  Showing {filteredDocuments.length} of {documentTotal} business documents ({filterOrg ? 'Organization scope' : 'Global scope'}). Historical versions are permanent.
                </p>
              </div>
              <div className="flex items-center gap-2 text-xs text-slate-300">
                <span className="font-mono text-[11px] text-slate-400">Page {documentPage}</span>
                <button
                  type="button"
                  disabled={documentPage <= 1}
                  onClick={() => setDocumentPage(p => p - 1)}
                  className="rounded-xl border border-white/10 bg-white/5 px-3 py-1.5 text-xs font-semibold text-white hover:bg-white/10 disabled:opacity-40"
                >
                  Previous
                </button>
                <button
                  type="button"
                  disabled={documentPage * 50 >= documentTotal}
                  onClick={() => setDocumentPage(p => p + 1)}
                  className="rounded-xl border border-white/10 bg-white/5 px-3 py-1.5 text-xs font-semibold text-white hover:bg-white/10 disabled:opacity-40"
                >
                  Next
                </button>
              </div>
            </div>

            {filteredDocuments.length === 0 ? (
              <div className="text-center py-16 text-slate-500 text-xs">
                No documents match the current filter criteria.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-white/10 text-[10px] uppercase font-mono tracking-wider text-slate-400">
                    <tr>
                      <th className="pb-3 font-semibold">Reference</th>
                      <th className="pb-3 font-semibold">Title</th>
                      <th className="pb-3 font-semibold">Company / Recipient</th>
                      <th className="pb-3 font-semibold">Status</th>
                      <th className="pb-3 font-semibold">Total (RM)</th>
                      <th className="pb-3 font-semibold">Acceptance / Payment</th>
                      <th className="pb-3 font-semibold">Date Saved</th>
                      <th className="pb-3 font-semibold text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/5 text-slate-300">
                    {filteredDocuments.map(doc => (
                      <tr key={doc.id} className="hover:bg-white/[0.02] transition">
                        <td className="py-3.5 font-mono font-bold text-white">{doc.reference}</td>
                        <td className="py-3.5 font-semibold text-slate-200">{doc.title || doc.kind}</td>
                        <td className="py-3.5 max-w-[180px] truncate text-slate-400">{doc.recipient ? doc.recipient.split('\n')[0] : '—'}</td>
                        <td className="py-3.5">
                          <span className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-[10px] font-mono ${doc.status === 'issued' ? 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/30' :
                              doc.status === 'legal_approved' ? 'bg-purple-500/20 text-purple-400 border border-purple-500/30' :
                                doc.status === 'review_requested' ? 'bg-blue-500/20 text-blue-400 border border-blue-500/30' :
                                  'bg-amber-500/20 text-amber-300 border border-amber-500/30'
                            }`}>
                            {documentStateLabel(doc.status || 'draft', language)}
                          </span>
                        </td>
                        <td className="py-3.5 font-mono text-white">
                          {doc.total ? `RM ${doc.total.toFixed(2)}` : '—'}
                        </td>
                        <td className="py-3.5">
                          {doc.kind === 'invoice' ? (
                            <span className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-mono font-bold ${doc.paymentStatus === 'paid' ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30' :
                                'bg-amber-500/20 text-amber-300 border border-amber-500/30'
                              }`}>
                              {paymentStateLabel(doc.paymentStatus || 'unpaid', language)}
                            </span>
                          ) : doc.kind === 'quotation' ? (
                            <div className="flex flex-col gap-0.5">
                              <span className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-mono font-bold w-fit ${doc.acceptanceStatus === 'accepted' ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30' :
                                  doc.acceptanceStatus === 'rejected' ? 'bg-red-500/20 text-red-300 border border-red-500/30' :
                                    doc.acceptanceStatus === 'expired' ? 'bg-slate-700/50 text-slate-400 border border-slate-600/50' :
                                      doc.acceptanceStatus === 'sent' ? 'bg-blue-500/20 text-blue-300 border border-blue-500/30' :
                                        'bg-amber-500/20 text-amber-300 border border-amber-500/30'
                                }`}>
                                {documentStateLabel(doc.acceptanceStatus || 'draft', language)}
                              </span>
                              {doc.validUntil && (
                                <span className="text-[9px] font-mono text-slate-500">
                                  Until {doc.validUntil}
                                </span>
                              )}
                            </div>
                          ) : (
                            <span className="text-slate-500 text-[10px]">N/A</span>
                          )}
                        </td>
                        <td className="py-3.5 font-mono text-slate-400">{doc.created_at ? doc.created_at.slice(0, 10) : '—'}</td>
                        <td className="py-3.5 text-right">
                          <div className="flex items-center justify-end gap-1.5 flex-wrap">
                            <button type="button" className="rounded-xl border border-white/20 px-2 py-1" onClick={() => setDetailId(doc.id)}>{language === 'bm' ? 'Buka' : 'Open'}</button>
                            {doc.kind === 'quotation' && (
                              <>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setAcceptanceDoc(doc);
                                    setAcceptanceAction(doc.acceptanceStatus === 'draft' ? 'sent' : 'accept');
                                    setAcceptanceEvidenceRef('');
                                    setAcceptanceEvidenceNotes('');
                                  }}
                                  className="rounded-xl border border-blue-500/30 bg-blue-950/40 px-2 py-1 text-[11px] font-semibold text-blue-300 hover:bg-blue-900/60 transition"
                                  title="Record Acceptance / Status Transition"
                                >
                                  <UserCheck size={12} className="inline mr-1" />
                                  <span>Acceptance</span>
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleViewAcceptanceHistory(doc)}
                                  className="rounded-xl border border-white/10 bg-white/5 px-2 py-1 text-[11px] font-semibold text-slate-300 hover:bg-white/10 transition"
                                  title="View Acceptance Audit Trail"
                                >
                                  <Clock size={12} className="inline mr-1" />
                                  <span>History</span>
                                </button>
                              </>
                            )}
                            {doc.kind === 'invoice' && ['issued', 'sent', 'accepted'].includes(doc.status || '') && doc.paymentStatus !== 'paid' && (
                              <button
                                type="button"
                                onClick={() => {
                                  setPaymentDoc(doc); setPaymentReconciled(false);
                                  setPaymentAmount(String(doc.balance ?? doc.total ?? ''));
                                }}
                                className="rounded-xl border border-emerald-500/30 bg-emerald-950/40 px-2.5 py-1 text-xs font-semibold text-emerald-300 hover:bg-emerald-900/60 transition"
                                title="Record Payment"
                              >
                                <CreditCard size={12} className="inline mr-1" />
                                <span>Reconcile payment</span>
                              </button>
                            )}
                            <button
                              type="button"
                              disabled={doc.kind === 'receipt' || doc.status === 'accepted' || doc.paymentStatus === 'paid' || doc.paymentStatus === 'partially_paid'}
                              onClick={() => handleReviseSaved(doc.id)}
                              className="rounded-xl border border-white/10 bg-white/5 px-2.5 py-1 text-xs font-semibold text-white hover:bg-white/10 transition"
                            >
                              Revise
                            </button>
                            <button
                              type="button"
                              onClick={async () => {
                                const headers = await db.getAuthHeaders();
                                const r = await fetch(`/api/admin/documents/${doc.id}`, { headers });
                                const d = await r.json();
                                if (d.success) downloadCorporatePdfs([d.snapshot], `${doc.reference}.pdf`);
                              }}
                              className="rounded-xl border border-red-500/30 bg-red-950/40 px-2 py-1 text-xs font-semibold text-red-300 hover:bg-red-900/60 transition"
                              title="Download PDF"
                            >
                              <Download size={13} />
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* 4. COMPANY INFORMATION AREA */}
      {/* ========================================================================= */}
      {activeTab === 'companies' && (
        <div className="space-y-6">
          <div className="liquid-glass-card rounded-3xl border border-white/10 p-6 shadow-xl">
            <div className="border-b border-white/10 pb-4 mb-6">
              <h3 className="text-base font-bold text-white flex items-center gap-2">
                <Building2 className="text-purple-400" size={20} />
                Client Organizations & Auto-Fill Directory
              </h3>
              <p className="text-xs text-slate-400 mt-1">
                Connected directly to JAGA B2B database. Select any company to launch pre-populated commercial or legal documents.
              </p>
            </div>

            {organizations.length === 0 ? (
              <div className="text-center py-16 text-slate-500 text-xs">
                No organizations registered in database yet.
              </div>
            ) : (
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {organizations.map(org => {

                  return (
                    <div
                      key={org.id}
                      className="rounded-2xl border border-white/10 bg-white/[0.04] p-5 space-y-4 hover:border-purple-500/40 transition shadow-lg flex flex-col justify-between"
                    >
                      <div className="space-y-2">
                        <div className="flex items-center justify-between">
                          <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-purple-500/10 text-purple-300 border border-purple-500/20">
                            {org.category || 'Enterprise'}
                          </span>
                          <span className="text-xs text-slate-400 font-mono">
                            <button onClick={() => { setFilterOrg(org.id); setDocumentPage(1); setActiveTab('saved'); }}>{language === 'bm' ? 'Buka dokumen tersimpan' : 'Open saved documents'}</button>
                          </span>
                        </div>
                        <h4 className="text-base font-bold text-white">{org.name}</h4>
                        <div className="space-y-1 text-xs text-slate-400">
                          {org.contact_person && <p>👤 {org.contact_person}</p>}
                          {org.contact_email && <p className="truncate">✉️ {org.contact_email}</p>}
                          {org.contact_phone && <p>📞 {org.contact_phone}</p>}
                          <div className="pt-2 flex items-center justify-between text-[11px] text-slate-300 border-t border-white/5">
                            <span>Worker: RM {Number(org.billing_rate_per_worker || 3.99).toFixed(2)}/mo</span>
                            <span>Sticker: RM {Number(org.sticker_unit_price || 5.0).toFixed(2)}</span>
                          </div>
                        </div>
                      </div>

                      <button
                        type="button"
                        onClick={() => {
                          applyOrganization(org.id); beginDraft();
                        }}
                        className="w-full flex items-center justify-center gap-2 rounded-xl bg-purple-600/20 border border-purple-500/40 py-2.5 text-xs font-bold text-purple-200 hover:bg-purple-600 hover:text-white transition"
                      >
                        <FileText size={14} />
                        <span>Create Document for {org.name}</span>
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* 5. DOCUMENT TEMPLATES AREA */}
      {/* ========================================================================= */}
      {activeTab === 'templates' && (
        <div className="space-y-6">
          <div className="liquid-glass-card rounded-3xl border border-white/10 p-6 shadow-xl">
            <div className="border-b border-white/10 pb-4 mb-6">
              <h3 className="text-base font-bold text-white flex items-center gap-2">
                <BookOpen className="text-blue-400" size={20} />
                JAGA Standard Document Library ({documentFamilies.length} Families)
              </h3>
              <p className="text-xs text-slate-400 mt-1">
                Standardized business contracts, privacy forms, and operational notices compliant with Malaysian law and PDPA 2010.
              </p>
            </div>

            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {documentFamilies.map(fam => (
                <div
                  key={fam.id}
                  className="rounded-2xl border border-white/10 bg-white/[0.04] p-5 space-y-4 hover:border-blue-500/40 transition shadow-lg flex flex-col justify-between"
                >
                  <div className="space-y-2.5">
                    <div className="flex items-center justify-between">
                      <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-blue-500/10 text-blue-300 border border-blue-500/20 uppercase">
                        {fam.category}
                      </span>
                      <span className="font-mono text-xs text-slate-400">v{fam.version}</span>
                    </div>
                    <h4 className="text-base font-bold text-white">{fam.title}</h4>
                    <p className="text-xs text-slate-400 leading-relaxed">{fam.description}</p>
                  </div>

                  <div className="space-y-2 border-t border-white/5 pt-3">
                    <div className="flex items-center justify-between text-[11px] text-slate-400">
                      <span>Language: {fam.language.toUpperCase()}</span>
                      <span className="font-mono text-amber-300">Ready for Drafts</span>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        beginDraft(fam.id);
                        setActiveTab('create');
                        setMobileMode('editor');
                      }}
                      className="w-full flex items-center justify-center gap-2 rounded-xl bg-blue-600/20 border border-blue-500/40 py-2.5 text-xs font-bold text-blue-200 hover:bg-blue-600 hover:text-white transition"
                    >
                      <PlusCircle size={14} />
                      <span>Use This Template</span>
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* 6. CORPORATE SETTINGS AREA */}
      {/* ========================================================================= */}
      {activeTab === 'settings' && (
        <div className="space-y-6">
          <div className="liquid-glass-card rounded-3xl border border-white/10 p-6 shadow-xl space-y-6">
            <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between border-b border-white/10 pb-4">
              <div>
                <h3 className="text-base font-bold text-white flex items-center gap-2">
                  <Settings className="text-red-400" size={20} />
                  Jaga Technologies Corporate Letterhead Settings
                </h3>
                <p className="text-xs text-slate-400 mt-1">
                  New drafts adopt these official registered particulars. Saved snapshots are immutable and retain historical settings.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSettings({ ...verifiedJagaCorporateSettings })}
                className="rounded-xl border border-white/10 bg-white/5 px-4 py-2 text-xs font-semibold text-white hover:bg-white/10 transition"
              >
                Use Founder-Verified Jaga Details
              </button>
            </div>

            <form
              onSubmit={async e => {
                e.preventDefault();
                setIsBusy(true);
                setErrorMsg('');
                setNoticeMsg('');
                try {
                  const headers = {
                    ...(await db.getAuthHeaders()),
                    'Content-Type': 'application/json'
                  };
                  const res = await fetch('/api/admin/document-settings', {
                    method: 'PUT',
                    headers,
                    body: JSON.stringify(settings)
                  });
                  const data = await res.json();
                  if (!res.ok || !data.success) throw new Error(data.error || 'Failed to save settings');
                  setNoticeMsg(ui('Corporate settings saved successfully.'));
                } catch (err: any) {
                  setErrorMsg(err.message || 'Error saving corporate settings');
                } finally {
                  setIsBusy(false);
                }
              }}
              className="space-y-5"
            >
              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label className={labelClasses} htmlFor="corp-biz-name">{ui('Registered Business Name')}</label>
                  <input
                    id="corp-biz-name"
                    type="text"
                    className={inputClasses}
                    value={settings.businessName}
                    onChange={e => setSettings({ ...settings, businessName: e.target.value })}
                  />
                </div>
                <div>
                  <label className={labelClasses} htmlFor="corp-ssm-no">{ui('JAGA SSM Registration Number (Issuer)')}</label>
                  <input
                    id="corp-ssm-no"
                    type="text"
                    className={inputClasses}
                    value={settings.ssmNumber}
                    onChange={e => {
                      const val = e.target.value;
                      if (/202503028247|003692557/i.test(val)) {
                        setErrorMsg('Client registration numbers (such as SPS SSM 202503028247) must never be used as JAGA issuer settings.');
                      } else {
                        setErrorMsg('');
                      }
                      setSettings({ ...settings, ssmNumber: val });
                    }}
                  />
                  <p className="text-[11px] text-slate-400 mt-1">
                    Official registered SSM for JAGA TECHNOLOGIES: 202603261151 (JM1050899-T).
                  </p>
                </div>
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label className={labelClasses} htmlFor="corp-proprietor-name">{ui('Proprietor Full Name')}</label>
                  <input
                    id="corp-proprietor-name"
                    type="text"
                    className={inputClasses}
                    value={settings.proprietorName}
                    onChange={e => setSettings({ ...settings, proprietorName: e.target.value })}
                  />
                </div>
                <div>
                  <label className={labelClasses} htmlFor="corp-signatory">{ui('Authorized Signatory')}</label>
                  <input
                    id="corp-signatory"
                    type="text"
                    className={inputClasses}
                    value={settings.signatory}
                    onChange={e => setSettings({ ...settings, signatory: e.target.value })}
                  />
                </div>
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label className={labelClasses} htmlFor="corp-designation">{ui('Signatory Designation')}</label>
                  <input
                    id="corp-designation"
                    type="text"
                    className={inputClasses}
                    value={settings.signatoryDesignation}
                    onChange={e => setSettings({ ...settings, signatoryDesignation: e.target.value })}
                  />
                </div>
                <div>
                  <label className={labelClasses} htmlFor="corp-expiry">{ui('Registration Expiry Date')}</label>
                  <input
                    id="corp-expiry"
                    type="date"
                    className={inputClasses}
                    value={settings.registrationExpiry}
                    onChange={e => setSettings({ ...settings, registrationExpiry: e.target.value })}
                  />
                </div>
              </div>

              <div>
                <label className={labelClasses} htmlFor="corp-address">{ui('Registered Corporate Address')}</label>
                <textarea
                  id="corp-address"
                  rows={3}
                  className={inputClasses}
                  value={settings.address}
                  onChange={e => setSettings({ ...settings, address: e.target.value })}
                />
              </div>

              <div className="grid gap-4 sm:grid-cols-3">
                <div>
                  <label className={labelClasses} htmlFor="corp-email">{ui('Official Email')}</label>
                  <input
                    id="corp-email"
                    type="email"
                    className={inputClasses}
                    value={settings.email}
                    onChange={e => setSettings({ ...settings, email: e.target.value })}
                  />
                </div>
                <div>
                  <label className={labelClasses} htmlFor="corp-tel">{ui('Telephone')}</label>
                  <input
                    id="corp-tel"
                    type="text"
                    className={inputClasses}
                    value={settings.telephone}
                    onChange={e => setSettings({ ...settings, telephone: e.target.value })}
                  />
                </div>
                <div>
                  <label className={labelClasses} htmlFor="corp-web">{ui('Website')}</label>
                  <input
                    id="corp-web"
                    type="text"
                    className={inputClasses}
                    value={settings.website}
                    onChange={e => setSettings({ ...settings, website: e.target.value })}
                  />
                </div>
              </div>

              <div className="border-t border-white/10 pt-4 flex items-center justify-between">
                <label className="flex items-center gap-3 text-xs text-slate-300 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={settings.contactDetailsApproved}
                    onChange={e => setSettings({ ...settings, contactDetailsApproved: e.target.checked })}
                    className="h-4 w-4 rounded border-slate-700 bg-slate-950 text-red-600 focus:ring-red-500"
                  />
                  <span>Approve contact details for customer-facing document letterheads and footers.</span>
                </label>

                <button
                  type="submit"
                  disabled={isBusy}
                  className="rounded-2xl bg-red-600 px-6 py-2.5 text-xs font-bold text-white shadow-lg shadow-red-600/30 hover:bg-red-500 transition disabled:opacity-50"
                >
                  {isBusy ? 'Saving...' : 'Save Corporate Settings'}
                </button>
              </div>
            </form>
          </div>

          {/* Authorized Handwritten Signature Asset Management */}
          <div className="liquid-glass-card rounded-3xl border border-white/10 p-6 shadow-xl space-y-6">
            <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between border-b border-white/10 pb-4">
              <div>
                <h3 className="text-base font-bold text-white flex items-center gap-2">
                  <ShieldCheck className="text-emerald-400" size={20} />
                  Authorized Handwritten Signature Asset
                </h3>
                <p className="text-xs text-slate-400 mt-1">
                  Founder-managed private signature raster image for official documents. Applied to finalized quotations only when approved by the founder with a database-approved signatory binding.
                </p>
              </div>
              <span className={`inline-flex items-center rounded-full px-3 py-1 text-xs font-mono font-bold border ${signatureConfigured
                  ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/30'
                  : 'bg-amber-500/20 text-amber-300 border-amber-500/30'
                }`}>
                {signatureConfigured ? 'Private signature asset configured' : 'No approved asset confirmed'}
              </span>
            </div>

            <div className="grid gap-6 md:grid-cols-2 items-start">
              {/* Preview card */}
              <div className="rounded-2xl border border-white/10 bg-white/[0.04] p-4 space-y-3">
                <span className="text-[10px] font-mono uppercase tracking-widest text-slate-400">Signature Raster Preview</span>
                {settings.signatureAssetDataUrl ? (
                  <div className="rounded-xl border border-white/10 bg-white p-3 flex flex-col items-center justify-center min-h-[120px]">
                    <img
                      src={settings.signatureAssetDataUrl}
                      alt="Authorized Handwritten Signature"
                      className="max-h-24 max-w-full object-contain filter contrast-125"
                    />
                    <div className="mt-2 text-center border-t border-slate-200 pt-1.5 w-full">
                      <p className="text-[11px] font-bold text-slate-900 font-mono">{settings.signatory}</p>
                      <p className="text-[10px] text-slate-600">{settings.signatoryDesignation}</p>
                    </div>
                  </div>
                ) : (
                  <div className="rounded-xl border border-dashed border-white/10 bg-white/[0.03] p-8 text-center text-slate-500 text-xs">
                    No authorized signature image uploaded yet.
                  </div>
                )}
                {settings.signatureAssetUpdatedAt && (
                  <p className="text-[10px] text-slate-500 font-mono">
                    Last updated: {settings.signatureAssetUpdatedAt.slice(0, 10)} by {settings.signatureAssetUpdatedBy || 'Administrator'}
                  </p>
                )}
              </div>

              {/* Upload controls */}
              <div className="space-y-4">
                <div className="rounded-2xl border border-blue-500/20 bg-blue-950/20 p-4 space-y-2">
                  <h4 className="text-xs font-bold text-blue-300 flex items-center gap-1.5">
                    <Lock size={14} /> Strict Storage & Validation Rules
                  </h4>
                  <ul className="text-[11px] text-slate-400 space-y-1 list-disc list-inside">
                    <li>Raster PNG or JPEG only (validated by binary magic bytes).</li>
                    <li>SVG, HTML, JavaScript or vector payloads are strictly rejected.</li>
                    <li>Maximum file size: 200 KB. High-contrast transparent PNG recommended.</li>
                    <li>Never exposed to editable drafts; only applied to finalized, locked documents.</li>
                  </ul>
                </div>

                <div>
                  <input
                    ref={signatureFileInputRef}
                    type="file"
                    accept="image/png,image/jpeg"
                    className="hidden"
                    onChange={handleUploadSignatureAsset}
                  />
                  <button
                    type="button"
                    disabled={isUploadingSignature || !canManageSignature}
                    onClick={() => signatureFileInputRef.current?.click()}
                    className="w-full flex items-center justify-center gap-2 rounded-2xl border border-emerald-500/40 bg-emerald-950/40 py-3 text-xs font-bold text-emerald-300 hover:bg-emerald-900/60 transition shadow-lg disabled:opacity-50"
                  >
                    <Upload size={16} />
                    <span>{isUploadingSignature ? 'Validating & Uploading...' : 'Upload New Signature Asset (PNG/JPEG)'}</span>
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Record Payment Evidence Modal */}
      {paymentDoc && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#060911]/85 backdrop-blur-md">
          <div className="max-w-md w-full liquid-glass-strong rounded-3xl border border-white/18 p-6 shadow-2xl space-y-5 text-left">
            <div className="flex items-center justify-between border-b border-white/10 pb-3">
              <div className="flex items-center gap-2">
                <CreditCard className="text-emerald-400" size={20} />
                <h3 className="text-base font-bold text-white">{ui('Record Payment')}</h3>
              </div>
              <button
                type="button"
                onClick={() => setPaymentDoc(null)}
                className="text-slate-400 hover:text-white"
              >
                <X size={18} />
              </button>
            </div>

            <p className="text-xs text-slate-400">
              Record verified payment evidence for invoice <strong className="text-white font-mono">{paymentDoc.reference}</strong>.
            </p>

            <form onSubmit={handleRecordPaymentSubmit} className="space-y-4">
              <div>
                <label className={labelClasses} htmlFor="pay-method">{ui('Payment Method')}</label>
                <select
                  id="pay-method"
                  className={inputClasses}
                  value={paymentMethod}
                  onChange={e => setPaymentMethod(e.target.value as any)}
                >
                  <option value="bank_transfer">{ui('Bank Transfer')} (DuitNow / IBG)</option>
                  <option value="cheque">{ui('Cheque')}</option>
                  <option value="cash">{ui('Cash')}</option>
                  <option value="credit_card">{ui('Credit Card')}</option>
                </select>
              </div>

              <div>
                <label className={labelClasses} htmlFor="pay-ref">{ui('Payment Reference')}</label>
                <input
                  id="pay-ref"
                  type="text"
                  required
                  placeholder="e.g. MAYBANK-REF-99214"
                  className={inputClasses}
                  value={paymentReference}
                  onChange={e => setPaymentReference(e.target.value)}
                />
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className={labelClasses} htmlFor="pay-date">{ui('Paid Date')}</label>
                  <input
                    id="pay-date"
                    type="date"
                    required
                    className={inputClasses}
                    value={paymentPaidAt}
                    onChange={e => setPaymentPaidAt(e.target.value)}
                  />
                </div>
                <div>
                  <label className={labelClasses} htmlFor="pay-amount">{ui('Amount (RM)')}</label>
                  <input
                    id="pay-amount"
                    type="number"
                    step="0.01"
                    min="0"
                    required
                    className={inputClasses}
                    value={paymentAmount}
                    onChange={e => setPaymentAmount(e.target.value)}
                  />
                </div>
              </div>

              <div>
                <label className={labelClasses} htmlFor="pay-notes">{ui('Payment Notes / Provenance')}</label>
                <textarea
                  id="pay-notes"
                  rows={2}
                  placeholder="e.g. Verified by finance via Maybank bank statement on 28/10/2026."
                  className={inputClasses}
                  value={paymentNotes}
                  onChange={e => setPaymentNotes(e.target.value)}
                />
              </div>

              <label className="flex gap-2 text-sm text-white"><input type="checkbox" required checked={paymentReconciled} onChange={e => setPaymentReconciled(e.target.checked)} />{language === 'bm' ? 'Saya telah menyemak bukti bayaran sebenar. Ini rekonsiliasi manual, bukan pengesahan gerbang.' : 'I checked actual payment evidence. This is manual reconciliation, not gateway verification.'}</label>
              <div className="pt-3 border-t border-white/10 flex items-center justify-end gap-3">
                <button
                  type="button"
                  onClick={() => setPaymentDoc(null)}
                  className="rounded-xl px-4 py-2 text-xs font-semibold text-slate-400 hover:text-white"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isRecordingPayment || !paymentReconciled}
                  className="rounded-xl bg-emerald-600 px-5 py-2 text-xs font-bold text-white hover:bg-emerald-500 transition shadow-lg shadow-emerald-600/30 disabled:opacity-50"
                >
                  {isRecordingPayment ? 'Recording...' : 'Confirm Payment'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Quotation Acceptance / Transition Action Modal */}
      {acceptanceDoc && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#060911]/85 backdrop-blur-md">
          <div className="max-w-md w-full liquid-glass-strong rounded-3xl border border-white/18 p-6 shadow-2xl space-y-5 text-left">
            <div className="flex items-center justify-between border-b border-white/10 pb-3">
              <div className="flex items-center gap-2">
                <UserCheck className="text-blue-400" size={20} />
                <h3 className="text-base font-bold text-white">
                  {language === 'bm' ? 'Rekod Penerimaan Sebut Harga' : 'Quotation Acceptance & Lifecycle'}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setAcceptanceDoc(null)}
                className="text-slate-400 hover:text-white"
              >
                <X size={18} />
              </button>
            </div>

            <div className="rounded-xl border border-white/10 bg-white/[0.04] p-3 space-y-1 text-xs">
              <div className="flex items-center justify-between">
                <span className="text-slate-400">Reference:</span>
                <span className="font-mono font-bold text-white">{acceptanceDoc.reference}</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-slate-400">Current Status:</span>
                <span className="font-mono text-amber-400 uppercase font-bold">{acceptanceDoc.acceptanceStatus || 'draft'}</span>
              </div>
              {acceptanceDoc.validUntil && (
                <div className="flex items-center justify-between">
                  <span className="text-slate-400">Approved Validity:</span>
                  <span className="font-mono text-emerald-400 font-bold">Until {acceptanceDoc.validUntil}</span>
                </div>
              )}
            </div>

            <form onSubmit={handleRecordAcceptanceSubmit} className="space-y-4">
              <div>
                <label className={labelClasses} htmlFor="acc-action">Lifecycle Action</label>
                <select
                  id="acc-action"
                  className={inputClasses}
                  value={acceptanceAction}
                  onChange={e => setAcceptanceAction(e.target.value as any)}
                >
                  <option value="sent">Mark as Sent to Client</option>
                  <option value="accept">Accept (Verified PO / Signed Document)</option>
                  <option value="reject">Reject (Declined by Client)</option>
                  <option value="expire">Expire (Quotation Expired)</option>
                </select>
              </div>

              {acceptanceAction === 'accept' && (
                <>
                  <div>
                    <label className={labelClasses} htmlFor="acc-method">Acceptance Method</label>
                    <select
                      id="acc-method"
                      className={inputClasses}
                      value={acceptanceMethod}
                      onChange={e => setAcceptanceMethod(e.target.value as any)}
                    >
                      <option value="purchase_order">Official Purchase Order (PO)</option>
                      <option value="signed_document">Signed Quotation Document</option>
                      <option value="email_confirmation">Written Email Confirmation</option>
                      <option value="written_contract">Written Commercial Contract</option>
                    </select>
                  </div>

                  <div>
                    <label className={labelClasses} htmlFor="acc-ref">Evidence Reference / PO Number</label>
                    <input
                      id="acc-ref"
                      type="text"
                      required
                      placeholder="e.g. PO-SPS-2026-0891 or Email ref"
                      className={inputClasses}
                      value={acceptanceEvidenceRef}
                      onChange={e => setAcceptanceEvidenceRef(e.target.value)}
                    />
                  </div>
                </>
              )}

              <div>
                <label className={labelClasses} htmlFor="acc-notes">
                  {acceptanceAction === 'reject' ? 'Rejection Reason (Required)' : 'Supporting Notes / Evidence Description'}
                </label>
                <textarea
                  id="acc-notes"
                  rows={2}
                  required={acceptanceAction === 'reject'}
                  placeholder={acceptanceAction === 'reject' ? 'e.g. Client opted for alternative schedule.' : 'e.g. Received official signed PO via email from client procurement.'}
                  className={inputClasses}
                  value={acceptanceEvidenceNotes}
                  onChange={e => setAcceptanceEvidenceNotes(e.target.value)}
                />
              </div>

              <div className="pt-3 border-t border-white/10 flex items-center justify-end gap-3">
                <button
                  type="button"
                  onClick={() => setAcceptanceDoc(null)}
                  className="rounded-xl px-4 py-2 text-xs font-semibold text-slate-400 hover:text-white"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSubmittingAcceptance}
                  className={`rounded-xl px-5 py-2 text-xs font-bold text-white transition shadow-lg disabled:opacity-50 ${acceptanceAction === 'reject'
                      ? 'bg-red-600 hover:bg-red-500 shadow-red-600/30'
                      : acceptanceAction === 'accept'
                        ? 'bg-emerald-600 hover:bg-emerald-500 shadow-emerald-600/30'
                        : 'bg-blue-600 hover:bg-blue-500 shadow-blue-600/30'
                    }`}
                >
                  {isSubmittingAcceptance ? 'Recording...' : 'Confirm Status Update'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Quotation Acceptance History Audit Trail Modal */}
      {historyDoc && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#060911]/85 backdrop-blur-md">
          <div className="max-w-lg w-full liquid-glass-strong rounded-3xl border border-white/18 p-6 shadow-2xl space-y-5 text-left max-h-[85vh] flex flex-col">
            <div className="flex items-center justify-between border-b border-white/10 pb-3">
              <div className="flex items-center gap-2">
                <Clock className="text-slate-300" size={20} />
                <h3 className="text-base font-bold text-white">Quotation Acceptance Audit Trail</h3>
              </div>
              <button
                type="button"
                onClick={() => setHistoryDoc(null)}
                className="text-slate-400 hover:text-white"
              >
                <X size={18} />
              </button>
            </div>

            <div className="rounded-xl border border-white/10 bg-white/[0.04] p-3 space-y-1 text-xs">
              <div className="flex items-center justify-between">
                <span className="text-slate-400">Reference:</span>
                <span className="font-mono font-bold text-white">{historyDoc.reference}</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-slate-400">Current Status:</span>
                <span className="font-mono text-emerald-400 uppercase font-bold">
                  {historyData?.currentStatus || historyDoc.acceptanceStatus || 'draft'}
                </span>
              </div>
              {historyData?.validUntil && (
                <div className="flex items-center justify-between">
                  <span className="text-slate-400">Valid Until:</span>
                  <span className="font-mono text-slate-300">{historyData.validUntil} ({historyData.validityDays} days)</span>
                </div>
              )}
            </div>

            <div className="flex-1 overflow-y-auto space-y-3 pr-1">
              <h4 className="text-[11px] font-mono uppercase tracking-wider text-slate-400 font-semibold">
                Event Timeline ({historyData?.history?.length || 0} event{historyData?.history?.length === 1 ? '' : 's'})
              </h4>

              {loadingHistory ? (
                <div className="text-center py-10 text-slate-500 text-xs">Loading audit history...</div>
              ) : !historyData?.history || historyData.history.length === 0 ? (
                <div className="text-center py-8 text-slate-500 text-xs rounded-xl border border-dashed border-white/10">
                  No lifecycle transitions recorded yet. Document is in draft state.
                </div>
              ) : (
                <div className="space-y-2.5">
                  {historyData.history.map((record: any, idx: number) => (
                    <div key={record.id || idx} className="rounded-xl border border-white/10 bg-white/[0.04] p-3 space-y-1.5 text-xs">
                      <div className="flex items-center justify-between">
                        <span className={`inline-flex items-center rounded-full px-2 py-0.5 text-[10px] font-mono font-bold uppercase ${record.status === 'accepted' ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30' :
                            record.status === 'rejected' ? 'bg-red-500/20 text-red-300 border border-red-500/30' :
                              record.status === 'expired' ? 'bg-slate-700/50 text-slate-400 border border-slate-600/50' :
                                'bg-blue-500/20 text-blue-300 border border-blue-500/30'
                          }`}>
                          {record.status}
                        </span>
                        <span className="text-[10px] font-mono text-slate-400">
                          {record.createdAt ? record.createdAt.slice(0, 19).replace('T', ' ') : '—'}
                        </span>
                      </div>
                      {record.method && (
                        <p className="text-slate-300">
                          <span className="text-slate-400 font-mono text-[10px] uppercase">Method:</span> {record.method.replace(/_/g, ' ')}
                        </p>
                      )}
                      {record.evidenceReference && (
                        <p className="text-slate-300">
                          <span className="text-slate-400 font-mono text-[10px] uppercase">Evidence Ref:</span> <span className="font-mono text-amber-300">{record.evidenceReference}</span>
                        </p>
                      )}
                      {record.evidenceNotes && (
                        <p className="text-slate-400 italic text-[11px]">"{record.evidenceNotes}"</p>
                      )}
                      <p className="text-[10px] text-slate-500 font-mono">
                        Actor: {record.actor?.email || record.actor?.id || 'Administrator'}
                      </p>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="pt-3 border-t border-white/10 flex justify-end">
              <button
                type="button"
                onClick={() => setHistoryDoc(null)}
                className="rounded-xl bg-white/10 px-4 py-2 text-xs font-semibold text-white hover:bg-white/20 transition"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
