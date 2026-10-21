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
  ExternalLink
} from 'lucide-react';
import {
  CorporateDocument,
  CorporateSettings,
  DocumentKind,
  DocumentSection,
  DocumentSnapshot,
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
import { buildWorkforceFinancialDocument } from '../../shared/workforceDocuments';
import { buildServiceOverviewDocument } from '../../shared/serviceOverviewDocument';
import { db } from '../lib/db';
import { officialLogoDataUrl } from '../lib/corporateLetterhead';
import { CorporateDocumentPreview } from './CorporateDocumentPreview';
import { downloadCorporatePdfs } from '../lib/corporatePdfExport';
import { Organization } from '../types';

export type DocumentTab = 'dashboard' | 'create' | 'saved' | 'companies' | 'templates' | 'settings';

interface DocumentMeta {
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
}

// 12 Supported Document Families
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
    version: '1.0.0',
    description: 'B2B commercial proposal with one-off QR sticker units and recurring monthly workforce subscription estimates.'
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

const inputClasses = 'w-full rounded-xl border border-slate-700 bg-slate-950/80 px-3.5 py-2.5 text-sm text-white placeholder-slate-500 focus:border-red-500 focus:outline-none focus:ring-1 focus:ring-red-500';
const labelClasses = 'block text-xs font-semibold uppercase tracking-wider text-slate-300 mb-1.5';

export function AdminDocumentCentre({
  language,
  organizations = [],
  initialOrganizationId = '',
  initialTab = 'dashboard'
}: {
  language: 'en' | 'bm';
  organizations?: Organization[];
  initialOrganizationId?: string;
  initialTab?: DocumentTab;
}) {
  const [activeTab, setActiveTab] = useState<DocumentTab>(initialOrganizationId ? 'create' : initialTab);
  const [settings, setSettings] = useState<CorporateSettings>({ ...verifiedJagaCorporateSettings });
  const [settingsLoaded, setSettingsLoaded] = useState(false);
  const [documents, setDocuments] = useState<DocumentMeta[]>([]);
  const [selectedFamilyId, setSelectedFamilyId] = useState<string>(documentFamilies[0].id);
  const [selectedOrgId, setSelectedOrgId] = useState<string>(initialOrganizationId);

  // Form State
  const [docReference, setDocReference] = useState('');
  const [docDate, setDocDate] = useState(new Date().toISOString().slice(0, 10));
  const [docLanguage, setDocLanguage] = useState<'en' | 'bm'>('en');
  const [recipientText, setRecipientText] = useState('');
  const [customerOrgSsm, setCustomerOrgSsm] = useState('');
  const [orgVerified, setOrgVerified] = useState(false);


  // Commercial / Financial fields
  const [workerRate, setWorkerRate] = useState('3.99');
  const [stickerUnitPrice, setStickerUnitPrice] = useState('5.00');
  const [initialWorkers, setInitialWorkers] = useState('10');
  const [initialStickers, setInitialStickers] = useState('10');
  const [commencementDate, setCommencementDate] = useState('');
  const [paymentTerms, setPaymentTerms] = useState('14 days from date of invoice');
  const [taxTreatment, setTaxTreatment] = useState('Exclusive of any applicable sales and service tax (SST)');
  const [worksiteName, setWorksiteName] = useState('');
  const [billingCutoff, setBillingCutoff] = useState('Last business day of each calendar month at 17:00 MYT');
  const [supportTerms, setSupportTerms] = useState('Standard business hours (Monday to Friday, 9:00 AM - 6:00 PM MYT)');
  const [supportContact, setSupportContact] = useState('business@jagamy.com');

  // Custom Clauses & Sections
  const [clauses, setClauses] = useState<DocumentSection[]>([]);
  const [customizedClauses, setCustomizedClauses] = useState(false);

  // Signatures
  const [jagaSignatory, setJagaSignatory] = useState('');
  const [clientSignatory, setClientSignatory] = useState('');

  // Legal template raw variables
  const [legalValues, setLegalValues] = useState<LegalValues>({});

  // Preview & Operation State
  const [previewSnapshot, setPreviewSnapshot] = useState<DocumentSnapshot | null>(null);
  const [savedSnapshotId, setSavedSnapshotId] = useState('');
  const [isBusy, setIsBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [noticeMsg, setNoticeMsg] = useState('');

  // Saved tab search & filters
  const [searchQuery, setSearchQuery] = useState('');
  const [filterOrg, setFilterOrg] = useState('');
  const [filterKind, setFilterKind] = useState('');
  const [filterStatus, setFilterStatus] = useState('');

  // Load Settings and History on mount
  const loadData = async () => {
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
        setSettings(norm);
        setJagaSignatory(norm.signatory || 'THARSHANN RAO A/L NAGESRAW');
        setSettingsLoaded(true);
      } else {
        setSettings({ ...verifiedJagaCorporateSettings, logoDataUrl: await officialLogoDataUrl().catch(() => '') });
        setSettingsLoaded(true);
      }

      // 2. Load Documents History
      const docsRes = await fetch('/api/admin/documents', { headers });
      const docsData = await docsRes.json();
      if (docsRes.ok && docsData.success) {
        setDocuments(docsData.documents || []);
      }
    } catch (e: any) {
      setErrorMsg(e.message || 'Error connecting to Document Centre API');
    } finally {
      setIsBusy(false);
    }
  };

  useEffect(() => {
    void loadData();
  }, []);

  // Update company fields when selectedOrgId changes
  const applyOrganization = (orgId: string) => {
    setSelectedOrgId(orgId);
    const org = organizations.find(o => o.id === orgId);
    if (org) {
      const orgSsm = (org as any).ssm_number || (org as any).registration_number || (org.name?.trim().toUpperCase() === 'SPS' ? '202503028247 (003692557-X)' : '');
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
    } else {
      setCustomerOrgSsm('');
      setOrgVerified(false);
    }
  };


  useEffect(() => {
    if (initialOrganizationId) {
      applyOrganization(initialOrganizationId);
    }
  }, [initialOrganizationId, organizations]);

  // Load template defaults when selected family changes
  const activeFamily = useMemo(() => {
    return documentFamilies.find(f => f.id === selectedFamilyId) || documentFamilies[0];
  }, [selectedFamilyId]);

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
        commencementDate: commencementDate || docDate,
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
  };

  useEffect(() => {
    // Generate fresh reference
    const prefix = activeFamily.kind === 'quotation' ? 'QUOT' : activeFamily.kind === 'invoice' ? 'INV' : activeFamily.kind === 'agreement' ? 'AGR' : 'DOC';
    setDocReference(`JAGA-${prefix}-${new Date().getFullYear()}-${Math.floor(1000 + Math.random() * 9000)}`);
    resetTemplateClauses(activeFamily);
    setPreviewSnapshot(null);
    setSavedSnapshotId('');
  }, [selectedFamilyId]);

  // Financial calculations
  const quoteCalculations = useMemo(() => {
    const stickers = Math.max(0, parseInt(initialStickers, 10) || 0);
    const workers = Math.max(0, parseInt(initialWorkers, 10) || 0);
    const sRate = Math.max(0, parseFloat(stickerUnitPrice) || 0);
    const wRate = Math.max(0, parseFloat(workerRate) || 0);
    const stickerTotal = Math.round(stickers * sRate * 100) / 100;
    const workerTotal = Math.round(workers * wRate * 100) / 100;
    const subtotal = Math.round((stickerTotal + workerTotal) * 100) / 100;
    return { stickers, workers, sRate, wRate, stickerTotal, workerTotal, subtotal };
  }, [initialStickers, initialWorkers, stickerUnitPrice, workerRate]);

  // Document Builder function
  const constructDocument = (): CorporateDocument => {
    const org = organizations.find(o => o.id === selectedOrgId);
    const orgName = org?.name || recipientText.split('\n')[0] || 'Client Organization';

    if (activeFamily.id === 'commercial-quotation') {
      return buildWorkforceFinancialDocument({
        kind: 'quotation',
        reference: docReference,
        date: docDate,
        organizationReference: selectedOrgId || 'CLIENT-ORG',
        recipient: recipientText || orgName,
        commencementDate: commencementDate || docDate,
        paymentTerms,
        taxTreatment,
        recurringRate: workerRate,
        stickerUnitPrice,
        initialWorkers: quoteCalculations.workers,
        initialStickers: quoteCalculations.stickers
      }, settings);
    }

    if (activeFamily.id === 'workforce-invoice') {
      const now = new Date();
      const monthStart = new Date(now.getFullYear(), now.getMonth(), 1).toISOString().slice(0, 10);
      const monthEnd = new Date(now.getFullYear(), now.getMonth() + 1, 0).toISOString().slice(0, 10);
      return buildWorkforceFinancialDocument({
        kind: 'invoice',
        reference: docReference,
        date: docDate,
        organizationReference: selectedOrgId || 'CLIENT-ORG',
        recipient: recipientText || orgName,
        commencementDate: commencementDate || monthStart,
        paymentTerms,
        taxTreatment,
        billingSnapshot: {
          reference: `SNAP-${docReference}`,
          organizationReference: selectedOrgId || 'CLIENT-ORG',
          periodStart: monthStart,
          periodEnd: monthEnd,
          cutoffRule: billingCutoff,
          cutoffAt: new Date(Date.now() - 3600000).toISOString(),
          confirmedAt: new Date().toISOString(),
          billableWorkers: quoteCalculations.workers,
          unitRate: workerRate
        }
      }, settings);
    }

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

    // Standard Legal Masters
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
        organization_privacy_contact: `${clientSignatory} (${org?.contact_email || 'privacy@client.com'})`,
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
        agreement_start_date: commencementDate || docDate,
        agreement_end_date: new Date(new Date(docDate).setFullYear(new Date(docDate).getFullYear() + 1)).toISOString().slice(0, 10),
        service_scope: 'Workforce emergency QR platform, medical profile hosting, and safety sticker management',
        support_terms: supportTerms,
        support_contact: supportContact,
        privacy_notice_version: '1.0.0',
        processing_schedule: 'Collection, validation, emergency profile hosting, and emergency QR scanning',
        hosting_and_subprocessors: 'Supabase PostgreSQL (Singapore/Southeast Asia), Resend (Transactional alerts), Vercel infrastructure',
        cross_border_details: 'Secure cloud hosting infrastructure with strict data isolation and TLS 1.3 encryption',
        retention_schedule: 'Duration of client agreement plus 7 years statutory accounting record retention',
        qr_sticker_quantity: String(quoteCalculations.stickers),
        worker_profiles_provisioned: String(quoteCalculations.workers),
        activation_status: 'Pre-issuance checking',
        delivery_date: docDate,
        outstanding_issues: 'None',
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

    // Generic fallback document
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
      setNoticeMsg('Document compiled and ready for preview.');
    } catch (e: any) {
      setErrorMsg(e.message || 'Error compiling preview');
    }
  };

  // Save Draft Snapshot
  const handleSaveDraft = async () => {
    setIsBusy(true);
    setErrorMsg('');
    setNoticeMsg('');
    try {
      const doc = constructDocument();
      const headers = {
        ...(await db.getAuthHeaders()),
        'Content-Type': 'application/json'
      };

      const res = await fetch('/api/admin/documents', {
        method: 'POST',
        headers,
        body: JSON.stringify(doc)
      });

      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || 'Failed to save document snapshot');
      }

      setSavedSnapshotId(data.id);
      setPreviewSnapshot(data.snapshot);
      setNoticeMsg(`Document saved as immutable draft snapshot (${data.id.slice(0, 8)}).`);

      // Refresh list
      void loadData();
    } catch (e: any) {
      setErrorMsg(e.message || 'Error saving document snapshot');
    } finally {
      setIsBusy(false);
    }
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
      const d = snap.document;

      // Find matching family
      const fam = documentFamilies.find(f => f.title === d.title || f.kind === d.kind) || documentFamilies[0];
      setSelectedFamilyId(fam.id);
      setDocReference(`${d.reference}-REV`);
      setDocDate(new Date().toISOString().slice(0, 10));
      setRecipientText(d.recipient);
      setClauses(d.sections.map(s => ({ heading: s.heading, paragraphs: [...s.paragraphs] })));
      setCustomizedClauses(true);

      if (d.legal?.organizationId) {
        setSelectedOrgId(d.legal.organizationId);
      } else if (d.workforce?.organizationReference) {
        setSelectedOrgId(d.workforce.organizationReference);
      }

      setPreviewSnapshot(snap);
      setActiveTab('create');
      setNoticeMsg(`Loaded snapshot ${d.reference}. Generated new revision reference ${d.reference}-REV.`);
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

  // Dashboard Stats
  const stats = useMemo(() => {
    const total = documents.length;
    const drafts = documents.filter(d => d.status === 'draft').length;
    const issued = documents.filter(d => d.status === 'issued' || d.status === 'legal_approved').length;
    return { total, drafts, issued, templates: documentFamilies.length, companies: organizations.length };
  }, [documents, organizations]);

  return (
    <div className="space-y-6">
      {/* Document Centre Top Header */}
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
            onClick={() => setActiveTab('create')}
            className="flex items-center gap-2 rounded-2xl bg-gradient-to-r from-red-600 to-red-700 px-4 py-2.5 text-xs font-bold text-white shadow-lg shadow-red-600/30 hover:from-red-500 hover:to-red-600 transition"
          >
            <PlusCircle size={16} />
            <span>New Document</span>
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
          { id: 'dashboard' as const, label: 'Dashboard', icon: Sliders, badge: undefined },
          { id: 'create' as const, label: 'Create Document', icon: PlusCircle, badge: undefined },
          { id: 'saved' as const, label: 'Saved Documents', icon: FolderOpen, badge: documents.length },
          { id: 'companies' as const, label: 'Company Information', icon: Building2, badge: organizations.length },
          { id: 'templates' as const, label: 'Document Templates', icon: BookOpen, badge: documentFamilies.length },
          { id: 'settings' as const, label: 'Corporate Settings', icon: Settings, badge: undefined }
        ].map(tab => {
          const Icon = tab.icon;
          const isActive = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`flex items-center gap-2 rounded-2xl px-4 py-2.5 text-xs font-bold transition ${
                isActive
                  ? 'bg-red-600 text-white shadow-lg shadow-red-600/20'
                  : 'bg-slate-900/80 text-white/70 hover:bg-slate-800 hover:text-white border border-white/5'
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

      {/* Status & Error Alerts */}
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
          {/* Metrics Grid */}
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
            <div className="rounded-3xl border border-white/10 bg-slate-900/60 p-5 shadow-lg">
              <span className="text-[10px] font-mono uppercase tracking-widest text-slate-400">Total Saved</span>
              <div className="mt-2 text-3xl font-extrabold text-white">{stats.total}</div>
              <p className="mt-1 text-xs text-slate-500">Immutable document snapshots</p>
            </div>
            <div className="rounded-3xl border border-white/10 bg-slate-900/60 p-5 shadow-lg">
              <span className="text-[10px] font-mono uppercase tracking-widest text-amber-400">Active Drafts</span>
              <div className="mt-2 text-3xl font-extrabold text-amber-400">{stats.drafts}</div>
              <p className="mt-1 text-xs text-slate-500">Editable proposal snapshots</p>
            </div>
            <div className="rounded-3xl border border-white/10 bg-slate-900/60 p-5 shadow-lg">
              <span className="text-[10px] font-mono uppercase tracking-widest text-emerald-400">Approved / Issued</span>
              <div className="mt-2 text-3xl font-extrabold text-emerald-400">{stats.issued}</div>
              <p className="mt-1 text-xs text-slate-500">Official execution records</p>
            </div>
            <div className="rounded-3xl border border-white/10 bg-slate-900/60 p-5 shadow-lg">
              <span className="text-[10px] font-mono uppercase tracking-widest text-blue-400">Document Masters</span>
              <div className="mt-2 text-3xl font-extrabold text-blue-400">{stats.templates}</div>
              <p className="mt-1 text-xs text-slate-500">Prewritten legal & commercial families</p>
            </div>
            <div className="rounded-3xl border border-white/10 bg-slate-900/60 p-5 shadow-lg">
              <span className="text-[10px] font-mono uppercase tracking-widest text-purple-400">Client Companies</span>
              <div className="mt-2 text-3xl font-extrabold text-purple-400">{stats.companies}</div>
              <p className="mt-1 text-xs text-slate-500">Registered B2B organizations</p>
            </div>
          </div>

          {/* Letterhead Verification & Quick Action Grid */}
          <div className="grid gap-6 lg:grid-cols-3">
            {/* Corporate Identity Card */}
            <div className="rounded-3xl border border-white/10 bg-slate-900/60 p-6 shadow-xl space-y-4">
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
            <div className="lg:col-span-2 rounded-3xl border border-white/10 bg-slate-900/60 p-6 shadow-xl space-y-4">
              <h3 className="text-sm font-bold text-white flex items-center gap-2">
                <Sparkles className="text-amber-400" size={18} />
                Generate Business Documents
              </h3>
              <p className="text-xs text-slate-400">
                Instantly start creating standardized, professional commercial and legal contracts with auto-filled corporate details.
              </p>
              <div className="grid gap-3 sm:grid-cols-2">
                {[
                  { id: 'commercial-quotation', title: 'Commercial Quotation', desc: 'RM5 stickers + RM3.99/mo subscription proposal' },
                  { id: 'b2b-service-overview', title: 'B2B Service Overview', desc: 'Architecture, QR workflow, and PDPA compliance' },
                  { id: 'jaga-b2b-service', title: 'Master Service Agreement', desc: 'Full 12-month commercial terms and service scope' },
                  { id: 'jaga-mutual-nda', title: 'Mutual NDA', desc: 'Reciprocal confidentiality and trade secret protection' },
                  { id: 'jaga-worker-privacy-en', title: 'Worker Privacy Notice', desc: 'Statutory PDPA 2010 worker emergency notice' },
                  { id: 'jaga-worker-consent', title: 'Worker Consent Form', desc: 'Medical information and public QR disclosure choices' }
                ].map(item => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      setSelectedFamilyId(item.id);
                      setActiveTab('create');
                    }}
                    className="flex flex-col text-left rounded-2xl border border-white/5 bg-slate-950/60 p-3.5 hover:border-red-500/50 hover:bg-slate-950 transition group"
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

          {/* Recent Documents Table */}
          <div className="rounded-3xl border border-white/10 bg-slate-900/60 p-6 shadow-xl space-y-4">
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
                <span>View all ({documents.length})</span>
                <ChevronRight size={14} />
              </button>
            </div>

            {documents.length === 0 ? (
              <div className="text-center py-8 text-slate-500 text-xs">
                No documents saved yet. Click "New Document" above to generate your first draft.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-white/10 text-[10px] uppercase font-mono tracking-wider text-slate-400">
                    <tr>
                      <th className="pb-3 font-semibold">Reference</th>
                      <th className="pb-3 font-semibold">Document Title</th>
                      <th className="pb-3 font-semibold">Recipient / Company</th>
                      <th className="pb-3 font-semibold">Status</th>
                      <th className="pb-3 font-semibold">Date Created</th>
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
                          <span className={`inline-flex items-center rounded-full px-2 py-0.5 text-[10px] font-mono ${
                            doc.status === 'issued' ? 'bg-emerald-500/20 text-emerald-400' :
                            doc.status === 'legal_approved' ? 'bg-purple-500/20 text-purple-400' :
                            doc.status === 'review_requested' ? 'bg-blue-500/20 text-blue-400' :
                            'bg-amber-500/20 text-amber-300'
                          }`}>
                            {doc.status || 'draft'}
                          </span>
                        </td>
                        <td className="py-3 text-slate-400">{doc.created_at ? doc.created_at.slice(0, 10) : '—'}</td>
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
      {/* 2. CREATE DOCUMENT AREA */}
      {/* ========================================================================= */}
      {activeTab === 'create' && (
        <div className="grid gap-6 lg:grid-cols-12">
          {/* Left Form Controls (7 cols) */}
          <div className="lg:col-span-7 space-y-6">
            <div className="rounded-3xl border border-white/10 bg-slate-900/80 p-6 shadow-2xl space-y-5">
              <div className="border-b border-white/10 pb-4">
                <span className="text-[10px] font-mono uppercase tracking-widest text-red-400">Step 1</span>
                <h2 className="text-xl font-bold text-white mt-1">Select Document Family</h2>
                <p className="text-xs text-slate-400 mt-1">
                  Choose from 12 official JAGA commercial quotations, legal agreements, worker notices, and operational forms.
                </p>
              </div>

              {/* Template Category Selector */}
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="sm:col-span-2">
                  <label className={labelClasses}>Document Template</label>
                  <select
                    className={inputClasses}
                    value={selectedFamilyId}
                    onChange={e => setSelectedFamilyId(e.target.value)}
                  >
                    <optgroup label="Commercial & Quotations">
                      {documentFamilies.filter(f => f.category === 'commercial').map(f => (
                        <option key={f.id} value={f.id}>{f.title} · {f.version}</option>
                      ))}
                    </optgroup>
                    <optgroup label="Legal Master Agreements">
                      {documentFamilies.filter(f => f.category === 'legal').map(f => (
                        <option key={f.id} value={f.id}>{f.title} · {f.version}</option>
                      ))}
                    </optgroup>
                    <optgroup label="Worker Privacy & Consent">
                      {documentFamilies.filter(f => f.category === 'privacy').map(f => (
                        <option key={f.id} value={f.id}>{f.title} · {f.version}</option>
                      ))}
                    </optgroup>
                    <optgroup label="Operations & Handover">
                      {documentFamilies.filter(f => f.category === 'operations').map(f => (
                        <option key={f.id} value={f.id}>{f.title} · {f.version}</option>
                      ))}
                    </optgroup>
                  </select>
                </div>
              </div>

              {/* Active Family Description */}
              <div className="rounded-2xl border border-white/5 bg-slate-950/60 p-4 text-xs space-y-1.5">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-white">{activeFamily.title}</span>
                  <span className="font-mono text-[10px] px-2 py-0.5 rounded-full bg-red-500/10 text-red-300">
                    Version {activeFamily.version}
                  </span>
                </div>
                <p className="text-slate-400">{activeFamily.description}</p>
              </div>

              {/* Step 2: Company Selection */}
              <div className="border-t border-white/10 pt-5 space-y-4">
                <span className="text-[10px] font-mono uppercase tracking-widest text-red-400">Step 2</span>
                <h3 className="text-base font-bold text-white">Client Company / Organization</h3>

                <div className="grid gap-4 sm:grid-cols-2">
                  <div>
                    <label className={labelClasses}>Select Organization</label>
                    <select
                      className={inputClasses}
                      value={selectedOrgId}
                      onChange={e => applyOrganization(e.target.value)}
                    >
                      <option value="">Custom / Prospective Customer</option>
                      {organizations.map(org => (
                        <option key={org.id} value={org.id}>{org.name}</option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className={labelClasses}>Document Language</label>
                    <select
                      className={inputClasses}
                      value={docLanguage}
                      onChange={e => setDocLanguage(e.target.value as 'en' | 'bm')}
                    >
                      <option value="en">English (Official Commercial)</option>
                      <option value="bm">Bahasa Melayu (Rasmi)</option>
                    </select>
                  </div>
                </div>

                <div>
                  <label className={labelClasses}>Recipient Details (Name, SSM, Address, Contact)</label>
                  <textarea
                    rows={3}
                    className={inputClasses}
                    value={recipientText}
                    onChange={e => setRecipientText(e.target.value)}
                    placeholder="Enter customer company name, registration number, address, and attention..."
                  />
                </div>

                <div>
                  <label className={labelClasses}>Customer Organization SSM / Registration Number</label>
                  <input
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
                    placeholder="e.g. 202503028247 (003692557-X) for SPS, or customer SSM..."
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

              {/* Step 3: Terms & Reference */}
              <div className="border-t border-white/10 pt-5 space-y-4">
                <span className="text-[10px] font-mono uppercase tracking-widest text-red-400">Step 3</span>
                <h3 className="text-base font-bold text-white">Commercial & Operational Terms</h3>

                <div className="grid gap-4 sm:grid-cols-3">
                  <div>
                    <label className={labelClasses}>Document Reference</label>
                    <input
                      type="text"
                      className={inputClasses}
                      value={docReference}
                      onChange={e => setDocReference(e.target.value)}
                    />
                  </div>
                  <div>
                    <label className={labelClasses}>Document Date</label>
                    <input
                      type="date"
                      className={inputClasses}
                      value={docDate}
                      onChange={e => setDocDate(e.target.value)}
                    />
                  </div>
                  <div>
                    <label className={labelClasses}>Commencement Date</label>
                    <input
                      type="date"
                      className={inputClasses}
                      value={commencementDate}
                      onChange={e => setCommencementDate(e.target.value)}
                    />
                  </div>
                </div>

                {/* Financial Quotation / Invoice Inputs */}
                {(activeFamily.kind === 'quotation' || activeFamily.kind === 'invoice' || activeFamily.id === 'b2b-service-overview') && (
                  <div className="rounded-2xl border border-white/10 bg-slate-950/60 p-4 space-y-4">
                    <span className="text-xs font-bold text-amber-300 flex items-center gap-1.5">
                      <DollarSign size={14} /> Pricing & Quantities
                    </span>

                    <div className="grid gap-3 sm:grid-cols-4">
                      <div>
                        <label className={labelClasses}>Worker Rate (RM/mo)</label>
                        <input
                          type="number"
                          step="0.01"
                          className={inputClasses}
                          value={workerRate}
                          onChange={e => setWorkerRate(e.target.value)}
                        />
                      </div>
                      <div>
                        <label className={labelClasses}>Sticker Price (RM)</label>
                        <input
                          type="number"
                          step="0.01"
                          className={inputClasses}
                          value={stickerUnitPrice}
                          onChange={e => setStickerUnitPrice(e.target.value)}
                        />
                      </div>
                      <div>
                        <label className={labelClasses}>Worker Count</label>
                        <input
                          type="number"
                          className={inputClasses}
                          value={initialWorkers}
                          onChange={e => setInitialWorkers(e.target.value)}
                        />
                      </div>
                      <div>
                        <label className={labelClasses}>Sticker Count</label>
                        <input
                          type="number"
                          className={inputClasses}
                          value={initialStickers}
                          onChange={e => setInitialStickers(e.target.value)}
                        />
                      </div>
                    </div>

                    {/* Calculated Summary Box */}
                    <div className="rounded-xl border border-white/5 bg-slate-900/60 p-3 text-xs space-y-1">
                      <div className="flex justify-between text-slate-400">
                        <span>Physical QR Stickers ({quoteCalculations.stickers} × RM {quoteCalculations.sRate.toFixed(2)}):</span>
                        <span className="font-mono text-white">RM {quoteCalculations.stickerTotal.toFixed(2)}</span>
                      </div>
                      <div className="flex justify-between text-slate-400">
                        <span>Initial Monthly Subscription ({quoteCalculations.workers} × RM {quoteCalculations.wRate.toFixed(2)}/mo):</span>
                        <span className="font-mono text-white">RM {quoteCalculations.workerTotal.toFixed(2)}</span>
                      </div>
                      <div className="flex justify-between border-t border-white/10 pt-1 font-bold text-white">
                        <span>Total Initial Proposal (RM):</span>
                        <span className="font-mono text-emerald-400">RM {quoteCalculations.subtotal.toFixed(2)}</span>
                      </div>
                    </div>
                  </div>
                )}

                <div className="grid gap-4 sm:grid-cols-2">
                  <div>
                    <label className={labelClasses}>Worksite / Project Name</label>
                    <input
                      type="text"
                      className={inputClasses}
                      value={worksiteName}
                      placeholder="e.g. Pasir Gudang Terminal, Site Alpha"
                      onChange={e => setWorksiteName(e.target.value)}
                    />
                  </div>
                  <div>
                    <label className={labelClasses}>Payment Terms</label>
                    <input
                      type="text"
                      className={inputClasses}
                      value={paymentTerms}
                      onChange={e => setPaymentTerms(e.target.value)}
                    />
                  </div>
                </div>
              </div>

              {/* Step 4: Clauses Customizer */}
              <div className="border-t border-white/10 pt-5 space-y-4">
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
                    <details key={idx} className="rounded-2xl border border-white/10 bg-slate-950/60 p-3.5">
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
                    <span>Add Custom Section</span>
                  </button>
                </div>
              </div>

              {/* Step 5: Signatures & Action Toolbar */}
              <div className="border-t border-white/10 pt-5 space-y-4">
                <span className="text-[10px] font-mono uppercase tracking-widest text-red-400">Step 5</span>
                <h3 className="text-base font-bold text-white">Signatures & Actions</h3>

                <div className="grid gap-4 sm:grid-cols-2">
                  <div>
                    <label className={labelClasses}>Jaga Signatory</label>
                    <input
                      type="text"
                      className={inputClasses}
                      value={jagaSignatory}
                      onChange={e => setJagaSignatory(e.target.value)}
                    />
                  </div>
                  <div>
                    <label className={labelClasses}>Client Authorized Signatory</label>
                    <input
                      type="text"
                      className={inputClasses}
                      value={clientSignatory}
                      onChange={e => setClientSignatory(e.target.value)}
                    />
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-3 pt-2">
                  <button
                    type="button"
                    onClick={handlePreview}
                    className="flex-1 flex items-center justify-center gap-2 rounded-2xl border border-white/10 bg-white/5 py-3 text-xs font-bold text-white hover:bg-white/10 transition shadow-lg"
                  >
                    <Eye size={16} />
                    <span>Preview Document</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleSaveDraft}
                    disabled={isBusy}
                    className="flex-1 flex items-center justify-center gap-2 rounded-2xl bg-red-600 py-3 text-xs font-bold text-white hover:bg-red-500 transition shadow-lg shadow-red-600/30 disabled:opacity-50"
                  >
                    <CheckCircle2 size={16} />
                    <span>{isBusy ? 'Saving...' : 'Save Draft Snapshot'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleDownloadPdf}
                    disabled={isBusy}
                    className="flex items-center justify-center gap-2 rounded-2xl border border-red-500/50 bg-red-950/30 px-5 py-3 text-xs font-bold text-red-300 hover:bg-red-900/50 transition disabled:opacity-50"
                  >
                    <Download size={16} />
                    <span>Export PDF</span>
                  </button>
                </div>
              </div>
            </div>
          </div>

          {/* Right Live A4 Preview Surface (5 cols) */}
          <div className="lg:col-span-5 space-y-4">
            <div className="sticky top-6 rounded-3xl border border-white/10 bg-slate-900/80 p-5 shadow-2xl">
              <div className="flex items-center justify-between border-b border-white/10 pb-3 mb-4">
                <span className="text-xs font-bold text-white flex items-center gap-2">
                  <FileText className="text-red-400" size={16} />
                  Live A4 Document Preview
                </span>
                <span className="text-[10px] font-mono text-slate-400">
                  {previewSnapshot ? 'Rendered' : 'Pending Preview'}
                </span>
              </div>

              {previewSnapshot ? (
                <CorporateDocumentPreview snapshot={previewSnapshot} controls={true} />
              ) : (
                <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-white/10 bg-slate-950/40 py-24 px-6 text-center text-slate-500">
                  <FileText size={40} className="text-white/20 mb-3" />
                  <p className="text-xs font-semibold text-slate-400">Preview not yet generated</p>
                  <p className="text-[11px] text-slate-500 mt-1 max-w-xs">
                    Click "Preview Document" to compile the document into an authentic paginated A4 sheet with official letterhead.
                  </p>
                  <button
                    type="button"
                    onClick={handlePreview}
                    className="mt-4 rounded-xl bg-white/5 px-4 py-2 text-xs font-bold text-white hover:bg-white/10 transition"
                  >
                    Generate Preview Now
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* 3. SAVED DOCUMENTS AREA */}
      {/* ========================================================================= */}
      {activeTab === 'saved' && (
        <div className="space-y-6">
          {/* Search & Filter Toolbar */}
          <div className="rounded-3xl border border-white/10 bg-slate-900/80 p-5 shadow-xl space-y-4">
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
                </select>
              </div>
            </div>
          </div>

          {/* Documents Table */}
          <div className="rounded-3xl border border-white/10 bg-slate-900/80 p-6 shadow-xl space-y-4">
            <div className="flex items-center justify-between border-b border-white/10 pb-4">
              <div>
                <h3 className="text-base font-bold text-white">Immutable Document Snapshots</h3>
                <p className="text-xs text-slate-400">
                  Showing {filteredDocuments.length} of {documents.length} preserved snapshots. Historical versions are permanent.
                </p>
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
                      <th className="pb-3 font-semibold">Document Title</th>
                      <th className="pb-3 font-semibold">Company / Recipient</th>
                      <th className="pb-3 font-semibold">Kind</th>
                      <th className="pb-3 font-semibold">Status</th>
                      <th className="pb-3 font-semibold">Date Saved</th>
                      <th className="pb-3 font-semibold text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/5 text-slate-300">
                    {filteredDocuments.map(doc => (
                      <tr key={doc.id} className="hover:bg-white/[0.02] transition">
                        <td className="py-3.5 font-mono font-bold text-white">{doc.reference}</td>
                        <td className="py-3.5 font-semibold text-slate-200">{doc.title || doc.kind}</td>
                        <td className="py-3.5 max-w-[200px] truncate text-slate-400">{doc.recipient ? doc.recipient.split('\n')[0] : '—'}</td>
                        <td className="py-3.5 capitalize text-slate-400">{doc.kind}</td>
                        <td className="py-3.5">
                          <span className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-[10px] font-mono ${
                            doc.status === 'issued' ? 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/30' :
                            doc.status === 'legal_approved' ? 'bg-purple-500/20 text-purple-400 border border-purple-500/30' :
                            doc.status === 'review_requested' ? 'bg-blue-500/20 text-blue-400 border border-blue-500/30' :
                            'bg-amber-500/20 text-amber-300 border border-amber-500/30'
                          }`}>
                            {doc.status || 'draft'}
                          </span>
                        </td>
                        <td className="py-3.5 font-mono text-slate-400">{doc.created_at ? doc.created_at.slice(0, 10) : '—'}</td>
                        <td className="py-3.5 text-right">
                          <div className="flex items-center justify-end gap-2">
                            <button
                              type="button"
                              onClick={() => handleReviseSaved(doc.id)}
                              className="rounded-xl border border-white/10 bg-white/5 px-3 py-1.5 text-xs font-semibold text-white hover:bg-white/10 transition"
                            >
                              Revise / Clone
                            </button>
                            <button
                              type="button"
                              onClick={async () => {
                                const headers = await db.getAuthHeaders();
                                const r = await fetch(`/api/admin/documents/${doc.id}`, { headers });
                                const d = await r.json();
                                if (d.success) downloadCorporatePdfs([d.snapshot], `${doc.reference}.pdf`);
                              }}
                              className="rounded-xl border border-red-500/30 bg-red-950/40 px-2.5 py-1.5 text-xs font-semibold text-red-300 hover:bg-red-900/60 transition"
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
          <div className="rounded-3xl border border-white/10 bg-slate-900/80 p-6 shadow-xl">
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
                  const companyDocs = documents.filter(d => d.organizationId === org.id);
                  return (
                    <div
                      key={org.id}
                      className="rounded-2xl border border-white/10 bg-slate-950/60 p-5 space-y-4 hover:border-purple-500/40 transition shadow-lg flex flex-col justify-between"
                    >
                      <div className="space-y-2">
                        <div className="flex items-center justify-between">
                          <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-purple-500/10 text-purple-300 border border-purple-500/20">
                            {org.category || 'Enterprise'}
                          </span>
                          <span className="text-xs text-slate-400 font-mono">
                            {companyDocs.length} doc{companyDocs.length === 1 ? '' : 's'}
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
                          applyOrganization(org.id);
                          setActiveTab('create');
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
          <div className="rounded-3xl border border-white/10 bg-slate-900/80 p-6 shadow-xl">
            <div className="border-b border-white/10 pb-4 mb-6">
              <h3 className="text-base font-bold text-white flex items-center gap-2">
                <BookOpen className="text-blue-400" size={20} />
                JAGA Standard Document Library (12 Families)
              </h3>
              <p className="text-xs text-slate-400 mt-1">
                Standardized business contracts, privacy forms, and operational notices compliant with Malaysian law and PDPA 2010.
              </p>
            </div>

            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {documentFamilies.map(fam => (
                <div
                  key={fam.id}
                  className="rounded-2xl border border-white/10 bg-slate-950/60 p-5 space-y-4 hover:border-blue-500/40 transition shadow-lg flex flex-col justify-between"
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
                        setSelectedFamilyId(fam.id);
                        setActiveTab('create');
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
          <div className="rounded-3xl border border-white/10 bg-slate-900/80 p-6 shadow-xl space-y-6">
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
                  setNoticeMsg('Corporate settings saved successfully to production storage.');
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
                  <label className={labelClasses}>Registered Business Name</label>
                  <input
                    type="text"
                    className={inputClasses}
                    value={settings.businessName}
                    onChange={e => setSettings({ ...settings, businessName: e.target.value })}
                  />
                </div>
                <div>
                  <label className={labelClasses}>JAGA SSM Registration Number (Issuer)</label>
                  <input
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
                  <label className={labelClasses}>Proprietor Full Name</label>
                  <input
                    type="text"
                    className={inputClasses}
                    value={settings.proprietorName}
                    onChange={e => setSettings({ ...settings, proprietorName: e.target.value })}
                  />
                </div>
                <div>
                  <label className={labelClasses}>Authorized Signatory</label>
                  <input
                    type="text"
                    className={inputClasses}
                    value={settings.signatory}
                    onChange={e => setSettings({ ...settings, signatory: e.target.value })}
                  />
                </div>
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label className={labelClasses}>Signatory Designation</label>
                  <input
                    type="text"
                    className={inputClasses}
                    value={settings.signatoryDesignation}
                    onChange={e => setSettings({ ...settings, signatoryDesignation: e.target.value })}
                  />
                </div>
                <div>
                  <label className={labelClasses}>Registration Expiry Date</label>
                  <input
                    type="date"
                    className={inputClasses}
                    value={settings.registrationExpiry}
                    onChange={e => setSettings({ ...settings, registrationExpiry: e.target.value })}
                  />
                </div>
              </div>

              <div>
                <label className={labelClasses}>Registered Corporate Address</label>
                <textarea
                  rows={3}
                  className={inputClasses}
                  value={settings.address}
                  onChange={e => setSettings({ ...settings, address: e.target.value })}
                />
              </div>

              <div className="grid gap-4 sm:grid-cols-3">
                <div>
                  <label className={labelClasses}>Official Email</label>
                  <input
                    type="email"
                    className={inputClasses}
                    value={settings.email}
                    onChange={e => setSettings({ ...settings, email: e.target.value })}
                  />
                </div>
                <div>
                  <label className={labelClasses}>Telephone</label>
                  <input
                    type="text"
                    className={inputClasses}
                    value={settings.telephone}
                    onChange={e => setSettings({ ...settings, telephone: e.target.value })}
                  />
                </div>
                <div>
                  <label className={labelClasses}>Website</label>
                  <input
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
        </div>
      )}
    </div>
  );
}
