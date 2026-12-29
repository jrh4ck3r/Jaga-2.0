import { parseAdminIntent, parseRouteIntent } from './lib/routeIntent';
import React, { useState, useEffect, useRef } from 'react';
import { motion, AnimatePresence, useScroll, useSpring } from 'motion/react';
import {
  ShieldAlert,
  PhoneCall,
  QrCode,
  UserCheck,
  FileText,
  Edit3,
  Download,
  MapPin,
  AlertTriangle,
  Heart,
  Globe,
  Check,
  ExternalLink,
  LogOut,
  Clock,
  Activity,
  Menu,
  X,
  UserPlus,
  Lock,
  Copy,
  CheckCircle,
  Sparkles,
  Wand2,
  BookOpen,
  ArrowRight,
  ShoppingBag,
  Tag,
  Smartphone,
  CheckCircle2,
  Twitter,
  Linkedin,
  Instagram,
  Mail,
  Shield,
  Zap,
  Award,
  Users,
  Search,
  PlusCircle,
  PackageCheck,
  CreditCard,
  Layers,
  Settings,
  Eye,
  Filter,
  RefreshCw,
  Power,
  ShieldOff,
  ShieldCheck,
  XCircle,
  AlertCircle,
  Trash2,
  Building2,
  HardHat,
  Truck,
  Briefcase,
  RotateCcw,
  UserX,
  Printer,
  Crown,
  ChevronDown,
  ArrowUpRight,
  Send
} from 'lucide-react';
import { SpotlightCard } from './components/SpotlightCard';
import { WorkforceSafetyCalculator } from './components/WorkforceSafetyCalculator';
import {
  B2B_PLANS,
  B2BBillingCycle,
  B2B_CONTACT,
  getB2BWhatsAppUrl,
  getB2BMailtoUrl
} from '../shared/b2bPricing';
import QRCode from 'qrcode';
import { db, getSupabase } from './lib/db';
import { AdminPagination } from './components/AdminPagination';
import { watchAdminSession } from './lib/adminSession';
import { subscriptionGraceRemaining } from '../shared/subscriptionPolicy';
import ChipPaymentStatus, { startChipCheckout, startChipStickerCheckout } from './components/ChipPaymentStatus';
import { getT, Language } from './lib/translations';
import { User, Profile, VisibleFieldsConfig, EmergencyContact, Scan, Sticker, Order, Subscription, AdminOverviewStats, Organization, Quotation, FieldCollectionRecord } from './types';
const PrivacyNotice = React.lazy(() => import('./components/PrivacyNotice').then(m => ({ default: m.PrivacyNotice })));
const TermsOfService = React.lazy(() => import('./components/TermsOfService').then(m => ({ default: m.TermsOfService })));
const CodeSlots = React.lazy(() => import('./components/CodeSlots'));
const Hyperspeed = React.lazy(() => import('./components/Hyperspeed'));
const FieldCollectPage = React.lazy(() => import('./components/FieldCollectPage').then(m => ({ default: m.FieldCollectPage })));
const AdminOrganizationsView = React.lazy(() => import('./components/AdminOrganizationsView').then(m => ({ default: m.AdminOrganizationsView })));
const AdminReviewQueueView = React.lazy(() => import('./components/AdminReviewQueueView').then(m => ({ default: m.AdminReviewQueueView })));
const AdminStickerLookupView = React.lazy(() => import('./components/AdminStickerLookupView').then(m => ({ default: m.AdminStickerLookupView })));
const AdminB2CPrintQueueView = React.lazy(() => import('./components/AdminB2CPrintQueueView').then(m => ({ default: m.AdminB2CPrintQueueView })));
const MasterControlView = React.lazy(() => import('./components/MasterControlView').then(m => ({ default: m.MasterControlView })));
const WorkforcePortalPage = React.lazy(() => import('./components/workforce/WorkforcePortalPage').then(m => ({ default: m.WorkforcePortalPage })));
const SiteQuickReportPage = React.lazy(() => import('./components/workforce/SiteQuickReportPage').then(m => ({ default: m.SiteQuickReportPage })));
const FaqSection = React.lazy(() => import('./components/FaqSection').then(m => ({ default: m.FaqSection })));
const DaylightQrSculptureCanvas = React.lazy(() => import('./components/DaylightQrSculptureCanvas'));
const SentinelTriageStage3D = React.lazy(() => import('./components/SentinelTriageStage3D'));
import { B2BWorkflowPipeline, B2BSectorMarquee } from './components/B2BMotionPipeline';
import { HoloQrPreviewCard } from './components/HoloQrPreviewCard';
import { BorderFlashlightObserver } from './components/BorderFlashlightObserver';
import { ScrollSignalDivider, PublicPageTransition, ClosingConversionStage } from './components/ScrollFlowPrimitives';
import { AnimatedContent, BlurText, BorderGlow, CountUp, GlareHover, TiltedCard } from './components/reactbits';
import { B2CStickerCard, generateB2CStickerPrintHtml } from './components/B2CStickerCard';


const TikTokIcon = ({ size = 13, className = '' }: { size?: number; className?: string }) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 24 24"
    fill="currentColor"
    className={className}
    aria-hidden="true"
  >
    <path d="M19.59 6.69a4.83 4.83 0 0 1-3.77-4.25V2h-3.45v13.67a2.89 2.89 0 0 1-5.2 1.74 2.89 2.89 0 0 1 2.31-4.64c.298-.002.595.042.88.13V9.4a6.33 6.33 0 0 0-1-.08A6.34 6.34 0 0 0 3 15.66a6.34 6.34 0 0 0 10.82 4.46 6.27 6.27 0 0 0 1.93-4.49V8.78a8.17 8.17 0 0 0 4.84 1.57v-3.44a4.85 4.85 0 0 1-1-.22z" />
  </svg>
);

const HYPERSPEED_OPTIONS = {
  distortion: 'xyDistortion',
  length: 400,
  roadWidth: 9,
  islandWidth: 2,
  lanesPerRoad: 3,
  fov: 90,
  fovSpeedUp: 150,
  speedUp: 3,
  carLightsFade: 0.4,
  totalSideLightSticks: 50,
  lightPairsPerRoadWay: 30,
  shoulderLinesWidthPercentage: 0.05,
  brokenLinesWidthPercentage: 0.1,
  brokenLinesLengthPercentage: 0.5,
  lightStickWidth: [0.02, 0.05],
  lightStickHeight: [0.3, 0.7],
  movingAwaySpeed: [20, 50],
  movingCloserSpeed: [-150, -230],
  carLightsLength: [20, 80],
  carLightsRadius: [0.03, 0.08],
  carWidthPercentage: [0.1, 0.5],
  carShiftX: [-0.5, 0.5],
  carFloorSeparation: [0, 0.1],
  colors: {
    roadColor: 0x070a12,
    islandColor: 0x0a0f1d,
    background: 0x070a12,
    shoulderLines: 0xff2a2a,
    brokenLines: 0x334155,
    leftCars: [0xff2a2a, 0xef4444, 0xd90429],
    rightCars: [0x03b3c3, 0x38bdf8, 0xffffff],
    sticks: 0x03b3c3
  }
};

const getInitialPage = () => {
  if (typeof window === 'undefined') return 'home';
  const intent = parseRouteIntent(new URL(window.location.href), 'initial');
  switch (intent.kind) {
    case 'admin': return intent.page === 'admin-master' ? 'admin-master' : 'admin-dashboard';
    case 'physical':
    case 'root':
    case 'unknown': return 'home';
    default: return intent.kind;
  }
};

export default function App() {
  const { scrollYProgress } = useScroll();
  const scrollFilamentScale = useSpring(scrollYProgress, { stiffness: 180, damping: 32, restDelta: 0.001 });
  const [chipPaymentId, setChipPaymentId] = useState(() => new URLSearchParams(window.location.search).get('payment'));
  const [lang, setLang] = useState<Language>(() => {
    const saved = localStorage.getItem('jaga_lang');
    return (saved === 'en' || saved === 'bm') ? saved : 'bm';
  });
  const [page, setPage] = useState<
    'home' | 'login' | 'register' | 'dashboard' | 'edit' | 'emergency' | 'activate' | 'shop' | 'privacy' | 'terms' | 'forgot-password' | 'reset-password' |
    'admin-dashboard' | 'admin-users' | 'admin-stickers' | 'admin-orders' | 'admin-subscriptions' |
    'admin-organizations' | 'admin-review' | 'admin-sticker-lookup' | 'admin-b2c-print' | 'admin-master' | 'field-collect' |
    'workforce' | 'site-report'
  >(getInitialPage);

  // Executive Master Admin State
  const [isMasterAdmin, setIsMasterAdmin] = useState<boolean>(false);
  const privilegeRevision = useRef(0);
  const accountRevision = useRef(0);
  const accountLoadRequired = useRef(false);

  // B2B Organizations, Workforce Safety Portal & Worksite Field Collection States
  const [adminOrganizations, setAdminOrganizations] = useState<Organization[]>([]);
  const [fieldCollectOrgId, setFieldCollectOrgId] = useState<string>('');
  const [adminReviewOrgId, setAdminReviewOrgId] = useState<string>('');
  const [workforceOrgId, setWorkforceOrgId] = useState<string | null>(null);
  const [siteReportCode, setSiteReportCode] = useState<string>('');
  const [hasWorkforceAccess, setHasWorkforceAccess] = useState<boolean>(false);

  // Auth state
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [contacts, setContacts] = useState<EmergencyContact[]>([]);
  const [scans, setScans] = useState<Scan[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [showDeactivateModal, setShowDeactivateModal] = useState<boolean>(false);
  const [isTogglingProfileStatus, setIsTogglingProfileStatus] = useState<boolean>(false);

  // PDPA Consent States
  const [regConsentMedical, setRegConsentMedical] = useState<boolean>(false);
  const [regConsentContacts, setRegConsentContacts] = useState<boolean>(false);
  const [editConsentContacts, setEditConsentContacts] = useState<boolean>(true);

  // Forms & Temp States
  const [loginEmail, setLoginEmail] = useState('');
  const [loginPassword, setLoginPassword] = useState('');
  const [regEmail, setRegEmail] = useState('');
  const [regPassword, setRegPassword] = useState('');
  const [regConfirmPassword, setRegConfirmPassword] = useState('');
  const [regFullName, setRegFullName] = useState('');
  const [regPhone, setRegPhone] = useState('');
  const [footerEnquiryEmail, setFooterEnquiryEmail] = useState('');

  // Edit Profile States
  const [editBloodType, setEditBloodType] = useState<Profile['blood_type']>('Unknown');
  const [editAllergies, setEditAllergies] = useState('');
  const [editConditions, setEditConditions] = useState('');
  const [editMedications, setEditMedications] = useState('');
  const [editOrganDonor, setEditOrganDonor] = useState(false);
  const [editDoctorContact, setEditDoctorContact] = useState('');
  const [editContacts, setEditContacts] = useState<EmergencyContact[]>([
    { id: '', profile_id: '', name: '', phone: '', relationship: '', priority_order: 1 },
    { id: '', profile_id: '', name: '', phone: '', relationship: '', priority_order: 2 },
    { id: '', profile_id: '', name: '', phone: '', relationship: '', priority_order: 3 }
  ]);

  // PIECE 1 State (PIN Activation & First-Time Subscription Gate)
  const [pinInput, setPinInput] = useState<string>('');
  const [pinStatus, setPinStatus] = useState<'idle' | 'error' | 'success'>('idle');
  const [useManualPinInput, setUseManualPinInput] = useState<boolean>(false);
  const [isActivating, setIsActivating] = useState<boolean>(false);
  const [activationStep, setActivationStep] = useState<'pin' | 'pdpa' | 'profile' | 'payment' | 'complete'>('pin');
  const [isUnactivatedScan, setIsUnactivatedScan] = useState<boolean>(false);
  const [isActivatingWithPayment, setIsActivatingWithPayment] = useState<boolean>(false);

  // PIECE 2 State (Shop)
  const [shopQuantity, setShopQuantity] = useState<number>(1);
  const [shopAddress, setShopAddress] = useState<string>('');
  const [isPurchasing, setIsPurchasing] = useState<boolean>(false);
  const [purchasedStickers, setPurchasedStickers] = useState<{ pin: string }[]>([]);

  // PIECE 5 State (Subscriptions)
  const [subscription, setSubscription] = useState<Subscription | null>(null);

  // Multi-Profile Family & Privacy States
  const [userProfiles, setUserProfiles] = useState<Profile[]>([]);
  const [selectedProfileId, setSelectedProfileId] = useState<string>('');
  const [editProfileLabel, setEditProfileLabel] = useState<string>('Me');
  const [editIsHidden, setEditIsHidden] = useState<boolean>(false);
  const [editVisibleFields, setEditVisibleFields] = useState<VisibleFieldsConfig>({
    blood_type: true,
    allergies: true,
    conditions: true,
    medications: true,
    organ_donor: true,
    contacts: true,
    medical_insurance: false,
    vehicle_insurance: false
  });
  const [activationTargetProfileId, setActivationTargetProfileId] = useState<string>('');

  // Feature 6: Optional Insurance Information States
  const [editMedInsuranceProvider, setEditMedInsuranceProvider] = useState<string>('');
  const [editMedInsurancePolicy, setEditMedInsurancePolicy] = useState<string>('');
  const [editMedInsuranceHotline, setEditMedInsuranceHotline] = useState<string>('');
  const [editVehInsuranceProvider, setEditVehInsuranceProvider] = useState<string>('');
  const [editVehInsurancePolicy, setEditVehInsurancePolicy] = useState<string>('');
  const [editVehInsuranceHotline, setEditVehInsuranceHotline] = useState<string>('');
  const [insuranceConsentChecked, setInsuranceConsentChecked] = useState<boolean>(false);

  // Sticker Deactivation Confirmation State
  const [deactivatingStickerId, setDeactivatingStickerId] = useState<string | null>(null);
  const [isDeactivatingSticker, setIsDeactivatingSticker] = useState<boolean>(false);

  // B2B Workforce Pricing Cycle Toggle (defaults to 12-Month Plan)
  const [b2bBillingCycle, setB2bBillingCycle] = useState<B2BBillingCycle>('12m');

  // B2C Plan Selection & Free Sticker Delivery Address
  const [selectedB2CPlan, setSelectedB2CPlan] = useState<'6_month' | '1_year'>('1_year');
  const [planShippingAddress, setPlanShippingAddress] = useState<string>('');
  const [isSubscribingPlan, setIsSubscribingPlan] = useState<boolean>(false);
  const [myOrders, setMyOrders] = useState<any[]>([]);
  const [adminOrderStatusFilter, setAdminOrderStatusFilter] = useState<string>('all');

  // Profile / Account Deletion Modal State
  const [deletingProfileId, setDeletingProfileId] = useState<string | null>(null);
  const [showDeleteAccountModal, setShowDeleteAccountModal] = useState<boolean>(false);
  const [deleteConfirmInput, setDeleteConfirmInput] = useState<string>('');
  const [isDeletingLifecycle, setIsDeletingLifecycle] = useState<boolean>(false);

  // Password Recovery States
  const [forgotEmail, setForgotEmail] = useState<string>('');
  const [forgotSubmitted, setForgotSubmitted] = useState<boolean>(false);
  const [forgotLoading, setForgotLoading] = useState<boolean>(false);
  const [resetPasswordVal, setResetPasswordVal] = useState<string>('');
  const [resetPasswordConfirm, setResetPasswordConfirm] = useState<string>('');
  const [resetLoading, setResetLoading] = useState<boolean>(false);
  const [resetSuccess, setResetSuccess] = useState<boolean>(false);

  // Emergency Profile Viewing State (Public scanning page)
  const [viewingProfileId, setViewingProfileId] = useState<string | null>(null);
  const [viewingProfile, setViewingProfile] = useState<Profile | null>(null);
  const [viewingContacts, setViewingContacts] = useState<EmergencyContact[]>([]);
  const [viewingUser, setViewingUser] = useState<User | null>(null);
  const [scanStatus, setScanStatus] = useState<{
    sending: boolean;
    sent: boolean;
    success: boolean;
    cooldown: boolean;
    message: string;
  }>({
    sending: false,
    sent: false,
    success: false,
    cooldown: false,
    message: ''
  });

  // ADMIN PANEL STATES
  const [adminStats, setAdminStats] = useState<AdminOverviewStats | null>(null);
  const [adminUserOffset, setAdminUserOffset] = useState(0);
  const [adminUserTotal, setAdminUserTotal] = useState(0);
  const [adminUsers, setAdminUsers] = useState<any[]>([]);
  const [adminUserSearch, setAdminUserSearch] = useState<string>('');
  const [adminQuickFind, setAdminQuickFind] = useState('');
  const adminRequestIds = useRef(new Map<string, string>());
  const [selectedAdminUserModal, setSelectedAdminUserModal] = useState<any | null>(null);
  const [adminUserToDelete, setAdminUserToDelete] = useState<any | null>(null);
  const [adminDeletePermanent, setAdminDeletePermanent] = useState<boolean>(false);
  const [adminDeleteReason, setAdminDeleteReason] = useState<string>('');
  const [adminDeleteConfirmText, setAdminDeleteConfirmText] = useState<string>('');
  const [isAdminActionProcessing, setIsAdminActionProcessing] = useState<boolean>(false);

  const [adminStickers, setAdminStickers] = useState<Sticker[]>([]);
  const [stickerFilter, setStickerFilter] = useState<'all' | 'unclaimed' | 'activated' | 'disabled'>('all');
  const [adminStickerSearch, setAdminStickerSearch] = useState<string>('');
  const [showGenerateStickersModal, setShowGenerateStickersModal] = useState<boolean>(false);
  const [generateStickersQty, setGenerateStickersQty] = useState<number>(10);
  const [generatedPinsList, setGeneratedPinsList] = useState<string[] | null>(null);

  const [adminOrders, setAdminOrders] = useState<Order[]>([]);
  const [adminSubscriptions, setAdminSubscriptions] = useState<Subscription[]>([]);
  const [isAdminLoading, setIsAdminLoading] = useState<boolean>(false);

  // Global Notification Alerts
  const [toast, setToast] = useState<{ message: string; type: 'success' | 'error' | 'info' } | null>(null);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [isNavScrolled, setIsNavScrolled] = useState(false);
  const [accountMenuOpen, setAccountMenuOpen] = useState(false);
  const accountMenuRef = useRef<HTMLDivElement | null>(null);
  const [qrCodeDataUrl, setQrCodeDataUrl] = useState<string>('');
  const [activeStickers, setActiveStickers] = useState<Sticker[]>([]);
  const [viewingStickers, setViewingStickers] = useState<Sticker[]>([]);
  const [configStatus, setConfigStatus] = useState<{ supabaseConfigured: boolean } | null>(null);

  useEffect(() => {
    const onScroll = () => setIsNavScrolled(window.scrollY > 24);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  useEffect(() => {
    const onPointerDown = (e: MouseEvent) => {
      if (accountMenuRef.current && !accountMenuRef.current.contains(e.target as Node)) {
        setAccountMenuOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setAccountMenuOpen(false);
    };
    document.addEventListener('mousedown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, []);

  const t = getT(lang);

  const clearAccountState = () => {
    accountRevision.current++; accountLoadRequired.current = true; adminRequestIds.current.clear();
    setUser(null); setIsMasterAdmin(false); setProfile(null); setUserProfiles([]); setSelectedProfileId('');
    setContacts([]); setScans([]); setSubscription(null); setActiveStickers([]); setEditContacts([]); setQrCodeDataUrl('');
    setEditBloodType('Unknown'); setEditAllergies(''); setEditConditions(''); setEditMedications(''); setEditOrganDonor(false); setEditDoctorContact('');
    setEditMedInsuranceProvider(''); setEditMedInsurancePolicy(''); setEditMedInsuranceHotline('');
    setEditVehInsuranceProvider(''); setEditVehInsurancePolicy(''); setEditVehInsuranceHotline('');
    setAdminUsers([]); setAdminOrders([]); setAdminSubscriptions([]); setAdminOrganizations([]);
  };

  // Parse path or queries for deep links on startup
  useEffect(() => {
    const handleUrlRouting = async () => {
      setIsLoading(true);

      // Check server integration config status
      try {
        const res = await fetch('/api/config', { cache: 'no-store' });
        const configData = await res.json();
        setConfigStatus(configData);
      } catch (err) {
        console.error('Failed to load server configuration:', err);
      }

      const startupUrl = new URL(window.location.href);
      const pinParam = startupUrl.searchParams.get('pin');
      const startupIntent = parseRouteIntent(startupUrl);

      if (startupIntent.kind === 'emergency') {
        const { profileId } = startupIntent;
        // Public Emergency Response Page: Immediately prioritize emergency card rendering!
        setViewingProfileId(profileId);
        setPage('emergency');
        if (window.location.search && window.location.search.includes('pin=')) {
          const cleanParams = new URLSearchParams(window.location.search);
          cleanParams.delete('pin');
          const cleanSearch = cleanParams.toString() ? `?${cleanParams.toString()}` : '';
          window.history.replaceState({}, '', `${window.location.pathname}${cleanSearch}`);
        }
        setIsLoading(false);
        await loadPublicProfile(profileId);
        return;
      }

      const currentUser = await db.getSessionUser();
      if (currentUser) {
        setUser(currentUser);
        await loadUserData(currentUser.id);
        if (currentUser.is_admin) {
          await checkAdminAccessServer(currentUser.id);
        }
      }

      const intent = parseRouteIntent(new URL(window.location.href), 'after-session', pinParam);
      switch (intent.kind) {
        case 'field-collect':
          setFieldCollectOrgId(intent.orgId);
          setPage('field-collect');
          break;
        case 'site-report':
          setSiteReportCode(intent.siteCode);
          setPage('site-report');
          break;
        case 'workforce':
          setWorkforceOrgId(intent.orgId);
          setPage(currentUser ? 'workforce' : 'login');
          break;
        case 'activate':
          if (intent.pin) setPinInput(intent.pin);
          if (intent.unactivated) setIsUnactivatedScan(true);
          setPage('activate');
          break;
        case 'privacy':
        case 'terms':
        case 'forgot-password':
        case 'reset-password':
        case 'shop':
          setPage(intent.kind);
          break;
        case 'admin': {
          const verifiedAdmin = currentUser && await checkAdminAccessServer(currentUser.id);
          if (currentUser && verifiedAdmin && verifiedAdmin.isAdmin) {
            // The URL can change while the access check is in flight.
            const admin = parseAdminIntent(window.location.pathname);
            if (admin.page === 'admin-review') setAdminReviewOrgId(admin.orgId);
            setPage(admin.page === 'admin-master' && !verifiedAdmin.isMasterAdmin ? 'admin-dashboard' : admin.page);
            if (admin.page === 'admin-organizations') await loadAdminOrganizations(currentUser.id);
            await loadAdminOverview(currentUser.id);
          } else {
            setPage('home');
          }
          break;
        }
        default:
          setPage(currentUser ? 'dashboard' : 'home');
      }
      setIsLoading(false);
    };

    const handlePopState = () => {
      const intent = parseRouteIntent(new URL(window.location.href), 'history');
      switch (intent.kind) {
        case 'field-collect':
          setFieldCollectOrgId(intent.orgId);
          setPage('field-collect');
          break;
        case 'site-report':
          setSiteReportCode(intent.siteCode);
          setPage('site-report');
          break;
        case 'workforce':
          setWorkforceOrgId(intent.orgId);
          setPage('workforce');
          break;
        case 'admin':
          if (intent.page === 'admin-review') setAdminReviewOrgId(intent.orgId);
          setPage(intent.page);
          break;
        case 'privacy':
        case 'terms':
        case 'forgot-password':
        case 'reset-password':
        case 'shop':
        case 'activate':
          setPage(intent.kind);
          break;
        case 'root':
          setPage(user ? 'dashboard' : 'home');
          break;
      }
    };

    window.addEventListener('popstate', handlePopState);
    handleUrlRouting();

    // Listen for Supabase auth state events
    const supabase = getSupabase();
    const stopAuth = supabase ? watchAdminSession(supabase.auth, {
      invalidate: () => { privilegeRevision.current++; setIsMasterAdmin(false); },
      loadUser: () => db.getSessionUser(),
      verify: current => checkAdminAccessServer(current.id, false),
      apply: (current, access) => {
        setUser(current); setIsMasterAdmin(access.isAdmin && access.isMasterAdmin);
        if (current && accountLoadRequired.current) { accountLoadRequired.current = false; void loadUserData(current.id); }
      },
      recovery: () => setPage('reset-password'),
      accountChanged: clearAccountState
    }) : undefined;
    return () => {
      privilegeRevision.current++;
      window.removeEventListener('popstate', handlePopState);
      stopAuth?.();
    };
  }, []);

  useEffect(() => {
    if (!user?.id) {
      setHasWorkforceAccess(false);
      return;
    }
    if (user.is_admin) {
      setHasWorkforceAccess(true);
      return;
    }
    let active = true;
    (async () => {
      try {
        const authHeaders = await db.getAuthHeaders();
        const res = await fetch('/api/org/my-organizations', { headers: { ...authHeaders }, cache: 'no-store' });
        const data = await res.json();
        if (active && res.ok && data.success) {
          setHasWorkforceAccess(Array.isArray(data.organizations) && data.organizations.length > 0);
        }
      } catch {
        if (active) setHasWorkforceAccess(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [user?.id, user?.is_admin]);

  // F-07: Dynamic SEO robots indexing protection for emergency profiles
  useEffect(() => {
    let metaRobots = document.querySelector('meta[name="robots"]');
    if (page === 'emergency') {
      if (!metaRobots) {
        metaRobots = document.createElement('meta');
        metaRobots.setAttribute('name', 'robots');
        document.head.appendChild(metaRobots);
      }
      metaRobots.setAttribute('content', 'noindex, nofollow, noarchive');
    } else {
      if (metaRobots) {
        metaRobots.setAttribute('content', 'index, follow');
      }
    }
  }, [page]);

  // Server-side Admin Verification Check
  const checkAdminAccessServer = async (userId: string, apply = true): Promise<{ isAdmin: boolean; isMasterAdmin: boolean }> => {
    const revision = ++privilegeRevision.current;
    try {
      const authHeaders = await db.getAuthHeaders();
      const res = await fetch('/api/admin/check-access', {
        headers: { ...authHeaders },
        cache: 'no-store'
      });
      if (res.ok) {
        const data = await res.json();
        const isMaster = data.isAdmin === true && data.isMasterAdmin === true;
        if (revision !== privilegeRevision.current) return { isAdmin: false, isMasterAdmin: false };
        if (apply) setIsMasterAdmin(isMaster);
        return { isAdmin: data.isAdmin === true, isMasterAdmin: isMaster };
      }
      if (apply && revision === privilegeRevision.current) setIsMasterAdmin(false);
      return { isAdmin: false, isMasterAdmin: false };
    } catch (err) {
      if (apply && revision === privilegeRevision.current) setIsMasterAdmin(false);
      return { isAdmin: false, isMasterAdmin: false };
    }
  };

  // Quick helper to display visual notifications
  const showToast = (message: string, type: 'success' | 'error' | 'info' = 'success') => {
    setToast({ message, type });
    setTimeout(() => setToast(null), 4000);
  };

  // Pre-load user profile information, family profiles, scans, and subscription
  const loadUserData = async (userId: string, targetProfileIdToSelect?: string) => {
    const revision = accountRevision.current;
    try {
      const allProfiles = await db.getProfilesByUserId(userId);
      if (revision !== accountRevision.current) return;
      setUserProfiles(allProfiles);

      const activeId = targetProfileIdToSelect || selectedProfileId;
      const userProfile = allProfiles.find(p => p.id === activeId) || allProfiles[0] || null;

      if (userProfile) {
        setSelectedProfileId(userProfile.id);
        setActivationTargetProfileId(userProfile.id);
        setProfile(userProfile);
        setEditProfileLabel(userProfile.profile_label || 'Me');
        setEditIsHidden(!!userProfile.is_hidden);
        const vis = userProfile.visible_fields || {
          blood_type: true,
          allergies: true,
          conditions: true,
          medications: true,
          organ_donor: true,
          contacts: true,
          medical_insurance: false,
          vehicle_insurance: false
        };
        setEditVisibleFields({
          blood_type: vis.blood_type !== false,
          allergies: vis.allergies !== false,
          conditions: vis.conditions !== false,
          medications: vis.medications !== false,
          organ_donor: vis.organ_donor !== false,
          contacts: vis.contacts !== false,
          medical_insurance: !!vis.medical_insurance,
          vehicle_insurance: !!vis.vehicle_insurance
        });
        setEditMedInsuranceProvider(userProfile.medical_insurance_provider || '');
        setEditMedInsurancePolicy(userProfile.medical_insurance_policy_number || '');
        setEditMedInsuranceHotline(userProfile.medical_insurance_hotline || '');
        setEditVehInsuranceProvider(userProfile.vehicle_insurance_provider || '');
        setEditVehInsurancePolicy(userProfile.vehicle_insurance_policy_number || '');
        setEditVehInsuranceHotline(userProfile.vehicle_insurance_hotline || '');
        setInsuranceConsentChecked(!!(vis.medical_insurance || vis.vehicle_insurance));
        setEditBloodType(userProfile.blood_type);
        setEditAllergies(userProfile.allergies || '');
        setEditConditions(userProfile.conditions || '');
        setEditMedications(userProfile.medications || '');
        setEditOrganDonor(userProfile.organ_donor || false);
        setEditDoctorContact(userProfile.doctor_contact || '');

        const userContacts = await db.getContactsByProfileId(userProfile.id);
        if (revision !== accountRevision.current) return;
        setContacts(userContacts);

        const filled = [
          userContacts[0] || { id: '', profile_id: userProfile.id, name: '', phone: '', relationship: '', priority_order: 1 },
          userContacts[1] || { id: '', profile_id: userProfile.id, name: '', phone: '', relationship: '', priority_order: 2 },
          userContacts[2] || { id: '', profile_id: userProfile.id, name: '', phone: '', relationship: '', priority_order: 3 }
        ];
        setEditContacts(filled);

        // Generate QR code PNG data URL for public URL
        const absoluteUrl = `${window.location.origin}/p/${userProfile.id}`;
        const qrUrl = await QRCode.toDataURL(absoluteUrl, {
          width: 400,
          margin: 2,
          color: {
            dark: '#070A12',
            light: '#ffffff'
          }
        });
        if (revision !== accountRevision.current) return;
        setQrCodeDataUrl(qrUrl);

        // Load scan history logs
        const userScans = await db.getScansByProfileId(userProfile.id);
        if (revision !== accountRevision.current) return;
        setScans(userScans);

        // Load active physical stickers
        const userStickers = await db.getStickersByProfileId(userProfile.id);
        if (revision !== accountRevision.current) return;
        setActiveStickers(userStickers);
      } else {
        setProfile(null);
        setContacts([]);
        setActiveStickers([]);
      }

      // Load Subscription & Customer Orders
      try {
        const authHeaders = await db.getAuthHeaders();
        const [subRes, ordersRes] = await Promise.all([
          fetch(`/api/subscription/${userId}`, { headers: { ...authHeaders }, cache: 'no-store' }),
          fetch('/api/orders/my', { headers: { ...authHeaders }, cache: 'no-store' })
        ]);
        const subData = subRes.ok && (subRes.headers.get('content-type') || '').includes('application/json') ? await subRes.json() : null;
        const ordersData = ordersRes.ok && (ordersRes.headers.get('content-type') || '').includes('application/json') ? await ordersRes.json() : null;
        if (revision !== accountRevision.current) return;
        if (subData?.success && subData.subscription) {
          setSubscription(subData.subscription);
        }
        if (ordersData?.success && Array.isArray(ordersData.orders)) {
          setMyOrders(ordersData.orders);
        }
      } catch (subErr) {
        console.error('Subscription/orders load error:', subErr);
      }
    } catch (err) {
      console.error('Error loading user profile:', err);
    }
  };

  // ADMIN DATA FETCHERS
  const loadAdminOverview = async (_userId?: string) => {
    setIsAdminLoading(true);
    try {
      const authHeaders = await db.getAuthHeaders();
      const res = await fetch('/api/admin/overview', {
        headers: { ...authHeaders },
        cache: 'no-store'
      });
      if (res.ok) {
        const data = await res.json();
        setAdminStats(data.stats);
      }
    } catch (err) {
      console.error('Admin overview load error:', err);
    } finally {
      setIsAdminLoading(false);
    }
  };

  const loadAdminUsers = async (searchQuery: string = '', offset = 0) => {
    if (!user) return;
    setIsAdminLoading(true);
    try {
      const authHeaders = await db.getAuthHeaders();
      const res = await fetch(`/api/admin/users?search=${encodeURIComponent(searchQuery)}&limit=50&offset=${offset}`, {
        headers: { ...authHeaders },
        cache: 'no-store'
      });
      if (res.ok) {
        const data = await res.json();
        setAdminUsers(data.users || []);
        setAdminUserOffset(offset); setAdminUserTotal(data.total || 0);
      }
    } catch (err) {
      console.error('Admin users load error:', err);
    } finally {
      setIsAdminLoading(false);
    }
  };

  const loadAdminStickers = async (query?: string) => {
    if (!user) return;
    setIsAdminLoading(true);
    try {
      const authHeaders = await db.getAuthHeaders();
      const q = query !== undefined ? query.trim() : adminStickerSearch.trim();
      const url = q ? `/api/admin/stickers?q=${encodeURIComponent(q)}` : '/api/admin/stickers';
      const res = await fetch(url, {
        headers: { ...authHeaders },
        cache: 'no-store'
      });
      if (res.ok) {
        const data = await res.json();
        setAdminStickers(data.stickers || []);
      }
    } catch (err) {
      console.error('Admin stickers load error:', err);
    } finally {
      setIsAdminLoading(false);
    }
  };

  const loadAdminOrders = async () => {
    if (!user) return;
    setIsAdminLoading(true);
    try {
      const authHeaders = await db.getAuthHeaders();
      const res = await fetch('/api/admin/orders', {
        headers: { ...authHeaders },
        cache: 'no-store'
      });
      if (res.ok) {
        const data = await res.json();
        setAdminOrders(data.orders || []);
      }
    } catch (err) {
      console.error('Admin orders load error:', err);
    } finally {
      setIsAdminLoading(false);
    }
  };

  const loadAdminSubscriptions = async () => {
    if (!user) return;
    setIsAdminLoading(true);
    try {
      const authHeaders = await db.getAuthHeaders();
      const res = await fetch('/api/admin/subscriptions', {
        headers: { ...authHeaders },
        cache: 'no-store'
      });
      if (res.ok) {
        const data = await res.json();
        setAdminSubscriptions(data.subscriptions || []);
      }
    } catch (err) {
      console.error('Admin subscriptions load error:', err);
    } finally {
      setIsAdminLoading(false);
    }
  };

  const loadAdminOrganizations = async (_overrideUserId?: string) => {
    setIsAdminLoading(true);
    try {
      const authHeaders = await db.getAuthHeaders();
      const res = await fetch('/api/admin/organizations', {
        headers: { ...authHeaders },
        cache: 'no-store'
      });
      if (res.ok) {
        const data = await res.json();
        setAdminOrganizations(data.organizations || []);
      }
    } catch (err) {
      console.error('Admin organizations load error:', err);
    } finally {
      setIsAdminLoading(false);
    }
  };

  // ADMIN ACTIONS
  const handleGenerateStickersSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    setIsAdminLoading(true);
    try {
      const authHeaders = await db.getAuthHeaders();
      const res = await fetch('/api/admin/stickers/generate', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...authHeaders
        },
        body: JSON.stringify({ quantity: generateStickersQty })
      });
      const data = await res.json();
      if (data.success) {
        setGeneratedPinsList(data.pins || []);
        showToast(t.toastPinsGenerated, 'success');
        await loadAdminStickers();
      } else {
        showToast(data.error || t.toastErrorGeneric, 'error');
      }
    } catch (err) {
      showToast(t.toastErrorGeneric, 'error');
    } finally {
      setIsAdminLoading(false);
    }
  };

  const handleAdminUpdateStickerStatus = async (stickerId: string, newStatus: string) => {
    if (!user) return;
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
      if (data.success) {
        setAdminStickers(prev => prev.map(s => s.id === stickerId ? { ...s, status: newStatus as any } : s));
        if (selectedAdminUserModal) {
          setSelectedAdminUserModal({
            ...selectedAdminUserModal,
            stickers: selectedAdminUserModal.stickers?.map((st: any) => st.id === stickerId ? { ...st, status: newStatus } : st)
          });
        }
        showToast(t.toastAdminStickerUpdated, 'success');
      } else {
        showToast(data.error || t.toastErrorGeneric, 'error');
      }
    } catch (err) {
      showToast(t.toastErrorGeneric, 'error');
    }
  };

  const handleUpdateOrderStatus = async (orderId: string, newStatus: string) => {
    if (!user) return;
    const key = `order:${orderId}:${newStatus}`;
    const requestId = adminRequestIds.current.get(key) || crypto.randomUUID();
    adminRequestIds.current.set(key, requestId);
    try {
      const authHeaders = await db.getAuthHeaders();
      const res = await fetch(`/api/admin/orders/${orderId}/status`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          ...authHeaders
        },
        body: JSON.stringify({ status: newStatus, requestId })
      });
      const data = await res.json();
      if (data.success) {
        adminRequestIds.current.delete(key);
        setAdminOrders(prev => prev.map(o => o.id === orderId ? { ...o, ...data.order } : o));
        showToast(lang === 'bm' ? 'Status pesanan berjaya dikemas kini!' : 'Order status updated successfully!', 'success');
      } else {
        showToast(data.error || t.toastErrorGeneric, 'error');
      }
    } catch (err) {
      showToast(t.toastErrorGeneric, 'error');
    }
  };

  const [isReactivatingSub, setIsReactivatingSub] = useState(false);

  const handleUpdateSubStatus = async (targetUserId: string, newStatus: string) => {
    if (!user) return;
    const key = `subscription:${targetUserId}:${newStatus}`;
    const requestId = adminRequestIds.current.get(key) || crypto.randomUUID();
    adminRequestIds.current.set(key, requestId);
    try {
      const authHeaders = await db.getAuthHeaders();
      const res = await fetch(`/api/admin/subscriptions/${targetUserId}/status`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          ...authHeaders
        },
        body: JSON.stringify({ status: newStatus, requestId })
      });
      const data = await res.json();
      if (data.success) {
        adminRequestIds.current.delete(key);
        setAdminSubscriptions(prev => prev.map(s => s.user_id === targetUserId ? { ...s, ...data.subscription } : s));
        // If updating the currently logged-in user's subscription, update local state immediately
        if (targetUserId === user.id) {
          setSubscription(data.subscription);
        }
        showToast(lang === 'bm' ? 'Status langganan dikemas kini!' : 'Subscription status updated successfully!', 'success');
      } else {
        showToast(data.error || t.toastErrorGeneric, 'error');
      }
    } catch (err) {
      showToast(t.toastErrorGeneric, 'error');
    }
  };

  const handleReactivateSubscription = async () => {
    if (!user) return;
    setIsReactivatingSub(true);
    try {
      await startChipCheckout({ purpose: 'renewal', plan: selectedB2CPlan, profileId: profile?.id });
    } catch (err) {
      showToast((err as Error).message || t.toastErrorGeneric, 'error');
    } finally {
      setIsReactivatingSub(false);
    }
  };

  const handleDownloadLockscreenCard = () => {
    if (!qrCodeDataUrl || !profile) return;
    const canvas = document.createElement('canvas');
    canvas.width = 1080;
    canvas.height = 1920;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.fillStyle = '#070A12';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    const grad = ctx.createRadialGradient(540, 420, 60, 540, 420, 620);
    grad.addColorStop(0, 'rgba(255,42,42,0.28)');
    grad.addColorStop(1, 'rgba(7,10,18,0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    ctx.textAlign = 'center';
    ctx.fillStyle = '#FF2A2A';
    ctx.font = 'bold 34px sans-serif';
    ctx.fillText('IN CASE OF EMERGENCY · SCAN QR', 540, 390);

    ctx.fillStyle = '#FFFFFF';
    ctx.font = '900 72px sans-serif';
    ctx.fillText('JAGAMY', 540, 315);

    const qrImg = new Image();
    qrImg.onload = () => {
      ctx.fillStyle = '#FFFFFF';
      const boxSize = 560;
      const boxX = (1080 - boxSize) / 2;
      const boxY = 470;
      ctx.fillRect(boxX, boxY, boxSize, boxSize);
      ctx.drawImage(qrImg, boxX + 28, boxY + 28, boxSize - 56, boxSize - 56);

      ctx.fillStyle = '#34D399';
      ctx.font = 'bold 42px monospace';
      ctx.fillText(activeStickers[0]?.pin || 'DIGITAL QR', 540, 1110);

      ctx.fillStyle = '#FFFFFF';
      ctx.font = 'bold 40px sans-serif';
      ctx.fillText(user?.full_name || 'Jaga Member', 540, 1210);

      ctx.fillStyle = '#FBBF24';
      ctx.font = 'bold 34px sans-serif';
      ctx.fillText(`Blood Type: ${profile.blood_type || 'Unknown'}`, 540, 1280);

      ctx.fillStyle = '#94A3B8';
      ctx.font = '28px sans-serif';
      ctx.fillText('Scan QR for emergency contacts & medical info', 540, 1355);

      ctx.fillStyle = 'rgba(255,255,255,0.45)';
      ctx.font = '26px sans-serif';
      ctx.fillText('App-Free 24/7 Emergency Medical ID · jagamy.com', 540, 1780);

      const link = document.createElement('a');
      link.download = `jaga-emergency-lockscreen-${activeStickers[0]?.pin || 'card'}.png`;
      link.href = canvas.toDataURL('image/png');
      link.click();
      showToast(lang === 'bm' ? 'Kad kecemasan skrin kunci dimuat turun!' : 'Emergency lockscreen card downloaded!', 'success');
    };
    qrImg.src = qrCodeDataUrl;
  };

  const handleSubscribeWithFreeSticker = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) {
      setPage('register');
      return;
    }
    if (!planShippingAddress || planShippingAddress.trim().length < 5) {
      showToast(
        lang === 'bm'
          ? 'Sila masukkan alamat penghantaran untuk pelekat fizikal percuma anda.'
          : 'Please enter a delivery address for your 1 free physical sticker.',
        'error'
      );
      return;
    }
    setIsSubscribingPlan(true);
    try {
      await startChipCheckout({
        purpose: 'subscription',
        plan: selectedB2CPlan,
        profileId: profile?.id,
        shippingAddress: planShippingAddress.trim(),
      });
    } catch (err) {
      showToast((err as Error).message || t.toastErrorGeneric, 'error');
    } finally {
      setIsSubscribingPlan(false);
    }
  };

  const getPastDueDaysRemaining = (): number => {
    return subscriptionGraceRemaining(subscription);
  };

  const handleToggleAdminFlag = async (targetUserId: string, currentFlag: boolean) => {
    if (!user) return;
    const newFlag = !currentFlag;
    try {
      const authHeaders = await db.getAuthHeaders();
      const res = await fetch(`/api/admin/users/${targetUserId}/admin-flag`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          ...authHeaders
        },
        body: JSON.stringify({ isAdmin: newFlag })
      });
      const data = await res.json();
      if (data.success) {
        setAdminUsers(prev => prev.map(u => u.id === targetUserId ? { ...u, is_admin: newFlag } : u));
        showToast(lang === 'bm' ? `Status pentadbir pengguna dikemas kini! (${newFlag ? 'ADMIN' : 'USER'})` : `User admin role updated! (${newFlag ? 'ADMIN' : 'USER'})`, 'success');
      } else {
        showToast(data.error || t.toastErrorGeneric, 'error');
      }
    } catch (err) {
      showToast(t.toastErrorGeneric, 'error');
    }
  };

  const handleAdminDeleteUser = async (targetUserId: string, permanent: boolean = false, reason: string = '') => {
    if (!user) return;
    setIsAdminActionProcessing(true);
    try {
      const authHeaders = await db.getAuthHeaders();
      const res = await fetch(`/api/admin/users/${targetUserId}`, {
        method: 'DELETE',
        headers: {
          'Content-Type': 'application/json',
          ...authHeaders
        },
        body: JSON.stringify({ permanent, reason })
      });
      const data = await res.json();
      if (data.success) {
        if (permanent) {
          setAdminUsers(prev => prev.filter(u => u.id !== targetUserId));
          if (selectedAdminUserModal?.id === targetUserId) {
            setSelectedAdminUserModal(null);
          }
        } else {
          setAdminUsers(prev => prev.map(u => u.id === targetUserId ? {
            ...u,
            is_deleted: true,
            subscription: u.subscription ? { ...u.subscription, status: 'cancelled' } : null,
            stickers: (u.stickers || []).map((s: any) => ({ ...s, status: 'disabled' }))
          } : u));
          if (selectedAdminUserModal?.id === targetUserId) {
            setSelectedAdminUserModal((prev: any) => prev ? {
              ...prev,
              is_deleted: true,
              subscription: prev.subscription ? { ...prev.subscription, status: 'cancelled' } : null,
              stickers: (prev.stickers || []).map((s: any) => ({ ...s, status: 'disabled' }))
            } : null);
          }
        }
        setAdminUserToDelete(null);
        setAdminDeleteReason('');
        setAdminDeleteConfirmText('');
        showToast(
          permanent
            ? (lang === 'bm' ? 'Akaun pengguna telah dihapuskan secara kekal.' : 'User account permanently purged.')
            : (lang === 'bm' ? 'Akaun pengguna telah dinyahaktifkan (dipadam sementara).' : 'User account soft-deleted and deactivated.'),
          'success'
        );
      } else {
        showToast(data.error || t.toastErrorGeneric, 'error');
      }
    } catch (err: any) {
      showToast(t.toastErrorGeneric, 'error');
    } finally {
      setIsAdminActionProcessing(false);
    }
  };

  const handleAdminRestoreUser = async (targetUserId: string, reason: string = '') => {
    if (!user) return;
    setIsAdminActionProcessing(true);
    try {
      const authHeaders = await db.getAuthHeaders();
      const res = await fetch(`/api/admin/users/${targetUserId}/restore`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...authHeaders
        },
        body: JSON.stringify({ reason })
      });
      const data = await res.json();
      if (data.success) {
        setAdminUsers(prev => prev.map(u => u.id === targetUserId ? {
          ...u,
          is_deleted: false,
          subscription: u.subscription ? { ...u.subscription, status: 'active' } : null,
          stickers: (u.stickers || []).map((s: any) => ({ ...s, status: 'activated' }))
        } : u));
        if (selectedAdminUserModal?.id === targetUserId) {
          setSelectedAdminUserModal((prev: any) => prev ? {
            ...prev,
            is_deleted: false,
            subscription: prev.subscription ? { ...prev.subscription, status: 'active' } : null,
            stickers: (prev.stickers || []).map((s: any) => ({ ...s, status: 'activated' }))
          } : null);
        }
        showToast(
          lang === 'bm'
            ? 'Pemadaman akaun dibatalkan! Akaun, profil, dan pelekat telah dipulihkan semula.'
            : 'Account deletion reversed! Profiles, stickers, and subscription restored.',
          'success'
        );
      } else {
        showToast(data.error || t.toastErrorGeneric, 'error');
      }
    } catch (err: any) {
      showToast(t.toastErrorGeneric, 'error');
    } finally {
      setIsAdminActionProcessing(false);
    }
  };

  const downloadPinsCSV = () => {
    if (!generatedPinsList) return;
    const csvContent = "data:text/csv;charset=utf-8,PIN\n" + generatedPinsList.join("\n");
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement("a");
    link.setAttribute("href", encodedUri);
    link.setAttribute("download", `Jaga_Sticker_PINs_${new Date().toISOString().split('T')[0]}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  // Load public profile when scanned
  const loadPublicProfile = async (profileId: string) => {
    setViewingProfile(null);
    setViewingUser(null);
    setViewingContacts([]);
    setViewingStickers([]);
    setScanStatus({ sending: true, sent: false, success: false, cooldown: false, message: lang === 'bm' ? 'Dimuatkan...' : 'Loading...' });

    try {
      let targetProfile: Profile | null = null;
      let targetUser: User | null = null;
      let targetContacts: EmergencyContact[] = [];

      try {
        const apiRes = await fetch(`/api/profile/${profileId}`, { cache: 'no-store' });
        if (apiRes.ok) {
          const apiData = await apiRes.json();
          if (apiData.success && apiData.is_private) {
            targetProfile = {
              id: profileId,
              is_private: true,
              is_hidden: true,
              profile_label: 'Private',
              blood_type: 'Unknown',
              language_preference: 'bm'
            } as any;
            targetUser = null;
            targetContacts = [];
          } else if (apiData.success && apiData.profile) {
            targetProfile = apiData.profile;
            targetUser = apiData.user;
            targetContacts = apiData.contacts || [];
            if (apiData.stickers) {
              setViewingStickers(apiData.stickers);
            }
          }
        }
      } catch (apiErr) {
        console.warn('Public profile API unavailable:', apiErr);
      }

      if (!targetProfile) {
        setViewingProfile(null);
        setScanStatus({ sending: false, sent: false, success: false, cooldown: false, message: lang === 'bm' ? 'Profil kecemasan tidak dijumpai.' : 'Emergency profile not found.' });
        showToast(lang === 'bm' ? 'Profil kecemasan tidak dijumpai.' : 'Emergency profile not found.', 'error');
        return;
      }

      setViewingProfile(targetProfile);
      setViewingUser(targetUser);
      setViewingContacts(targetContacts);

      if (targetProfile.is_hidden || (targetProfile as any).is_private || targetProfile.is_active === false) return;

      // Dispatch minimal non-location scan log
      await dispatchScanLog(targetProfile.id);
    } catch (err) {
      console.error('Error loading public emergency profile:', err);
      setScanStatus({ sending: false, sent: false, success: false, cooldown: false, message: lang === 'bm' ? 'Maklumat profil dimuatkan.' : 'Profile data loaded.' });
    }
  };

  // Dispatch scan log to backend server route
  const dispatchScanLog = async (profileId: string) => {
    try {
      const urlParams = typeof window !== 'undefined' ? new URLSearchParams(window.location.search) : new URLSearchParams();
      const sid = urlParams.get('sid') || undefined;
      const ts = urlParams.get('ts') ? parseInt(urlParams.get('ts')!, 10) : undefined;
      const sig = urlParams.get('sig') || undefined;

      const res = await fetch('/api/scan', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-cache' },
        cache: 'no-store',
        body: JSON.stringify({
          profileId: profileId,
          profile_id: profileId,
          stickerId: sid,
          timestamp: ts,
          signature: sig,
          userAgent: navigator.userAgent
        })
      });

      const data = await res.json();

      if (res.ok && data.success) {
        setScanStatus({
          sending: false,
          sent: true,
          success: true,
          cooldown: !!data.cooldownActive,
          message: lang === 'bm' ? 'Imbasan profil dirakam & maklumat perubatan dimuatkan.' : 'Profile scan recorded & medical details loaded.'
        });
      }
    } catch (err) {
      console.error('Scan dispatch error:', err);
    }
  };

  // PIECE 1: Handle Sticker PIN Activation Submit & Multi-Step Wizard Handlers
  const handleCheckPinAndProceed = async (e?: React.FormEvent, overridePin?: string) => {
    if (e) e.preventDefault();
    const rawPin = overridePin || pinInput;
    let cleanPin = rawPin.trim().toUpperCase();
    if (!cleanPin) {
      showToast(t.toastFillRequired, 'error');
      setPinStatus('error');
      return;
    }

    setIsActivating(true);
    try {
      // 1. Check PIN validity with server
      const checkRes = await fetch('/api/activate-sticker/check-pin', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ pin: cleanPin })
      });
      const checkData = await checkRes.json();

      if (!checkData.success) {
        setPinStatus('error');
        showToast(checkData.error || (lang === 'bm' ? 'PIN tidak sah atau telah diaktifkan.' : 'Invalid PIN or already activated.'), 'error');
        return;
      }

      setPinStatus('success');
      if (checkData.pin) {
        cleanPin = checkData.pin;
        setPinInput(cleanPin);
      }

      // Allow the success wash and checkmark animation to complete gracefully
      await new Promise((resolve) => setTimeout(resolve, 600));

      // 2. If not logged in, prompt user to register or log in first
      if (!user) {
        localStorage.setItem('pending_activation_pin', cleanPin);
        showToast(lang === 'bm' ? 'Sila log masuk atau daftar akaun untuk mengaktifkan pelekat ini.' : 'Please sign in or register to activate this sticker.', 'info');
        setPage('register');
        return;
      }

      // 3. User is logged in: Check if user already has an active subscription
      if (subscription?.status === 'active') {
        // User already has active subscription: link directly
        const targetProfId = activationTargetProfileId || selectedProfileId || profile?.id || (userProfiles && userProfiles[0]?.id);
        const authHeaders = await db.getAuthHeaders();
        const actRes = await fetch('/api/activate-sticker', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            ...authHeaders
          },
          body: JSON.stringify({
            pin: cleanPin,
            userId: user.id,
            profileId: targetProfId
          })
        });
        const actData = await actRes.json();
        if (actData.success) {
          localStorage.removeItem('pending_activation_pin');
          showToast(t.toastActivateSuccess, 'success');
          await loadUserData(user.id, targetProfId);
          setActivationStep('complete');
          return;
        } else if (actData.code === 'PDPA_CONSENT_REQUIRED' || actData.requirePayment) {
          localStorage.setItem('pending_activation_pin', cleanPin);
          if (profile) {
            setEditBloodType(profile.blood_type || 'Unknown');
            setEditAllergies(profile.allergies || '');
            setEditConditions(profile.conditions || '');
            setEditMedications(profile.medications || '');
            setEditOrganDonor(profile.organ_donor || false);
            setEditDoctorContact(profile.doctor_contact || '');
          }
          setActivationStep('pdpa');
          return;
        } else {
          setPinStatus('error');
          showToast(actData.error || t.toastErrorGeneric, 'error');
          return;
        }
      } else {
        // First-time user without active subscription: Walk through PDPA -> Profile -> Payment
        localStorage.setItem('pending_activation_pin', cleanPin);
        if (profile) {
          setEditBloodType(profile.blood_type || 'Unknown');
          setEditAllergies(profile.allergies || '');
          setEditConditions(profile.conditions || '');
          setEditMedications(profile.medications || '');
          setEditOrganDonor(profile.organ_donor || false);
          setEditDoctorContact(profile.doctor_contact || '');
        }
        setActivationStep('pdpa');
      }
    } catch (err) {
      setPinStatus('error');
      showToast(t.toastErrorGeneric, 'error');
    } finally {
      setIsActivating(false);
    }
  };

  const handlePdpaConsentProceed = async () => {
    if (!regConsentMedical || !regConsentContacts) {
      showToast(t.pdpaRequiredToast, 'error');
      return;
    }

    if (!user) {
      showToast(lang === 'bm' ? 'Sila log masuk terlebih dahulu.' : 'Please log in first.', 'error');
      setPage('login');
      return;
    }

    setIsActivating(true);
    try {
      const authHeaders = await db.getAuthHeaders();
      const res = await fetch('/api/user/pdpa-consent', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...authHeaders
        },
        body: JSON.stringify({
          lang,
          version: '1.0'
        })
      });

      const data = await res.json();

      if (res.ok && data.success) {
        let updatedUser = user;
        if (data.user) {
          updatedUser = data.user;
          setUser(data.user);
        } else if (user) {
          updatedUser = { ...user, pdpa_consent_at: data.pdpa_consent_at };
          setUser(updatedUser);
        }

        // If user already has an active subscription, resume original activation directly!
        if (subscription?.status === 'active') {
          const targetProfId = activationTargetProfileId || selectedProfileId || profile?.id || (userProfiles && userProfiles[0]?.id);
          const cleanPin = pinInput.trim().toUpperCase() || localStorage.getItem('pending_activation_pin') || '';
          if (cleanPin) {
            const actRes = await fetch('/api/activate-sticker', {
              method: 'POST',
              headers: {
                'Content-Type': 'application/json',
                ...authHeaders
              },
              body: JSON.stringify({
                pin: cleanPin,
                userId: updatedUser.id,
                profileId: targetProfId
              })
            });
            const actData = await actRes.json();
            if (actData.success) {
              localStorage.removeItem('pending_activation_pin');
              showToast(t.toastActivateSuccess, 'success');
              await loadUserData(updatedUser.id, targetProfId);
              setActivationStep('complete');
              return;
            } else if (actData.requirePayment) {
              setActivationStep('profile');
              return;
            } else {
              showToast(actData.error || t.toastErrorGeneric, 'error');
              return;
            }
          }
        }

        setActivationStep('profile');
      } else {
        showToast(data.error || t.pdpaSaveErrorToast, 'error');
      }
    } catch (err: any) {
      showToast(err.message || t.pdpaSaveErrorToast, 'error');
    } finally {
      setIsActivating(false);
    }
  };

  const handleSaveProfileDraftAndProceedToPayment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !profile) {
      showToast(lang === 'bm' ? 'Sila log masuk terlebih dahulu.' : 'Please log in first.', 'error');
      return;
    }

    const hasIncomplete = editContacts.some(
      c => (c.name.trim() !== '' && c.phone.trim() === '') || (c.name.trim() === '' && c.phone.trim() !== '')
    );

    if (hasIncomplete) {
      showToast(lang === 'bm' ? 'Sila masukkan nama dan no. telefon waris dengan lengkap.' : 'Please enter complete name and phone number for all emergency contacts.', 'error');
      return;
    }

    setIsActivating(true);
    try {
      const filteredContacts = editContacts
        .filter(c => c.name.trim() !== '' && c.phone.trim() !== '')
        .map((c, index) => ({
          ...c,
          profile_id: profile.id,
          priority_order: index + 1
        }));

      const updatedProfile: Profile = {
        ...profile,
        blood_type: editBloodType,
        allergies: editAllergies,
        conditions: editConditions,
        medications: editMedications,
        organ_donor: editOrganDonor,
        doctor_contact: editDoctorContact,
        language_preference: lang,
        updated_at: new Date().toISOString()
      };

      // Save draft profile and contacts (remains unactivated, not yet public)
      const saved = await db.updateProfileAndContacts(updatedProfile, filteredContacts);
      if (!saved.success) throw new Error(saved.error || t.toastErrorGeneric);
      await loadUserData(user.id);

      showToast(lang === 'bm' ? 'Draf profil perubatan disimpan. Seterusnya: Pembayaran perlindungan.' : 'Profile draft saved. Next: Activate protection payment.', 'success');
      setActivationStep('payment');
    } catch (err: any) {
      showToast(err.message || t.toastErrorGeneric, 'error');
    } finally {
      setIsActivating(false);
    }
  };

  const handleProcessActivationPayment = async () => {
    if (!user) return;
    setIsActivatingWithPayment(true);
    try {
      const targetProfId = activationTargetProfileId || selectedProfileId || profile?.id || userProfiles[0]?.id;
      await startChipCheckout({ purpose: 'activation', plan: selectedB2CPlan, profileId: targetProfId, pin: pinInput.trim() });
    } catch (err) {
      const error = err as Error & { code?: string };
      showToast(error.message || t.toastErrorGeneric, 'error');
      if (error.code === 'PDPA_CONSENT_REQUIRED') setActivationStep('pdpa');
    } finally {
      setIsActivatingWithPayment(false);
    }
  };

  const handleAbandonActivation = () => {
    showToast(
      lang === 'bm'
        ? 'Draf disimpan. Anda boleh melengkapkan pembayaran pada bila-bila masa dari papan pemuka.'
        : 'Draft saved. You can complete payment at any time from your dashboard.',
      'info'
    );
    setPage('dashboard');
  };

  // PIECE 2: Handle Shop Checkout
  const handleShopCheckout = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) {
      showToast(t.shopLoginRequiredDesc, 'error');
      setPage('login');
      return;
    }

    if (!shopAddress || shopAddress.trim().length < 5) {
      showToast(lang === 'bm' ? 'Sila masukkan alamat penghantaran yang lengkap.' : 'Please enter a complete shipping address.', 'error');
      return;
    }

    setIsPurchasing(true);
    try {
      await startChipStickerCheckout({
        quantity: shopQuantity,
        shippingAddress: shopAddress.trim()
      });
    } catch (err: any) {
      const errMsg = lang === 'bm' && err.error_bm ? err.error_bm : (err.message || t.toastErrorGeneric);
      showToast(errMsg, 'error');
      setIsPurchasing(false);
    }
  };

  // Authentication: Register
  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    if (regPassword !== regConfirmPassword) {
      showToast(lang === 'bm' ? 'Kata laluan tidak sepadan.' : 'Passwords do not match.', 'error');
      return;
    }
    if (regPassword.length < 6) {
      showToast(lang === 'bm' ? 'Kata laluan sekurang-kurangnya 6 aksara.' : 'Password must be at least 6 characters.', 'error');
      return;
    }
    if (!regConsentMedical || !regConsentContacts) {
      showToast(t.pdpaRequiredToast, 'error');
      return;
    }

    setIsLoading(true);
    const { user: registeredUser, error } = await db.signUp(regEmail, regPassword, regFullName, regPhone, lang);
    setIsLoading(false);

    if (error) {
      showToast(error, 'error');
    } else if (registeredUser) {
      setUser(registeredUser);
      showToast(t.toastRegisterSuccess, 'success');
      await loadUserData(registeredUser.id);

      const pendingPin = localStorage.getItem('pending_activation_pin');
      if (pendingPin) {
        setPinInput(pendingPin);
        setPage('activate');
      } else {
        setPage('edit');
      }
    }
  };

  // Authentication: Log In
  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!loginEmail || !loginPassword) {
      showToast(t.toastFillRequired, 'error');
      return;
    }

    setIsLoading(true);
    const { user: loggedInUser, error } = await db.login(loginEmail, loginPassword);
    setIsLoading(false);

    if (error) {
      showToast(error, 'error');
    } else if (loggedInUser) {
      setUser(loggedInUser);
      await loadUserData(loggedInUser.id);
      showToast(t.toastLoginSuccess, 'success');

      // Check admin status server-side
      const adminAccess = await checkAdminAccessServer(loggedInUser.id);
      if (adminAccess.isAdmin) {
        setPage('admin-dashboard');
        await loadAdminOverview(loggedInUser.id);
      } else {
        const pendingPin = localStorage.getItem('pending_activation_pin');
        if (pendingPin) {
          setPinInput(pendingPin);
          setPage('activate');
        } else {
          setPage('dashboard');
        }
      }
    }
  };

  // Password Recovery Handlers
  const handleForgotPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!forgotEmail.trim()) return;
    setForgotLoading(true);
    try {
      await db.resetPassword(forgotEmail.trim());
      setForgotSubmitted(true);
    } catch (err: any) {
      // Safe generic state - never leak whether email exists
      setForgotSubmitted(true);
    } finally {
      setForgotLoading(false);
    }
  };

  const handleResetPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (resetPasswordVal.length < 6) {
      showToast(t.passwordTooShortError, 'error');
      return;
    }
    if (resetPasswordVal !== resetPasswordConfirm) {
      showToast(t.passwordMismatchError, 'error');
      return;
    }
    setResetLoading(true);
    try {
      const res = await db.updatePassword(resetPasswordVal);
      if (res.success) {
        setResetSuccess(true);
        showToast(t.passwordUpdatedMsg, 'success');
      } else {
        showToast(res.error || t.resetLinkExpiredError, 'error');
      }
    } catch (err: any) {
      showToast(err.message || t.resetLinkExpiredError, 'error');
    } finally {
      setResetLoading(false);
    }
  };

  // Sign out helper
  const handleSignOut = async () => {
    try { await db.logout(); }
    catch {
      showToast(lang === 'bm' ? 'Log keluar tidak dapat disahkan. Sila cuba semula.' : 'Logout could not be confirmed. Please retry.', 'error');
      return;
    }
    clearAccountState();
    setLoginEmail('');
    setLoginPassword('');
    showToast(t.toastLogoutSuccess, 'success');
    setPage('home');
  };

  // Save/Update full Profile information
  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !profile) return;

    if (subscription?.status === 'cancelled') {
      showToast(
        lang === 'bm'
          ? 'Langganan anda telah tamat. Kemas kini pembayaran anda untuk menyunting profil anda - halaman kecemasan anda akan terus berfungsi dengan maklumat terakhir yang disimpan dalam masa ini.'
          : 'Your subscription has lapsed. Update your payment to edit your profile - your emergency page will keep working with your last saved information in the meantime.',
        'error'
      );
      return;
    }

    const hasIncomplete = editContacts.some(
      c => (c.name.trim() !== '' && c.phone.trim() === '') || (c.name.trim() === '' && c.phone.trim() !== '')
    );

    if (hasIncomplete) {
      showToast(lang === 'bm' ? 'Sila masukkan nama dan no. telefon waris dengan lengkap.' : 'Please enter complete name and phone number for all emergency contacts.', 'error');
      return;
    }

    if (editContacts.some(c => c.name.trim() !== '' && c.phone.trim() !== '') && !editConsentContacts) {
      showToast(t.pdpaConsentContacts, 'error');
      return;
    }

    const isAnyInsuranceEnabled = !!(editVisibleFields.medical_insurance || editVisibleFields.vehicle_insurance);
    if (isAnyInsuranceEnabled && !insuranceConsentChecked) {
      showToast(
        lang === 'bm'
          ? 'Sila tandakan persetujuan pendedahan maklumat insurans awam untuk memaparkannya.'
          : 'Please acknowledge the public insurance disclosure consent to display insurance info.',
        'error'
      );
      return;
    }

    setIsLoading(true);

    const filteredContacts = editContacts
      .filter(c => c.name.trim() !== '' && c.phone.trim() !== '')
      .map((c, index) => ({
        ...c,
        profile_id: profile.id,
        priority_order: index + 1
      }));

    const updatedProfile: Profile = {
      ...profile,
      profile_label: editProfileLabel.trim() || 'Me',
      is_hidden: editIsHidden,
      visible_fields: editVisibleFields,
      blood_type: editBloodType,
      allergies: editAllergies,
      conditions: editConditions,
      medications: editMedications,
      organ_donor: editOrganDonor,
      doctor_contact: editDoctorContact,
      medical_insurance_provider: editMedInsuranceProvider.trim() || null,
      medical_insurance_policy_number: editMedInsurancePolicy.trim() || null,
      medical_insurance_hotline: editMedInsuranceHotline.trim() || null,
      vehicle_insurance_provider: editVehInsuranceProvider.trim() || null,
      vehicle_insurance_policy_number: editVehInsurancePolicy.trim() || null,
      vehicle_insurance_hotline: editVehInsuranceHotline.trim() || null,
      language_preference: lang,
      updated_at: new Date().toISOString()
    };

    const { success, error } = await db.updateProfileAndContacts(updatedProfile, filteredContacts);
    setIsLoading(false);

    if (success) {
      showToast(t.toastSaveProfileSuccess, 'success');
      await loadUserData(user.id);
      setPage('dashboard');
    } else {
      showToast(error || t.toastErrorGeneric, 'error');
    }
  };

  // Copy Emergency profile QR link to clipboard
  const handleCopyLink = () => {
    if (!profile) return;
    const absoluteUrl = `${window.location.origin}/p/${profile.id}`;

    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(absoluteUrl)
        .then(() => showToast(t.toastCopied, 'success'))
        .catch(() => copyFallback(absoluteUrl));
    } else {
      copyFallback(absoluteUrl);
    }
  };

  // Print B2C Personal Emergency QR Sticker
  const handlePrintB2CSticker = (pinToPrint?: string) => {
    if (!qrCodeDataUrl) return;
    const pin = pinToPrint || (activeStickers && activeStickers[0]?.pin) || 'JGA-QR';
    const printWindow = window.open('', '_blank', 'width=650,height=750');
    if (!printWindow) return;
    printWindow.document.write(generateB2CStickerPrintHtml(pin, qrCodeDataUrl));
    printWindow.document.close();
  };

  const copyFallback = (text: string) => {
    try {
      const textArea = document.createElement("textarea");
      textArea.value = text;
      document.body.appendChild(textArea);
      textArea.focus();
      textArea.select();
      document.execCommand('copy');
      document.body.removeChild(textArea);
      showToast(t.toastCopied, 'success');
    } catch (err) {
      showToast(text, 'success');
    }
  };

  const toggleLanguage = () => {
    const next: Language = lang === 'bm' ? 'en' : 'bm';
    setLang(next);
    localStorage.setItem('jaga_lang', next);
  };

  const handleToggleProfileStatus = async () => {
    if (!profile) return;
    setIsTogglingProfileStatus(true);
    try {
      const newStatus = profile.is_active === false ? true : false;
      const res = await db.toggleProfileStatus(profile.id, newStatus);
      if (res.success) {
        setProfile({ ...profile, is_active: newStatus });
        showToast(newStatus ? t.toastReactivateSuccess : t.toastDeactivateSuccess, 'success');
        setShowDeactivateModal(false);
      } else {
        showToast(res.message || t.toastErrorGeneric, 'error');
      }
    } catch (err: any) {
      showToast(t.toastErrorGeneric, 'error');
    } finally {
      setIsTogglingProfileStatus(false);
    }
  };

  const handleWithdrawProfile = async () => {
    if (!profile || isTogglingProfileStatus) return;
    setIsTogglingProfileStatus(true);
    try {
      const result = await db.withdrawProfile(profile.id);
      if (!result.success) {
        showToast(lang === 'bm' ? 'Maklumat belum dirahsiakan. Sila cuba lagi.' : 'Privacy withdrawal was not saved. Please retry.', 'error');
        return;
      }
      setProfile({ ...profile, is_hidden: true });
      setEditIsHidden(true);
      setViewingProfile(null);
      setViewingUser(null);
      setViewingContacts([]);
      setViewingStickers([]);
      showToast(lang === 'bm' ? 'Maklumat kecemasan telah dirahsiakan.' : 'Emergency information is now private.', 'success');
    } finally { setIsTogglingProfileStatus(false); }
  };

  // Sticker Deactivation by Sticker ID (Feature 1)
  const handleConfirmDeactivateSticker = async () => {
    if (!user || !deactivatingStickerId) return;
    setIsDeactivatingSticker(true);
    try {
      const res = await db.deactivateSticker(deactivatingStickerId, user.id);
      if (res.success) {
        setActiveStickers(prev => prev.map(s => s.id === deactivatingStickerId ? { ...s, status: 'disabled' } : s));
        showToast(t.toastStickerDeactivated, 'success');
        setDeactivatingStickerId(null);
      } else {
        showToast(res.error || t.toastErrorGeneric, 'error');
      }
    } catch (err: any) {
      showToast(t.toastErrorGeneric, 'error');
    } finally {
      setIsDeactivatingSticker(false);
    }
  };

  const handleReactivateSticker = async (pin: string) => {
    if (!profile) return;
    try {
      const res = await db.reactivateSticker(pin, profile.id);
      if (res.success) {
        setActiveStickers(prev => prev.map(s => (s.pin && s.pin.toUpperCase() === pin.toUpperCase()) ? { ...s, status: 'activated' } : s));
        showToast(t.toastStickerReactivated, 'success');
      } else {
        showToast(res.message || t.toastErrorGeneric, 'error');
      }
    } catch (err) {
      showToast(t.toastErrorGeneric, 'error');
    }
  };

  // Delete individual profile (Feature 3)
  const handleConfirmDeleteProfile = async () => {
    if (!user || !deletingProfileId) return;
    if (deleteConfirmInput.trim().toUpperCase() !== 'DELETE') {
      showToast(lang === 'bm' ? 'Sila taip DELETE untuk mengesahkan pemadaman.' : 'Please type DELETE to confirm deletion.', 'error');
      return;
    }
    setIsDeletingLifecycle(true);
    try {
      const res = await db.deleteProfile(deletingProfileId, user.id);
      if (res.success) {
        showToast(lang === 'bm' ? 'Profil berjaya dipadam.' : 'Profile successfully deleted.', 'success');
        setDeletingProfileId(null);
        setDeleteConfirmInput('');
        await loadUserData(user.id);
      } else {
        showToast(res.error || t.toastErrorGeneric, 'error');
      }
    } catch (err: any) {
      showToast(t.toastErrorGeneric, 'error');
    } finally {
      setIsDeletingLifecycle(false);
    }
  };

  // Delete entire account (Feature 3)
  const handleConfirmDeleteAccount = async () => {
    if (!user) return;
    if (deleteConfirmInput.trim().toUpperCase() !== 'DELETE') {
      showToast(lang === 'bm' ? 'Sila taip DELETE untuk mengesahkan pemadaman.' : 'Please type DELETE to confirm deletion.', 'error');
      return;
    }
    setIsDeletingLifecycle(true);
    try {
      const res = await db.deleteAccount(user.id);
      if (res.success) {
        showToast(lang === 'bm' ? 'Akaun dan semua data anda telah dipadam.' : 'Your account and all data have been deleted.', 'success');
        setShowDeleteAccountModal(false);
        setDeleteConfirmInput('');
        await handleSignOut();
      } else {
        showToast(res.error || t.toastErrorGeneric, 'error');
      }
    } catch (err: any) {
      showToast(t.toastErrorGeneric, 'error');
    } finally {
      setIsDeletingLifecycle(false);
    }
  };

  const handleTestScan = () => {
    if (!profile) return;
    const url = `/p/${profile.id}`;
    window.open(url, '_blank');
  };

  const isAdminWorkspace = Boolean(page.startsWith('admin') && user?.is_admin);
  const isWorkforceWorkspace = Boolean(page === 'workforce' && user);
  const isWorkspaceShell = isAdminWorkspace || isWorkforceWorkspace;

  return (
    <div className={`min-h-screen font-sans flex flex-col selection:bg-[#FF2A2A] selection:text-white relative bg-transparent text-white radial-bg-glow ${page === 'emergency' ? 'emergency-bg' : ''}`}>

      {/* 1. Optical Scroll Filament + Border Flashlight (All Public Non-Emergency Views) & Hyperspeed (Home) */}
      {!isWorkspaceShell && page !== 'emergency' && page !== 'field-collect' && page !== 'site-report' && (
        <>
          <BorderFlashlightObserver />
          <motion.div
            aria-hidden="true"
            style={{ scaleX: scrollFilamentScale }}
            className="fixed top-0 left-0 right-0 h-[1.5px] origin-left z-50 pointer-events-none bg-gradient-to-r from-[#FF2A2A]/70 via-[#FF2A2A] to-white/90"
          />
        </>
      )}
      {page === 'home' && (
        <div className="fixed inset-0 w-full h-full z-0 overflow-hidden pointer-events-none opacity-45">
          <React.Suspense fallback={<div className="w-full h-full bg-[#070A12]" />}>
            <Hyperspeed effectOptions={HYPERSPEED_OPTIONS} />
          </React.Suspense>
          <div className="fixed inset-0 bg-gradient-to-b from-[#070A12]/80 via-[#070A12]/50 to-[#070A12]/90 pointer-events-none"></div>
        </div>
      )}

      {/* Visual Toast Notification Banner */}
      <AnimatePresence>
        {toast && (
          <motion.div
            initial={{ opacity: 0, y: -50 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -50 }}
            className="fixed top-5 left-1/2 -translate-x-1/2 z-50 px-6 py-3.5 rounded-full shadow-2xl flex items-center gap-3 text-xs font-bold tracking-wide border transition-all duration-300 liquid-glass-strong"
            style={{
              borderColor: toast.type === 'success' ? 'rgba(16, 185, 129, 0.5)' : 'rgba(255, 42, 42, 0.7)',
              backgroundColor: toast.type === 'success' ? 'rgba(16, 185, 129, 0.25)' : 'rgba(255, 42, 42, 0.3)',
              color: '#FFFFFF'
            }}
          >
            {toast.type === 'success' ? <CheckCircle size={20} className="text-emerald-400" /> : <AlertTriangle size={20} className="text-[#FF2A2A]" />}
            {toast.message}
          </motion.div>
        )}
      </AnimatePresence>

      {/* Main Container Floating Above Video */}
      <div className="relative z-10 flex-1 flex flex-col min-h-screen">

        {/* Seamless Smart Top Nav Bar — Transparent at Top, Outline-Only on Scroll */}
        {!isWorkspaceShell && page !== 'emergency' && page !== 'field-collect' && page !== 'site-report' && (
          <header className="sticky top-0 z-40 px-4 sm:px-6 lg:px-8 pt-3 pb-2 transition-all duration-300">
            <div
              className={`mx-auto rounded-full flex items-center justify-between gap-4 transition-all duration-300 ${isNavScrolled
                ? 'max-w-[1140px] h-14 px-4 sm:px-5 bg-transparent backdrop-blur-md border border-white/[0.24] shadow-[0_0_0_1px_rgba(255,255,255,0.04),0_12px_36px_-14px_rgba(0,0,0,0.45)]'
                : 'max-w-[1380px] h-16 px-2 sm:px-4 bg-transparent border border-transparent'
                }`}
            >

              {/* Brand Logo */}
              <button
                onClick={() => { setPage('home'); setAccountMenuOpen(false); }}
                className="flex items-center gap-2.5 shrink-0 group focus:outline-none"
              >
                <img
                  src="/logo.png"
                  alt="jagamy Logo"
                  className="h-9 sm:h-10 w-auto object-contain group-hover:scale-105 transition-transform duration-300 drop-shadow-[0_0_12px_rgba(255,42,42,0.45)]"
                />
                <span className="font-display font-extrabold text-lg sm:text-xl tracking-tight text-white whitespace-nowrap">
                  JAGA<span className="text-[#FF2A2A]">MY</span>
                </span>
              </button>

              {/* Compact Center Pill Navigation (4 Focused Links) */}
              <nav className="hidden lg:flex items-center gap-1 relative">
                {[
                  { id: 'home' as const, label: t.home, active: page === 'home', onClick: () => setPage('home') },
                  { id: 'shop' as const, label: t.shop, active: page === 'shop', onClick: () => setPage('shop') },
                  { id: 'activate' as const, label: t.activate, active: page === 'activate', onClick: () => setPage('activate') },
                ].map((navItem) => (
                  <button
                    key={navItem.id}
                    type="button"
                    onClick={navItem.onClick}
                    className={`relative px-3.5 py-1.5 rounded-full text-xs transition-colors whitespace-nowrap shrink-0 ${navItem.active ? 'text-white font-bold' : 'text-white/70 hover:text-white font-medium'
                      }`}
                  >
                    {navItem.active && (
                      <motion.span
                        layoutId="sentinel-nav-pill"
                        transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                        className="absolute inset-0 rounded-full bg-white/[0.10] border border-white/[0.16] -z-10"
                      />
                    )}
                    <span>{navItem.label}</span>
                  </button>
                ))}

                <a
                  href="/company-profile"
                  className="px-3.5 py-1.5 rounded-full text-xs font-medium text-white/70 hover:text-white hover:bg-white/[0.06] transition-colors whitespace-nowrap shrink-0"
                >
                  {lang === 'bm' ? 'Profil Syarikat' : 'Company Profile'}
                </a>

                <a
                  href="/founder"
                  className="pl-1.5 pr-3.5 py-1 rounded-full text-xs font-medium text-white/80 hover:text-white bg-white/[0.04] hover:bg-white/[0.09] border border-white/[0.10] flex items-center gap-2 transition-colors whitespace-nowrap shrink-0"
                  title={lang === 'bm' ? 'Kad Hubungan Pengasas' : 'Founder Business Card'}
                >
                  <img
                    src="/founder-portrait.jpg"
                    alt="Tharshann Rao"
                    className="w-5 h-5 rounded-full object-cover object-top ring-1 ring-amber-400/50 shrink-0"
                  />
                  <span>{lang === 'bm' ? 'Pengasas' : 'Founder'}</span>
                </a>
              </nav>

              {/* Smart Right Cluster: Language + Single Account/Workspace Switcher */}
              <div className="hidden lg:flex items-center gap-2 shrink-0">
                <button
                  onClick={toggleLanguage}
                  className="px-2.5 py-1.5 rounded-full text-[11px] font-mono font-semibold text-white/70 hover:text-white hover:bg-white/[0.06] flex items-center gap-1.5 transition shrink-0 whitespace-nowrap"
                  title={t.toggleLanguage}
                >
                  <Globe size={13} className="text-[#FF2A2A] shrink-0" />
                  <span>{lang.toUpperCase()}</span>
                </button>

                {user ? (
                  <div className="relative" ref={accountMenuRef}>
                    <button
                      type="button"
                      onClick={() => setAccountMenuOpen((prev) => !prev)}
                      aria-expanded={accountMenuOpen}
                      aria-haspopup="menu"
                      className="px-3.5 py-1.5 rounded-full text-xs font-bold text-white bg-white/[0.06] hover:bg-white/[0.11] border border-white/[0.16] flex items-center gap-2 transition whitespace-nowrap shrink-0"
                    >
                      <span
                        className={`w-1.5 h-1.5 rounded-full shrink-0 ${user.is_admin ? 'bg-amber-400' : hasWorkforceAccess ? 'bg-[#FF2A2A]' : 'bg-emerald-400'
                          }`}
                      />
                      <span className="max-w-[130px] truncate">{user.full_name}</span>
                      <ChevronDown size={13} className={`text-white/60 transition-transform duration-200 ${accountMenuOpen ? 'rotate-180' : ''}`} />
                    </button>

                    <AnimatePresence>
                      {accountMenuOpen && (
                        <motion.div
                          initial={{ opacity: 0, y: 6, scale: 0.98 }}
                          animate={{ opacity: 1, y: 0, scale: 1 }}
                          exit={{ opacity: 0, y: 6, scale: 0.98 }}
                          transition={{ duration: 0.16 }}
                          role="menu"
                          className="absolute right-0 mt-2 w-60 bg-[#080C15]/95 backdrop-blur-2xl border border-white/15 rounded-2xl p-2 shadow-2xl space-y-1 z-50"
                        >
                          <button
                            type="button"
                            role="menuitem"
                            onClick={() => {
                              setAccountMenuOpen(false);
                              setPage('dashboard');
                              void loadUserData(user.id);
                            }}
                            className={`w-full px-3 py-2 rounded-xl text-xs font-semibold flex items-center justify-between transition ${page === 'dashboard' ? 'bg-white/[0.10] text-white font-bold' : 'text-white/80 hover:text-white hover:bg-white/[0.06]'
                              }`}
                          >
                            <span className="flex items-center gap-2">
                              <QrCode size={14} className="text-emerald-400" />
                              <span>{t.dashboard}</span>
                            </span>
                          </button>

                          {(hasWorkforceAccess || user.is_admin) && (
                            <button
                              type="button"
                              role="menuitem"
                              onClick={() => {
                                setAccountMenuOpen(false);
                                setPage('workforce');
                                window.history.pushState({}, '', '/workforce');
                              }}
                              className="w-full px-3 py-2 rounded-xl text-xs font-semibold text-white/85 hover:text-white hover:bg-white/[0.06] flex items-center justify-between transition"
                            >
                              <span className="flex items-center gap-2">
                                <Building2 size={14} className="text-[#FF2A2A]" />
                                <span>Workforce Portal</span>
                              </span>
                              <span className="w-1.5 h-1.5 rounded-full bg-[#FF2A2A]" />
                            </button>
                          )}

                          {user.is_admin && (
                            <button
                              type="button"
                              role="menuitem"
                              onClick={async () => {
                                setAccountMenuOpen(false);
                                setPage('admin-dashboard');
                                window.history.pushState({}, '', '/admin/dashboard');
                                await checkAdminAccessServer(user.id);
                                await loadAdminOverview(user.id);
                              }}
                              className="w-full px-3 py-2 rounded-xl text-xs font-semibold text-amber-200 hover:bg-amber-500/10 flex items-center justify-between transition"
                            >
                              <span className="flex items-center gap-2">
                                <Shield size={14} className="text-amber-400" />
                                <span>{t.adminPanel}</span>
                              </span>
                              <span className="w-1.5 h-1.5 rounded-full bg-amber-400" />
                            </button>
                          )}

                          {isMasterAdmin && (
                            <button
                              type="button"
                              role="menuitem"
                              onClick={() => {
                                setAccountMenuOpen(false);
                                setPage('admin-master');
                                window.history.pushState({}, '', '/admin/master');
                              }}
                              className="w-full px-3 py-2 rounded-xl text-xs font-bold text-amber-300 bg-amber-500/10 hover:bg-amber-500/20 border border-amber-400/25 flex items-center gap-2 transition"
                            >
                              <Crown size={14} className="text-amber-400" />
                              <span>{lang === 'bm' ? 'Kawalan Utama' : 'Master Control'}</span>
                            </button>
                          )}

                          <div className="pt-1 mt-1 border-t border-white/10">
                            <button
                              type="button"
                              role="menuitem"
                              onClick={() => {
                                setAccountMenuOpen(false);
                                void handleSignOut();
                              }}
                              className="w-full px-3 py-2 rounded-xl text-xs font-semibold text-red-400 hover:bg-red-500/10 flex items-center gap-2 transition"
                            >
                              <LogOut size={14} />
                              <span>{t.logout}</span>
                            </button>
                          </div>
                        </motion.div>
                      )}
                    </AnimatePresence>
                  </div>
                ) : (
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      onClick={() => setPage('login')}
                      className="text-white/80 hover:text-white text-xs font-semibold py-1.5 px-3 transition whitespace-nowrap"
                    >
                      {t.login}
                    </button>
                    <button
                      onClick={() => setPage('register')}
                      className="bg-[#FF2A2A] hover:bg-red-600 text-white text-xs font-extrabold py-1.5 px-4 rounded-full shadow-lg neon-red-glow transition-all hover:scale-105 whitespace-nowrap"
                    >
                      {t.register}
                    </button>
                  </div>
                )}
              </div>

              {/* Mobile menu toggle */}
              <div className="flex items-center gap-2 lg:hidden shrink-0">
                <button
                  onClick={toggleLanguage}
                  className="liquid-glass-pill p-2 rounded-full text-xs text-white/90"
                  title={t.toggleLanguage}
                >
                  <Globe size={16} className="text-[#FF2A2A]" />
                </button>
                <button
                  onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
                  className="liquid-glass-pill p-2 rounded-full text-white"
                  id="mobile-menu-btn"
                >
                  {mobileMenuOpen ? <X size={20} /> : <Menu size={20} />}
                </button>
              </div>

            </div>

            {/* Mobile dropdown menu */}
            <AnimatePresence>
              {mobileMenuOpen && (
                <motion.div
                  initial={{ opacity: 0, height: 0 }}
                  animate={{ opacity: 1, height: 'auto' }}
                  exit={{ opacity: 0, height: 0 }}
                  className="lg:hidden mt-2 max-w-[1380px] mx-auto liquid-glass-strong rounded-3xl p-5 overflow-hidden space-y-3 border border-white/20"
                >
                  <button
                    onClick={() => { setPage('home'); setMobileMenuOpen(false); }}
                    className="block w-full text-left py-2 text-white/90 font-medium text-sm"
                  >
                    {t.home}
                  </button>
                  <a
                    href="/company-profile"
                    onClick={() => setMobileMenuOpen(false)}
                    className="block w-full text-left py-2 text-white/85 hover:text-white font-medium text-sm flex items-center gap-2"
                  >
                    <Building2 size={16} className="text-[#FF2A2A]" /> {lang === 'bm' ? 'Profil Syarikat' : 'Company Profile'}
                  </a>
                  <a
                    href="/founder"
                    onClick={() => setMobileMenuOpen(false)}
                    className="block w-full text-left py-2 text-amber-200 hover:text-white font-medium text-sm flex items-center gap-2.5"
                  >
                    <img
                      src="/founder-portrait.jpg"
                      alt="Tharshann Rao"
                      className="w-5 h-5 rounded-full object-cover object-top ring-1 ring-amber-400/50 shrink-0"
                    />
                    <span>{lang === 'bm' ? 'Kad Pengasas' : 'Founder Card'}</span>
                  </a>
                  <button
                    onClick={() => { setPage('shop'); setMobileMenuOpen(false); }}
                    className="block w-full text-left py-2 text-amber-300 font-bold text-sm flex items-center gap-2"
                  >
                    <ShoppingBag size={16} /> {t.shop}
                  </button>
                  <button
                    onClick={() => { setPage('activate'); setMobileMenuOpen(false); }}
                    className="block w-full text-left py-2 text-emerald-300 font-bold text-sm flex items-center gap-2"
                  >
                    <Tag size={16} /> {t.activate}
                  </button>

                  {user && (hasWorkforceAccess || user.is_admin) && (
                    <button
                      onClick={() => {
                        setPage('workforce');
                        window.history.pushState({}, '', '/workforce');
                        setMobileMenuOpen(false);
                      }}
                      className="block w-full text-left py-2 text-red-300 font-black text-sm flex items-center gap-2"
                    >
                      <Building2 size={16} /> Workforce
                    </button>
                  )}

                  {user?.is_admin && (
                    <button
                      onClick={async () => {
                        setPage('admin-dashboard');
                        window.history.pushState({}, '', '/admin/dashboard');
                        setMobileMenuOpen(false);
                        await checkAdminAccessServer(user.id);
                        await loadAdminOverview(user.id);
                      }}
                      className="block w-full text-left py-2 text-amber-400 font-black text-sm flex items-center gap-2"
                    >
                      <Shield size={16} /> {t.adminPanel}
                    </button>
                  )}

                  {isMasterAdmin && (
                    <button
                      onClick={() => {
                        setPage('admin-master');
                        window.history.pushState({}, '', '/admin/master');
                        setMobileMenuOpen(false);
                      }}
                      className="block w-full text-left py-2 text-amber-300 font-black text-sm flex items-center gap-2 bg-amber-500/15 px-3 rounded-xl border border-amber-500/30 mb-1"
                    >
                      <Crown size={16} className="text-amber-400" />
                      <span>{lang === 'bm' ? 'Kawalan Utama (Pengasas)' : 'Master Control (Founder)'}</span>
                    </button>
                  )}

                  {user ? (
                    <>
                      <button
                        onClick={() => {
                          setPage('dashboard');
                          setMobileMenuOpen(false);
                          if (user) loadUserData(user.id);
                        }}
                        className="block w-full text-left py-2 text-white/90 font-medium text-sm"
                      >
                        {t.dashboard}
                      </button>
                      <button
                        onClick={() => { setPage('edit'); setMobileMenuOpen(false); }}
                        className="block w-full text-left py-2 text-white/90 font-medium text-sm"
                      >
                        {t.editProfileBtn}
                      </button>

                      <div className="pt-3 border-t border-white/10 flex items-center justify-between">
                        <span className="text-xs text-white/60">{user.full_name}</span>
                        <button
                          onClick={() => { handleSignOut(); setMobileMenuOpen(false); }}
                          className="flex items-center gap-1 text-[#FF2A2A] font-medium py-1 px-2 text-xs"
                        >
                          <LogOut size={14} />
                          {t.logout}
                        </button>
                      </div>
                    </>
                  ) : (
                    <div className="pt-3 border-t border-white/10 grid grid-cols-2 gap-3">
                      <button
                        onClick={() => { setPage('login'); setMobileMenuOpen(false); }}
                        className="w-full py-2.5 text-center text-white/80 font-semibold text-xs liquid-glass rounded-xl"
                      >
                        {t.login}
                      </button>
                      <button
                        onClick={() => { setPage('register'); setMobileMenuOpen(false); }}
                        className="w-full py-2.5 text-center text-white bg-[#FF2A2A] font-bold text-xs rounded-xl"
                      >
                        {t.register}
                      </button>
                    </div>
                  )}
                </motion.div>
              )}
            </AnimatePresence>

          </header>
        )}

        {/* Global Loading Overlay */}
        {isLoading && (
          <div className="fixed inset-0 bg-[#060911]/85 backdrop-blur-md z-50 flex flex-col items-center justify-center gap-4">
            <div className="w-12 h-12 border-4 border-white/20 border-t-[#FF2A2A] rounded-full animate-spin"></div>
            <p className="text-xs font-mono tracking-widest uppercase text-white/70">Memuatkan Platform Jaga...</p>
          </div>
        )}

        {/* Main Content Body */}
        <main className={isWorkspaceShell ? 'flex-1 w-full' : 'flex-1 w-full max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6'}>
          {chipPaymentId && <ChipPaymentStatus paymentId={chipPaymentId} userId={user?.id} lang={lang} onComplete={() => {
            localStorage.removeItem('pending_activation_pin');
            window.history.replaceState({}, '', '/');
            setChipPaymentId(null);
            if (user) void loadUserData(user.id);
            setPage('dashboard');
          }} />}


          {/* PAGE 1: HERO & LANDING — JAGA SENTINEL */}
          {page === 'home' && (
            <div className="space-y-16 py-4">
              {/* HERO COMMAND STAGE */}
              <div
                data-flashlight
                className="relative rounded-[2.25rem] overflow-hidden border border-white/12 bg-[#04060B] shadow-2xl min-h-[520px] flex items-center"
              >
                <div
                  className="absolute inset-0 pointer-events-none"
                  style={{
                    background:
                      'radial-gradient(ellipse 48% 64% at 75% 46%, rgba(255,42,42,0.12) 0%, rgba(255,255,255,0.035) 40%, transparent 72%)',
                  }}
                />
                <div className="absolute inset-0 bg-gradient-to-b from-white/[0.025] via-transparent to-black/30 pointer-events-none" />

                <div className="relative z-10 w-full p-7 sm:p-11 lg:p-12 flex flex-col lg:flex-row lg:items-center justify-between gap-8 lg:gap-6">
                  <div className="lg:w-[50%] space-y-6">
                    <div className="flex items-center gap-3">
                      <img
                        src="/logo.png"
                        alt="jagamy Logo"
                        className="h-9 w-auto object-contain drop-shadow-[0_0_12px_rgba(255,42,42,0.5)]"
                      />
                      <span className="text-xl font-bold tracking-tight text-white font-display">JAGA<span className="text-[#FF2A2A]">MY</span></span>
                      <span className="hidden sm:inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white/[0.05] border border-white/12 font-mono text-[10px] uppercase tracking-widest">
                        <span className="w-1.5 h-1.5 rounded-full bg-[#FF2A2A] animate-pulse" />
                        <span className="shiny-badge-text font-bold">{lang === 'bm' ? '24/7 QR KECEMASAN · MALAYSIA' : '24/7 APP-FREE EMERGENCY QR · MALAYSIA'}</span>
                      </span>
                    </div>

                    <BlurText
                      as="h1"
                      animateOnMount
                      delay={50}
                      text={lang === 'bm' ? 'Lindungi Tenaga Kerja dan Keselamatan Peribadi Anda.' : 'Protect Your Workforce and Personal Safety.'}
                      className="text-4xl sm:text-5xl lg:text-[3.5rem] font-extrabold leading-[1.06] tracking-[-0.025em] text-white font-display"
                    />

                    <p className="text-white/75 text-sm sm:text-base max-w-xl leading-relaxed">
                      {lang === 'bm'
                        ? 'Platform dipercayai untuk identiti kecemasan tempat kerja, pengurusan pekerja, dan keselamatan peribadi — untuk syarikat (B2B) dan individu (B2C).'
                        : 'A trusted platform for workplace emergency identification, worker management, and personal safety — for companies (B2B) and individuals (B2C).'}
                    </p>

                    <div className="flex flex-wrap items-center gap-3.5 pt-1">
                      <GlareHover className="rounded-full inline-flex" glareColor="rgba(255, 42, 42, 0.22)">
                        <button
                          type="button"
                          onClick={() => document.getElementById('b2b-workforce')?.scrollIntoView({ behavior: 'smooth' })}
                          className="bg-white hover:bg-white/90 text-slate-950 font-extrabold text-sm px-7 py-3.5 rounded-full shadow-[0_6px_24px_rgba(255,255,255,0.18)] transition-all duration-300 hover:scale-[1.02] flex items-center gap-2.5"
                        >
                          <span>{lang === 'bm' ? 'Terokai Tenaga Kerja (B2B)' : 'Explore Workforce (B2B)'}</span>
                          <ArrowRight size={16} />
                        </button>
                      </GlareHover>

                      <button
                        type="button"
                        onClick={() => document.getElementById('b2c-personal')?.scrollIntoView({ behavior: 'smooth' })}
                        className="liquid-glass hover:bg-white/[0.08] text-white font-bold text-sm px-6 py-3.5 rounded-full transition-all duration-300 border border-red-500/45 hover:border-red-400 flex items-center gap-2"
                      >
                        <span>{lang === 'bm' ? 'Terokai Keselamatan Peribadi (B2C)' : 'Explore Personal Safety (B2C)'}</span>
                      </button>
                    </div>

                    {/* Tactical Trust Telemetry Row */}
                    <div className="pt-4 border-t border-white/[0.10] grid grid-cols-3 gap-4 max-w-lg">
                      <div>
                        <p className="font-mono text-sm font-bold text-white">&lt; 2s</p>
                        <p className="font-mono text-[10px] uppercase tracking-wider text-white/50">{lang === 'bm' ? 'Akses QR' : 'QR Triage'}</p>
                      </div>
                      <div className="border-l border-white/[0.08] pl-4">
                        <p className="font-mono text-sm font-bold text-emerald-400">PDPA 2010</p>
                        <p className="font-mono text-[10px] uppercase tracking-wider text-white/50">{lang === 'bm' ? 'Kebenaran Jelas' : 'Explicit Consent'}</p>
                      </div>
                      <div className="border-l border-white/[0.08] pl-4">
                        <p className="font-mono text-sm font-bold text-white">24/7</p>
                        <p className="font-mono text-[10px] uppercase tracking-wider text-white/50">{lang === 'bm' ? 'Sentiasa Aktif' : 'Always Accessible'}</p>
                      </div>
                    </div>
                  </div>

                  {/* Right Interactive 3D JAGA QR Sculpture */}
                  <div className="w-full lg:w-[48%] h-[380px] sm:h-[440px] lg:h-[480px] relative">
                    <React.Suspense
                      fallback={
                        <div className="w-full h-full flex items-center justify-center font-mono text-[11px] uppercase tracking-[0.2em] text-white/45">
                          Loading 3D QR...
                        </div>
                      }
                    >
                      <DaylightQrSculptureCanvas lang={lang} />
                    </React.Suspense>
                  </div>
                </div>
              </div>

              <ScrollSignalDivider code="01 · B2B" />

              {/* SECTION 1: B2B / WORKFORCE */}
              <section id="b2b-workforce" className="space-y-8 scroll-mt-24">
                <div className="space-y-2">
                  <span className="text-xs font-mono font-bold text-[#FF2A2A] tracking-widest uppercase">
                    {lang === 'bm' ? '01 · B2B / TENAGA KERJA' : '01 · B2B / WORKFORCE'}
                  </span>
                  <BlurText
                    as="h2"
                    text={lang === 'bm' ? 'Keselamatan Tenaga Kerja untuk Majikan.' : 'Workforce Safety for Employers.'}
                    className="text-3xl sm:text-4xl font-display font-extrabold text-white tracking-tight"
                  />
                  <p className="text-xs sm:text-sm text-white/70 max-w-2xl">
                    {lang === 'bm'
                      ? 'Pusatkan rekod pekerja, agihkan identiti QR kecemasan, urus kesediaan operasi, dan pastikan pasukan anda sentiasa bersedia.'
                      : 'Centralize worker records, assign emergency QR identification, manage operational readiness, and keep your workforce prepared.'}
                  </p>
                </div>

                {/* 5-Step Kinetic B2B Workflow Pipeline */}
                <AnimatedContent distance={22}>
                  <B2BWorkflowPipeline lang={lang} />
                </AnimatedContent>

                {/* B2B Workforce Plans (Unified Minimalist Luxury Table) */}
                <AnimatedContent distance={24}>
                  <div className="space-y-6">
                    <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
                      <div className="space-y-1">
                        <h3 className="text-xl font-display font-semibold text-white tracking-[-0.02em]">
                          {lang === 'bm' ? 'Pelan Tenaga Kerja (B2B)' : 'Workforce Plans'}
                        </h3>
                        <p className="text-xs text-white/55">
                          {lang === 'bm'
                            ? 'Pindahan bank terus · Sebut harga, invois 7 hari & resit rasmi.'
                            : 'Direct bank transfer · Quotation, 7-day invoice & official receipt.'}
                        </p>
                      </div>

                      {/* 12-Month (default) vs 6-Month toggle */}
                      <div
                        role="tablist"
                        aria-label={lang === 'bm' ? 'Tempoh bil B2B' : 'B2B billing cycle'}
                        className="inline-flex items-center p-1 rounded-full bg-white/[0.03] border border-white/[0.08] self-start md:self-auto"
                      >
                        <button
                          type="button"
                          role="tab"
                          aria-selected={b2bBillingCycle === '12m'}
                          onClick={() => setB2bBillingCycle('12m')}
                          className={`relative px-4 py-2 rounded-full text-xs font-semibold transition-colors flex items-center gap-2 cursor-pointer whitespace-nowrap ${b2bBillingCycle === '12m'
                            ? 'text-slate-950'
                            : 'text-white/60 hover:text-white'
                            }`}
                        >
                          {b2bBillingCycle === '12m' && (
                            <motion.span
                              layoutId="b2b-billing-pill"
                              transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                              className="absolute inset-0 rounded-full bg-white shadow-sm"
                              aria-hidden="true"
                            />
                          )}
                          <span className="relative z-10">{lang === 'bm' ? 'Pelan 12 Bulan' : '12-Month'}</span>
                          <span
                            className={`relative z-10 text-[10px] font-mono ${b2bBillingCycle === '12m'
                              ? 'text-emerald-700 font-semibold'
                              : 'text-emerald-400/90'
                              }`}
                          >
                            {lang === 'bm' ? 'Percuma 2 bln' : '2 mo free'}
                          </span>
                        </button>
                        <button
                          type="button"
                          role="tab"
                          aria-selected={b2bBillingCycle === '6m'}
                          onClick={() => setB2bBillingCycle('6m')}
                          className={`relative px-4 py-2 rounded-full text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${b2bBillingCycle === '6m'
                            ? 'text-slate-950'
                            : 'text-white/60 hover:text-white'
                            }`}
                        >
                          {b2bBillingCycle === '6m' && (
                            <motion.span
                              layoutId="b2b-billing-pill"
                              transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                              className="absolute inset-0 rounded-full bg-white shadow-sm"
                              aria-hidden="true"
                            />
                          )}
                          <span className="relative z-10">{lang === 'bm' ? 'Pelan 6 Bulan' : '6-Month'}</span>
                        </button>
                      </div>
                    </div>

                    <div
                      data-flashlight
                      className="rounded-3xl bg-[#07090F]/80 backdrop-blur-xl border border-white/[0.08] overflow-hidden relative"
                    >
                      <div
                        className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-white/15 to-transparent z-10"
                        aria-hidden="true"
                      />

                      <div className="grid grid-cols-1 md:grid-cols-3 divide-y md:divide-y-0 md:divide-x divide-white/[0.07]">
                        {B2B_PLANS.map((plan) => {
                          const activePrice = plan.pricing[b2bBillingCycle];
                          const isFeatured = plan.recommended;
                          return (
                            <div
                              key={plan.id}
                              className={`p-7 sm:p-8 flex flex-col justify-between gap-7 relative transition-colors ${isFeatured
                                ? 'bg-white/[0.025]'
                                : 'hover:bg-white/[0.015]'
                                }`}
                            >
                              {isFeatured && (
                                <div
                                  className="absolute inset-x-0 top-0 h-[2px] bg-[#FF2A2A]"
                                  aria-hidden="true"
                                />
                              )}

                              <div className="space-y-6">
                                <div className="flex items-center justify-between gap-2">
                                  <span
                                    className={`text-[11px] font-mono uppercase tracking-[0.16em] ${isFeatured ? 'text-white/90 font-semibold' : 'text-white/45'
                                      }`}
                                  >
                                    {plan.index} / {plan.name[lang]}
                                  </span>
                                  {isFeatured && (
                                    <span className="inline-flex items-center gap-1.5 text-[10px] font-mono uppercase tracking-[0.12em] text-[#FF2A2A]">
                                      <span className="w-1.5 h-1.5 rounded-full bg-[#FF2A2A]" />
                                      <span>{lang === 'bm' ? 'Popular' : 'Popular'}</span>
                                    </span>
                                  )}
                                </div>

                                <div className="space-y-1.5 md:min-h-[76px]">
                                  <div className="flex items-baseline flex-wrap gap-1.5">
                                    <span className="text-3xl sm:text-[2rem] font-display font-bold text-white tracking-[-0.02em] tabular-nums">
                                      {activePrice.priceDisplay[lang]}
                                    </span>
                                    <span className="text-xs text-white/45">{activePrice.priceSubtext[lang]}</span>
                                  </div>
                                  <p
                                    className={`text-[11.5px] leading-snug ${b2bBillingCycle === '12m' ? 'text-emerald-400/90' : 'text-white/50'
                                      }`}
                                  >
                                    {activePrice.breakdown[lang]}
                                  </p>
                                </div>

                                <div className="py-4 border-y border-white/[0.07] space-y-1">
                                  <p className="text-xs font-medium text-white/90">{plan.allowance[lang]}</p>
                                  <p className="text-[11px] text-white/45">
                                    {lang === 'bm' ? 'Tempat tambahan: ' : 'Extra seat: '}
                                    <span className="text-white/75">{plan.extraWorkerSeat.rate[lang]}</span>
                                  </p>
                                </div>

                                <ul className="space-y-2.5 text-[12.5px] text-white/75">
                                  {plan.modules.map((mod) => (
                                    <li key={mod.en} className="flex items-start gap-2.5">
                                      <Check
                                        size={14}
                                        className={`shrink-0 mt-0.5 ${isFeatured ? 'text-[#FF2A2A]' : 'text-white/35'}`}
                                      />
                                      <span>{mod[lang]}</span>
                                    </li>
                                  ))}
                                </ul>
                              </div>

                              <div>
                                {isFeatured ? (
                                  <GlareHover className="rounded-full w-full block" glareColor="rgba(255, 42, 42, 0.22)">
                                    <a
                                      href={getB2BWhatsAppUrl(plan.name.en, b2bBillingCycle)}
                                      target="_blank"
                                      rel="noopener noreferrer"
                                      className="w-full font-semibold text-xs py-3 rounded-full transition flex items-center justify-center gap-1.5 bg-white hover:bg-white/90 text-slate-950"
                                    >
                                      <span>{lang === 'bm' ? 'Mohon Sebut Harga' : 'Request Quotation'}</span>
                                      <ArrowRight size={14} />
                                    </a>
                                  </GlareHover>
                                ) : (
                                  <a
                                    href={getB2BWhatsAppUrl(plan.name.en, b2bBillingCycle)}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="w-full font-semibold text-xs py-3 rounded-full transition flex items-center justify-center gap-1.5 bg-white/[0.04] hover:bg-white/[0.10] text-white/90 border border-white/[0.10]"
                                  >
                                    <span>
                                      {plan.id === 'enterprise'
                                        ? (lang === 'bm' ? 'Hubungi Pasukan B2B' : 'Contact B2B Sales')
                                        : (lang === 'bm' ? 'Mohon Sebut Harga' : 'Request Quotation')}
                                    </span>
                                  </a>
                                )}
                              </div>
                            </div>
                          );
                        })}
                      </div>

                      {/* Integrated Quiet Terms Strip */}
                      <div className="border-t border-white/[0.07] bg-white/[0.015] px-7 py-4 sm:px-8 flex flex-col lg:flex-row lg:items-center justify-between gap-3 text-[11px] text-white/45">
                        <p className="leading-relaxed">
                          {lang === 'bm'
                            ? 'Tukar tempat percuma (RM0) · Pelekat QR tambahan RM5/unit (RM50 / pek 10) · Tempat tambahan diprorata · Tempoh ehsan 14 hari'
                            : 'Free seat swaps (RM0) · Extra QR stickers RM5 each (RM50 / 10-pack) · Extra seats pro-rated · 14-day renewal grace period'}
                        </p>
                        <a
                          href={getB2BMailtoUrl(undefined, b2bBillingCycle)}
                          className="inline-flex items-center gap-1.5 font-mono text-white/55 hover:text-white underline underline-offset-4 decoration-white/20 hover:decoration-white/60 transition whitespace-nowrap shrink-0"
                        >
                          <Mail size={11} />
                          <span>{B2B_CONTACT.email}</span>
                        </a>
                      </div>
                    </div>
                  </div>
                </AnimatedContent>

                {/* Seamless Infinite Sector Marquee */}
                <B2BSectorMarquee lang={lang} />
              </section>

              <ScrollSignalDivider code="01.5 · ROI" />

              <AnimatedContent distance={24}>
                <WorkforceSafetyCalculator lang={lang} showToast={showToast} />
              </AnimatedContent>

              <ScrollSignalDivider code="02 · B2C" />

              {/* SECTION 2: B2C / PERSONAL SAFETY */}
              <section id="b2c-personal" className="space-y-8 scroll-mt-24">
                <div
                  data-flashlight
                  className="flex flex-col lg:flex-row gap-8 items-center justify-between rounded-3xl bg-[#07090F]/80 backdrop-blur-xl p-8 lg:p-11 border border-white/[0.08] relative overflow-hidden"
                >
                  <div
                    className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-white/15 to-transparent"
                    aria-hidden="true"
                  />
                  <div className="space-y-5 lg:w-[62%]">
                    <span className="text-xs font-mono font-bold text-[#FF2A2A] tracking-widest uppercase">
                      {lang === 'bm' ? '02 · B2C / KESELAMATAN PERIBADI' : '02 · B2C / PERSONAL SAFETY'}
                    </span>
                    <BlurText
                      as="h2"
                      text={lang === 'bm' ? 'Keselamatan Peribadi. Maklumat Anda. Kawalan Anda.' : 'Personal Safety. Your Information. Your Control.'}
                      className="text-3xl sm:text-4xl font-display font-extrabold text-white leading-tight tracking-tight"
                    />
                    <p className="text-white/65 text-sm sm:text-base max-w-xl leading-relaxed">
                      {t.heroSubtitle}
                    </p>
                    <div className="flex flex-wrap items-center gap-3 pt-2">
                      <GlareHover className="rounded-full inline-flex" glareColor="rgba(255, 42, 42, 0.22)">
                        <button
                          onClick={() => setPage(user ? 'dashboard' : 'register')}
                          className="bg-white hover:bg-white/90 text-slate-950 font-semibold text-xs sm:text-sm px-6 py-3 rounded-full shadow-lg transition flex items-center gap-2 cursor-pointer"
                        >
                          <QrCode size={16} />
                          <span>{t.heroCtaPrimary}</span>
                        </button>
                      </GlareHover>
                      <button
                        onClick={() => setPage('activate')}
                        className="bg-white/[0.04] hover:bg-white/[0.09] text-white/85 font-semibold text-xs sm:text-sm px-5 py-3 rounded-full transition border border-white/[0.11] flex items-center gap-2 cursor-pointer"
                      >
                        <Tag size={15} className="text-emerald-400" />
                        <span>{t.activate}</span>
                      </button>
                      <button
                        onClick={() => setPage('shop')}
                        className="bg-white/[0.04] hover:bg-white/[0.09] text-white/85 font-semibold text-xs sm:text-sm px-5 py-3 rounded-full transition border border-white/[0.11] flex items-center gap-2 cursor-pointer"
                      >
                        <ShoppingBag size={15} className="text-amber-400" />
                        <span>{lang === 'bm' ? 'Pelekat Tambahan RM 5.00' : 'Extra Stickers RM 5.00'}</span>
                      </button>
                    </div>
                  </div>

                  <HoloQrPreviewCard lang={lang} />
                </div>

                {/* B2C PRICING TABLE (Unified Minimalist Luxury 2-Column Panel) */}
                <AnimatedContent distance={24}>
                  <div
                    data-flashlight
                    className="max-w-4xl mx-auto rounded-3xl bg-[#07090F]/80 backdrop-blur-xl border border-white/[0.08] overflow-hidden relative"
                  >
                    <div
                      className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-white/15 to-transparent z-10"
                      aria-hidden="true"
                    />

                    <div className="grid grid-cols-1 md:grid-cols-2 divide-y md:divide-y-0 md:divide-x divide-white/[0.07]">
                      {/* Column 1: 6-Month Plan */}
                      <div className="p-7 sm:p-8 flex flex-col justify-between gap-7 hover:bg-white/[0.015] transition-colors">
                        <div className="space-y-6">
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-[11px] font-mono uppercase tracking-[0.16em] text-white/45">
                              {lang === 'bm' ? '01 / PELAN 6 BULAN' : '01 / 6-MONTH PLAN'}
                            </span>
                          </div>

                          <div className="space-y-1.5 md:min-h-[58px]">
                            <h3 className="text-lg font-display font-semibold text-white">
                              {lang === 'bm' ? 'Perlindungan Jaga 6 Bulan' : 'Jaga 6-Month Protection'}
                            </h3>
                            <p className="text-xs text-white/50">
                              {lang === 'bm' ? 'RM 10/bulan × 6 bulan (RM 60) + Yuran pendaftaran RM 20.' : 'RM 10/month × 6 months (RM 60) + RM 20 registration fee.'}
                            </p>
                          </div>

                          <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5 py-4 border-y border-white/[0.07]">
                            <span className="text-3xl sm:text-4xl font-display font-bold text-white whitespace-nowrap tabular-nums">RM 80</span>
                            <span className="text-xs text-white/45 font-medium">{lang === 'bm' ? '/ 6 bulan (termasuk daftar RM 20)' : '/ 6 months (incl. RM 20 reg fee)'}</span>
                          </div>

                          <ul className="space-y-2.5 text-[12.5px] text-white/75">
                            <li className="flex items-start gap-2.5">
                              <Check size={14} className="text-amber-400 shrink-0 mt-0.5" />
                              <span className="font-medium text-white/90">{lang === 'bm' ? '1 Pelekat Fizikal PERCUMA (diaktifkan automatik)' : '1 FREE Physical Sticker (auto-activated)'}</span>
                            </li>
                            <li className="flex items-start gap-2.5">
                              <Check size={14} className="text-white/35 shrink-0 mt-0.5" />
                              <span>{lang === 'bm' ? 'Profil kecemasan individu 24/7 & imbasan QR tanpa had' : '24/7 individual emergency profile & unlimited QR scans'}</span>
                            </li>
                            <li className="flex items-start gap-2.5">
                              <Check size={14} className="text-white/35 shrink-0 mt-0.5" />
                              <span>{lang === 'bm' ? 'Pelekat tambahan bermula RM 5.00 setiap satu' : 'Additional stickers from RM 5.00 each'}</span>
                            </li>
                          </ul>
                        </div>

                        <button
                          onClick={() => {
                            setSelectedB2CPlan('6_month');
                            setPage(user ? 'dashboard' : 'register');
                          }}
                          className="w-full bg-white/[0.04] hover:bg-white/[0.10] text-white/90 border border-white/[0.10] font-semibold text-xs py-3 rounded-full transition flex items-center justify-center gap-2 cursor-pointer"
                        >
                          <ShieldAlert size={14} />
                          <span>{lang === 'bm' ? 'Pilih Pelan 6 Bulan (RM 80)' : 'Select 6-Month Plan (RM 80)'}</span>
                        </button>
                      </div>

                      {/* Column 2: 1-Year Plan (Featured) */}
                      <div className="p-7 sm:p-8 flex flex-col justify-between gap-7 relative bg-white/[0.025]">
                        <div
                          className="absolute inset-x-0 top-0 h-[2px] bg-[#FF2A2A]"
                          aria-hidden="true"
                        />

                        <div className="space-y-6">
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-[11px] font-mono uppercase tracking-[0.16em] text-white/90 font-semibold">
                              {lang === 'bm' ? '02 / PELAN 1 TAHUN' : '02 / 1-YEAR PLAN'}
                            </span>
                            <span className="inline-flex items-center gap-1.5 text-[10px] font-mono uppercase tracking-[0.1em] text-[#FF2A2A]">
                              <span className="w-1.5 h-1.5 rounded-full bg-[#FF2A2A]" />
                              <span>{lang === 'bm' ? 'Diskaun RM 20' : 'Best Value · RM 20 Off'}</span>
                            </span>
                          </div>

                          <div className="space-y-1.5 md:min-h-[58px]">
                            <h3 className="text-lg font-display font-semibold text-white">
                              {lang === 'bm' ? 'Perlindungan Jaga 1 Tahun' : 'Jaga 1-Year Protection'}
                            </h3>
                            <p className="text-xs text-white/50">
                              {lang === 'bm' ? 'RM 10/bulan × 12 bulan (RM 120), diskaun RM 20 tahun pertama & tiada yuran daftar.' : 'RM 10/month × 12 months (RM 120), RM 20 off first year & zero registration fee.'}
                            </p>
                          </div>

                          <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5 py-4 border-y border-white/[0.07]">
                            <span className="text-3xl sm:text-4xl font-display font-bold text-white whitespace-nowrap tabular-nums">RM 100</span>
                            <span className="text-xs text-white/40 line-through font-mono">RM 120</span>
                            <span className="text-xs text-emerald-400/95 font-medium">{lang === 'bm' ? '/ tahun pertama (tiada yuran daftar)' : '/ first year (no reg fee)'}</span>
                          </div>

                          <ul className="space-y-2.5 text-[12.5px] text-white/75">
                            <li className="flex items-start gap-2.5">
                              <Check size={14} className="text-emerald-400 shrink-0 mt-0.5" />
                              <span className="font-medium text-white/90">{lang === 'bm' ? '1 Pelekat Fizikal PERCUMA (diaktifkan automatik)' : '1 FREE Physical Sticker (auto-activated)'}</span>
                            </li>
                            <li className="flex items-start gap-2.5">
                              <Check size={14} className="text-[#FF2A2A] shrink-0 mt-0.5" />
                              <span>{lang === 'bm' ? 'Profil kecemasan individu 24/7 & panggilan pantas waris' : '24/7 individual emergency profile & instant contact dialing'}</span>
                            </li>
                            <li className="flex items-start gap-2.5">
                              <Check size={14} className="text-[#FF2A2A] shrink-0 mt-0.5" />
                              <span>{lang === 'bm' ? 'Pembaharuan RM 120/tahun · Pelekat tambahan RM 5.00' : 'Renews at RM 120/year · Extra stickers from RM 5.00'}</span>
                            </li>
                          </ul>
                        </div>

                        <GlareHover className="rounded-full w-full block" glareColor="rgba(255, 42, 42, 0.22)">
                          <button
                            onClick={() => {
                              setSelectedB2CPlan('1_year');
                              setPage(user ? 'dashboard' : 'register');
                            }}
                            className="w-full bg-white hover:bg-white/90 text-slate-950 font-semibold text-xs py-3 rounded-full transition flex items-center justify-center gap-2 cursor-pointer"
                          >
                            <QrCode size={14} />
                            <span>{lang === 'bm' ? 'Pilih Pelan 1 Tahun (RM 100)' : 'Select 1-Year Plan (RM 100)'}</span>
                            <ArrowRight size={13} />
                          </button>
                        </GlareHover>
                      </div>
                    </div>

                    {/* Integrated Quiet B2C Note */}
                    <div className="border-t border-white/[0.07] bg-white/[0.015] px-7 py-3.5 text-center text-[11px] text-white/45">
                      {lang === 'bm'
                        ? 'Kedua-dua pelan menyertakan 1 pelekat fizikal percuma yang dipaut dan diaktifkan terus ke akaun anda. Pelekat tambahan bermula RM 5.00 setiap satu di Kedai.'
                        : 'Both plans include 1 free physical sticker pre-linked and auto-activated to your account. Additional stickers start at RM 5.00 each in the Shop.'}
                    </div>
                  </div>
                </AnimatedContent>
              </section>

              <ScrollSignalDivider code="03 · TRIAGE" />

              {/* UNIFIED 3D SENTINEL SIGNAL GLOBE & INTERACTIVE TRIAGE PROTOCOL */}
              <React.Suspense
                fallback={
                  <div className="rounded-3xl bg-[#07090F]/80 border border-white/[0.08] h-[420px] flex items-center justify-center font-mono text-[11px] uppercase tracking-[0.2em] text-white/40">
                    {lang === 'bm' ? 'Memuatkan Glob Isyarat 3D...' : 'Loading 3D Signal Globe...'}
                  </div>
                }
              >
                <SentinelTriageStage3D lang={lang} />
              </React.Suspense>

              <ScrollSignalDivider code="05 · FAQ" />

              {/* FAQ SECTION */}
              <React.Suspense fallback={<div className="py-8 text-center text-white/40 text-xs">Memuatkan soalan lazim...</div>}>
                <FaqSection lang={lang} />
              </React.Suspense>

              <ScrollSignalDivider code="06 · START" />

              {/* CLOSING CONVERSION STAGE */}
              <AnimatedContent distance={24}>
                <ClosingConversionStage
                  lang={lang}
                  onGetProtectedB2C={() => setPage(user ? 'dashboard' : 'register')}
                />
              </AnimatedContent>
            </div>

          )}

          {/* INTERNAL ADMIN PANEL PAGES — ATTACHED EDGE-TO-EDGE SHELL */}
          {page.startsWith('admin') && user?.is_admin && (
            <div className="min-h-screen w-full lg:grid lg:grid-cols-[260px_minmax(0,1fr)]">
              {/* FLUSH ATTACHED LEFT ADMIN SIDEBAR */}
              <aside className="bg-[#060911]/95 backdrop-blur-xl border-b lg:border-b-0 lg:border-r border-white/[0.08] lg:sticky lg:top-0 lg:h-screen flex flex-col justify-between">
                <div className="p-4 border-b border-white/[0.08] flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <img src="/logo.png" alt="JAGAMY" className="w-8 h-8 object-contain shrink-0" />
                    <div className="min-w-0">
                      <p className="font-display font-black text-base tracking-tight text-white leading-none">
                        JAGA<span className="text-[#FF2A2A]">MY</span>
                      </p>
                      <span className="inline-block mt-1 bg-amber-500/20 text-amber-300 border border-amber-400/35 text-[9px] font-black uppercase tracking-wider px-2 py-0.5 rounded-full">
                        INTERNAL ADMIN
                      </span>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={toggleLanguage}
                    className="px-2 py-1 rounded-lg bg-white/[0.04] hover:bg-white/[0.09] border border-white/10 font-mono text-[10px] font-bold text-white/75 shrink-0"
                    title={t.toggleLanguage}
                  >
                    {lang.toUpperCase()}
                  </button>
                </div>

                {/* Admin Navigation Items */}
                <nav aria-label={lang === 'bm' ? 'Navigasi Pentadbir' : 'Admin Navigation'} className="flex-1 overflow-y-auto p-3 flex lg:flex-col gap-1 overflow-x-auto lg:overflow-x-visible">
                  {[
                    {
                      id: 'admin-dashboard' as const,
                      label: t.tabOverview,
                      icon: <Activity size={16} />,
                      active: page === 'admin-dashboard',
                      onClick: async () => { setPage('admin-dashboard'); if (user) await loadAdminOverview(user.id); }
                    },
                    {
                      id: 'admin-users' as const,
                      label: t.tabUsers,
                      icon: <Users size={16} />,
                      active: page === 'admin-users',
                      onClick: async () => { setPage('admin-users'); await loadAdminUsers(); }
                    },
                    {
                      id: 'admin-stickers' as const,
                      label: t.tabStickers,
                      icon: <Tag size={16} />,
                      active: page === 'admin-stickers',
                      onClick: async () => { setPage('admin-stickers'); await loadAdminStickers(); }
                    },
                    {
                      id: 'admin-orders' as const,
                      label: t.tabOrders,
                      icon: <PackageCheck size={16} />,
                      active: page === 'admin-orders',
                      onClick: async () => { setPage('admin-orders'); await loadAdminOrders(); }
                    },
                    {
                      id: 'admin-subscriptions' as const,
                      label: t.tabSubs,
                      icon: <CreditCard size={16} />,
                      active: page === 'admin-subscriptions',
                      onClick: async () => { setPage('admin-subscriptions'); await loadAdminSubscriptions(); }
                    },
                    {
                      id: 'admin-organizations' as const,
                      label: t.tabOrganizations,
                      icon: <Building2 size={16} />,
                      active: page === 'admin-organizations' || page === 'admin-review',
                      onClick: async () => {
                        setPage('admin-organizations');
                        window.history.pushState({}, '', '/admin/organizations');
                        if (user) await loadAdminOrganizations(user.id);
                      }
                    },
                    {
                      id: 'admin-sticker-lookup' as const,
                      label: t.tabStickerLookup,
                      icon: <Search size={16} />,
                      active: page === 'admin-sticker-lookup',
                      onClick: () => {
                        setPage('admin-sticker-lookup');
                        window.history.pushState({}, '', '/admin/sticker-lookup');
                      }
                    },
                    {
                      id: 'admin-b2c-print' as const,
                      label: t.tabB2CPrint,
                      icon: <Printer size={16} />,
                      active: page === 'admin-b2c-print',
                      onClick: () => {
                        setPage('admin-b2c-print');
                        window.history.pushState({}, '', '/admin/b2c-print');
                      }
                    },
                  ].map((item, idx) => (
                    <button
                      key={item.id}
                      onClick={item.onClick}
                      className={`px-3.5 py-2.5 rounded-2xl text-xs font-bold transition flex items-center gap-2.5 shrink-0 lg:w-full text-left border ${item.active
                        ? 'bg-amber-500/18 text-amber-300 border-amber-400/40 border-l-2 border-l-amber-400 shadow-[0_0_18px_rgba(245,158,11,0.14)] font-black'
                        : 'text-white/70 hover:text-white hover:bg-white/[0.06] border-transparent'
                        }`}
                    >
                      <span className={`font-mono text-[10px] shrink-0 ${item.active ? 'text-amber-300' : 'text-white/35'}`}>
                        {String(idx + 1).padStart(2, '0')}
                      </span>
                      <span className={item.active ? 'text-amber-300' : 'text-white/50'}>{item.icon}</span>
                      <span className="truncate">{item.label}</span>
                    </button>
                  ))}
                </nav>

                {/* Pinned Bottom Actions */}
                <div className="p-3 border-t border-white/[0.08] space-y-2 shrink-0">
                  {isMasterAdmin && (
                    <button
                      onClick={() => {
                        setPage('admin-master');
                        window.history.pushState({}, '', '/admin/master');
                      }}
                      className={`w-full px-3.5 py-2.5 rounded-xl text-xs font-bold transition flex items-center gap-2.5 border ${page === 'admin-master'
                        ? 'bg-amber-400 text-slate-950 border-amber-300 shadow-lg font-black'
                        : 'bg-gradient-to-r from-amber-500/18 to-amber-600/15 text-amber-300 border-amber-500/35 hover:from-amber-500/28 hover:to-amber-600/25'
                        }`}
                    >
                      <Crown size={15} className={page === 'admin-master' ? 'text-slate-950' : 'text-amber-400'} />
                      <span>{lang === 'bm' ? 'Kawalan Utama' : 'Master Control'}</span>
                    </button>
                  )}

                  <div className="flex flex-wrap items-center gap-1.5">
                    {hasWorkforceAccess && (
                      <button
                        type="button"
                        onClick={() => {
                          setPage('workforce');
                          window.history.pushState({}, '', '/workforce');
                        }}
                        className="flex-1 px-2.5 py-2 rounded-xl text-[11px] font-semibold text-white/75 hover:text-white bg-white/[0.04] hover:bg-white/[0.08] border border-white/10 flex items-center justify-center gap-1.5 transition"
                      >
                        <Building2 size={13} className="text-[#FF2A2A]" />
                        <span>Workforce</span>
                      </button>
                    )}

                    <button
                      onClick={async () => {
                        if (user) {
                          setPage('dashboard');
                          await loadUserData(user.id);
                        }
                      }}
                      className="flex-1 px-2.5 py-2 rounded-xl text-[11px] font-semibold text-white/75 hover:text-white bg-white/[0.04] hover:bg-white/[0.08] border border-white/10 flex items-center justify-center gap-1.5 transition"
                    >
                      <ArrowRight size={13} className="rotate-180 text-white/50" />
                      <span>{lang === 'bm' ? 'Dashboard' : 'Dashboard'}</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => setPage('home')}
                      className="px-2.5 py-2 rounded-xl text-[11px] font-semibold text-white/60 hover:text-white bg-white/[0.04] hover:bg-white/[0.08] border border-white/10 transition"
                      title={t.home}
                    >
                      {t.home}
                    </button>
                  </div>

                  <div className="flex items-center justify-between gap-2 pt-1.5 border-t border-white/[0.06] text-[11px]">
                    <span className="text-white/55 truncate">{user.full_name}</span>
                    <button
                      type="button"
                      onClick={handleSignOut}
                      className="text-red-400 hover:text-red-300 font-semibold flex items-center gap-1 shrink-0"
                    >
                      <LogOut size={12} />
                      <span>{t.logout}</span>
                    </button>
                  </div>
                </div>
              </aside>

              {/* RIGHT MAIN WORKSPACE COLUMN */}
              <div className="min-w-0 flex flex-col min-h-screen">
                {/* Flush Sticky Workspace Bar */}
                <div className="sticky top-0 z-30 bg-[#04060B]/80 backdrop-blur-xl border-b border-white/[0.08] px-5 sm:px-8 py-4 flex flex-col xl:flex-row xl:items-center justify-between gap-4">
                  <div>
                    <h1 className="text-xl sm:text-2xl font-display font-extrabold text-white tracking-tight">{t.adminTitle}</h1>
                    <p className="text-xs text-white/55 mt-0.5">{t.adminSubtitle}</p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2.5">
                    <form role="search" aria-label={lang === 'bm' ? 'Cari pelanggan pentadbiran' : 'Administrative customer search'} className="flex items-center gap-2" onSubmit={e => { e.preventDefault(); setAdminUserSearch(adminQuickFind); setPage('admin-users'); void loadAdminUsers(adminQuickFind); }}>
                      <label htmlFor="admin-quick-find" className="sr-only">{lang === 'bm' ? 'Cari pelanggan' : 'Find a customer'}</label>
                      <input id="admin-quick-find" value={adminQuickFind} onChange={e => setAdminQuickFind(e.target.value)} placeholder={lang === 'bm' ? 'Cari nama, e-mel atau telefon' : 'Search name, email or phone'} className="w-48 sm:w-60 rounded-xl border border-white/15 bg-white/[0.05] px-3.5 py-2 text-xs text-white placeholder:text-white/40 focus:outline-none focus:border-amber-400/50" />
                      <button type="submit" disabled={isAdminLoading} className="rounded-xl bg-amber-500/15 hover:bg-amber-500/25 border border-amber-400/35 px-3.5 py-2 text-xs font-bold text-amber-300 disabled:opacity-40 transition">{lang === 'bm' ? 'Cari' : 'Search'}</button>
                    </form>

                    <button
                      onClick={async () => {
                        if (user) {
                          if (page === 'admin-dashboard') await loadAdminOverview(user.id);
                          else if (page === 'admin-users') await loadAdminUsers(adminUserSearch);
                          else if (page === 'admin-stickers') await loadAdminStickers();
                          else if (page === 'admin-orders') await loadAdminOrders();
                          else if (page === 'admin-subscriptions') await loadAdminSubscriptions();
                          else if (page === 'admin-organizations' || page === 'admin-review') await loadAdminOrganizations();
                        }
                      }}
                      disabled={isAdminLoading}
                      className="liquid-glass hover:bg-white/15 px-3.5 py-2 rounded-xl text-xs font-bold text-white flex items-center gap-1.5 transition border border-white/10"
                    >
                      <RefreshCw size={14} className={isAdminLoading ? 'animate-spin' : ''} />
                      <span>{lang === 'bm' ? 'Segarkan Data' : 'Refresh'}</span>
                    </button>
                  </div>
                </div>

                {/* Main Admin Content Container */}
                <div className="flex-1 w-full max-w-[1440px] mx-auto p-5 sm:p-8 space-y-6">

                  {/* ADMIN PAGE 1: OVERVIEW DASHBOARD */}
                  {page === 'admin-dashboard' && adminStats && (
                    <div className="space-y-8">

                      {/* Top Key Metric Stat Cards */}
                      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
                        <div className="liquid-glass rounded-3xl p-6 border border-white/10 space-y-2">
                          <span className="text-[11px] font-mono text-white/50 font-bold uppercase">{t.metricTotalUsers}</span>
                          <h3 className="text-4xl font-black text-white"><CountUp to={adminStats.totalUsers} duration={0.9} /></h3>
                          <p className="text-xs text-emerald-400 font-semibold">{adminStats.totalProfiles} {lang === 'bm' ? 'Profil Medikal Aktif' : 'Active Medical Profiles'}</p>
                        </div>

                        <div className="liquid-glass rounded-3xl p-6 border border-white/10 space-y-2">
                          <span className="text-[11px] font-mono text-amber-400 font-bold uppercase">{t.tabStickers}</span>
                          <h3 className="text-4xl font-black text-amber-400"><CountUp to={adminStats.stickers.total} duration={0.9} /></h3>
                          <p className="text-xs text-white/60">
                            <span className="text-emerald-400 font-bold">{adminStats.stickers.activated} {t.filterActivated}</span> • {adminStats.stickers.unclaimed} {t.filterUnclaimed}
                          </p>
                        </div>

                        <div className="liquid-glass rounded-3xl p-6 border border-white/10 space-y-2">
                          <span className="text-[11px] font-mono text-blue-400 font-bold uppercase">{t.metricTotalOrders}</span>
                          <h3 className="text-4xl font-black text-blue-400"><CountUp to={adminStats.orders.total} duration={0.9} /></h3>
                          <p className="text-xs text-white/60">
                            {adminStats.orders.paid} {lang === 'bm' ? 'Dibayar' : 'Paid'} • {adminStats.orders.shipped} {lang === 'bm' ? 'Dihantar' : 'Shipped'}
                          </p>
                        </div>

                        <div className="liquid-glass rounded-3xl p-6 border border-white/10 space-y-2">
                          <span className="text-[11px] font-mono text-[#FF2A2A] font-bold uppercase">{t.metricTotalScans} (7D)</span>
                          <h3 className="text-4xl font-black text-[#FF2A2A]"><CountUp to={adminStats.scansLast7Days} duration={0.9} /></h3>
                          <p className="text-xs text-white/60">{adminStats.subscriptions.active} {t.metricActiveSubs}</p>
                        </div>
                      </div>

                      {/* Operations Command Center: Quick Actions & Alerts */}
                      <div className="liquid-glass-strong rounded-3xl p-6 border border-white/15 space-y-4">
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                          <div>
                            <span className="text-[10px] font-mono uppercase tracking-widest text-amber-400 font-bold">
                              {lang === 'bm' ? 'PUSAT OPERASI PANTAS' : 'OPERATIONS COMMAND CENTER'}
                            </span>
                            <h3 className="text-base font-bold text-white mt-0.5">
                              {lang === 'bm' ? 'Tindakan & Aliran Kerja Utama' : 'Quick Actions & Fulfillment Shortcuts'}
                            </h3>
                          </div>
                          <span className="text-[11px] font-mono text-white/50">
                            {lang === 'bm' ? 'Kemas kini langsung dari pangkalan data' : 'Live operational telemetry'}
                          </span>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                          <button
                            type="button"
                            onClick={() => {
                              setPage('admin-b2c-print');
                              window.history.pushState({}, '', '/admin/b2c-print');
                            }}
                            className="text-left p-4 rounded-2xl bg-white/5 hover:bg-amber-500/15 border border-white/10 hover:border-amber-400/50 transition group space-y-1.5"
                          >
                            <div className="flex items-center justify-between">
                              <Printer size={18} className="text-amber-400" />
                              <ArrowRight size={14} className="text-white/40 group-hover:text-amber-300 group-hover:translate-x-0.5 transition" />
                            </div>
                            <div className="text-xs font-bold text-white">{lang === 'bm' ? 'Barisan Cetakan B2C' : 'B2C Print Queue'}</div>
                            <div className="text-[11px] text-white/60">
                              {lang === 'bm' ? 'Cetak pelekat pelan & pesanan kedai' : 'Print plan & shop stickers (12/A4)'}
                            </div>
                          </button>

                          <button
                            type="button"
                            onClick={async () => {
                              setPage('admin-orders');
                              await loadAdminOrders();
                            }}
                            className="text-left p-4 rounded-2xl bg-white/5 hover:bg-emerald-500/15 border border-white/10 hover:border-emerald-400/50 transition group space-y-1.5"
                          >
                            <div className="flex items-center justify-between">
                              <PackageCheck size={18} className="text-emerald-400" />
                              {adminStats.orders.paid > 0 && (
                                <span className="text-[10px] font-mono font-bold bg-emerald-500/20 text-emerald-300 px-2 py-0.5 rounded-full border border-emerald-500/30">
                                  {adminStats.orders.paid} {lang === 'bm' ? 'Perlu Hantar' : 'To Ship'}
                                </span>
                              )}
                            </div>
                            <div className="text-xs font-bold text-white">{lang === 'bm' ? 'Urus Pesanan & Penghantaran' : 'Orders & Dispatch'}</div>
                            <div className="text-[11px] text-white/60">
                              {adminStats.orders.paid} {lang === 'bm' ? 'dibayar' : 'paid'} · {adminStats.orders.shipped} {lang === 'bm' ? 'dihantar' : 'shipped'}
                            </div>
                          </button>

                          <button
                            type="button"
                            onClick={async () => {
                              setPage('admin-organizations');
                              window.history.pushState({}, '', '/admin/organizations');
                              if (user) await loadAdminOrganizations(user.id);
                            }}
                            className="text-left p-4 rounded-2xl bg-white/5 hover:bg-blue-500/15 border border-white/10 hover:border-blue-400/50 transition group space-y-1.5"
                          >
                            <div className="flex items-center justify-between">
                              <Building2 size={18} className="text-blue-400" />
                              <ArrowRight size={14} className="text-white/40 group-hover:text-blue-300 group-hover:translate-x-0.5 transition" />
                            </div>
                            <div className="text-xs font-bold text-white">{lang === 'bm' ? 'Organisasi B2B & Semakan' : 'B2B Workforce & Review'}</div>
                            <div className="text-[11px] text-white/60">
                              {lang === 'bm' ? 'Urus syarikat, pekerja & pelekat A4' : 'Manage companies, workers & A4 sheets'}
                            </div>
                          </button>

                          <button
                            type="button"
                            onClick={() => {
                              setPage('admin-sticker-lookup');
                              window.history.pushState({}, '', '/admin/sticker-lookup');
                            }}
                            className="text-left p-4 rounded-2xl bg-white/5 hover:bg-red-500/15 border border-white/10 hover:border-red-400/50 transition group space-y-1.5"
                          >
                            <div className="flex items-center justify-between">
                              <Search size={18} className="text-[#FF2A2A]" />
                              <ArrowRight size={14} className="text-white/40 group-hover:text-red-300 group-hover:translate-x-0.5 transition" />
                            </div>
                            <div className="text-xs font-bold text-white">{lang === 'bm' ? 'Carian PIN Pelekat' : 'Sticker PIN Lookup'}</div>
                            <div className="text-[11px] text-white/60">
                              {lang === 'bm' ? 'Audit status PIN & pautan profil' : 'Audit PIN status & profile binding'}
                            </div>
                          </button>
                        </div>
                      </div>

                      {/* Secondary Summary Breakdown Split */}
                      <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">

                        {/* Orders Status Breakdown */}
                        <div className="liquid-glass-strong rounded-3xl p-6 border border-white/15 space-y-4">
                          <div className="flex items-center justify-between">
                            <h3 className="text-sm font-mono font-bold text-white uppercase tracking-wider flex items-center gap-2">
                              <PackageCheck size={18} className="text-amber-400" />
                              <span>{lang === 'bm' ? 'Status Pesanan Kedai' : 'Shop Order Status'}</span>
                            </h3>
                            <span className="text-[11px] font-mono text-emerald-400 font-bold">
                              {adminStats.orders.total > 0 ? Math.round(((adminStats.orders.shipped + adminStats.orders.delivered) / adminStats.orders.total) * 100) : 0}% {lang === 'bm' ? 'Selesai' : 'Fulfilled'}
                            </span>
                          </div>

                          <div className="w-full h-2 rounded-full bg-white/10 overflow-hidden">
                            <div
                              className="h-full bg-gradient-to-r from-amber-400 via-emerald-400 to-purple-400 transition-all"
                              style={{ width: `${adminStats.orders.total > 0 ? Math.min(100, Math.round(((adminStats.orders.shipped + adminStats.orders.delivered) / adminStats.orders.total) * 100)) : 0}%` }}
                            />
                          </div>

                          <div className="grid grid-cols-2 gap-4 text-xs">
                            <div className="bg-white/5 p-4 rounded-2xl border border-white/5">
                              <span className="text-white/50 text-[10px] block">PENDING</span>
                              <span className="text-2xl font-black text-amber-400">{adminStats.orders.pending}</span>
                            </div>
                            <div className="bg-white/5 p-4 rounded-2xl border border-white/5">
                              <span className="text-white/50 text-[10px] block">PAID</span>
                              <span className="text-2xl font-black text-emerald-400">{adminStats.orders.paid}</span>
                            </div>
                            <div className="bg-white/5 p-4 rounded-2xl border border-white/5">
                              <span className="text-white/50 text-[10px] block">SHIPPED</span>
                              <span className="text-2xl font-black text-blue-400">{adminStats.orders.shipped}</span>
                            </div>
                            <div className="bg-white/5 p-4 rounded-2xl border border-white/5">
                              <span className="text-white/50 text-[10px] block">DELIVERED</span>
                              <span className="text-2xl font-black text-purple-400">{adminStats.orders.delivered}</span>
                            </div>
                          </div>
                        </div>

                        {/* Subscriptions Status Breakdown */}
                        <div className="liquid-glass-strong rounded-3xl p-6 border border-white/15 space-y-4">
                          <div className="flex items-center justify-between">
                            <h3 className="text-sm font-mono font-bold text-white uppercase tracking-wider flex items-center gap-2">
                              <CreditCard size={18} className="text-emerald-400" />
                              <span>{lang === 'bm' ? 'Status Langganan Jaga Protection' : 'Jaga Protection Subscription Status'}</span>
                            </h3>
                            <span className="text-[11px] font-mono text-emerald-400 font-bold">
                              {(() => {
                                const totalSubs = adminStats.subscriptions.active + adminStats.subscriptions.past_due + adminStats.subscriptions.cancelled;
                                return totalSubs > 0 ? `${Math.round((adminStats.subscriptions.active / totalSubs) * 100)}% Active` : '0% Active';
                              })()}
                            </span>
                          </div>

                          <div className="w-full h-2 rounded-full bg-white/10 overflow-hidden">
                            <div
                              className="h-full bg-emerald-400 transition-all"
                              style={{
                                width: `${(() => {
                                  const totalSubs = adminStats.subscriptions.active + adminStats.subscriptions.past_due + adminStats.subscriptions.cancelled;
                                  return totalSubs > 0 ? Math.min(100, Math.round((adminStats.subscriptions.active / totalSubs) * 100)) : 0;
                                })()}%`
                              }}
                            />
                          </div>

                          <div className="grid grid-cols-3 gap-4 text-xs">
                            <div className="bg-white/5 p-4 rounded-2xl border border-white/5">
                              <span className="text-white/50 text-[10px] block">ACTIVE</span>
                              <span className="text-2xl font-black text-emerald-400">{adminStats.subscriptions.active}</span>
                            </div>
                            <div className="bg-white/5 p-4 rounded-2xl border border-white/5">
                              <span className="text-white/50 text-[10px] block">PAST DUE</span>
                              <span className="text-2xl font-black text-amber-400">{adminStats.subscriptions.past_due}</span>
                            </div>
                            <div className="bg-white/5 p-4 rounded-2xl border border-white/5">
                              <span className="text-white/50 text-[10px] block">CANCELLED</span>
                              <span className="text-2xl font-black text-red-400">{adminStats.subscriptions.cancelled}</span>
                            </div>
                          </div>
                        </div>

                      </div>

                    </div>
                  )}

                  {/* ADMIN PAGE 2: USERS MANAGEMENT TABLE */}
                  {page === 'admin-users' && (
                    <div className="space-y-6">
                      <div className="flex flex-col sm:flex-row items-center justify-between gap-4">
                        <div className="relative w-full sm:w-80">
                          <Search size={16} className="absolute left-4 top-1/2 -translate-y-1/2 text-white/40" />
                          <input
                            type="text"
                            value={adminUserSearch}
                            onChange={(e) => {
                              setAdminUserSearch(e.target.value);
                              loadAdminUsers(e.target.value);
                            }}
                            placeholder={t.searchPlaceholder}
                            className="w-full bg-white/10 border border-white/20 rounded-2xl pl-11 pr-4 py-2.5 text-xs text-white focus:outline-none focus:border-amber-400"
                          />
                        </div>
                        <span className="text-xs text-white/50">{adminUserTotal} {lang === 'bm' ? 'Pengguna Dijumpai' : 'Users Found'}</span>
                        <AdminPagination offset={adminUserOffset} total={adminUserTotal} busy={isAdminLoading} language={lang} label={lang === 'bm' ? 'Halaman pelanggan' : 'Customer pages'} onChange={offset => loadAdminUsers(adminUserSearch, offset)} />
                      </div>

                      <div className="liquid-glass rounded-3xl overflow-hidden border border-white/10 shadow-2xl">
                        <div className="overflow-x-auto">
                          <table className="w-full text-left text-xs text-white">
                            <thead className="bg-white/5 border-b border-white/10 text-white/60 font-mono uppercase text-[10px]">
                              <tr>
                                <th className="py-4 px-6">{t.colName} & {t.colEmail}</th>
                                <th className="py-4 px-6">{t.colPhone}</th>
                                <th className="py-4 px-6">{t.colCreatedAt}</th>
                                <th className="py-4 px-6">{t.tabSubs}</th>
                                <th className="py-4 px-6">{t.colRole}</th>
                                <th className="py-4 px-6 text-right">{t.colActions}</th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-white/5">
                              {adminUsers.length === 0 ? (
                                <tr>
                                  <td colSpan={6} className="py-8 text-center text-white/40">{lang === 'bm' ? 'Tiada pengguna dijumpai.' : 'No users found.'}</td>
                                </tr>
                              ) : (
                                adminUsers.map((u) => (
                                  <tr key={u.id} className={`hover:bg-white/5 transition ${u.is_deleted ? 'bg-red-950/20' : ''}`}>
                                    <td className="py-4 px-6">
                                      <div className="flex items-center gap-2">
                                        <span className="font-bold text-white block">{u.full_name || '-'}</span>
                                        {u.is_deleted && (
                                          <span className="px-2 py-0.5 rounded-full text-[9px] font-bold uppercase tracking-wider bg-red-500/20 text-red-400 border border-red-500/30">
                                            {lang === 'bm' ? 'DIPADAM' : 'DELETED'}
                                          </span>
                                        )}
                                      </div>
                                      <span className="text-white/50 text-[11px] font-mono">{u.email}</span>
                                    </td>
                                    <td className="py-4 px-6 font-mono text-white/80">{u.phone || '-'}</td>
                                    <td className="py-4 px-6 text-white/60">{new Date(u.created_at).toLocaleDateString(lang === 'bm' ? 'ms-MY' : 'en-US')}</td>
                                    <td className="py-4 px-6">
                                      <span className={`px-2.5 py-1 rounded-full text-[10px] font-bold uppercase ${u.is_deleted
                                        ? 'bg-red-500/20 text-red-400 border border-red-500/30'
                                        : u.subscription?.status === 'active'
                                          ? 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/30'
                                          : u.subscription?.status === 'cancelled'
                                            ? 'bg-red-500/20 text-red-400 border border-red-500/30'
                                            : u.subscription?.status === 'past_due'
                                              ? 'bg-amber-500/20 text-amber-400 border border-amber-500/30'
                                              : 'bg-white/10 text-white/40 border border-white/10'
                                        }`}>
                                        {u.is_deleted ? (lang === 'bm' ? 'DIPADAM' : 'DELETED') : (u.subscription?.status ? u.subscription.status.toUpperCase() : 'NO SUBS')}
                                      </span>
                                    </td>
                                    <td className="py-4 px-6">
                                      <button
                                        onClick={() => handleToggleAdminFlag(u.id, !!u.is_admin)}
                                        className={`px-3 py-1 rounded-full text-[10px] font-bold border transition ${u.is_admin ? 'bg-amber-500 text-slate-950 border-amber-400' : 'liquid-glass text-white/60 border-white/10 hover:bg-white/10'}`}
                                      >
                                        {u.is_admin ? '✓ ADMIN' : 'USER'}
                                      </button>
                                    </td>
                                    <td className="py-4 px-6 text-right">
                                      <div className="flex items-center justify-end gap-2">
                                        <button
                                          onClick={() => setSelectedAdminUserModal(u)}
                                          className="liquid-glass hover:bg-white/15 px-3 py-1.5 rounded-xl text-xs font-semibold text-white/90 border border-white/10"
                                        >
                                          {lang === 'bm' ? 'Butiran' : 'Details'}
                                        </button>
                                        {u.is_deleted ? (
                                          <button
                                            onClick={() => handleAdminRestoreUser(u.id)}
                                            disabled={isAdminActionProcessing}
                                            title={lang === 'bm' ? 'Batal pemadaman akaun / Pulihkan semula' : 'Delete account deletion / Restore account'}
                                            className="liquid-glass hover:bg-emerald-500/25 text-emerald-300 border border-emerald-500/30 px-2.5 py-1.5 rounded-xl text-xs font-semibold transition flex items-center gap-1"
                                          >
                                            <RotateCcw size={12} />
                                            <span>{lang === 'bm' ? 'Batal Padam' : 'Undo Delete'}</span>
                                          </button>
                                        ) : (
                                          u.id !== user?.id && (
                                            <button
                                              onClick={() => {
                                                setAdminUserToDelete(u);
                                                setAdminDeletePermanent(false);
                                                setAdminDeleteReason('');
                                                setAdminDeleteConfirmText('');
                                              }}
                                              title={lang === 'bm' ? 'Padam akaun pengguna ini' : 'Delete this user account'}
                                              className="liquid-glass hover:bg-red-500/20 text-red-400 hover:text-red-300 border border-red-500/30 px-2.5 py-1.5 rounded-xl text-xs font-semibold transition flex items-center gap-1"
                                            >
                                              <Trash2 size={12} />
                                              <span>{lang === 'bm' ? 'Padam' : 'Delete'}</span>
                                            </button>
                                          )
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

                  {/* USER DETAIL MODAL (Read-Only) */}
                  {selectedAdminUserModal && (
                    <div className="fixed inset-0 bg-black/80 backdrop-blur-md z-50 flex items-center justify-center p-4">
                      <div className="liquid-glass-strong rounded-3xl p-6 max-w-lg w-full space-y-6 border border-white/20 shadow-2xl max-h-[85vh] overflow-y-auto">
                        <div className="flex items-center justify-between border-b border-white/10 pb-4">
                          <div>
                            <h3 className="text-lg font-bold text-white">{selectedAdminUserModal.full_name}</h3>
                            <p className="text-xs text-white/50 font-mono">{selectedAdminUserModal.email}</p>
                          </div>
                          <button onClick={() => setSelectedAdminUserModal(null)} className="liquid-glass-pill p-2 rounded-full text-white/60 hover:text-white">
                            <X size={16} />
                          </button>
                        </div>

                        {/* Profile Information */}
                        <div className="space-y-3">
                          <h4 className="text-xs font-mono text-amber-400 font-bold uppercase">{lang === 'bm' ? 'Profil Medikal Kecemasan' : 'Emergency Medical Profile'}</h4>
                          {selectedAdminUserModal.profile ? (
                            <div className="bg-white/5 p-4 rounded-2xl space-y-2 text-xs">
                              <p><span className="text-white/50">{t.bloodTypeHeader}:</span> <strong className="text-base text-[#FF2A2A]">{selectedAdminUserModal.profile.blood_type}</strong></p>
                              <p><span className="text-white/50">{t.allergiesHeader}:</span> <strong className="text-white">{selectedAdminUserModal.profile.allergies || t.noAllergies}</strong></p>
                              <p><span className="text-white/50">{t.conditionsHeader}:</span> <strong className="text-white">{selectedAdminUserModal.profile.conditions || t.noConditions}</strong></p>
                              <p><span className="text-white/50">{t.organDonorLabel}:</span> <strong className="text-emerald-400">{selectedAdminUserModal.profile.organ_donor ? (lang === 'bm' ? 'YA' : 'YES') : (lang === 'bm' ? 'TIDAK' : 'NO')}</strong></p>
                            </div>
                          ) : (
                            <p className="text-xs text-white/40">{lang === 'bm' ? 'Pengguna belum melengkapkan profil medikal.' : 'User has not created a medical profile yet.'}</p>
                          )}
                        </div>

                        {/* Linked Stickers */}
                        <div className="space-y-3">
                          <h4 className="text-xs font-mono text-amber-400 font-bold uppercase">{t.registeredStickersTitle}</h4>
                          {selectedAdminUserModal.stickers?.length > 0 ? (
                            <div className="space-y-2">
                              {selectedAdminUserModal.stickers.map((st: any) => (
                                <div key={st.id} className="bg-black/30 p-3 rounded-xl flex items-center justify-between border border-white/10 text-xs">
                                  <div>
                                    <span className="font-mono font-bold text-amber-300 block">{st.pin}</span>
                                    <span className={`text-[10px] font-bold uppercase ${st.status === 'activated' ? 'text-emerald-400' : st.status === 'disabled' ? 'text-red-400' : 'text-amber-400'}`}>
                                      {st.status}
                                    </span>
                                  </div>
                                  <div className="flex items-center gap-2">
                                    {st.status === 'activated' && (
                                      <button
                                        onClick={() => handleAdminUpdateStickerStatus(st.id, 'disabled')}
                                        className="liquid-glass hover:bg-red-500/20 text-red-400 border border-red-500/30 px-2.5 py-1 rounded-lg text-[10px] font-bold transition flex items-center gap-1"
                                      >
                                        <ShieldOff size={11} />
                                        <span>{lang === 'bm' ? 'Nyahaktif' : 'Deactivate'}</span>
                                      </button>
                                    )}
                                    {st.status === 'disabled' && (
                                      <button
                                        onClick={() => handleAdminUpdateStickerStatus(st.id, 'activated')}
                                        className="liquid-glass hover:bg-emerald-500/20 text-emerald-400 border border-emerald-500/30 px-2.5 py-1 rounded-lg text-[10px] font-bold transition flex items-center gap-1"
                                      >
                                        <ShieldCheck size={11} />
                                        <span>{lang === 'bm' ? 'Aktifkan' : 'Reactivate'}</span>
                                      </button>
                                    )}
                                  </div>
                                </div>
                              ))}
                            </div>
                          ) : (
                            <p className="text-xs text-white/40">{t.noStickersNotice}</p>
                          )}
                        </div>

                        {/* Account Lifecycle & Deletion Control */}
                        <div className="space-y-3 pt-3 border-t border-white/10">
                          <div className="flex items-center justify-between">
                            <h4 className="text-xs font-mono text-amber-400 font-bold uppercase">
                              {lang === 'bm' ? 'Kawalan Hayat Akaun & Pemadaman' : 'Account Lifecycle & Deletion Control'}
                            </h4>
                            <span className={`px-2 py-0.5 rounded-full text-[9px] font-bold uppercase tracking-wider ${selectedAdminUserModal.is_deleted
                              ? 'bg-red-500/20 text-red-400 border border-red-500/30'
                              : 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/30'
                              }`}>
                              {selectedAdminUserModal.is_deleted
                                ? (lang === 'bm' ? 'Akaun Dipadam (Nyahaktif)' : 'Account Deleted (Inactive)')
                                : (lang === 'bm' ? 'Akaun Aktif' : 'Account Active')}
                            </span>
                          </div>

                          {selectedAdminUserModal.is_deleted ? (
                            <div className="bg-red-950/30 border border-red-500/30 rounded-2xl p-4 space-y-3 text-xs">
                              <div className="flex items-start gap-2.5">
                                <AlertCircle className="text-red-400 shrink-0 mt-0.5" size={16} />
                                <div>
                                  <p className="font-bold text-red-300">
                                    {lang === 'bm' ? 'Akaun Ini Sedang Dinyahaktifkan / Dipadam' : 'This Account is Currently Deactivated / Deleted'}
                                  </p>
                                  <p className="text-white/60 text-[11px] mt-1">
                                    {lang === 'bm'
                                      ? 'Profil medikal disembunyikan daripada imbasan, pelekat fizikal dinyahaktifkan, dan langganan dibatalkan. Anda boleh membatalkan pemadaman ini atau menghapuskan rekod sepenuhnya.'
                                      : 'Medical profiles are hidden from scans, physical stickers are disabled, and subscriptions cancelled. You can reverse this deletion or purge all records permanently.'}
                                  </p>
                                </div>
                              </div>

                              <div className="flex flex-wrap items-center gap-2 pt-1">
                                <button
                                  onClick={() => handleAdminRestoreUser(selectedAdminUserModal.id)}
                                  disabled={isAdminActionProcessing}
                                  className="liquid-glass hover:bg-emerald-500/30 text-emerald-300 border border-emerald-500/40 px-3.5 py-2 rounded-xl text-xs font-bold transition flex items-center gap-1.5 shadow-lg shadow-emerald-950/50"
                                >
                                  <RotateCcw size={14} />
                                  <span>{lang === 'bm' ? 'Batal Pemadaman Akaun (Pulihkan)' : 'Delete Account Deletion (Restore)'}</span>
                                </button>

                                {selectedAdminUserModal.id !== user?.id && (
                                  <button
                                    onClick={() => {
                                      setAdminUserToDelete(selectedAdminUserModal);
                                      setAdminDeletePermanent(true);
                                      setAdminDeleteReason('');
                                      setAdminDeleteConfirmText('');
                                    }}
                                    className="liquid-glass hover:bg-red-500/25 text-red-400 border border-red-500/30 px-3 py-2 rounded-xl text-xs font-semibold transition flex items-center gap-1.5"
                                  >
                                    <Trash2 size={13} />
                                    <span>{lang === 'bm' ? 'Hapus Kekal (Purge)' : 'Permanent Purge'}</span>
                                  </button>
                                )}
                              </div>
                            </div>
                          ) : (
                            <div className="bg-white/5 border border-white/10 rounded-2xl p-4 space-y-3 text-xs">
                              <p className="text-white/70 text-[11px]">
                                {lang === 'bm'
                                  ? 'Sebagai pentadbir, anda mempunyai kuasa untuk memadam atau menyahaktifkan akaun pengguna ini sekiranya diminta atau melanggar terma.'
                                  : 'As an administrator, you have full authority to deactivate or delete this user account upon request or policy violation.'}
                              </p>

                              {selectedAdminUserModal.id === user?.id ? (
                                <div className="p-2.5 rounded-xl bg-amber-500/10 border border-amber-500/20 text-amber-300 text-[11px] flex items-center gap-2">
                                  <AlertCircle size={14} className="shrink-0" />
                                  <span>{lang === 'bm' ? 'Anda tidak boleh memadam akaun pentadbir anda sendiri.' : 'You cannot delete your own admin account.'}</span>
                                </div>
                              ) : (
                                <div className="flex flex-wrap items-center gap-2">
                                  <button
                                    onClick={() => {
                                      setAdminUserToDelete(selectedAdminUserModal);
                                      setAdminDeletePermanent(false);
                                      setAdminDeleteReason('');
                                      setAdminDeleteConfirmText('');
                                    }}
                                    className="liquid-glass hover:bg-amber-500/20 text-amber-300 border border-amber-500/30 px-3.5 py-2 rounded-xl text-xs font-semibold transition flex items-center gap-1.5"
                                  >
                                    <ShieldOff size={13} />
                                    <span>{lang === 'bm' ? 'Padam Akaun (Nyahaktif)' : 'Soft-Delete Account'}</span>
                                  </button>

                                  <button
                                    onClick={() => {
                                      setAdminUserToDelete(selectedAdminUserModal);
                                      setAdminDeletePermanent(true);
                                      setAdminDeleteReason('');
                                      setAdminDeleteConfirmText('');
                                    }}
                                    className="liquid-glass hover:bg-red-500/25 text-red-400 border border-red-500/30 px-3 py-2 rounded-xl text-xs font-semibold transition flex items-center gap-1.5"
                                  >
                                    <Trash2 size={13} />
                                    <span>{lang === 'bm' ? 'Hapus Kekal (Purge)' : 'Permanent Purge'}</span>
                                  </button>
                                </div>
                              )}
                            </div>
                          )}
                        </div>
                      </div>
                    </div>
                  )}

                  {/* ADMIN USER ACCOUNT DELETION MODAL */}
                  {adminUserToDelete && (
                    <div className="fixed inset-0 bg-black/85 backdrop-blur-md z-50 flex items-center justify-center p-4">
                      <div className="liquid-glass-strong rounded-3xl p-6 max-w-md w-full space-y-5 border border-red-500/30 shadow-2xl">
                        <div className="flex items-center justify-between border-b border-white/10 pb-4">
                          <div className="flex items-center gap-2 text-red-400">
                            <Trash2 size={20} />
                            <h3 className="text-base font-bold text-white">
                              {adminDeletePermanent
                                ? (lang === 'bm' ? 'Hapus Akaun Pengguna Kekal' : 'Permanently Purge User Account')
                                : (lang === 'bm' ? 'Nyahaktif / Padam Akaun Pengguna' : 'Deactivate / Soft-Delete User Account')}
                            </h3>
                          </div>
                          <button
                            onClick={() => { setAdminUserToDelete(null); setAdminDeleteConfirmText(''); }}
                            className="liquid-glass-pill p-2 rounded-full text-white/60 hover:text-white"
                          >
                            <X size={16} />
                          </button>
                        </div>

                        <div className="bg-white/5 p-4 rounded-2xl space-y-2 text-xs">
                          <p><span className="text-white/50">{lang === 'bm' ? 'Nama Pengguna:' : 'User Name:'}</span> <strong className="text-white font-semibold">{adminUserToDelete.full_name || '-'}</strong></p>
                          <p><span className="text-white/50">Email:</span> <strong className="text-white/90 font-mono">{adminUserToDelete.email}</strong></p>
                          <p><span className="text-white/50">{lang === 'bm' ? 'Telefon:' : 'Phone:'}</span> <strong className="text-white/90 font-mono">{adminUserToDelete.phone || '-'}</strong></p>
                        </div>

                        {/* Mode Selection Tabs */}
                        <div className="grid grid-cols-2 gap-2 p-1 bg-white/5 rounded-2xl border border-white/10 text-xs">
                          <button
                            type="button"
                            onClick={() => setAdminDeletePermanent(false)}
                            className={`py-2 px-3 rounded-xl font-bold transition text-center ${!adminDeletePermanent
                              ? 'bg-amber-500 text-slate-950 shadow-md'
                              : 'text-white/60 hover:text-white'
                              }`}
                          >
                            {lang === 'bm' ? 'Padam Sementara' : 'Soft-Delete'}
                          </button>
                          <button
                            type="button"
                            onClick={() => setAdminDeletePermanent(true)}
                            className={`py-2 px-3 rounded-xl font-bold transition text-center ${adminDeletePermanent
                              ? 'bg-red-600 text-white shadow-md'
                              : 'text-white/60 hover:text-white'
                              }`}
                          >
                            {lang === 'bm' ? 'Hapus Kekal' : 'Permanent Purge'}
                          </button>
                        </div>

                        {/* Details explanation */}
                        <div className={`p-3.5 rounded-2xl border text-xs leading-relaxed ${adminDeletePermanent
                          ? 'bg-red-500/15 border-red-500/30 text-red-200'
                          : 'bg-amber-500/15 border-amber-500/30 text-amber-200'
                          }`}>
                          {adminDeletePermanent ? (
                            <p>
                              <strong className="block text-red-400 font-bold mb-1">
                                {lang === 'bm' ? 'AMARAN: Tindakan ini tidak boleh diundur!' : 'WARNING: This action is irreversible!'}
                              </strong>
                              {lang === 'bm'
                                ? 'Semua data profil kecemasan, langganan, pesanan, dan akaun Supabase Auth pengguna ini akan dipadam sepenuhnya daripada pangkalan data.'
                                : 'All emergency profile records, subscriptions, orders, and Supabase Auth credentials will be completely erased from the database.'}
                            </p>
                          ) : (
                            <p>
                              <strong className="block text-amber-300 font-bold mb-1">
                                {lang === 'bm' ? 'Boleh Dipulihkan (Reversible)' : 'Reversible Action'}
                              </strong>
                              {lang === 'bm'
                                ? 'Profil disembunyikan serta-merta, pelekat dinyahaktifkan, dan langganan dibatalkan. Anda boleh "Batal Pemadaman" (Undo Delete) bila-bila masa.'
                                : 'Profiles are immediately hidden, stickers disabled, and subscriptions cancelled. You can reverse this anytime via "Undo Delete".'}
                            </p>
                          )}
                        </div>

                        {/* Optional Reason Field */}
                        <div className="space-y-1.5 text-xs">
                          <label className="text-white/70 font-semibold block">
                            {lang === 'bm' ? 'Sebab Pemadaman (Audit Log):' : 'Reason for Deletion (Audit Log):'}
                          </label>
                          <input
                            type="text"
                            value={adminDeleteReason}
                            onChange={(e) => setAdminDeleteReason(e.target.value)}
                            placeholder={lang === 'bm' ? 'Contoh: Permintaan pengguna, pelanggaran terma, etc.' : 'e.g., User requested, terms violation, etc.'}
                            className="w-full bg-white/10 border border-white/20 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-red-400"
                          />
                        </div>

                        {/* Confirmation Input for Permanent Purge */}
                        {adminDeletePermanent && (
                          <div className="space-y-1.5 text-xs">
                            <label className="text-red-300 font-semibold block">
                              {lang === 'bm' ? 'Sila taip DELETE untuk mengesahkan:' : 'Type DELETE to confirm:'}
                            </label>
                            <input
                              type="text"
                              value={adminDeleteConfirmText}
                              onChange={(e) => setAdminDeleteConfirmText(e.target.value)}
                              placeholder="DELETE"
                              className="w-full bg-red-950/40 border border-red-500/50 rounded-xl px-3 py-2 text-xs text-white font-mono focus:outline-none focus:border-red-400"
                            />
                          </div>
                        )}

                        {/* Buttons */}
                        <div className="flex items-center justify-end gap-3 pt-2">
                          <button
                            type="button"
                            onClick={() => { setAdminUserToDelete(null); setAdminDeleteConfirmText(''); }}
                            className="liquid-glass hover:bg-white/10 px-4 py-2 rounded-xl text-xs font-semibold text-white/80 border border-white/10"
                          >
                            {lang === 'bm' ? 'Batal' : 'Cancel'}
                          </button>

                          <button
                            type="button"
                            disabled={isAdminActionProcessing || (adminDeletePermanent && adminDeleteConfirmText.trim() !== 'DELETE')}
                            onClick={() => handleAdminDeleteUser(adminUserToDelete.id, adminDeletePermanent, adminDeleteReason)}
                            className={`px-4 py-2 rounded-xl text-xs font-bold transition flex items-center gap-1.5 shadow-lg ${adminDeletePermanent
                              ? 'bg-red-600 hover:bg-red-500 text-white disabled:opacity-40 disabled:cursor-not-allowed shadow-red-950/60'
                              : 'bg-amber-500 hover:bg-amber-400 text-slate-950 disabled:opacity-40 shadow-amber-950/60'
                              }`}
                          >
                            {isAdminActionProcessing ? (
                              <span>{lang === 'bm' ? 'Memproses...' : 'Processing...'}</span>
                            ) : (
                              <>
                                <Trash2 size={13} />
                                <span>
                                  {adminDeletePermanent
                                    ? (lang === 'bm' ? 'Sahkan Hapus Kekal' : 'Confirm Permanent Purge')
                                    : (lang === 'bm' ? 'Sahkan Padam Sementara' : 'Confirm Soft-Delete')}
                                </span>
                              </>
                            )}
                          </button>
                        </div>
                      </div>
                    </div>
                  )}

                  {/* ADMIN PAGE 3: STICKERS MANAGEMENT */}
                  {page === 'admin-stickers' && (
                    <div className="space-y-6">
                      <div className="flex flex-col md:flex-row items-stretch md:items-center justify-between gap-4">
                        <div className="flex items-center gap-2 flex-wrap">
                          {(['all', 'unclaimed', 'activated', 'disabled'] as const).map(f => (
                            <button
                              key={f}
                              onClick={() => setStickerFilter(f)}
                              className={`px-4 py-2 rounded-2xl text-xs font-bold border transition uppercase ${stickerFilter === f ? 'bg-amber-500 text-slate-950 border-amber-400' : 'liquid-glass text-white/70 border-white/10 hover:bg-white/10'}`}
                            >
                              {f === 'all' ? t.filterAll : f === 'unclaimed' ? t.filterUnclaimed : f === 'activated' ? t.filterActivated : t.filterDisabled}
                            </button>
                          ))}
                        </div>

                        <div className="flex items-center gap-3">
                          {/* Search PIN input */}
                          <div className="relative">
                            <Search size={14} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-white/40" />
                            <input
                              type="text"
                              value={adminStickerSearch}
                              onChange={(e) => {
                                const val = e.target.value;
                                setAdminStickerSearch(val);
                                loadAdminStickers(val);
                              }}
                              placeholder={lang === 'bm' ? 'Cari PIN (cth. JGA-ABCD)...' : 'Search PIN (e.g. JGA-ABCD)...'}
                              className="w-56 bg-white/10 border border-white/20 rounded-2xl pl-9 pr-3.5 py-2.5 text-xs text-white placeholder-white/40 font-mono focus:outline-none focus:border-amber-400 transition"
                            />
                          </div>

                          <button
                            onClick={() => setShowGenerateStickersModal(true)}
                            className="bg-amber-500 hover:bg-amber-400 text-slate-950 font-black text-xs px-5 py-2.5 rounded-2xl shadow-lg flex items-center gap-2 transition shrink-0"
                          >
                            <PlusCircle size={16} />
                            <span>{t.generatePinsBtn}</span>
                          </button>
                        </div>
                      </div>

                      {/* Stickers Table */}
                      <div className="liquid-glass rounded-3xl overflow-hidden border border-white/10 shadow-2xl">
                        <div className="overflow-x-auto">
                          <table className="w-full text-left text-xs text-white">
                            <thead className="bg-white/5 border-b border-white/10 text-white/60 font-mono uppercase text-[10px]">
                              <tr>
                                <th className="py-4 px-6">{t.colPin}</th>
                                <th className="py-4 px-6">{t.colStatus}</th>
                                <th className="py-4 px-6">{t.colLinkedProfile}</th>
                                <th className="py-4 px-6">{lang === 'bm' ? 'Pesanan Dipautkan' : 'Linked Order'}</th>
                                <th className="py-4 px-6">{t.colCreatedAt}</th>
                                <th className="py-4 px-6 text-right">{t.colActions}</th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-white/5">
                              {adminStickers
                                .filter(s => stickerFilter === 'all' || s.status === stickerFilter)
                                .map(s => (
                                  <tr key={s.id} className="hover:bg-white/5 transition">
                                    <td className="py-4 px-6 font-mono font-bold text-amber-300 text-sm">{s.pin}</td>
                                    <td className="py-4 px-6">
                                      <span className={`px-2.5 py-1 rounded-full text-[10px] font-bold uppercase ${s.status === 'activated' ? 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/30' : s.status === 'unclaimed' ? 'bg-amber-500/20 text-amber-300 border border-amber-500/30' : 'bg-red-500/20 text-red-400 border border-red-500/30'}`}>
                                        {s.status}
                                      </span>
                                    </td>
                                    <td className="py-4 px-6 font-mono text-white/60 truncate max-w-[120px]">{s.profile_id || '-'}</td>
                                    <td className="py-4 px-6 font-mono text-white/60 truncate max-w-[120px]">{s.order_id || '-'}</td>
                                    <td className="py-4 px-6 text-white/60">{new Date(s.created_at).toLocaleDateString(lang === 'bm' ? 'ms-MY' : 'en-US')}</td>
                                    <td className="py-4 px-6 text-right">
                                      <div className="flex items-center justify-end gap-2">
                                        {s.status === 'activated' && (
                                          <button
                                            onClick={() => handleAdminUpdateStickerStatus(s.id, 'disabled')}
                                            className="liquid-glass hover:bg-red-500/20 text-red-400 hover:text-red-300 border border-red-500/30 px-3 py-1.5 rounded-xl text-xs font-bold transition flex items-center gap-1.5"
                                          >
                                            <ShieldOff size={13} />
                                            <span>{lang === 'bm' ? 'Nyahaktifkan' : 'Deactivate'}</span>
                                          </button>
                                        )}
                                        {s.status === 'disabled' && (
                                          <button
                                            onClick={() => handleAdminUpdateStickerStatus(s.id, 'activated')}
                                            className="liquid-glass hover:bg-emerald-500/20 text-emerald-400 hover:text-emerald-300 border border-emerald-500/30 px-3 py-1.5 rounded-xl text-xs font-bold transition flex items-center gap-1.5"
                                          >
                                            <ShieldCheck size={13} />
                                            <span>{lang === 'bm' ? 'Aktifkan' : 'Reactivate'}</span>
                                          </button>
                                        )}
                                        {s.status === 'unclaimed' && (
                                          <span className="text-[11px] font-mono text-white/40 italic">
                                            {lang === 'bm' ? 'Belum dituntut' : 'Unclaimed'}
                                          </span>
                                        )}
                                      </div>
                                    </td>
                                  </tr>
                                ))}
                            </tbody>
                          </table>
                        </div>
                      </div>
                    </div>
                  )}

                  {/* GENERATE STICKERS MODAL */}
                  {showGenerateStickersModal && (
                    <div className="fixed inset-0 bg-black/80 backdrop-blur-md z-50 flex items-center justify-center p-4">
                      <div className="liquid-glass-strong rounded-3xl p-6 max-w-md w-full space-y-6 border border-white/20 shadow-2xl">
                        <div className="flex items-center justify-between border-b border-white/10 pb-4">
                          <h3 className="text-lg font-bold text-white">{t.generatePinsBtn}</h3>
                          <button onClick={() => { setShowGenerateStickersModal(false); setGeneratedPinsList(null); }} className="liquid-glass-pill p-2 rounded-full text-white/60 hover:text-white">
                            <X size={16} />
                          </button>
                        </div>

                        {!generatedPinsList ? (
                          <form onSubmit={handleGenerateStickersSubmit} className="space-y-4">
                            <div className="space-y-1.5">
                              <label className="text-xs font-mono text-white/80 font-bold uppercase">{t.quantityLabel} (1 - 500)</label>
                              <input
                                type="number"
                                min={1}
                                max={500}
                                value={generateStickersQty}
                                onChange={(e) => setGenerateStickersQty(parseInt(e.target.value, 10) || 1)}
                                className="w-full bg-white/10 border border-white/20 rounded-2xl p-4 text-white text-lg font-bold"
                                required
                              />
                            </div>
                            <button
                              type="submit"
                              disabled={isAdminLoading}
                              className="w-full bg-amber-500 text-slate-950 font-black text-xs py-4 rounded-2xl shadow-lg hover:bg-amber-400 transition"
                            >
                              {isAdminLoading ? (lang === 'bm' ? 'Menjana...' : 'Generating...') : `${t.generateSubmitBtn} (${generateStickersQty} PIN)`}
                            </button>
                          </form>
                        ) : (
                          <div className="space-y-4">
                            <div className="bg-emerald-500/10 border border-emerald-500/30 p-4 rounded-2xl text-xs space-y-2">
                              <p className="font-bold text-emerald-400">✓ {generatedPinsList.length} {lang === 'bm' ? 'PIN Pelekat Berjaya Dijana!' : 'Sticker PINs Generated Successfully!'}</p>
                              <div className="max-h-40 overflow-y-auto font-mono text-white/80 space-y-1 p-2 bg-black/40 rounded-xl">
                                {generatedPinsList.map((p, idx) => <div key={idx}>{p}</div>)}
                              </div>
                            </div>

                            <div className="flex gap-3">
                              <button
                                onClick={downloadPinsCSV}
                                className="w-full bg-emerald-500 text-white font-bold text-xs py-3 rounded-xl flex items-center justify-center gap-2"
                              >
                                <Download size={16} /> {t.exportCsvBtn}
                              </button>
                            </div>
                          </div>
                        )}
                      </div>
                    </div>
                  )}

                  {/* ADMIN PAGE 4: ORDERS MANAGEMENT TABLE */}
                  {page === 'admin-orders' && (() => {
                    const filteredAdminOrders = adminOrders.filter(o => adminOrderStatusFilter === 'all' || o.status === adminOrderStatusFilter);
                    const handleExportOrdersCsv = () => {
                      const escapeCsv = (v: unknown) => `"${String(v ?? '').replace(/"/g, '""')}"`;
                      const header = ['Order ID', 'Status', 'Quantity', 'Total (RM)', 'Channel', 'Customer Name', 'Email', 'Phone', 'Shipping Address', 'Created At'];
                      const rows = filteredAdminOrders.map(o => [
                        o.id,
                        o.status,
                        o.quantity,
                        Number(o.total_price).toFixed(2),
                        o.channel,
                        o.users?.full_name || '',
                        o.users?.email || '',
                        o.users?.phone || '',
                        (o as any).shipping_address || '',
                        o.created_at
                      ].map(escapeCsv).join(','));
                      const csv = [header.join(','), ...rows].join('\n');
                      const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
                      const url = URL.createObjectURL(blob);
                      const a = document.createElement('a');
                      a.href = url;
                      a.download = `jaga-orders-${adminOrderStatusFilter}-${new Date().toISOString().slice(0, 10)}.csv`;
                      a.click();
                      URL.revokeObjectURL(url);
                    };
                    return (
                      <div className="space-y-6">
                        <div className="flex flex-col md:flex-row items-stretch md:items-center justify-between gap-4">
                          <div className="flex items-center gap-2 flex-wrap">
                            {[
                              { id: 'all', label: lang === 'bm' ? 'Semua' : 'All' },
                              { id: 'paid', label: lang === 'bm' ? 'Dibayar (Perlu Hantar)' : 'Paid (To Ship)' },
                              { id: 'pending', label: 'Pending' },
                              { id: 'shipped', label: lang === 'bm' ? 'Dihantar' : 'Shipped' },
                              { id: 'delivered', label: lang === 'bm' ? 'Diterima' : 'Delivered' },
                              { id: 'cancelled', label: lang === 'bm' ? 'Dibatalkan' : 'Cancelled' }
                            ].map(f => (
                              <button
                                key={f.id}
                                type="button"
                                onClick={() => setAdminOrderStatusFilter(f.id)}
                                className={`px-4 py-2 rounded-2xl text-xs font-bold border transition ${adminOrderStatusFilter === f.id
                                  ? 'bg-amber-500 text-slate-950 border-amber-400'
                                  : 'liquid-glass text-white/70 border-white/10 hover:bg-white/10'
                                  }`}
                              >
                                {f.label} ({f.id === 'all' ? adminOrders.length : adminOrders.filter(o => o.status === f.id).length})
                              </button>
                            ))}
                          </div>
                          <button
                            type="button"
                            onClick={handleExportOrdersCsv}
                            disabled={filteredAdminOrders.length === 0}
                            className="bg-emerald-500 hover:bg-emerald-400 disabled:opacity-40 text-slate-950 font-black text-xs px-5 py-2.5 rounded-2xl shadow-lg flex items-center justify-center gap-2 transition shrink-0"
                          >
                            <Download size={15} />
                            <span>{lang === 'bm' ? 'Eksport CSV Kurier' : 'Export Courier CSV'}</span>
                          </button>
                        </div>

                        <div className="liquid-glass rounded-3xl overflow-hidden border border-white/10 shadow-2xl">
                          <div className="overflow-x-auto">
                            <table className="w-full text-left text-xs text-white">
                              <thead className="bg-white/5 border-b border-white/10 text-white/60 font-mono uppercase text-[10px]">
                                <tr>
                                  <th className="py-4 px-6">{lang === 'bm' ? 'Pelanggan & Alamat' : 'Customer & Address'}</th>
                                  <th className="py-4 px-6">{t.quantityLabel}</th>
                                  <th className="py-4 px-6">{lang === 'bm' ? 'Jumlah (RM)' : 'Total (RM)'}</th>
                                  <th className="py-4 px-6">{lang === 'bm' ? 'Saluran' : 'Channel'}</th>
                                  <th className="py-4 px-6">{t.colStatus}</th>
                                  <th className="py-4 px-6">{t.colCreatedAt}</th>
                                </tr>
                              </thead>
                              <tbody className="divide-y divide-white/5">
                                {filteredAdminOrders.length === 0 ? (
                                  <tr>
                                    <td colSpan={6} className="py-8 text-center text-white/40">{lang === 'bm' ? 'Tiada pesanan dijumpai.' : 'No orders found.'}</td>
                                  </tr>
                                ) : (
                                  filteredAdminOrders.map(o => (
                                    <tr key={o.id} className="hover:bg-white/5 transition">
                                      <td className="py-4 px-6">
                                        <span className="font-bold text-white block">{o.users?.full_name || '-'}</span>
                                        <span className="text-white/50 text-[11px] font-mono block">{o.users?.email || o.user_id} {o.users?.phone ? `· ${o.users.phone}` : ''}</span>
                                        {(o as any).shipping_address && (
                                          <span className="text-white/40 text-[10px] block max-w-xs truncate" title={(o as any).shipping_address}>
                                            {(o as any).shipping_address}
                                          </span>
                                        )}
                                      </td>
                                      <td className="py-4 px-6 font-bold">{o.quantity} {lang === 'bm' ? 'keping' : 'pcs'}</td>
                                      <td className="py-4 px-6 font-mono font-bold text-amber-400">
                                        {Number(o.total_price) === 0 ? (lang === 'bm' ? 'PERCUMA (Pelan)' : 'FREE (Plan)') : `RM ${Number(o.total_price).toFixed(2)}`}
                                      </td>
                                      <td className="py-4 px-6 text-white/60 font-mono">{o.channel}</td>
                                      <td className="py-4 px-6">
                                        <select
                                          value={o.status}
                                          onChange={(e) => handleUpdateOrderStatus(o.id, e.target.value)}
                                          className="bg-slate-900 border border-white/20 rounded-xl px-3 py-1.5 text-xs text-white font-bold focus:outline-none focus:border-amber-400 uppercase"
                                        >
                                          {['pending', 'paid', 'shipped', 'delivered', 'cancelled'].map(st => (
                                            <option key={st} value={st}>{st}</option>
                                          ))}
                                        </select>
                                      </td>
                                      <td className="py-4 px-6 text-white/60">{new Date(o.created_at).toLocaleDateString(lang === 'bm' ? 'ms-MY' : 'en-US')}</td>
                                    </tr>
                                  ))
                                )}
                              </tbody>
                            </table>
                          </div>
                        </div>
                      </div>
                    );
                  })()}

                  {/* ADMIN PAGE 5: SUBSCRIPTIONS MANAGEMENT TABLE */}
                  {page === 'admin-subscriptions' && (
                    <div className="space-y-6">
                      <div className="liquid-glass rounded-3xl overflow-hidden border border-white/10 shadow-2xl">
                        <div className="overflow-x-auto">
                          <table className="w-full text-left text-xs text-white">
                            <thead className="bg-white/5 border-b border-white/10 text-white/60 font-mono uppercase text-[10px]">
                              <tr>
                                <th className="py-4 px-6">{t.colName}</th>
                                <th className="py-4 px-6">{lang === 'bm' ? 'Status Langganan' : 'Subscription Status'}</th>
                                <th className="py-4 px-6">{lang === 'bm' ? 'Status No. Telefon' : 'Phone Status'}</th>
                                <th className="py-4 px-6">{lang === 'bm' ? 'Pengebilan Seterusnya' : 'Next Billing'}</th>
                                <th className="py-4 px-6 text-right">{lang === 'bm' ? 'Tukar Status' : 'Change Status'}</th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-white/5">
                              {adminSubscriptions.length === 0 ? (
                                <tr>
                                  <td colSpan={5} className="py-8 text-center text-white/40">{lang === 'bm' ? 'Tiada langganan dijumpai.' : 'No subscriptions found.'}</td>
                                </tr>
                              ) : (
                                adminSubscriptions.map(s => (
                                  <tr key={s.id} className="hover:bg-white/5 transition">
                                    <td className="py-4 px-6">
                                      <span className="font-bold text-white block">{s.users?.full_name || '-'}</span>
                                      <span className="text-white/50 text-[11px] font-mono">{s.users?.email || s.user_id}</span>
                                    </td>
                                    <td className="py-4 px-6">
                                      <span className={`px-2.5 py-1 rounded-full text-[10px] font-bold uppercase ${s.status === 'active'
                                        ? 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/30'
                                        : s.status === 'past_due'
                                          ? 'bg-amber-500/20 text-amber-400 border border-amber-500/30'
                                          : 'bg-red-500/20 text-red-400 border border-red-500/30'
                                        }`}>
                                        {s.status}
                                      </span>
                                    </td>
                                    <td className="py-4 px-6">
                                      <span className={`text-[11px] font-semibold ${s.phone_verified ? 'text-emerald-400' : 'text-amber-400'}`}>
                                        {s.phone_verified ? (lang === 'bm' ? '✓ Disahkan' : '✓ Verified') : (lang === 'bm' ? 'Belum Disahkan' : 'Unverified')}
                                      </span>
                                    </td>
                                    <td className="py-4 px-6 text-white/60">{new Date(s.current_period_end).toLocaleDateString(lang === 'bm' ? 'ms-MY' : 'en-US')}</td>
                                    <td className="py-4 px-6 text-right">
                                      <select
                                        value={s.status}
                                        onChange={(e) => handleUpdateSubStatus(s.user_id, e.target.value)}
                                        className="bg-slate-900 border border-white/20 rounded-xl px-3 py-1.5 text-xs text-white font-bold focus:outline-none focus:border-amber-400 uppercase"
                                      >
                                        {['active', 'past_due', 'cancelled'].map(st => (
                                          <option key={st} value={st}>{st}</option>
                                        ))}
                                      </select>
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

                  {/* ADMIN PAGE 6: ORGANIZATIONS & B2B (FEATURE 3) */}
                  {page === 'admin-organizations' && (
                    <React.Suspense fallback={<div className="p-12 text-center text-white/50"><div className="w-8 h-8 border-2 border-amber-500/30 border-t-amber-500 rounded-full animate-spin mx-auto mb-2"></div>Memuatkan modul organisasi...</div>}>
                      <AdminOrganizationsView
                        organizations={adminOrganizations}
                        lang={lang}
                        userId={user?.id || ''}
                        onRefresh={loadAdminOrganizations}
                        onNavigateToReview={(orgId) => {
                          setAdminReviewOrgId(orgId);
                          window.history.pushState({}, '', `/admin/organizations/${orgId}/review`);
                          setPage('admin-review');
                        }}
                        showToast={showToast}
                      />
                    </React.Suspense>
                  )}

                  {/* ADMIN PAGE 7: REVIEW QUEUE (FEATURE 2) */}
                  {page === 'admin-review' && adminReviewOrgId && (
                    <React.Suspense fallback={<div className="p-12 text-center text-white/50"><div className="w-8 h-8 border-2 border-amber-500/30 border-t-amber-500 rounded-full animate-spin mx-auto mb-2"></div>Memuatkan modul semakan...</div>}>
                      <AdminReviewQueueView
                        organizationId={adminReviewOrgId}
                        lang={lang}
                        userId={user?.id || ''}
                        onBackToOrgs={() => {
                          window.history.pushState({}, '', '/admin/organizations');
                          setPage('admin-organizations');
                        }}
                        showToast={showToast}
                      />
                    </React.Suspense>
                  )}

                  {/* ADMIN PAGE 8: STICKER LOOKUP */}
                  {page === 'admin-sticker-lookup' && (
                    <React.Suspense fallback={<div className="p-12 text-center text-white/50"><div className="w-8 h-8 border-2 border-amber-500/30 border-t-amber-500 rounded-full animate-spin mx-auto mb-2"></div>Memuatkan modul carian...</div>}>
                      <AdminStickerLookupView
                        lang={lang}
                        userId={user?.id || ''}
                        showToast={showToast}
                      />
                    </React.Suspense>
                  )}

                  {/* ADMIN PAGE 9: B2C PRINT QUEUE */}
                  {page === 'admin-b2c-print' && (
                    <React.Suspense fallback={<div className="p-12 text-center text-white/50"><div className="w-8 h-8 border-2 border-amber-500/30 border-t-amber-500 rounded-full animate-spin mx-auto mb-2"></div>Memuatkan giliran cetakan...</div>}>
                      <AdminB2CPrintQueueView
                        lang={lang}
                        userId={user?.id || ''}
                        showToast={showToast}
                      />
                    </React.Suspense>
                  )}

                  {/* ADMIN PAGE 10: MASTER CONTROL (EXECUTIVE FOUNDER TIER) */}
                  {page === 'admin-master' && (
                    isMasterAdmin ? (
                      <React.Suspense fallback={<div className="p-12 text-center text-white/50"><div className="w-8 h-8 border-2 border-amber-500/30 border-t-amber-500 rounded-full animate-spin mx-auto mb-2"></div>{lang === 'bm' ? 'Memuatkan Pusat Kawalan Utama...' : 'Loading Master Control Center...'}</div>}>
                        <MasterControlView
                          lang={lang}
                          userId={user?.id || ''}
                          showToast={showToast}
                        />
                      </React.Suspense>
                    ) : (
                      <div className="p-12 text-center text-white/60 space-y-3">
                        <div className="w-8 h-8 border-2 border-amber-500/30 border-t-amber-500 rounded-full animate-spin mx-auto"></div>
                        <p className="text-sm font-medium">{lang === 'bm' ? 'Mengesahkan kelayakan Pusat Kawalan Utama...' : 'Verifying Master Control credentials...'}</p>
                      </div>
                    )
                  )}
                </div>
              </div>
            </div>
          )}

          {/* PIECE 1: PIN ACTIVATION PAGE / WIZARD */}
          {page === 'activate' && (
            <PublicPageTransition pageKey="activate">
            <div className="max-w-xl mx-auto py-8 space-y-6">
              {/* Notice when scanned from an unactivated physical sticker */}
              {isUnactivatedScan && (
                <div className="bg-amber-500/10 border border-amber-500/30 rounded-3xl p-5 flex items-start gap-3.5 shadow-xl text-left">
                  <div className="w-10 h-10 rounded-2xl bg-amber-500/20 text-amber-400 flex items-center justify-center shrink-0 border border-amber-500/30">
                    <AlertTriangle size={20} />
                  </div>
                  <div>
                    <h4 className="text-xs font-black text-amber-300 uppercase tracking-wider">
                      {t.unactivatedWarningPrompt}
                    </h4>
                    <p className="text-xs text-white/80 leading-relaxed pt-0.5">
                      {t.unactivatedQrBanner}
                    </p>
                  </div>
                </div>
              )}

              {/* STEP 0: PIN ENTRY */}
              {activationStep === 'pin' && (
                <div
                  data-flashlight
                  className="rounded-3xl bg-[#07090F]/85 backdrop-blur-xl p-8 sm:p-9 space-y-6 text-center border border-white/[0.08] shadow-2xl relative overflow-hidden"
                >
                  <div
                    className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-emerald-400/35 to-transparent"
                    aria-hidden="true"
                  />

                  {/* Minimalist 3-Step Activation Progress Rail */}
                  <div className="flex items-center justify-center gap-2 font-mono text-[10px] uppercase tracking-[0.16em] text-white/35">
                    <span className="text-emerald-400 font-semibold">01 PIN</span>
                    <span>·</span>
                    <span>02 PDPA</span>
                    <span>·</span>
                    <span>{lang === 'bm' ? '03 PROFIL' : '03 PROFILE'}</span>
                  </div>

                  <div className="w-14 h-14 bg-emerald-500/12 text-emerald-400 rounded-2xl flex items-center justify-center mx-auto border border-emerald-500/25 relative">
                    <Tag size={26} />
                  </div>

                  <div className="space-y-1.5">
                    <h2 className="text-2xl font-display font-bold text-white tracking-tight">{t.activateTitle}</h2>
                    <p className="text-xs text-white/60 leading-relaxed max-w-md mx-auto">
                      {t.activateSubtitle}
                    </p>
                  </div>

                  <form onSubmit={handleCheckPinAndProceed} className="space-y-5 text-left">

                    <div className="space-y-3">
                      <div className="flex items-center justify-between">
                        <label className="text-[11px] font-mono text-white/65 font-semibold uppercase tracking-wider">
                          {t.pinLabel}
                        </label>
                        <button
                          type="button"
                          onClick={() => setUseManualPinInput(!useManualPinInput)}
                          className="text-[11px] text-emerald-400 hover:text-emerald-300 font-medium underline underline-offset-4 transition cursor-pointer"
                        >
                          {useManualPinInput
                            ? (lang === 'bm' ? 'Gunakan slot visual' : 'Switch to interactive slots')
                            : (lang === 'bm' ? 'Masukkan teks manual' : 'Enter as text')}
                        </button>
                      </div>

                      {!useManualPinInput ? (
                        <div className="flex flex-col items-center justify-center py-2">
                          <React.Suspense fallback={<div className="h-12 flex items-center justify-center text-xs text-white/50">Memuatkan slot PIN...</div>}>
                            <CodeSlots
                              length={4}
                              prefix="JGA-"
                              value={pinInput}
                              status={pinStatus}
                              autoFocus
                              onChange={(code) => {
                                setPinStatus('idle');
                                setPinInput(code);
                              }}
                              onComplete={async (code) => {
                                await handleCheckPinAndProceed(undefined, code);
                              }}
                              accentColor="#10b981"
                              inkColor="#34d399"
                              slotColor="rgba(255, 255, 255, 0.06)"
                              digitColor="#ffffff"
                              dangerColor="#ef4444"
                              slotSize={48}
                              gap={10}
                              radius={14}
                              bounce={0.2}
                              settle={0.3}
                              rise={8}
                              cascade={20}
                            />
                          </React.Suspense>
                        </div>

                      ) : (
                        <input
                          type="text"
                          value={pinInput}
                          onChange={(e) => {
                            setPinStatus('idle');
                            setPinInput(e.target.value.toUpperCase());
                          }}
                          placeholder={t.pinPlaceholder}
                          className="w-full bg-white/[0.04] border border-white/[0.12] rounded-2xl px-5 py-4 text-center font-mono text-xl font-bold text-white tracking-widest placeholder:text-white/25 focus:outline-none focus:border-emerald-400 uppercase"
                          required
                        />
                      )}
                    </div>

                    <GlareHover className="rounded-full w-full block" glareColor="rgba(16, 185, 129, 0.25)">
                      <button
                        type="submit"
                        disabled={isActivating}
                        className="w-full bg-white hover:bg-white/90 text-slate-950 font-semibold text-xs sm:text-sm py-3.5 rounded-full shadow-xl transition flex items-center justify-center gap-2 disabled:opacity-50 cursor-pointer"
                      >
                        {isActivating ? (
                          <div className="w-4 h-4 border-2 border-slate-950 border-t-transparent rounded-full animate-spin"></div>
                        ) : (
                          <>
                            <CheckCircle size={16} className="text-emerald-600" />
                            <span>{user ? (lang === 'bm' ? 'Teruskan Pengaktifan' : 'Continue Activation') : t.activateBtn}</span>
                          </>
                        )}
                      </button>
                    </GlareHover>
                  </form>

                  <p className="text-[11px] text-white/45 pt-1 border-t border-white/[0.06]">
                    {lang === 'bm' ? 'Belum ada pelekat?' : "Don't have a sticker yet?"}{' '}
                    <button onClick={() => setPage('shop')} className="text-white/85 hover:text-white font-semibold underline underline-offset-4 cursor-pointer">
                      {lang === 'bm' ? 'Beli pelekat fizikal di Kedai Jaga (RM5)' : 'Order physical stickers in Shop (RM5)'}
                    </button>
                  </p>
                </div>
              )}

              {/* STEP 1: PDPA CONSENT */}
              {activationStep === 'pdpa' && (
                <div className="liquid-glass-strong rounded-[2.5rem] p-8 space-y-6 text-left border border-white/20 shadow-2xl">
                  {/* Step indicator */}
                  <div className="flex items-center justify-between border-b border-white/10 pb-4">
                    <span className="text-xs font-mono font-bold text-emerald-400 uppercase tracking-widest bg-emerald-500/10 px-3 py-1 rounded-full border border-emerald-500/30">
                      {subscription?.status === 'active'
                        ? (lang === 'bm' ? 'Persetujuan PDPA' : 'PDPA Consent')
                        : (lang === 'bm' ? 'Langkah 1 daripada 3' : 'Step 1 of 3')}
                    </span>
                    <span className="text-xs text-white/50 font-mono">PIN: {pinInput}</span>
                  </div>

                  <div className="space-y-2">
                    <h2 className="text-xl font-black text-white tracking-tight">{t.activateStepPdpaTitle}</h2>
                    <p className="text-xs text-white/70 leading-relaxed">{t.pdpaNoticeTitle}</p>
                  </div>

                  {/* PDPA Section 40 Notice Box */}
                  <div className="bg-white/5 border border-white/10 rounded-2xl p-4 space-y-3 text-xs text-white/80 leading-relaxed">
                    <p>{t.pdpaNoticeP1}</p>
                    <p className="text-white/60 text-[11px]">{t.pdpaNoticeP2}</p>
                    <div className="space-y-1.5 pt-1">
                      <p className="font-bold text-white text-xs">{t.pdpaNoticeMeansTitle}</p>
                      <ul className="list-disc pl-4 space-y-1 text-[11px] text-white/70">
                        <li>{t.pdpaNoticeBullet1}</li>
                        <li>{t.pdpaNoticeBullet2}</li>
                        <li>{t.pdpaNoticeBullet3}</li>
                      </ul>
                    </div>
                  </div>

                  {/* Checkboxes */}
                  <div className="space-y-3 pt-2">
                    <label className="flex items-start gap-3 cursor-pointer group">
                      <input
                        type="checkbox"
                        checked={regConsentMedical}
                        onChange={(e) => setRegConsentMedical(e.target.checked)}
                        className="mt-1 w-4 h-4 rounded border-white/30 text-emerald-500 focus:ring-emerald-400 bg-white/10"
                      />
                      <span className="text-xs text-white/90 leading-relaxed group-hover:text-white">
                        {t.pdpaConsentMedical}
                      </span>
                    </label>

                    <label className="flex items-start gap-3 cursor-pointer group">
                      <input
                        type="checkbox"
                        checked={regConsentContacts}
                        onChange={(e) => setRegConsentContacts(e.target.checked)}
                        className="mt-1 w-4 h-4 rounded border-white/30 text-emerald-500 focus:ring-emerald-400 bg-white/10"
                      />
                      <span className="text-xs text-white/90 leading-relaxed group-hover:text-white">
                        {t.pdpaConsentContacts}
                      </span>
                    </label>
                  </div>

                  {/* Navigation Buttons */}
                  <div className="flex items-center gap-3 pt-4">
                    <button
                      type="button"
                      onClick={() => setActivationStep('pin')}
                      className="px-5 py-3.5 rounded-2xl border border-white/20 text-xs font-bold text-white/80 hover:bg-white/10 transition"
                    >
                      {lang === 'bm' ? 'Kembali' : 'Back'}
                    </button>
                    <button
                      type="button"
                      onClick={handlePdpaConsentProceed}
                      disabled={!regConsentMedical || !regConsentContacts || isActivating}
                      className="flex-1 bg-emerald-500 hover:bg-emerald-600 disabled:opacity-40 disabled:cursor-not-allowed text-white font-extrabold text-xs py-3.5 rounded-2xl shadow-xl transition flex items-center justify-center gap-2"
                    >
                      {isActivating ? (
                        <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin"></div>
                      ) : (
                        <>
                          <span>
                            {subscription?.status === 'active'
                              ? (lang === 'bm' ? 'Sahkan & Aktifkan Pelekat' : 'Confirm & Activate Sticker')
                              : (lang === 'bm' ? 'Teruskan ke Maklumat Perubatan' : 'Continue to Medical Profile')}
                          </span>
                          <ArrowRight size={14} />
                        </>
                      )}
                    </button>
                  </div>
                </div>
              )}

              {/* STEP 2: MEDICAL PROFILE & CONTACTS FORM */}
              {activationStep === 'profile' && (
                <div className="liquid-glass-strong rounded-[2.5rem] p-8 space-y-6 text-left border border-white/20 shadow-2xl">
                  {/* Step indicator */}
                  <div className="flex items-center justify-between border-b border-white/10 pb-4">
                    <span className="text-xs font-mono font-bold text-emerald-400 uppercase tracking-widest bg-emerald-500/10 px-3 py-1 rounded-full border border-emerald-500/30">
                      {lang === 'bm' ? 'Langkah 2 daripada 3' : 'Step 2 of 3'}
                    </span>
                    <span className="text-xs text-white/50 font-mono">PIN: {pinInput}</span>
                  </div>

                  <div className="space-y-1">
                    <h2 className="text-xl font-black text-white tracking-tight">{t.activateStepProfileTitle}</h2>
                    <p className="text-xs text-white/70 leading-relaxed">
                      {lang === 'bm'
                        ? 'Masukkan maklumat perubatan kecemasan anda dan sekurang-kurangnya 1 waris kecemasan.'
                        : 'Enter your emergency medical details and at least 1 emergency contact.'}
                    </p>
                  </div>

                  {/* Safety note: Draft only */}
                  <div className="bg-emerald-500/10 border border-emerald-500/30 rounded-2xl p-3.5 flex items-start gap-2.5 text-xs text-emerald-200">
                    <ShieldCheck size={18} className="shrink-0 text-emerald-400 mt-0.5" />
                    <span>
                      {lang === 'bm'
                        ? 'Maklumat ini disimpan selamat sebagai draf. Halaman kecemasan anda TIDAK akan disiarkan secara awam sehingga pembayaran pengaktifan selesai dalam langkah seterusnya.'
                        : 'This information is saved safely as a draft. Your emergency page will NOT go live publicly until activation payment is completed in the next step.'}
                    </span>
                  </div>

                  <form onSubmit={handleSaveProfileDraftAndProceedToPayment} className="space-y-5">
                    {/* Blood Type */}
                    <div className="space-y-1.5">
                      <label className="text-xs font-mono text-white/80 font-bold uppercase">{t.bloodTypeLabel}</label>
                      <select
                        value={editBloodType}
                        onChange={(e) => setEditBloodType(e.target.value as Profile['blood_type'])}
                        className="w-full bg-slate-900 border border-white/20 rounded-xl px-4 py-3 text-sm text-white font-bold focus:outline-none focus:border-emerald-400"
                      >
                        {['Unknown', 'A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'].map(bt => (
                          <option key={bt} value={bt}>{bt}</option>
                        ))}
                      </select>
                    </div>

                    {/* Allergies */}
                    <div className="space-y-1.5">
                      <label className="text-xs font-mono text-white/80 font-bold uppercase">{t.allergiesLabel}</label>
                      <input
                        type="text"
                        value={editAllergies}
                        onChange={(e) => setEditAllergies(e.target.value)}
                        placeholder="e.g. Penicillin, Seafood, Aspirin, NONE"
                        className="w-full bg-white/10 border border-white/20 rounded-xl px-4 py-2.5 text-xs text-white focus:outline-none focus:border-emerald-400"
                      />
                    </div>

                    {/* Chronic Conditions */}
                    <div className="space-y-1.5">
                      <label className="text-xs font-mono text-white/80 font-bold uppercase">{t.conditionsLabel}</label>
                      <input
                        type="text"
                        value={editConditions}
                        onChange={(e) => setEditConditions(e.target.value)}
                        placeholder="e.g. Asthma, Diabetes, Hypertension, NONE"
                        className="w-full bg-white/10 border border-white/20 rounded-xl px-4 py-2.5 text-xs text-white focus:outline-none focus:border-emerald-400"
                      />
                    </div>

                    {/* Current Medications */}
                    <div className="space-y-1.5">
                      <label className="text-xs font-mono text-white/80 font-bold uppercase">{t.medicationsLabel}</label>
                      <input
                        type="text"
                        value={editMedications}
                        onChange={(e) => setEditMedications(e.target.value)}
                        placeholder="e.g. Insulin, Ventolin Inhaler, NONE"
                        className="w-full bg-white/10 border border-white/20 rounded-xl px-4 py-2.5 text-xs text-white focus:outline-none focus:border-emerald-400"
                      />
                    </div>

                    {/* Organ Donor Toggle */}
                    <label className="flex items-center gap-3 cursor-pointer pt-1">
                      <input
                        type="checkbox"
                        checked={editOrganDonor}
                        onChange={(e) => setEditOrganDonor(e.target.checked)}
                        className="w-4 h-4 rounded border-white/30 text-emerald-500 bg-white/10"
                      />
                      <span className="text-xs text-white/90 font-medium">{t.organDonorLabel}</span>
                    </label>

                    {/* Emergency Contacts Section */}
                    <div className="space-y-3 pt-3 border-t border-white/10">
                      <h4 className="text-xs font-mono text-emerald-400 font-bold uppercase tracking-wider">
                        {lang === 'bm' ? 'Waris Kecemasan (Sekurang-kurangnya 1)' : 'Emergency Contacts (At least 1)'}
                      </h4>

                      {[0, 1, 2].map((idx) => (
                        <div key={idx} className="bg-white/5 border border-white/10 rounded-2xl p-3.5 space-y-2.5">
                          <span className="text-[10px] font-mono text-white/50 uppercase block font-bold">
                            {lang === 'bm' ? `Waris #${idx + 1}` : `Contact #${idx + 1}`}
                          </span>
                          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                            <input
                              type="text"
                              placeholder={lang === 'bm' ? 'Nama Waris' : 'Contact Name'}
                              value={editContacts[idx]?.name || ''}
                              onChange={(e) => {
                                const copy = [...editContacts];
                                copy[idx] = { ...copy[idx], name: e.target.value };
                                setEditContacts(copy);
                              }}
                              className="bg-white/10 border border-white/20 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-emerald-400"
                            />
                            <input
                              type="tel"
                              placeholder="+601XXXXXXXX"
                              value={editContacts[idx]?.phone || ''}
                              onChange={(e) => {
                                const copy = [...editContacts];
                                copy[idx] = { ...copy[idx], phone: e.target.value };
                                setEditContacts(copy);
                              }}
                              className="bg-white/10 border border-white/20 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-emerald-400"
                            />
                            <input
                              type="text"
                              placeholder={lang === 'bm' ? 'Hubungan (cth: Ibu)' : 'Relationship (e.g. Mother)'}
                              value={editContacts[idx]?.relationship || ''}
                              onChange={(e) => {
                                const copy = [...editContacts];
                                copy[idx] = { ...copy[idx], relationship: e.target.value };
                                setEditContacts(copy);
                              }}
                              className="bg-white/10 border border-white/20 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-emerald-400"
                            />
                          </div>
                        </div>
                      ))}
                    </div>

                    {/* Navigation Buttons */}
                    <div className="flex items-center gap-3 pt-4">
                      <button
                        type="button"
                        onClick={() => setActivationStep('pdpa')}
                        className="px-5 py-3.5 rounded-2xl border border-white/20 text-xs font-bold text-white/80 hover:bg-white/10 transition"
                      >
                        {lang === 'bm' ? 'Kembali' : 'Back'}
                      </button>
                      <button
                        type="submit"
                        disabled={isActivating}
                        className="flex-1 bg-emerald-500 hover:bg-emerald-600 disabled:opacity-50 text-white font-extrabold text-xs py-3.5 rounded-2xl shadow-xl transition flex items-center justify-center gap-2"
                      >
                        {isActivating ? (
                          <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin"></div>
                        ) : (
                          <>
                            <span>{lang === 'bm' ? 'Simpan Draf & Teruskan ke Pembayaran' : 'Save Draft & Continue to Payment'}</span>
                            <ArrowRight size={14} />
                          </>
                        )}
                      </button>
                    </div>
                  </form>
                </div>
              )}

              {/* STEP 3: PAYMENT SCREEN (ACTIVATE YOUR PROTECTION - RM 3.99/MONTH) */}
              {activationStep === 'payment' && (
                <div className="liquid-glass-strong rounded-[2.5rem] p-8 space-y-6 text-left border border-white/20 shadow-2xl">
                  {/* Step indicator */}
                  <div className="flex items-center justify-between border-b border-white/10 pb-4">
                    <span className="text-xs font-mono font-bold text-amber-400 uppercase tracking-widest bg-amber-500/10 px-3 py-1 rounded-full border border-amber-500/30">
                      {lang === 'bm' ? 'Langkah 3 daripada 3' : 'Step 3 of 3'}
                    </span>
                    <span className="text-xs text-white/50 font-mono">PIN: {pinInput}</span>
                  </div>

                  <div className="space-y-1">
                    <h2 className="text-xl font-black text-white tracking-tight">{t.activateStepPaymentTitle}</h2>
                    <p className="text-xs text-white/70 leading-relaxed">{t.activatePaymentDesc}</p>
                  </div>

                  {/* Plan Selector & Coverage Card */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <button
                      type="button"
                      onClick={() => setSelectedB2CPlan('6_month')}
                      className={`text-left p-4 rounded-2xl border transition ${selectedB2CPlan === '6_month'
                        ? 'bg-amber-500/15 border-amber-400 text-white'
                        : 'bg-white/5 border-white/15 text-white/70 hover:bg-white/10'
                        }`}
                    >
                      <div className="text-[10px] font-mono uppercase text-amber-300 font-bold">
                        {lang === 'bm' ? 'Pelan 6 Bulan' : '6-Month Plan'}
                      </div>
                      <div className="text-xl font-black text-white mt-0.5">RM 80</div>
                      <div className="text-[11px] text-white/60">
                        {lang === 'bm' ? 'RM 60 + RM 20 yuran daftar' : 'RM 60 + RM 20 reg fee'}
                      </div>
                    </button>

                    <button
                      type="button"
                      onClick={() => setSelectedB2CPlan('1_year')}
                      className={`text-left p-4 rounded-2xl border transition relative ${selectedB2CPlan === '1_year'
                        ? 'bg-red-500/15 border-[#FF2A2A] text-white'
                        : 'bg-white/5 border-white/15 text-white/70 hover:bg-white/10'
                        }`}
                    >
                      <span className="absolute top-2 right-2 text-[9px] font-black uppercase bg-[#FF2A2A] text-white px-2 py-0.5 rounded-full">
                        {lang === 'bm' ? 'Jimat RM 20' : 'RM 20 Off'}
                      </span>
                      <div className="text-[10px] font-mono uppercase text-emerald-300 font-bold">
                        {lang === 'bm' ? 'Pelan 1 Tahun' : '1-Year Plan'}
                      </div>
                      <div className="text-xl font-black text-white mt-0.5">RM 100</div>
                      <div className="text-[11px] text-white/60">
                        {lang === 'bm' ? 'Tahun 1 (Tiada yuran daftar)' : 'First year (No reg fee)'}
                      </div>
                    </button>
                  </div>

                  <p className="text-sm text-white/70">
                    {lang === 'bm' ? 'Pilih kaedah pembayaran di halaman selamat CHIP. Pembaharuan bulanan dibuat secara manual; tiada caj kad automatik.' : 'Choose your payment method on CHIP’s secure checkout. Monthly renewal is manual; there are no automatic card charges.'}
                  </p>

                  {/* Actions */}
                  <div className="space-y-3 pt-4 border-t border-white/10">
                    <button
                      type="button"
                      disabled={isActivatingWithPayment}
                      onClick={handleProcessActivationPayment}
                      className="w-full bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-black text-sm py-4 rounded-2xl shadow-xl transition flex items-center justify-center gap-2 disabled:opacity-50 hover:scale-[1.02]"
                    >
                      {isActivatingWithPayment ? (
                        <div className="w-5 h-5 border-2 border-slate-950 border-t-transparent rounded-full animate-spin"></div>
                      ) : (
                        <>
                          <CheckCircle size={18} />
                          <span>
                            {selectedB2CPlan === '6_month'
                              ? (lang === 'bm' ? 'Bayar RM 80 & Aktifkan (6 Bulan)' : 'Pay RM 80 & Activate (6 Months)')
                              : (lang === 'bm' ? 'Bayar RM 100 & Aktifkan (1 Tahun)' : 'Pay RM 100 & Activate (1 Year)')}
                          </span>
                        </>
                      )}
                    </button>

                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setActivationStep('profile')}
                        className="px-4 py-2.5 rounded-xl border border-white/20 text-xs font-bold text-white/70 hover:bg-white/10 transition"
                      >
                        {lang === 'bm' ? 'Kembali' : 'Back'}
                      </button>

                      <button
                        type="button"
                        onClick={handleAbandonActivation}
                        className="flex-1 px-4 py-2.5 rounded-xl border border-white/10 text-xs font-bold text-white/60 hover:text-white/90 hover:bg-white/5 transition text-center"
                      >
                        {t.saveDraftAndExitBtn}
                      </button>


                    </div>
                  </div>
                </div>
              )}

              {/* STEP 4: SUCCESS CONFIRMATION */}
              {activationStep === 'complete' && (
                <div className="liquid-glass-strong rounded-[2.5rem] p-8 space-y-6 text-center border border-white/20 shadow-2xl animate-fade-in">
                  <div className="w-20 h-20 bg-emerald-500/20 text-emerald-400 rounded-3xl flex items-center justify-center mx-auto border border-emerald-500/40 shadow-xl">
                    <ShieldCheck size={40} />
                  </div>

                  <div className="space-y-2">
                    <h2 className="text-2xl font-black text-white tracking-tight">{t.activateSuccessTitle}</h2>
                    <p className="text-xs text-white/80 max-w-md mx-auto leading-relaxed">
                      {t.activateSuccessDesc}
                    </p>
                  </div>

                  {/* Summary Details */}
                  <div className="bg-white/5 border border-white/10 rounded-2xl p-4 text-xs space-y-2 text-left">
                    <div className="flex justify-between">
                      <span className="text-white/50 font-mono">PIN:</span>
                      <span className="font-mono font-bold text-emerald-400">{pinInput}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-white/50 font-mono">{lang === 'bm' ? 'Status Pelekat:' : 'Sticker Status:'}</span>
                      <span className="font-bold text-emerald-400 uppercase">ACTIVATED</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-white/50 font-mono">{lang === 'bm' ? 'Langganan:' : 'Subscription:'}</span>
                      <span className="font-bold text-emerald-400 uppercase">ACTIVE ({selectedB2CPlan === '6_month' ? '6 MONTHS' : '1 YEAR'})</span>
                    </div>
                    {profile && (
                      <div className="flex justify-between border-t border-white/10 pt-2">
                        <span className="text-white/50 font-mono">{lang === 'bm' ? 'Halaman Awam:' : 'Public Page:'}</span>
                        <span className="font-mono text-[11px] text-white/90">/p/{profile.id.slice(0, 8)}...</span>
                      </div>
                    )}
                  </div>

                  <div className="space-y-3 pt-2">
                    {profile && (
                      <a
                        href={`/p/${profile.id}`}
                        target="_blank"
                        rel="noreferrer"
                        className="w-full bg-white/10 hover:bg-white/20 text-white font-bold text-xs py-3.5 rounded-2xl border border-white/20 transition flex items-center justify-center gap-2"
                      >
                        <ExternalLink size={14} />
                        <span>{lang === 'bm' ? 'Lihat Halaman Kecemasan Awam' : 'View Public Emergency Page'}</span>
                      </a>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        setPage('dashboard');
                        setActivationStep('pin');
                        setPinInput('');
                      }}
                      className="w-full bg-emerald-500 hover:bg-emerald-600 text-white font-extrabold text-xs py-3.5 rounded-2xl shadow-xl transition"
                    >
                      {t.goToDashboard}
                    </button>
                  </div>
                </div>
              )}
            </div>
            </PublicPageTransition>
          )}

          {/* PIECE 2: SHOP / EXTRA QR PURCHASE PAGE */}
          {page === 'shop' && (
            <PublicPageTransition pageKey="shop">
            <div className="max-w-4xl mx-auto py-8 space-y-6">
              <div
                data-flashlight
                className="rounded-3xl bg-[#07090F]/85 backdrop-blur-xl border border-white/[0.08] shadow-2xl overflow-hidden relative grid grid-cols-1 lg:grid-cols-12 divide-y lg:divide-y-0 lg:divide-x divide-white/[0.07]"
              >
                <div
                  className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-white/20 to-transparent z-10"
                  aria-hidden="true"
                />

                {/* Left: Interactive 3D Physical Sticker Specimen */}
                <div className="lg:col-span-5 p-7 sm:p-8 bg-[#04060B]/60 flex flex-col justify-between gap-6">
                  <div className="space-y-2">
                    <span className="text-[10px] font-mono uppercase tracking-[0.2em] text-amber-400/90 block">
                      {lang === 'bm' ? 'PERKAKASAN FIZIKAL · RM 5.00' : 'PHYSICAL HARDWARE · RM 5.00'}
                    </span>
                    <h2 className="text-2xl font-display font-bold text-white tracking-tight">{t.shopTitle}</h2>
                    <p className="text-xs text-white/55 leading-relaxed">{t.shopSubtitle}</p>
                  </div>

                  <TiltedCard maxTilt={10} className="w-full py-2">
                    <div className="rounded-2xl bg-[#080B14] border border-white/[0.11] p-5 text-center space-y-3.5 shadow-2xl relative overflow-hidden">
                      <div className="flex items-center justify-between text-[10px] font-mono text-white/45">
                        <span>61x64MM UV</span>
                        <span className="text-amber-300 font-semibold">
                          x{shopQuantity} {lang === 'bm' ? 'KEPING' : 'PCS'}
                        </span>
                      </div>
                      <div className="w-28 h-28 mx-auto rounded-2xl bg-white p-2.5 flex items-center justify-center shadow-lg relative overflow-hidden">
                        <QrCode size={76} className="text-slate-950" />
                        <motion.div
                          aria-hidden="true"
                          animate={{ top: ['8%', '88%', '8%'] }}
                          transition={{ duration: 3.2, repeat: Infinity, ease: 'easeInOut' }}
                          className="pointer-events-none absolute inset-x-1 h-[2px] bg-[#FF2A2A] shadow-[0_0_10px_1px_rgba(255,42,42,0.8)]"
                        />
                      </div>
                      <div className="space-y-0.5">
                        <p className="font-mono text-xs font-bold text-white tracking-wider">JGA-XXXX</p>
                        <p className="text-[10.5px] text-white/45">
                          {lang === 'bm' ? 'Kalis cuaca · Topi keledar & kenderaan' : 'Weatherproof · Helmet, bike & gear'}
                        </p>
                      </div>
                    </div>
                  </TiltedCard>

                  <div className="pt-3 border-t border-white/[0.06] flex items-center justify-between font-mono text-[10px] text-white/40 uppercase tracking-wider">
                    <span>{lang === 'bm' ? 'PIN UNIK KRIPTOGRAFI' : 'UNIQUE JGA-XXXX PIN'}</span>
                    <span className="text-emerald-400">24/7 QR</span>
                  </div>
                </div>

                {/* Right: Checkout Form */}
                <div className="lg:col-span-7 p-7 sm:p-8 space-y-6">
                  {/* Authentication Requirement Banner for Shop Purchase */}
                  {!user && (
                    <div className="bg-white/[0.03] border border-white/[0.10] rounded-2xl p-4 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
                      <div className="space-y-1">
                        <h4 className="text-xs font-semibold text-white">
                          {t.shopLoginRequiredTitle}
                        </h4>
                        <p className="text-[11.5px] text-white/55 leading-relaxed">
                          {t.shopLoginRequiredDesc}
                        </p>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => setPage('login')}
                          className="bg-white/[0.06] hover:bg-white/[0.12] text-white font-semibold text-xs px-4 py-2 rounded-full border border-white/[0.10] transition cursor-pointer"
                        >
                          {t.login}
                        </button>
                        <button
                          type="button"
                          onClick={() => setPage('register')}
                          className="bg-white hover:bg-white/90 text-slate-950 font-semibold text-xs px-4 py-2 rounded-full transition cursor-pointer"
                        >
                          {t.register}
                        </button>
                      </div>
                    </div>
                  )}

                  <form onSubmit={handleShopCheckout} className="space-y-6">
                    {/* Tactile Shared-Layout Quantity Selector */}
                    <div className="space-y-2.5">
                      <label className="text-[11px] font-mono text-white/60 font-semibold uppercase tracking-wider block">
                        {t.quantity} ({lang === 'bm' ? 'RM 5.00 / keping' : 'RM 5.00 / piece'})
                      </label>
                      <div className="grid grid-cols-5 gap-2 p-1 rounded-2xl bg-white/[0.03] border border-white/[0.08]">
                        {[1, 2, 3, 5, 10].map((qty) => {
                          const selected = shopQuantity === qty;
                          return (
                            <button
                              key={qty}
                              type="button"
                              onClick={() => setShopQuantity(qty)}
                              className="relative isolate py-2.5 rounded-xl text-xs font-semibold cursor-pointer flex items-center justify-center"
                            >
                              {selected && (
                                <motion.span
                                  layoutId="shop-qty-pill"
                                  transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                                  className="pointer-events-none absolute inset-0 z-0 rounded-xl bg-white shadow-sm"
                                  aria-hidden="true"
                                />
                              )}
                              <span
                                className={`relative z-10 transition-colors ${selected ? 'font-bold' : ''}`}
                                style={{ color: selected ? '#04060B' : 'rgba(255, 255, 255, 0.76)' }}
                              >
                                {qty} {lang === 'bm' ? 'kpg' : 'pcs'}
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    {/* Address input */}
                    <div className="space-y-1.5">
                      <label className="text-[11px] font-mono text-white/60 font-semibold uppercase tracking-wider block">
                        {t.shippingAddressLabel}
                      </label>
                      <textarea
                        value={shopAddress}
                        onChange={(e) => setShopAddress(e.target.value)}
                        placeholder={t.shippingAddressPlaceholder}
                        rows={3}
                        className="w-full bg-white/[0.03] border border-white/[0.11] rounded-2xl p-4 text-sm text-white placeholder:text-white/25 focus:outline-none focus:border-white/40 transition-colors"
                        required
                      />
                    </div>

                    {/* Total calculation */}
                    <div className="pt-4 border-t border-white/[0.07] flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                      <div>
                        <span className="text-[10.5px] font-mono uppercase tracking-wider text-white/45 block">
                          {t.totalAmount}
                        </span>
                        <h3 className="text-3xl font-display font-bold text-white tabular-nums mt-0.5">
                          RM {(shopQuantity * 5.0).toFixed(2)}
                        </h3>
                      </div>

                      <GlareHover className="rounded-full inline-flex" glareColor="rgba(255, 42, 42, 0.22)">
                        <button
                          type={user ? 'submit' : 'button'}
                          onClick={
                            user
                              ? undefined
                              : () => {
                                  showToast(t.shopLoginRequiredDesc, 'info');
                                  setPage('login');
                                }
                          }
                          disabled={isPurchasing}
                          className="w-full sm:w-auto bg-white hover:bg-white/90 text-slate-950 font-semibold text-xs sm:text-sm px-7 py-3.5 rounded-full shadow-xl transition disabled:opacity-50 cursor-pointer flex items-center justify-center gap-2"
                        >
                          <span>
                            {!user
                              ? t.shopLoginBtn
                              : isPurchasing
                              ? t.orderProcessing
                              : `${t.orderNowBtn} (RM ${(shopQuantity * 5.0).toFixed(2)})`}
                          </span>
                          <ArrowRight size={14} />
                        </button>
                      </GlareHover>
                    </div>
                  </form>

                  {/* Purchased PINs display if any */}
                  {purchasedStickers.length > 0 && (
                    <div className="bg-emerald-500/10 border border-emerald-500/25 p-5 rounded-2xl space-y-3">
                      <div className="flex items-center gap-2 text-emerald-400 font-semibold text-xs">
                        <CheckCircle size={16} />
                        <span>
                          {t.orderSuccessTitle} {t.yourNewPins}
                        </span>
                      </div>
                      <div className="space-y-2">
                        {purchasedStickers.map((s, idx) => (
                          <div
                            key={idx}
                            className="bg-black/30 px-4 py-3 rounded-xl flex items-center justify-between border border-emerald-500/20"
                          >
                            <span className="font-mono font-bold text-base text-emerald-300">{s.pin}</span>
                            <button
                              onClick={() => {
                                setPinInput(s.pin);
                                setPage('activate');
                              }}
                              className="bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-semibold text-xs px-4 py-1.5 rounded-full transition cursor-pointer"
                            >
                              {t.activate}
                            </button>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              </div>
            </div>
            </PublicPageTransition>
          )}

          {/* LOGIN PAGE */}
          {page === 'login' && (
            <PublicPageTransition pageKey="login">
            <div className="max-w-md mx-auto py-8">
              <div
                data-flashlight
                className="rounded-3xl bg-[#07090F]/85 backdrop-blur-xl p-8 sm:p-10 space-y-6 border border-white/[0.08] shadow-2xl relative overflow-hidden"
              >
                <div
                  className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-white/20 to-transparent"
                  aria-hidden="true"
                />
                <div className="text-center space-y-2">
                  <img
                    src="/logo.png"
                    alt="jagamy Logo"
                    className="h-12 w-auto mx-auto object-contain drop-shadow-[0_0_15px_rgba(255,42,42,0.4)]"
                  />
                  <h2 className="text-2xl font-black text-white">{t.login}</h2>
                  <p className="text-xs text-white/60">{t.loginSubtitle}</p>
                </div>

                <form onSubmit={handleLogin} className="space-y-4">
                  <div className="space-y-1">
                    <label className="text-xs text-white/80 font-medium">{t.emailLabel}</label>
                    <input
                      type="email"
                      value={loginEmail}
                      onChange={(e) => setLoginEmail(e.target.value)}
                      placeholder={t.emailPlaceholder}
                      className="w-full bg-white/10 border border-white/20 rounded-2xl px-4 py-3 text-sm text-white focus:outline-none focus:border-[#FF2A2A]"
                      required
                    />
                  </div>

                  <div className="space-y-1">
                    <div className="flex items-center justify-between">
                      <label className="text-xs text-white/80 font-medium">{t.passwordLabel}</label>
                      <button
                        type="button"
                        onClick={() => {
                          setForgotSubmitted(false);
                          setForgotEmail(loginEmail || '');
                          window.history.pushState({}, '', '/forgot-password');
                          setPage('forgot-password');
                        }}
                        className="text-[11px] text-[#FF4D4D] hover:underline cursor-pointer font-medium"
                      >
                        {t.forgotPasswordLink}
                      </button>
                    </div>
                    <input
                      type="password"
                      value={loginPassword}
                      onChange={(e) => setLoginPassword(e.target.value)}
                      placeholder="••••••••"
                      className="w-full bg-white/10 border border-white/20 rounded-2xl px-4 py-3 text-sm text-white focus:outline-none focus:border-[#FF2A2A]"
                      required
                    />
                  </div>

                  <button
                    type="submit"
                    className="w-full bg-[#FF2A2A] hover:bg-red-600 text-white font-black text-sm py-3.5 rounded-2xl shadow-xl transition hover:scale-[1.02]"
                  >
                    {t.login}
                  </button>
                </form>

                <p className="text-xs text-center text-white/60 pt-2">
                  {t.dontHaveAccount}{' '}
                  <button onClick={() => setPage('register')} className="text-[#FF2A2A] font-bold underline">
                    {t.register}
                  </button>
                </p>
              </div>
            </div>
            </PublicPageTransition>
          )}

          {/* FORGOT PASSWORD PAGE */}
          {page === 'forgot-password' && (
            <PublicPageTransition pageKey="forgot-password">
            <div className="max-w-md mx-auto py-8">
              <div
                data-flashlight
                className="rounded-3xl bg-[#07090F]/85 backdrop-blur-xl p-8 sm:p-10 space-y-6 border border-white/[0.08] shadow-2xl relative overflow-hidden"
              >
                <div
                  className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-white/20 to-transparent"
                  aria-hidden="true"
                />
                <div className="text-center space-y-2">
                  <img
                    src="/logo.png"
                    alt="jagamy Logo"
                    className="h-12 w-auto mx-auto object-contain drop-shadow-[0_0_15px_rgba(255,42,42,0.4)]"
                  />
                  <h2 className="text-2xl font-black text-white">{t.forgotPasswordTitle}</h2>
                  <p className="text-xs text-white/60">{t.forgotPasswordSubtitle}</p>
                </div>

                {forgotSubmitted ? (
                  <div className="space-y-5">
                    <div className="bg-emerald-500/15 border border-emerald-500/30 rounded-2xl p-4 text-center space-y-2">
                      <CheckCircle2 size={28} className="text-emerald-400 mx-auto" />
                      <p className="text-xs text-emerald-200 leading-relaxed font-medium">
                        {t.resetLinkSentMsg}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        window.history.pushState({}, '', '/login');
                        setPage('login');
                      }}
                      className="w-full bg-white/10 hover:bg-white/20 text-white font-bold text-xs py-3.5 rounded-2xl transition cursor-pointer"
                    >
                      {t.backToLoginBtn}
                    </button>
                  </div>
                ) : (
                  <form onSubmit={handleForgotPassword} className="space-y-4">
                    <div className="space-y-1">
                      <label className="text-xs text-white/80 font-medium">{t.emailLabel}</label>
                      <input
                        type="email"
                        value={forgotEmail}
                        onChange={(e) => setForgotEmail(e.target.value)}
                        placeholder={t.emailPlaceholder}
                        className="w-full bg-white/10 border border-white/20 rounded-2xl px-4 py-3 text-sm text-white focus:outline-none focus:border-[#FF2A2A]"
                        required
                      />
                    </div>

                    <button
                      type="submit"
                      disabled={forgotLoading}
                      className="w-full bg-[#FF2A2A] hover:bg-red-600 disabled:opacity-50 text-white font-black text-sm py-3.5 rounded-2xl shadow-xl transition hover:scale-[1.02] flex items-center justify-center gap-2 cursor-pointer"
                    >
                      <span>{forgotLoading ? (lang === 'bm' ? 'Menghantar...' : 'Sending...') : t.sendResetLinkBtn}</span>
                    </button>

                    <p className="text-xs text-center text-white/60 pt-2">
                      <button
                        type="button"
                        onClick={() => {
                          window.history.pushState({}, '', '/login');
                          setPage('login');
                        }}
                        className="text-white/80 hover:text-white underline cursor-pointer"
                      >
                        {t.backToLoginBtn}
                      </button>
                    </p>
                  </form>
                )}
              </div>
            </div>
            </PublicPageTransition>
          )}

          {/* RESET PASSWORD PAGE */}
          {page === 'reset-password' && (
            <div className="max-w-md mx-auto py-8">
              <div className="liquid-glass-strong rounded-[2.5rem] p-8 sm:p-10 space-y-6 border border-white/20 shadow-2xl">
                <div className="text-center space-y-2">
                  <img
                    src="/logo.png"
                    alt="jagamy Logo"
                    className="h-12 w-auto mx-auto object-contain drop-shadow-[0_0_15px_rgba(255,42,42,0.4)]"
                  />
                  <h2 className="text-2xl font-black text-white">{t.resetPasswordTitle}</h2>
                  <p className="text-xs text-white/60">{t.resetPasswordSubtitle}</p>
                </div>

                {resetSuccess ? (
                  <div className="space-y-5">
                    <div className="bg-emerald-500/15 border border-emerald-500/30 rounded-2xl p-4 text-center space-y-2">
                      <CheckCircle2 size={28} className="text-emerald-400 mx-auto" />
                      <p className="text-xs text-emerald-200 leading-relaxed font-medium">
                        {t.passwordUpdatedMsg}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        window.history.pushState({}, '', '/login');
                        setPage('login');
                      }}
                      className="w-full bg-[#FF2A2A] hover:bg-red-600 text-white font-black text-xs py-3.5 rounded-2xl shadow-xl transition cursor-pointer"
                    >
                      {lang === 'bm' ? 'Log Masuk Sekarang' : 'Log In Now'}
                    </button>
                  </div>
                ) : (
                  <form onSubmit={handleResetPassword} className="space-y-4">
                    <div className="space-y-1">
                      <label className="text-xs text-white/80 font-medium">{t.newPasswordLabel}</label>
                      <input
                        type="password"
                        value={resetPasswordVal}
                        onChange={(e) => setResetPasswordVal(e.target.value)}
                        placeholder="••••••••"
                        className="w-full bg-white/10 border border-white/20 rounded-2xl px-4 py-3 text-sm text-white focus:outline-none focus:border-[#FF2A2A]"
                        required
                        minLength={6}
                      />
                    </div>

                    <div className="space-y-1">
                      <label className="text-xs text-white/80 font-medium">{t.confirmPasswordLabel}</label>
                      <input
                        type="password"
                        value={resetPasswordConfirm}
                        onChange={(e) => setResetPasswordConfirm(e.target.value)}
                        placeholder="••••••••"
                        className="w-full bg-white/10 border border-white/20 rounded-2xl px-4 py-3 text-sm text-white focus:outline-none focus:border-[#FF2A2A]"
                        required
                        minLength={6}
                      />
                    </div>

                    <button
                      type="submit"
                      disabled={resetLoading}
                      className="w-full bg-[#FF2A2A] hover:bg-red-600 disabled:opacity-50 text-white font-black text-sm py-3.5 rounded-2xl shadow-xl transition hover:scale-[1.02] flex items-center justify-center gap-2 cursor-pointer"
                    >
                      <span>{resetLoading ? (lang === 'bm' ? 'Mengemas kini...' : 'Updating...') : t.updatePasswordBtn}</span>
                    </button>
                  </form>
                )}
              </div>
            </div>
          )}

          {/* REGISTER PAGE */}
          {page === 'register' && (
            <PublicPageTransition pageKey="register">
            <div className="max-w-xl mx-auto py-8">
              <div
                data-flashlight
                className="rounded-3xl bg-[#07090F]/85 backdrop-blur-xl p-8 sm:p-10 space-y-6 border border-white/[0.08] shadow-2xl relative overflow-hidden"
              >
                <div
                  className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-white/20 to-transparent"
                  aria-hidden="true"
                />
                <div className="text-center space-y-2">
                  <img
                    src="/logo.png"
                    alt="jagamy Logo"
                    className="h-12 w-auto mx-auto object-contain drop-shadow-[0_0_15px_rgba(255,42,42,0.4)]"
                  />
                  <h2 className="text-2xl font-black text-white">{t.register}</h2>
                  <p className="text-xs text-white/60">{t.registerSubtitle}</p>
                </div>

                <form onSubmit={handleRegister} className="space-y-4">
                  <div className="space-y-1">
                    <label className="text-xs text-white/80 font-medium">{t.fullNameLabel}</label>
                    <input
                      type="text"
                      value={regFullName}
                      onChange={(e) => setRegFullName(e.target.value)}
                      placeholder={t.fullNamePlaceholder}
                      className="w-full bg-white/10 border border-white/20 rounded-2xl px-4 py-3 text-sm text-white focus:outline-none focus:border-[#FF2A2A]"
                      required
                    />
                  </div>

                  <div className="space-y-1">
                    <label className="text-xs text-white/80 font-medium">{t.phoneLabel}</label>
                    <input
                      type="tel"
                      value={regPhone}
                      onChange={(e) => setRegPhone(e.target.value)}
                      placeholder={t.phonePlaceholder}
                      className="w-full bg-white/10 border border-white/20 rounded-2xl px-4 py-3 text-sm text-white focus:outline-none focus:border-[#FF2A2A]"
                      required
                    />
                  </div>

                  <div className="space-y-1">
                    <label className="text-xs text-white/80 font-medium">{t.emailLabel}</label>
                    <input
                      type="email"
                      value={regEmail}
                      onChange={(e) => setRegEmail(e.target.value)}
                      placeholder={t.emailPlaceholder}
                      className="w-full bg-white/10 border border-white/20 rounded-2xl px-4 py-3 text-sm text-white focus:outline-none focus:border-[#FF2A2A]"
                      required
                    />
                  </div>

                  <div className="space-y-1">
                    <label className="text-xs text-white/80 font-medium">{t.passwordLabel}</label>
                    <input
                      type="password"
                      value={regPassword}
                      onChange={(e) => setRegPassword(e.target.value)}
                      placeholder="••••••••"
                      className="w-full bg-white/10 border border-white/20 rounded-2xl px-4 py-3 text-sm text-white focus:outline-none focus:border-[#FF2A2A]"
                      required
                    />
                  </div>

                  <div className="space-y-1">
                    <label className="text-xs text-white/80 font-medium">{t.confirmPasswordLabel}</label>
                    <input
                      type="password"
                      value={regConfirmPassword}
                      onChange={(e) => setRegConfirmPassword(e.target.value)}
                      placeholder={t.confirmPasswordPlaceholder}
                      className="w-full bg-white/10 border border-white/20 rounded-2xl px-4 py-3 text-sm text-white focus:outline-none focus:border-[#FF2A2A]"
                      required
                    />
                  </div>

                  {/* PDPA CONSENT NOTICE BOX */}
                  <div className="bg-white/5 border border-white/15 rounded-2xl p-5 sm:p-6 space-y-4 text-left shadow-inner">
                    <div className="flex items-center gap-2 text-[#FF4D4D]">
                      <Shield size={18} />
                      <span className="text-xs font-mono font-bold uppercase tracking-wider">
                        {t.pdpaNoticeTitle}
                      </span>
                    </div>

                    <p className="text-xs sm:text-sm text-white/85 leading-relaxed">
                      {t.pdpaNoticeP1}
                    </p>

                    <p className="text-xs sm:text-sm text-white/75 leading-relaxed bg-black/20 p-3 rounded-xl border border-white/5">
                      {t.pdpaNoticeP2}
                    </p>

                    <div className="space-y-2 pt-1">
                      <p className="text-xs font-bold text-white/95">
                        {t.pdpaNoticeMeansTitle}
                      </p>
                      <ul className="space-y-2 text-xs text-white/80">
                        <li className="flex items-start gap-2.5">
                          <span className="w-1.5 h-1.5 rounded-full bg-[#FF2A2A] mt-1.5 shrink-0"></span>
                          <span>{t.pdpaNoticeBullet1}</span>
                        </li>
                        <li className="flex items-start gap-2.5">
                          <span className="w-1.5 h-1.5 rounded-full bg-[#FF2A2A] mt-1.5 shrink-0"></span>
                          <span>{t.pdpaNoticeBullet2}</span>
                        </li>
                        <li className="flex items-start gap-2.5">
                          <span className="w-1.5 h-1.5 rounded-full bg-[#FF2A2A] mt-1.5 shrink-0"></span>
                          <span>{t.pdpaNoticeBullet3}</span>
                        </li>
                        <li className="flex items-start gap-2.5">
                          <span className="w-1.5 h-1.5 rounded-full bg-[#FF2A2A] mt-1.5 shrink-0"></span>
                          <span>{t.pdpaNoticeBullet4}</span>
                        </li>
                      </ul>
                    </div>

                    <div className="pt-2 border-t border-white/10 flex items-center justify-between">
                      <button
                        type="button"
                        onClick={() => {
                          window.history.pushState({}, '', '/privacy');
                          setPage('privacy');
                        }}
                        className="text-xs text-[#FF4D4D] hover:underline flex items-center gap-1.5 font-bold transition"
                      >
                        <span>{lang === 'bm' ? 'Lihat Notis Privasi Penuh (/privacy)' : 'Read Full Privacy Notice (/privacy)'}</span>
                        <ExternalLink size={13} />
                      </button>
                    </div>

                    <p className="text-xs font-medium text-white/90 pt-1">
                      {t.pdpaNoticeConfirm}
                    </p>

                    {/* Consent 1: Medical Info Disclosure */}
                    <div className="flex items-start gap-3 bg-white/5 border border-white/10 p-3.5 rounded-xl transition hover:bg-white/10">
                      <input
                        type="checkbox"
                        id="reg_consent_medical"
                        checked={regConsentMedical}
                        onChange={(e) => setRegConsentMedical(e.target.checked)}
                        className="w-5 h-5 mt-0.5 accent-[#FF2A2A] rounded shrink-0 cursor-pointer"
                        required
                      />
                      <label htmlFor="reg_consent_medical" className="text-xs text-white/90 cursor-pointer leading-relaxed select-none font-medium">
                        {t.pdpaConsentMedical}
                      </label>
                    </div>

                    {/* Consent 2: Emergency Contacts Permission */}
                    <div className="flex items-start gap-3 bg-white/5 border border-white/10 p-3.5 rounded-xl transition hover:bg-white/10">
                      <input
                        type="checkbox"
                        id="reg_consent_contacts"
                        checked={regConsentContacts}
                        onChange={(e) => setRegConsentContacts(e.target.checked)}
                        className="w-5 h-5 mt-0.5 accent-[#FF2A2A] rounded shrink-0 cursor-pointer"
                        required
                      />
                      <label htmlFor="reg_consent_contacts" className="text-xs text-white/90 cursor-pointer leading-relaxed select-none font-medium">
                        {t.pdpaConsentContacts}
                      </label>
                    </div>
                  </div>

                  <button
                    type="submit"
                    className="w-full bg-[#FF2A2A] hover:bg-red-600 text-white font-black text-sm py-4 rounded-2xl shadow-xl transition hover:scale-[1.02] flex items-center justify-center gap-2"
                  >
                    <span>{t.pdpaContinueBtn}</span>
                    <ArrowRight size={16} />
                  </button>
                </form>

                <p className="text-xs text-center text-white/60 pt-2">
                  {t.alreadyHaveAccount}{' '}
                  <button onClick={() => setPage('login')} className="text-[#FF2A2A] font-bold underline">
                    {t.login}
                  </button>
                </p>
              </div>
            </div>
            </PublicPageTransition>
          )}

          {/* DASHBOARD PAGE */}
          {page === 'dashboard' && profile && (
            <div className="space-y-8 py-4">
              <div className="liquid-glass-card rounded-[2rem] p-5 sm:p-6 border border-white/12 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
                <div>
                  <h1 className="text-2xl sm:text-3xl font-black text-white tracking-tight">{user?.full_name}</h1>
                  <p className="text-xs text-white/60 mt-0.5">{t.activeProtectionSub}</p>
                </div>
                <div className="flex items-center gap-3">
                  <button
                    onClick={() => setPage('edit')}
                    className="liquid-glass hover:bg-white/15 px-5 py-2.5 rounded-full text-xs font-bold text-white flex items-center gap-2 transition border border-white/10"
                  >
                    <Edit3 size={14} />
                    <span>{t.editProfileBtn}</span>
                  </button>
                  <button
                    onClick={handleTestScan}
                    className="bg-[#FF2A2A] hover:bg-red-600 text-white px-5 py-2.5 rounded-full text-xs font-bold shadow-lg transition hover:scale-105 flex items-center gap-2 neon-red-glow"
                  >
                    <ExternalLink size={14} />
                    <span>{t.testScanBtn}</span>
                  </button>
                </div>
              </div>

              {/* DASHBOARD INCOMPLETE ACTIVATION BANNER FOR UNPAID / FIRST-TIME USERS */}
              {(!activeStickers || activeStickers.length === 0) && (!subscription || subscription.status !== 'active') && (
                <div className="bg-gradient-to-r from-amber-500/20 via-orange-500/15 to-amber-600/10 border border-amber-500/40 rounded-3xl p-5 sm:p-6 flex flex-col md:flex-row items-start md:items-center justify-between gap-5 shadow-2xl backdrop-blur-md">
                  <div className="flex items-start gap-4">
                    <div className="w-12 h-12 rounded-2xl bg-amber-500/20 text-amber-400 flex items-center justify-center shrink-0 border border-amber-500/30 shadow-inner">
                      <AlertTriangle size={24} />
                    </div>
                    <div className="space-y-1 text-left">
                      <h4 className="text-sm font-black text-white uppercase tracking-wider flex items-center gap-2">
                        <span>{t.activationIncompleteTitle}</span>
                        <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-amber-500/30 text-amber-300 border border-amber-500/40 font-bold">RM 3.99 / bln</span>
                      </h4>
                      <p className="text-xs text-white/80 leading-relaxed max-w-2xl">
                        {t.activationIncompleteDesc}
                      </p>
                    </div>
                  </div>
                  <button
                    onClick={() => {
                      setPage('activate');
                      const pendingPin = localStorage.getItem('pending_activation_pin');
                      if (pendingPin) setPinInput(pendingPin);
                      setActivationStep('payment');
                    }}
                    className="bg-amber-500 hover:bg-amber-400 text-slate-950 font-black text-xs px-6 py-3 rounded-full shrink-0 shadow-xl transition hover:scale-105 flex items-center gap-2"
                  >
                    <CreditCard size={16} />
                    <span>{t.completeActivationBtn}</span>
                  </button>
                </div>
              )}

              {/* DASHBOARD UI FOR LAPSED SUBSCRIPTIONS (INFORMATIONAL BANNERS) */}
              {subscription?.status === 'past_due' && (
                <div className="bg-amber-500/10 border border-amber-500/30 rounded-3xl p-5 flex flex-col md:flex-row items-start md:items-center justify-between gap-4 shadow-xl">
                  <div className="flex items-start gap-3.5">
                    <div className="w-10 h-10 rounded-2xl bg-amber-500/20 text-amber-400 flex items-center justify-center shrink-0 border border-amber-500/30">
                      <AlertCircle size={20} />
                    </div>
                    <div>
                      <p className="text-xs text-white/90 leading-relaxed font-medium">
                        {lang === 'bm'
                          ? `Pembayaran anda tidak berjaya. Anda mempunyai ${getPastDueDaysRemaining()} hari untuk mengemas kininya sebelum beberapa ciri dijeda. Halaman kecemasan anda terus berfungsi sepanjang masa.`
                          : `Your payment didn't go through. You have ${getPastDueDaysRemaining()} days to update it before some features pause. Your emergency page keeps working the whole time.`}
                      </p>
                    </div>
                  </div>
                  <button
                    onClick={handleReactivateSubscription}
                    disabled={isReactivatingSub}
                    className="bg-amber-500 hover:bg-amber-400 text-slate-950 font-black text-xs px-5 py-2.5 rounded-full shrink-0 shadow-lg transition hover:scale-105 disabled:opacity-50"
                  >
                    {lang === 'bm' ? 'Kemas Kini Pembayaran' : 'Update Payment'}
                  </button>
                </div>
              )}

              {subscription?.status === 'cancelled' && (
                <div className="liquid-glass-card border border-red-500/30 rounded-3xl p-5 flex flex-col md:flex-row items-start md:items-center justify-between gap-4 shadow-xl">
                  <div className="flex items-start gap-3.5">
                    <div className="w-10 h-10 rounded-2xl bg-red-500/20 text-red-400 flex items-center justify-center shrink-0 border border-red-500/30">
                      <ShieldCheck size={20} className="text-emerald-400" />
                    </div>
                    <div>
                      <p className="text-xs text-white/90 leading-relaxed font-medium">
                        {lang === 'bm'
                          ? 'Langganan anda telah tamat. Halaman kecemasan anda masih aktif dan berfungsi - anda masih boleh membeli pelekat fizikal di Kedai, tetapi penyuntingan profil dan amaran automatik dijeda sehingga anda melanggan semula.'
                          : 'Your subscription has lapsed. Your emergency page is still active and working - you can still purchase physical stickers in the Shop, but profile editing and automated alerts are paused until you resubscribe.'}
                      </p>
                    </div>
                  </div>
                  <button
                    onClick={handleReactivateSubscription}
                    disabled={isReactivatingSub}
                    className="bg-emerald-500 hover:bg-emerald-600 text-white font-bold text-xs px-5 py-2.5 rounded-full shrink-0 shadow-lg transition hover:scale-105 disabled:opacity-50"
                  >
                    {lang === 'bm' ? 'Langgan Semula' : 'Resubscribe'}
                  </button>
                </div>
              )}

              {/* PIECE 5: SUBSCRIPTION CARD */}
              {subscription?.status === 'cancelled' ? (
                <div className="liquid-glass-strong rounded-3xl p-6 border border-red-500/30 bg-red-950/20 flex flex-col md:flex-row items-start md:items-center justify-between gap-6 shadow-xl">
                  <div className="space-y-2">
                    <div className="flex items-center gap-3">
                      <span className="text-xs font-mono font-bold text-red-400 uppercase tracking-widest bg-red-500/20 px-3 py-1 rounded-full border border-red-500/30">
                        {lang === 'bm' ? 'LANGGANAN DIBATALKAN' : 'SUBSCRIPTION CANCELLED'}
                      </span>
                      <span className="text-xs text-red-400 font-semibold flex items-center gap-1">
                        <XCircle size={14} /> {lang === 'bm' ? 'Tidak Aktif' : 'Inactive'}
                      </span>
                    </div>
                    <h3 className="text-xl font-bold text-white">
                      {lang === 'bm' ? 'Pelan Perlindungan Dinyahaktifkan' : 'Protection Plan Deactivated'}
                    </h3>
                    <p className="text-xs text-white/60 max-w-xl">
                      {lang === 'bm'
                        ? 'Status langganan anda adalah dibatalkan. Amaran kecemasan automatik dan perkhidmatan SMS ke waris dinyahaktifkan.'
                        : 'Your subscription status is cancelled. Automated emergency alert dispatch and SMS notifications are inactive.'}
                    </p>
                  </div>
                  <div className="flex items-center gap-3 shrink-0">
                    <button
                      onClick={handleReactivateSubscription}
                      disabled={isReactivatingSub}
                      className="bg-emerald-500 hover:bg-emerald-600 disabled:opacity-50 text-white font-bold px-5 py-2.5 rounded-full text-xs shadow-lg transition flex items-center gap-2 hover:scale-105"
                    >
                      <RefreshCw size={14} className={isReactivatingSub ? 'animate-spin' : ''} />
                      <span>{isReactivatingSub ? (lang === 'bm' ? 'Mengaktifkan...' : 'Activating...') : (lang === 'bm' ? 'Langgan Semula (6 Bulan / 1 Tahun)' : 'Reactivate Plan')}</span>
                    </button>
                  </div>
                </div>
              ) : subscription?.status === 'past_due' ? (
                <div className="liquid-glass-strong rounded-3xl p-6 border border-amber-500/30 bg-amber-950/20 flex flex-col md:flex-row items-start md:items-center justify-between gap-6 shadow-xl">
                  <div className="space-y-2">
                    <div className="flex items-center gap-3">
                      <span className="text-xs font-mono font-bold text-amber-400 uppercase tracking-widest bg-amber-500/20 px-3 py-1 rounded-full border border-amber-500/30">
                        {lang === 'bm' ? 'BAYARAN TERTUNGGAK' : 'PAYMENT OVERDUE'}
                      </span>
                      <span className="text-xs text-amber-400 font-semibold flex items-center gap-1">
                        <AlertCircle size={14} /> {lang === 'bm' ? 'Perlu Tindakan' : 'Action Required'}
                      </span>
                    </div>
                    <h3 className="text-xl font-bold text-white">
                      {lang === 'bm' ? 'Tindakan Pembayaran Diperlukan' : 'Payment Action Required'}
                    </h3>
                    <p className="text-xs text-white/60 max-w-xl">
                      {lang === 'bm'
                        ? 'Pembayaran pembaharuan langganan anda gagal atau tertunggak. Sila bayar sekarang bagi mengekalkan perlindungan.'
                        : 'Your subscription renewal failed or is overdue. Please settle payment now to maintain active protection.'}
                    </p>
                  </div>
                  <div className="flex items-center gap-3 shrink-0">
                    <button
                      onClick={handleReactivateSubscription}
                      disabled={isReactivatingSub}
                      className="bg-amber-500 hover:bg-amber-600 disabled:opacity-50 text-slate-950 font-black px-5 py-2.5 rounded-full text-xs shadow-lg transition flex items-center gap-2 hover:scale-105"
                    >
                      <CreditCard size={14} />
                      <span>{isReactivatingSub ? (lang === 'bm' ? 'Memproses...' : 'Processing...') : (lang === 'bm' ? 'Bayar Sekarang' : 'Pay Now')}</span>
                    </button>
                  </div>
                </div>
              ) : subscription?.status === 'active' ? (
                <div className="liquid-glass-strong rounded-3xl p-6 border border-white/15 flex flex-col md:flex-row items-start md:items-center justify-between gap-6 shadow-xl">
                  <div className="space-y-2">
                    <div className="flex items-center gap-3">
                      <span className="text-xs font-mono font-bold text-emerald-400 uppercase tracking-widest bg-emerald-500/20 px-3 py-1 rounded-full border border-emerald-500/30">
                        {lang === 'bm' ? 'PELAN PERLINDUNGAN JAGA' : 'JAGA PROTECTION PLAN'}
                      </span>
                      <span className="text-xs text-emerald-400 font-semibold flex items-center gap-1">
                        <CheckCircle size={14} /> {lang === 'bm' ? 'Aktif 24/7' : 'Active 24/7'}
                      </span>
                    </div>
                    <h3 className="text-xl font-bold text-white">
                      RM 10.00 / {lang === 'bm' ? 'bulan' : 'month'}
                      <span className="text-xs font-normal text-white/60 ml-2">
                        ({lang === 'bm' ? 'Pelan Individu · 1 Pelekat Percuma Disertakan' : 'Individual Plan · 1 Free Sticker Included'})
                      </span>
                    </h3>
                    <p className="text-xs text-white/60">
                      {lang === 'bm' ? 'Sah sehingga:' : 'Valid until:'} {subscription?.current_period_end ? new Date(subscription.current_period_end).toLocaleDateString(lang === 'bm' ? 'ms-MY' : 'en-US') : (lang === 'bm' ? 'Aktif' : 'Active')}
                    </p>
                  </div>
                </div>
              ) : (
                <form onSubmit={handleSubscribeWithFreeSticker} className="liquid-glass-strong rounded-3xl p-6 border border-red-500/30 space-y-5 shadow-xl">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <div>
                      <span className="text-xs font-mono font-bold text-[#FF2A2A] uppercase tracking-widest">
                        {lang === 'bm' ? 'PILIH PELAN & PELEKAT PERCUMA' : 'CHOOSE PLAN & FREE STICKER'}
                      </span>
                      <h3 className="text-xl font-bold text-white mt-0.5">
                        {lang === 'bm' ? 'Aktifkan Perlindungan + 1 Pelekat Fizikal Percuma' : 'Activate Protection + 1 Free Physical Sticker'}
                      </h3>
                      <p className="text-xs text-white/60">
                        {lang === 'bm'
                          ? 'Pelekat percuma anda dipaut & diaktifkan terus ke akaun — terus tampal apabila sampai. Pelekat tambahan RM 5.00.'
                          : 'Your 1 free sticker is auto-activated to your account — just peel & stick on arrival. Extra stickers RM 5.00 each.'}
                      </p>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <button
                      type="button"
                      onClick={() => setSelectedB2CPlan('6_month')}
                      className={`text-left p-4 rounded-2xl border transition ${selectedB2CPlan === '6_month'
                        ? 'bg-amber-500/15 border-amber-400 text-white'
                        : 'bg-white/5 border-white/15 text-white/70 hover:bg-white/10'
                        }`}
                    >
                      <div className="text-[10px] font-mono uppercase text-amber-300 font-bold">
                        {lang === 'bm' ? 'Pelan 6 Bulan' : '6-Month Plan'}
                      </div>
                      <div className="text-2xl font-black text-white mt-0.5">RM 80</div>
                      <div className="text-xs text-white/60">
                        {lang === 'bm' ? 'RM 60 + RM 20 yuran daftar · 1 Pelekat Percuma' : 'RM 60 + RM 20 reg fee · 1 Free Sticker'}
                      </div>
                    </button>

                    <button
                      type="button"
                      onClick={() => setSelectedB2CPlan('1_year')}
                      className={`text-left p-4 rounded-2xl border transition relative ${selectedB2CPlan === '1_year'
                        ? 'bg-red-500/15 border-[#FF2A2A] text-white'
                        : 'bg-white/5 border-white/15 text-white/70 hover:bg-white/10'
                        }`}
                    >
                      <span className="absolute top-3 right-3 text-[10px] font-black uppercase bg-[#FF2A2A] text-white px-2.5 py-0.5 rounded-full">
                        {lang === 'bm' ? 'Jimat RM 20' : 'RM 20 Off'}
                      </span>
                      <div className="text-[10px] font-mono uppercase text-emerald-300 font-bold">
                        {lang === 'bm' ? 'Pelan 1 Tahun' : '1-Year Plan'}
                      </div>
                      <div className="text-2xl font-black text-white mt-0.5">
                        RM 100 <span className="text-xs font-normal text-white/50 line-through">RM 120</span>
                      </div>
                      <div className="text-xs text-white/60">
                        {lang === 'bm' ? 'Tiada yuran daftar · 1 Pelekat Percuma' : 'No reg fee · 1 Free Sticker included'}
                      </div>
                    </button>
                  </div>

                  <div className="space-y-1.5">
                    <label className="text-xs font-mono font-bold text-white/80 uppercase">
                      {lang === 'bm' ? 'Alamat Penghantaran untuk 1 Pelekat Percuma *' : 'Delivery Address for Your 1 Free Sticker *'}
                    </label>
                    <input
                      type="text"
                      value={planShippingAddress}
                      onChange={(e) => setPlanShippingAddress(e.target.value)}
                      placeholder={lang === 'bm' ? 'No. rumah, jalan, poskod, bandar, negeri' : 'House/unit no., street, postcode, city, state'}
                      className="w-full bg-black/40 border border-white/20 rounded-xl px-4 py-3 text-xs text-white focus:outline-none focus:border-emerald-400"
                      required
                    />
                  </div>

                  <button
                    type="submit"
                    disabled={isSubscribingPlan}
                    className="w-full sm:w-auto bg-[#FF2A2A] hover:bg-red-600 disabled:opacity-50 text-white font-black text-xs px-7 py-3.5 rounded-2xl shadow-lg neon-red-glow transition flex items-center justify-center gap-2"
                  >
                    <ShieldCheck size={16} />
                    <span>
                      {isSubscribingPlan
                        ? (lang === 'bm' ? 'Memproses...' : 'Processing...')
                        : selectedB2CPlan === '6_month'
                          ? (lang === 'bm' ? 'Bayar RM 80 & Tuntut Pelekat Percuma' : 'Pay RM 80 & Claim Free Sticker')
                          : (lang === 'bm' ? 'Bayar RM 100 & Tuntut Pelekat Percuma' : 'Pay RM 100 & Claim Free Sticker')}
                    </span>
                  </button>
                </form>
              )}

              {/* Live Order & Free-Sticker Delivery Tracker */}
              {myOrders.length > 0 && (
                <div className="liquid-glass rounded-3xl p-6 border border-white/15 space-y-4 shadow-xl">
                  <div className="flex items-center justify-between">
                    <div>
                      <span className="text-[10px] font-mono uppercase tracking-widest text-amber-400 font-bold">
                        {lang === 'bm' ? 'PENGHANTARAN PELEKAT' : 'STICKER DELIVERY TRACKER'}
                      </span>
                      <h3 className="text-base font-bold text-white mt-0.5">
                        {lang === 'bm' ? 'Status Pesanan & Pelekat Fizikal Anda' : 'Your Sticker Orders & Print Status'}
                      </h3>
                    </div>
                    <PackageCheck size={20} className="text-amber-400" />
                  </div>

                  <div className="space-y-3">
                    {myOrders.slice(0, 3).map(ord => {
                      const linkedStickers = Array.isArray(ord.stickers) ? ord.stickers : [];
                      const isPrinted = linkedStickers.some((s: any) => s.print_status === 'printed');
                      const stepIdx = ord.status === 'delivered' ? 4 : ord.status === 'shipped' ? 3 : isPrinted ? 2 : ord.status === 'paid' ? 1 : 0;
                      const steps = [
                        lang === 'bm' ? 'Dibayar' : 'Confirmed',
                        lang === 'bm' ? 'Dicetak' : 'Printed',
                        lang === 'bm' ? 'Dihantar' : 'Shipped',
                        lang === 'bm' ? 'Diterima' : 'Delivered'
                      ];
                      return (
                        <div key={ord.id} className="rounded-2xl bg-white/5 border border-white/10 p-4 space-y-3">
                          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                            <div className="flex items-center gap-2">
                              <span className="font-mono font-bold text-white">#{String(ord.id).slice(0, 8)}</span>
                              <span className="text-white/60">· {ord.quantity} {lang === 'bm' ? 'keping' : 'pcs'}</span>
                              <span className="font-mono font-bold text-amber-300">
                                {Number(ord.total_price) === 0 ? (lang === 'bm' ? 'PERCUMA (Pelan)' : 'FREE (Plan)') : `RM ${Number(ord.total_price).toFixed(2)}`}
                              </span>
                            </div>
                            <span className="text-[11px] font-mono text-white/50">
                              {new Date(ord.created_at).toLocaleDateString(lang === 'bm' ? 'ms-MY' : 'en-US')}
                            </span>
                          </div>

                          <div className="grid grid-cols-4 gap-2">
                            {steps.map((label, idx) => {
                              const done = stepIdx >= idx + 1;
                              return (
                                <div key={label} className="space-y-1">
                                  <div className={`h-1.5 rounded-full ${done ? 'bg-emerald-400' : 'bg-white/10'}`} />
                                  <div className={`text-[10px] font-semibold ${done ? 'text-emerald-300' : 'text-white/40'}`}>{label}</div>
                                </div>
                              );
                            })}
                          </div>

                          <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-white/60">
                            <span className="truncate max-w-md">{ord.shipping_address}</span>
                            {linkedStickers.length > 0 && (
                              <span className="font-mono text-emerald-300">
                                PIN: {linkedStickers.map((s: any) => s.pin).join(', ')}
                              </span>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Main Dashboard Cards Split */}
              <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">

                {/* QR Code Card */}
                <BorderGlow glowColor="rgba(255, 42, 42, 0.5)" borderRadius="1.5rem" className="h-full">
                  <div className="h-full liquid-glass rounded-3xl p-8 space-y-6 text-center border border-white/10 flex flex-col items-center justify-between">
                    <div className="space-y-2 w-full">
                      <span className="text-xs font-mono font-bold text-[#FF2A2A] uppercase tracking-widest block">
                        {t.myQrCode}
                      </span>

                      {/* Active / Deactivated / Incomplete Badge */}
                      <div className="flex items-center justify-center pt-1">
                        {(!activeStickers || activeStickers.length === 0) ? (
                          <span className="inline-flex items-center gap-1.5 px-3.5 py-1 rounded-full text-[11px] font-extrabold bg-amber-500/15 border border-amber-500/40 text-amber-400">
                            <AlertTriangle size={13} />
                            <span>{lang === 'bm' ? 'STATUS: BELUM DIAKTIFKAN' : 'STATUS: NOT ACTIVATED'}</span>
                          </span>
                        ) : profile.is_active !== false ? (
                          <span className="inline-flex items-center gap-1.5 px-3.5 py-1 rounded-full text-[11px] font-extrabold bg-emerald-500/15 border border-emerald-500/40 text-emerald-400">
                            <CheckCircle2 size={13} />
                            <span>{t.qrStatusActive}</span>
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1.5 px-3.5 py-1 rounded-full text-[11px] font-extrabold bg-red-500/15 border border-red-500/40 text-red-400 animate-pulse">
                            <ShieldAlert size={13} />
                            <span>{t.qrStatusDeactivated}</span>
                          </span>
                        )}
                      </div>

                      <p className="text-xs text-white/60 pt-1 leading-relaxed">
                        {(!activeStickers || activeStickers.length === 0)
                          ? (lang === 'bm' ? 'Pelekat fizikal belum diaktifkan. Lengkapkan pembayaran perlindungan untuk menyiarkan kod QR anda.' : 'Physical sticker is not activated. Complete protection payment to activate your QR code.')
                          : t.qrInstructions}
                      </p>
                    </div>

                    {/* Warning banner when deactivated */}
                    {profile.is_active === false && activeStickers && activeStickers.length > 0 && (
                      <div className="w-full bg-red-500/10 border border-red-500/30 rounded-2xl p-3 text-[11px] text-red-200 text-left leading-relaxed">
                        {t.qrDeactivatedWarning}
                      </div>
                    )}

                    {(!activeStickers || activeStickers.length === 0) ? (
                      <div className="w-full bg-white/5 border border-white/10 p-6 rounded-3xl text-center space-y-3">
                        <div className="w-12 h-12 rounded-2xl bg-amber-500/20 text-amber-400 flex items-center justify-center mx-auto border border-amber-500/30">
                          <Lock size={22} />
                        </div>
                        <p className="text-xs text-white/80 max-w-xs mx-auto leading-relaxed">
                          {lang === 'bm'
                            ? 'Halaman kecemasan awam tidak akan disiarkan sehingga perlindungan diaktifkan.'
                            : 'Public emergency page will not go live until protection is activated.'}
                        </p>
                        <button
                          onClick={() => {
                            setPage('activate');
                            const pendingPin = localStorage.getItem('pending_activation_pin');
                            if (pendingPin) setPinInput(pendingPin);
                            setActivationStep('payment');
                          }}
                          className="bg-amber-500 hover:bg-amber-400 text-slate-950 font-black text-xs px-5 py-2.5 rounded-full shadow-lg transition hover:scale-105"
                        >
                          {t.completeActivationBtn}
                        </button>
                      </div>
                    ) : qrCodeDataUrl && (
                      <div className="space-y-3 w-full">
                        <div className={`transition-all duration-300 ${profile.is_active === false ? 'opacity-40 grayscale blur-[1px]' : ''}`}>
                          {profile.is_active !== false ? (
                            <TiltedCard maxTilt={10} scaleOnHover={1.03}>
                              <B2CStickerCard
                                pin={activeStickers[0]?.pin || 'JGA-QR'}
                                qrDataUrl={qrCodeDataUrl}
                              />
                            </TiltedCard>
                          ) : (
                            <B2CStickerCard
                              pin={activeStickers[0]?.pin || 'JGA-QR'}
                              qrDataUrl={qrCodeDataUrl}
                            />
                          )}
                        </div>
                        <button
                          type="button"
                          onClick={handleDownloadLockscreenCard}
                          className="w-full liquid-glass hover:bg-white/10 text-white font-bold text-xs py-2.5 px-4 rounded-2xl border border-white/15 transition flex items-center justify-center gap-2"
                        >
                          <Download size={14} className="text-amber-400" />
                          <span>{lang === 'bm' ? 'Simpan Kad Skrin Kunci (PNG)' : 'Save Lockscreen Card (PNG)'}</span>
                        </button>
                      </div>
                    )}

                    {/* QR Deactivation / Reactivation / Activation Action Button */}
                    <div className="w-full">
                      {(!activeStickers || activeStickers.length === 0) ? (
                        <button
                          onClick={() => {
                            setActivationTargetProfileId(profile?.id || selectedProfileId || '');
                            setPage('activate');
                            setActivationStep('pin');
                          }}
                          className="w-full bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-black text-xs py-3 rounded-2xl transition flex items-center justify-center gap-2 cursor-pointer"
                        >
                          <Tag size={14} />
                          <span>{t.activateBtn}</span>
                        </button>
                      ) : profile.is_active !== false ? (
                        <button
                          onClick={() => setShowDeactivateModal(true)}
                          className="w-full bg-red-500/10 hover:bg-red-500/20 text-red-400 border border-red-500/30 font-bold text-xs py-3 rounded-2xl transition flex items-center justify-center gap-2"
                        >
                          <Power size={14} />
                          <span>{t.deactivateQrBtn}</span>
                        </button>
                      ) : (
                        <button
                          onClick={handleToggleProfileStatus}
                          disabled={isTogglingProfileStatus}
                          className="w-full bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-black text-xs py-3 rounded-2xl transition shadow-lg flex items-center justify-center gap-2 disabled:opacity-50"
                        >
                          <ShieldCheck size={16} />
                          <span>{isTogglingProfileStatus ? t.submitting : t.reactivateQrBtn}</span>
                        </button>
                      )}
                    </div>

                    {/* Physical Stickers Section */}
                    {activeStickers.length > 0 ? (
                      <div className="w-full liquid-glass border border-emerald-500/35 rounded-2xl p-4 space-y-3 text-center shadow-lg">
                        <div className="flex items-center justify-center gap-1.5 text-emerald-400 text-xs font-bold font-mono uppercase tracking-wider">
                          <CheckCircle2 size={15} />
                          <span>{t.registeredStickersTitle}</span>
                        </div>
                        <div className="space-y-2 pt-1">
                          {activeStickers.map(st => {
                            const isStickerDisabled = st.status === 'disabled';
                            return (
                              <div
                                key={st.id}
                                className={`flex items-center justify-between p-2.5 rounded-xl border transition ${isStickerDisabled
                                  ? 'bg-red-500/5 border-red-500/20 text-white/50'
                                  : 'bg-emerald-500/10 border-emerald-500/30 text-white'
                                  }`}
                              >
                                <div className="text-left">
                                  <span className={`font-mono text-xs font-extrabold tracking-wider block ${isStickerDisabled ? 'text-white/50 line-through' : 'text-emerald-300'}`}>
                                    {st.pin}
                                  </span>
                                  <span className="text-[10px] text-white/40">
                                    {isStickerDisabled ? t.stickerStatusDisabled : t.stickerStatusActive}
                                  </span>
                                </div>
                                <div className="flex items-center gap-1.5">
                                  <button
                                    onClick={() => handlePrintB2CSticker(st.pin)}
                                    className="text-white/60 hover:text-white p-1.5 rounded-lg border border-white/10 hover:border-white/30 transition"
                                    title={lang === 'bm' ? 'Cetak Pelekat' : 'Print Sticker'}
                                  >
                                    <Printer size={13} />
                                  </button>
                                  {isStickerDisabled ? (
                                    <button
                                      onClick={() => handleReactivateSticker(st.pin)}
                                      className="text-[10px] bg-emerald-500/20 hover:bg-emerald-500/30 text-emerald-300 border border-emerald-500/40 px-2.5 py-1 rounded-lg font-bold transition"
                                    >
                                      {t.reactivateStickerBtn}
                                    </button>
                                  ) : (
                                    <button
                                      onClick={() => setDeactivatingStickerId(st.id)}
                                      className="text-[10px] bg-red-500/10 hover:bg-red-500/20 text-red-400 border border-red-500/30 px-2.5 py-1 rounded-lg font-bold transition"
                                    >
                                      {t.deactivateThisStickerBtn}
                                    </button>
                                  )}
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    ) : (
                      <div className="w-full bg-white/5 border border-white/10 rounded-2xl p-3.5 text-center space-y-2">
                        <div className="text-white/60 text-xs">
                          {t.noStickersNotice}
                        </div>
                        <button
                          onClick={() => {
                            setActivationTargetProfileId(profile?.id || selectedProfileId || '');
                            setPage('activate');
                            setActivationStep('pin');
                          }}
                          className="w-full bg-[#FF2A2A]/10 hover:bg-[#FF2A2A]/20 text-[#FF2A2A] border border-[#FF2A2A]/30 text-xs font-bold py-2 rounded-xl transition flex items-center justify-center gap-1.5 cursor-pointer"
                        >
                          <QrCode size={14} />
                          <span>{t.activate}</span>
                        </button>
                      </div>
                    )}

                    <div className="w-full space-y-2.5">
                      {activeStickers.length > 0 && qrCodeDataUrl && (
                        <button
                          onClick={() => handlePrintB2CSticker(activeStickers[0]?.pin)}
                          className="w-full bg-white hover:bg-slate-100 text-slate-950 font-black text-xs py-3 rounded-2xl transition flex items-center justify-center gap-2 shadow-lg hover:scale-[1.01] cursor-pointer"
                        >
                          <Printer size={15} />
                          <span>{lang === 'bm' ? 'Cetak Pelekat Kecemasan' : 'Print Emergency Sticker'}</span>
                        </button>
                      )}
                      <button
                        onClick={handleCopyLink}
                        className="w-full liquid-glass hover:bg-white/10 text-white font-bold text-xs py-3 rounded-2xl transition flex items-center justify-center gap-2 border border-white/10"
                      >
                        <Copy size={14} />
                        <span>{t.copyEmergencyLink}</span>
                      </button>
                    </div>
                  </div>
                </BorderGlow>

                {/* Profile Details & Scan Log */}
                <div className="lg:col-span-2 space-y-6">

                  {/* Medical Info Summary */}
                  <div className="liquid-glass rounded-3xl p-6 space-y-4 border border-white/10">
                    <h3 className="text-sm font-mono font-bold text-white uppercase tracking-wider flex items-center gap-2">
                      <Activity size={16} className="text-[#FF2A2A]" />
                      <span>{t.medicalDetails}</span>
                    </h3>

                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-4 text-xs">
                      <div className="bg-white/5 p-3 rounded-2xl">
                        <span className="text-white/50 text-[10px] block">{t.bloodTypeHeader}</span>
                        <span className="font-bold text-lg text-[#FF2A2A]">{profile.blood_type}</span>
                      </div>
                      <div className="bg-white/5 p-3 rounded-2xl">
                        <span className="text-white/50 text-[10px] block">{t.allergiesHeader}</span>
                        <span className="font-semibold text-white truncate block">{profile.allergies || (lang === 'bm' ? 'Tiada' : 'None')}</span>
                      </div>
                      <div className="bg-white/5 p-3 rounded-2xl">
                        <span className="text-[#FF2A2A] text-[10px] block">{t.organDonorLabel}</span>
                        <span className="font-semibold text-white">{profile.organ_donor ? (lang === 'bm' ? 'YA' : 'YES') : (lang === 'bm' ? 'TIDAK' : 'NO')}</span>
                      </div>
                    </div>
                  </div>

                  {/* Scans Log Table (Gate 4: Blurred & Prompted if Cancelled) */}
                  <div className="liquid-glass rounded-3xl p-6 space-y-4 border border-white/10 relative overflow-hidden">
                    <div className="flex items-center justify-between">
                      <h3 className="text-sm font-mono font-bold text-white uppercase tracking-wider flex items-center gap-2">
                        <Clock size={16} className="text-emerald-400" />
                        <span>{t.scanHistoryTitle}</span>
                      </h3>
                      {subscription?.status === 'cancelled' && (
                        <span className="text-[10px] uppercase font-bold text-red-400 bg-red-500/20 px-2.5 py-0.5 rounded-full border border-red-500/30">
                          {lang === 'bm' ? 'Terkunci' : 'Locked'}
                        </span>
                      )}
                    </div>

                    <div className={subscription?.status === 'cancelled' ? 'filter blur-sm select-none pointer-events-none opacity-30' : ''}>
                      {scans.length === 0 ? (
                        <p className="text-xs text-white/50 text-center py-4">{t.noScansNotice}</p>
                      ) : (
                        <div className="space-y-2 max-h-48 overflow-y-auto pr-1">
                          {scans.map((s, idx) => (
                            <div key={idx} className="bg-white/5 p-3 rounded-2xl text-xs flex items-center justify-between">
                              <div>
                                <span className="font-semibold text-white block">{new Date(s.scanned_at).toLocaleString(lang === 'bm' ? 'ms-MY' : 'en-US')}</span>
                                <span className="text-[10px] text-white/50 font-mono">{s.ip_address}</span>
                              </div>
                              <span className="text-[10px] px-2.5 py-1 rounded-full bg-emerald-500/20 text-emerald-400 border border-emerald-500/30">
                                {t.alertSent}
                              </span>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>

                    {/* Upgrade Prompt Overlay when Cancelled */}
                    {subscription?.status === 'cancelled' && (
                      <div className="absolute inset-0 z-10 flex flex-col items-center justify-center p-6 text-center bg-black/60 backdrop-blur-[2px] rounded-3xl space-y-3">
                        <div className="w-10 h-10 rounded-2xl bg-amber-500/20 text-amber-400 flex items-center justify-center border border-amber-500/30">
                          <Lock size={18} />
                        </div>
                        <p className="text-xs text-white font-medium max-w-xs leading-relaxed">
                          {lang === 'bm'
                            ? 'Analitik sejarah imbasan kecemasan terperinci dikunci untuk akaun tanpa langganan aktif.'
                            : 'Detailed emergency scan analytics are locked for accounts without an active subscription.'}
                        </p>
                        <button
                          onClick={handleReactivateSubscription}
                          disabled={isReactivatingSub}
                          className="bg-emerald-500 hover:bg-emerald-600 text-white font-bold text-xs px-4 py-2 rounded-full transition shadow-lg hover:scale-105 disabled:opacity-50"
                        >
                          {lang === 'bm' ? 'Langgan Semula' : 'Resubscribe'}
                        </button>
                      </div>
                    )}
                  </div>

                </div>

              </div>

              {/* QR Deactivate Confirmation Modal */}
              <AnimatePresence>
                {showDeactivateModal && (
                  <motion.div
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    exit={{ opacity: 0 }}
                    className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-md"
                  >
                    <motion.div
                      initial={{ scale: 0.95, opacity: 0 }}
                      animate={{ scale: 1, opacity: 1 }}
                      exit={{ scale: 0.95, opacity: 0 }}
                      className="liquid-glass-strong max-w-md w-full rounded-3xl p-6 sm:p-8 space-y-6 border border-red-500/30 text-center shadow-2xl"
                    >
                      <div className="w-14 h-14 rounded-2xl bg-red-500/20 text-[#FF2A2A] flex items-center justify-center mx-auto border border-red-500/30">
                        <AlertTriangle size={28} />
                      </div>

                      <div className="space-y-2">
                        <h3 className="text-xl font-black text-white">
                          {t.deactivateConfirmTitle}
                        </h3>
                        <p className="text-xs text-white/70 leading-relaxed">
                          {t.deactivateConfirmDesc}
                        </p>
                      </div>

                      <div className="grid grid-cols-2 gap-3 pt-2">
                        <button
                          onClick={() => setShowDeactivateModal(false)}
                          className="w-full liquid-glass hover:bg-white/10 text-white font-bold text-xs py-3 rounded-2xl transition border border-white/10"
                        >
                          {t.cancel}
                        </button>
                        <button
                          onClick={handleToggleProfileStatus}
                          disabled={isTogglingProfileStatus}
                          className="w-full bg-[#FF2A2A] hover:bg-red-600 text-white font-black text-xs py-3 rounded-2xl transition shadow-lg neon-red-glow disabled:opacity-50"
                        >
                          {isTogglingProfileStatus ? t.submitting : t.confirmDeactivate}
                        </button>
                      </div>
                    </motion.div>
                  </motion.div>
                )}
              </AnimatePresence>

              {/* Account Lifecycle / Danger Zone (Feature 3) */}
              <div className="pt-8 border-t border-white/10 flex items-center justify-between">
                <span className="text-xs text-white/40">{t.footerCopyright}</span>
                <button
                  onClick={() => {
                    setShowDeleteAccountModal(true);
                    setDeleteConfirmInput('');
                  }}
                  className="text-white/40 hover:text-red-400 text-xs flex items-center gap-1.5 transition py-1 px-2 rounded-lg hover:bg-red-500/10"
                >
                  <Trash2 size={13} />
                  <span>{t.deleteAccountBtn}</span>
                </button>
              </div>

              {/* STICKER DEACTIVATION CONFIRMATION MODAL (Feature 1) */}
              {profile && (
                <button onClick={handleWithdrawProfile} disabled={isTogglingProfileStatus || profile.is_hidden}
                  className="w-full rounded-2xl border border-amber-500/40 p-4 text-sm text-amber-200 disabled:opacity-50">
                  {profile.is_hidden
                    ? (lang === 'bm' ? 'Maklumat kecemasan dirahsiakan' : 'Emergency information is private')
                    : (lang === 'bm' ? 'Rahsiakan maklumat kecemasan' : 'Hide emergency information')}
                </button>
              )}
              <AnimatePresence>
                {deactivatingStickerId && (
                  <motion.div
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    exit={{ opacity: 0 }}
                    className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-md"
                  >
                    <motion.div
                      initial={{ scale: 0.95, opacity: 0 }}
                      animate={{ scale: 1, opacity: 1 }}
                      exit={{ scale: 0.95, opacity: 0 }}
                      className="liquid-glass-strong max-w-md w-full rounded-3xl p-6 sm:p-8 space-y-6 border border-red-500/30 text-center shadow-2xl"
                    >
                      <div className="w-14 h-14 rounded-2xl bg-red-500/20 text-[#FF2A2A] flex items-center justify-center mx-auto border border-red-500/30">
                        <ShieldOff size={28} />
                      </div>

                      <div className="space-y-2">
                        <h3 className="text-xl font-black text-white">
                          {t.deactivateStickerConfirmTitle}
                        </h3>
                        <p className="text-xs text-white/70 leading-relaxed">
                          {t.deactivateStickerConfirmDesc}
                        </p>
                      </div>

                      <div className="grid grid-cols-2 gap-3 pt-2">
                        <button
                          onClick={() => setDeactivatingStickerId(null)}
                          className="w-full liquid-glass hover:bg-white/10 text-white font-bold text-xs py-3 rounded-2xl transition border border-white/10"
                        >
                          {t.cancel}
                        </button>
                        <button
                          onClick={handleConfirmDeactivateSticker}
                          disabled={isDeactivatingSticker}
                          className="w-full bg-[#FF2A2A] hover:bg-red-600 text-white font-black text-xs py-3 rounded-2xl transition shadow-lg neon-red-glow disabled:opacity-50"
                        >
                          {isDeactivatingSticker ? t.submitting : t.deactivateStickerConfirmBtn}
                        </button>
                      </div>
                    </motion.div>
                  </motion.div>
                )}
              </AnimatePresence>

              {/* DELETE PROFILE MODAL (Feature 3) */}
              <AnimatePresence>
                {deletingProfileId && (
                  <motion.div
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    exit={{ opacity: 0 }}
                    className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-md"
                  >
                    <motion.div
                      initial={{ scale: 0.95, opacity: 0 }}
                      animate={{ scale: 1, opacity: 1 }}
                      exit={{ scale: 0.95, opacity: 0 }}
                      className="liquid-glass-strong max-w-md w-full rounded-3xl p-6 sm:p-8 space-y-5 border border-red-500/40 text-center shadow-2xl"
                    >
                      <div className="w-14 h-14 rounded-2xl bg-red-500/20 text-[#FF2A2A] flex items-center justify-center mx-auto border border-red-500/30">
                        <Trash2 size={26} />
                      </div>

                      <div className="space-y-2">
                        <h3 className="text-xl font-black text-white">{t.deleteProfileBtn}</h3>
                        <p className="text-xs text-red-300 leading-relaxed">
                          {t.deleteProfileWarning}
                        </p>
                        <p className="text-xs text-white/60">
                          {t.deleteConfirmPrompt}
                        </p>
                      </div>

                      <input
                        type="text"
                        value={deleteConfirmInput}
                        onChange={(e) => setDeleteConfirmInput(e.target.value)}
                        placeholder="DELETE"
                        className="w-full bg-black/40 border border-red-500/40 rounded-xl p-3 text-center text-sm font-mono font-bold text-white uppercase focus:outline-none focus:border-red-400 tracking-widest"
                      />

                      <div className="grid grid-cols-2 gap-3 pt-2">
                        <button
                          onClick={() => {
                            setDeletingProfileId(null);
                            setDeleteConfirmInput('');
                          }}
                          className="w-full liquid-glass hover:bg-white/10 text-white font-bold text-xs py-3 rounded-2xl transition border border-white/10"
                        >
                          {t.cancel}
                        </button>
                        <button
                          onClick={handleConfirmDeleteProfile}
                          disabled={isDeletingLifecycle || deleteConfirmInput.trim().toUpperCase() !== 'DELETE'}
                          className="w-full bg-[#FF2A2A] hover:bg-red-600 disabled:opacity-40 disabled:cursor-not-allowed text-white font-black text-xs py-3 rounded-2xl transition shadow-lg"
                        >
                          {isDeletingLifecycle ? t.submitting : t.deleteProfileBtn}
                        </button>
                      </div>
                    </motion.div>
                  </motion.div>
                )}
              </AnimatePresence>

              {/* DELETE ACCOUNT MODAL (Feature 3) */}
              <AnimatePresence>
                {showDeleteAccountModal && (
                  <motion.div
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    exit={{ opacity: 0 }}
                    className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-md"
                  >
                    <motion.div
                      initial={{ scale: 0.95, opacity: 0 }}
                      animate={{ scale: 1, opacity: 1 }}
                      exit={{ scale: 0.95, opacity: 0 }}
                      className="liquid-glass-strong max-w-md w-full rounded-3xl p-6 sm:p-8 space-y-5 border border-red-500/50 text-center shadow-2xl"
                    >
                      <div className="w-14 h-14 rounded-2xl bg-red-500/20 text-[#FF2A2A] flex items-center justify-center mx-auto border border-red-500/30">
                        <ShieldAlert size={28} />
                      </div>

                      <div className="space-y-2">
                        <h3 className="text-xl font-black text-white">{t.deleteAccountBtn}</h3>
                        <p className="text-xs text-red-300 leading-relaxed">
                          {t.deleteAccountWarning}
                        </p>
                        <p className="text-xs text-white/60">
                          {t.deleteConfirmPrompt}
                        </p>
                      </div>

                      <input
                        type="text"
                        value={deleteConfirmInput}
                        onChange={(e) => setDeleteConfirmInput(e.target.value)}
                        placeholder="DELETE"
                        className="w-full bg-black/40 border border-red-500/40 rounded-xl p-3 text-center text-sm font-mono font-bold text-white uppercase focus:outline-none focus:border-red-400 tracking-widest"
                      />

                      <div className="grid grid-cols-2 gap-3 pt-2">
                        <button
                          onClick={() => {
                            setShowDeleteAccountModal(false);
                            setDeleteConfirmInput('');
                          }}
                          className="w-full liquid-glass hover:bg-white/10 text-white font-bold text-xs py-3 rounded-2xl transition border border-white/10"
                        >
                          {t.cancel}
                        </button>
                        <button
                          onClick={handleConfirmDeleteAccount}
                          disabled={isDeletingLifecycle || deleteConfirmInput.trim().toUpperCase() !== 'DELETE'}
                          className="w-full bg-[#FF2A2A] hover:bg-red-600 disabled:opacity-40 disabled:cursor-not-allowed text-white font-black text-xs py-3 rounded-2xl transition shadow-lg"
                        >
                          {isDeletingLifecycle ? t.submitting : (lang === 'bm' ? 'Padam Akaun' : 'Delete Account')}
                        </button>
                      </div>
                    </motion.div>
                  </motion.div>
                )}
              </AnimatePresence>

            </div>
          )}

          {/* EDIT PROFILE PAGE */}
          {page === 'edit' && profile && (
            <div className="max-w-3xl mx-auto py-8">
              <div className="liquid-glass-strong rounded-[2.5rem] p-8 sm:p-10 space-y-8 border border-white/20 shadow-2xl">
                <div className="flex items-center justify-between border-b border-white/10 pb-4">
                  <h2 className="text-2xl font-black text-white tracking-tight">{t.editProfileBtn}</h2>
                  <button
                    onClick={() => setPage('dashboard')}
                    className="text-xs text-white/70 hover:text-white"
                  >
                    {t.cancelBtn}
                  </button>
                </div>

                {/* Subscription Lapsed Alert Banner for Profile Editing (Gate 2) */}
                {subscription?.status === 'cancelled' && (
                  <div className="bg-amber-500/10 border border-amber-500/30 rounded-3xl p-5 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 shadow-lg">
                    <div className="flex items-start gap-3.5">
                      <div className="w-10 h-10 rounded-2xl bg-amber-500/20 text-amber-400 flex items-center justify-center shrink-0 border border-amber-500/30">
                        <AlertTriangle size={20} />
                      </div>
                      <div className="space-y-1">
                        <h4 className="text-xs font-bold text-white uppercase tracking-wider">
                          {lang === 'bm' ? 'Penyuntingan Profil Disekat' : 'Profile Editing Blocked'}
                        </h4>
                        <p className="text-xs text-amber-200 leading-relaxed">
                          {lang === 'bm'
                            ? 'Langganan anda telah tamat. Kemas kini pembayaran anda untuk menyunting profil anda - halaman kecemasan anda akan terus berfungsi dengan maklumat terakhir yang disimpan dalam masa ini.'
                            : 'Your subscription has lapsed. Update your payment to edit your profile - your emergency page will keep working with your last saved information in the meantime.'}
                        </p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={handleReactivateSubscription}
                      disabled={isReactivatingSub}
                      className="bg-amber-500 hover:bg-amber-400 text-slate-950 font-black text-xs px-5 py-2.5 rounded-full shrink-0 shadow-lg transition hover:scale-105 disabled:opacity-50"
                    >
                      {lang === 'bm' ? 'Kemas Kini Pembayaran' : 'Update Payment'}
                    </button>
                  </div>
                )}

                <form onSubmit={handleSaveProfile} className="space-y-6">
                  {/* Master Privacy Toggle (Feature 2) */}
                  <div className="liquid-glass rounded-3xl p-5 sm:p-6 space-y-3 border border-white/10">
                    <div className="flex items-center justify-between gap-4">
                      <div className="space-y-1">
                        <div className="flex items-center gap-2">
                          <Lock size={16} className={editIsHidden ? "text-amber-400" : "text-white/60"} />
                          <h4 className="text-sm font-bold text-white">{t.hideProfileTitle}</h4>
                        </div>
                        <p className="text-xs text-white/60 leading-relaxed">
                          {t.hideProfileDesc}
                        </p>
                      </div>
                      <label className="relative inline-flex items-center cursor-pointer shrink-0">
                        <input
                          type="checkbox"
                          checked={editIsHidden}
                          onChange={(e) => setEditIsHidden(e.target.checked)}
                          className="sr-only peer"
                        />
                        <div className="w-11 h-6 bg-white/20 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-[#FF2A2A]"></div>
                      </label>
                    </div>
                  </div>

                  {/* Profile Label (Feature 4) */}
                  <div className="space-y-1.5">
                    <label className="text-xs font-mono text-white/80 font-bold uppercase tracking-wider">{t.profileLabelInput}</label>
                    <input
                      type="text"
                      value={editProfileLabel}
                      onChange={(e) => setEditProfileLabel(e.target.value)}
                      placeholder={t.profileLabelPlaceholder}
                      className="w-full bg-white/10 border border-white/20 rounded-2xl p-4 text-sm text-white focus:outline-none focus:border-[#FF2A2A]"
                    />
                  </div>

                  {/* Granular Field Visibility (Feature 2) */}
                  <div className="liquid-glass rounded-3xl p-5 sm:p-6 space-y-4 border border-white/10">
                    <div className="space-y-1">
                      <h4 className="text-sm font-bold text-white flex items-center gap-2">
                        <Eye size={16} className="text-[#FF2A2A]" />
                        <span>{t.visibleFieldsTitle}</span>
                      </h4>
                      <p className="text-xs text-white/60">{t.visibleFieldsDesc}</p>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                      {[
                        { key: 'blood_type' as const, label: t.showBloodType },
                        { key: 'allergies' as const, label: t.showAllergies },
                        { key: 'conditions' as const, label: t.showConditions },
                        { key: 'medications' as const, label: t.showMedications },
                        { key: 'organ_donor' as const, label: t.showOrganDonor },
                        { key: 'contacts' as const, label: t.showEmergencyContacts }
                      ].map(field => (
                        <label key={field.key} className="flex items-center gap-3 p-3 rounded-xl bg-white/5 border border-white/10 cursor-pointer hover:bg-white/10 transition">
                          <input
                            type="checkbox"
                            checked={editVisibleFields[field.key] !== false}
                            onChange={(e) => setEditVisibleFields(prev => ({ ...prev, [field.key]: e.target.checked }))}
                            className="w-4 h-4 accent-[#FF2A2A] rounded cursor-pointer"
                          />
                          <span className="text-xs font-medium text-white">{field.label}</span>
                        </label>
                      ))}
                    </div>

                    {/* Inline Warning on unchecking blood type or allergies */}
                    {(!editVisibleFields.blood_type || !editVisibleFields.allergies) && (
                      <div className="bg-amber-500/10 border border-amber-500/30 rounded-2xl p-3.5 flex items-start gap-2.5 text-xs text-amber-300">
                        <AlertTriangle size={16} className="shrink-0 text-amber-400 mt-0.5" />
                        <span>{t.hideWarningBloodOrAllergies}</span>
                      </div>
                    )}
                  </div>

                  {/* Blood Type */}
                  <div className="space-y-1.5">
                    <label className="text-xs font-mono text-white/80 font-bold uppercase tracking-wider">{t.bloodTypeHeader}</label>
                    <select
                      value={editBloodType}
                      onChange={(e) => setEditBloodType(e.target.value as any)}
                      className="w-full bg-white/10 border border-white/20 rounded-2xl p-4 text-sm text-white focus:outline-none focus:border-[#FF2A2A]"
                    >
                      {['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-', 'Unknown'].map(bt => (
                        <option key={bt} value={bt} className="bg-slate-900 text-white">{bt}</option>
                      ))}
                    </select>
                  </div>

                  {/* Allergies */}
                  <div className="space-y-1.5">
                    <label className="text-xs font-mono text-white/80 font-bold uppercase tracking-wider">{t.allergiesHeader}</label>
                    <input
                      type="text"
                      value={editAllergies}
                      onChange={(e) => setEditAllergies(e.target.value)}
                      placeholder={t.allergiesPlaceholder}
                      className="w-full bg-white/10 border border-white/20 rounded-2xl p-4 text-sm text-white focus:outline-none focus:border-[#FF2A2A]"
                    />
                  </div>

                  {/* Conditions */}
                  <div className="space-y-1.5">
                    <label className="text-xs font-mono text-white/80 font-bold uppercase tracking-wider">{t.conditionsHeader}</label>
                    <input
                      type="text"
                      value={editConditions}
                      onChange={(e) => setEditConditions(e.target.value)}
                      placeholder={t.conditionsPlaceholder}
                      className="w-full bg-white/10 border border-white/20 rounded-2xl p-4 text-sm text-white focus:outline-none focus:border-[#FF2A2A]"
                    />
                  </div>

                  {/* Medications */}
                  <div className="space-y-1.5">
                    <label className="text-xs font-mono text-white/80 font-bold uppercase tracking-wider">{t.medicationsHeader}</label>
                    <input
                      type="text"
                      value={editMedications}
                      onChange={(e) => setEditMedications(e.target.value)}
                      placeholder={t.medicationsPlaceholder}
                      className="w-full bg-white/10 border border-white/20 rounded-2xl p-4 text-sm text-white focus:outline-none focus:border-[#FF2A2A]"
                    />
                  </div>

                  {/* Organ Donor Toggle */}
                  <div className="flex items-center gap-3 liquid-glass p-4 rounded-2xl">
                    <input
                      type="checkbox"
                      id="organ_donor"
                      checked={editOrganDonor}
                      onChange={(e) => setEditOrganDonor(e.target.checked)}
                      className="w-5 h-5 accent-[#FF2A2A]"
                    />
                    <label htmlFor="organ_donor" className="text-sm font-bold text-white cursor-pointer">
                      {t.organDonorYesOption}
                    </label>
                  </div>

                  {/* Doctor Contact */}
                  <div className="space-y-1.5">
                    <label className="text-xs font-mono text-white/80 font-bold uppercase tracking-wider">{t.doctorContactHeader}</label>
                    <input
                      type="text"
                      value={editDoctorContact}
                      onChange={(e) => setEditDoctorContact(e.target.value)}
                      placeholder={t.doctorContactPlaceholder}
                      className="w-full bg-white/10 border border-white/20 rounded-2xl p-4 text-sm text-white focus:outline-none focus:border-[#FF2A2A]"
                    />
                  </div>

                  {/* Emergency Contacts Form */}
                  <div className="space-y-4 pt-4 border-t border-white/10">
                    <label className="text-xs font-mono text-white/80 font-bold uppercase tracking-wider block">{t.emergencyContactsHeader}</label>
                    {editContacts.map((c, index) => (
                      <div key={index} className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                        <input
                          type="text"
                          value={c.name}
                          onChange={(e) => {
                            const updated = [...editContacts];
                            updated[index].name = e.target.value;
                            setEditContacts(updated);
                          }}
                          placeholder={`${t.contactNameLabel} ${index + 1}`}
                          className="bg-white/10 border border-white/20 rounded-xl p-3 text-xs text-white"
                        />
                        <input
                          type="tel"
                          value={c.phone}
                          onChange={(e) => {
                            const updated = [...editContacts];
                            updated[index].phone = e.target.value;
                            setEditContacts(updated);
                          }}
                          placeholder={t.contactPhonePlaceholder}
                          className="bg-white/10 border border-white/20 rounded-xl p-3 text-xs text-white"
                        />
                        <input
                          type="text"
                          value={c.relationship}
                          onChange={(e) => {
                            const updated = [...editContacts];
                            updated[index].relationship = e.target.value;
                            setEditContacts(updated);
                          }}
                          placeholder={t.contactRelPlaceholder}
                          className="bg-white/10 border border-white/20 rounded-xl p-3 text-xs text-white"
                        />
                      </div>
                    ))}
                  </div>

                  {/* Emergency Contacts Consent Checkbox */}
                  <div className="flex items-start gap-3 bg-white/5 border border-white/10 p-4 rounded-2xl transition hover:bg-white/10">
                    <input
                      type="checkbox"
                      id="edit_consent_contacts"
                      checked={editConsentContacts}
                      onChange={(e) => setEditConsentContacts(e.target.checked)}
                      className="w-5 h-5 mt-0.5 accent-[#FF2A2A] rounded shrink-0 cursor-pointer"
                      required
                    />
                    <label htmlFor="edit_consent_contacts" className="text-xs text-white/85 cursor-pointer leading-relaxed select-none font-medium">
                      {t.pdpaConsentContacts}
                    </label>
                  </div>

                  {/* Feature 6: Optional Insurance Information Section */}
                  <div className="liquid-glass rounded-3xl p-5 sm:p-6 space-y-5 border border-white/10">
                    <div className="space-y-1">
                      <h4 className="text-sm font-bold text-white flex items-center gap-2">
                        <Shield size={16} className="text-slate-400" />
                        <span>{t.insuranceSectionTitle}</span>
                      </h4>
                      <p className="text-xs text-white/60 leading-relaxed">
                        {t.insuranceSectionFraming}
                      </p>
                    </div>

                    {/* Medical Insurance Fields */}
                    <div className="space-y-3 pt-1">
                      <span className="text-[11px] font-mono font-bold text-slate-400 uppercase tracking-wider block">
                        {t.medicalInsuranceHeading}
                      </span>
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                        <div className="space-y-1">
                          <label className="text-[11px] text-white/70 font-medium">{t.medicalInsuranceProviderLabel}</label>
                          <input
                            type="text"
                            value={editMedInsuranceProvider}
                            onChange={(e) => setEditMedInsuranceProvider(e.target.value)}
                            placeholder={t.medicalInsuranceProviderPlaceholder}
                            className="w-full bg-white/10 border border-white/20 rounded-xl p-3 text-xs text-white focus:outline-none focus:border-slate-400"
                          />
                        </div>
                        <div className="space-y-1">
                          <label className="text-[11px] text-white/70 font-medium">{t.medicalInsurancePolicyLabel}</label>
                          <input
                            type="text"
                            value={editMedInsurancePolicy}
                            onChange={(e) => setEditMedInsurancePolicy(e.target.value)}
                            placeholder={t.medicalInsurancePolicyPlaceholder}
                            className="w-full bg-white/10 border border-white/20 rounded-xl p-3 text-xs text-white font-mono focus:outline-none focus:border-slate-400"
                          />
                        </div>
                        <div className="space-y-1">
                          <label className="text-[11px] text-white/70 font-medium">{t.medicalInsuranceHotlineLabel}</label>
                          <input
                            type="tel"
                            value={editMedInsuranceHotline}
                            onChange={(e) => setEditMedInsuranceHotline(e.target.value)}
                            placeholder={t.medicalInsuranceHotlinePlaceholder}
                            className="w-full bg-white/10 border border-white/20 rounded-xl p-3 text-xs text-white font-mono focus:outline-none focus:border-slate-400"
                          />
                        </div>
                      </div>
                    </div>

                    {/* Vehicle Insurance Fields */}
                    <div className="space-y-3 pt-2 border-t border-white/10">
                      <span className="text-[11px] font-mono font-bold text-slate-400 uppercase tracking-wider block">
                        {t.vehicleInsuranceHeading}
                      </span>
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                        <div className="space-y-1">
                          <label className="text-[11px] text-white/70 font-medium">{t.vehicleInsuranceProviderLabel}</label>
                          <input
                            type="text"
                            value={editVehInsuranceProvider}
                            onChange={(e) => setEditVehInsuranceProvider(e.target.value)}
                            placeholder={t.vehicleInsuranceProviderPlaceholder}
                            className="w-full bg-white/10 border border-white/20 rounded-xl p-3 text-xs text-white focus:outline-none focus:border-slate-400"
                          />
                        </div>
                        <div className="space-y-1">
                          <label className="text-[11px] text-white/70 font-medium">{t.vehicleInsurancePolicyLabel}</label>
                          <input
                            type="text"
                            value={editVehInsurancePolicy}
                            onChange={(e) => setEditVehInsurancePolicy(e.target.value)}
                            placeholder={t.vehicleInsurancePolicyPlaceholder}
                            className="w-full bg-white/10 border border-white/20 rounded-xl p-3 text-xs text-white font-mono focus:outline-none focus:border-slate-400"
                          />
                        </div>
                        <div className="space-y-1">
                          <label className="text-[11px] text-white/70 font-medium">{t.vehicleInsuranceHotlineLabel}</label>
                          <input
                            type="tel"
                            value={editVehInsuranceHotline}
                            onChange={(e) => setEditVehInsuranceHotline(e.target.value)}
                            placeholder={t.vehicleInsuranceHotlinePlaceholder}
                            className="w-full bg-white/10 border border-white/20 rounded-xl p-3 text-xs text-white font-mono focus:outline-none focus:border-slate-400"
                          />
                        </div>
                      </div>
                    </div>

                    {/* Separate Explicit Consent Checkbox for Insurance */}
                    <div className="flex items-start gap-3 bg-white/5 border border-white/10 p-4 rounded-2xl transition hover:bg-white/10">
                      <input
                        type="checkbox"
                        id="insurance_consent_checkbox"
                        checked={insuranceConsentChecked}
                        onChange={(e) => {
                          const checked = e.target.checked;
                          setInsuranceConsentChecked(checked);
                          if (!checked) {
                            setEditVisibleFields(prev => ({
                              ...prev,
                              medical_insurance: false,
                              vehicle_insurance: false
                            }));
                          }
                        }}
                        className="w-5 h-5 mt-0.5 accent-emerald-500 rounded shrink-0 cursor-pointer"
                      />
                      <label htmlFor="insurance_consent_checkbox" className="text-xs text-white/85 cursor-pointer leading-relaxed select-none font-medium">
                        {t.insuranceConsentLabel}
                      </label>
                    </div>

                    {/* Two Explicit Opt-in Visibility Toggles (Off by default) */}
                    <div className="space-y-2.5 pt-2 border-t border-white/10">
                      <label className="flex items-center gap-3 p-3.5 rounded-xl bg-white/5 border border-white/10 cursor-pointer hover:bg-white/10 transition">
                        <input
                          type="checkbox"
                          checked={!!editVisibleFields.medical_insurance}
                          onChange={(e) => {
                            const checked = e.target.checked;
                            if (checked && !insuranceConsentChecked) {
                              setInsuranceConsentChecked(true);
                            }
                            setEditVisibleFields(prev => ({ ...prev, medical_insurance: checked }));
                          }}
                          className="w-4 h-4 accent-emerald-500 rounded cursor-pointer"
                        />
                        <span className="text-xs font-medium text-white">{t.toggleShowMedicalInsurance}</span>
                      </label>

                      <label className="flex items-center gap-3 p-3.5 rounded-xl bg-white/5 border border-white/10 cursor-pointer hover:bg-white/10 transition">
                        <input
                          type="checkbox"
                          checked={!!editVisibleFields.vehicle_insurance}
                          onChange={(e) => {
                            const checked = e.target.checked;
                            if (checked && !insuranceConsentChecked) {
                              setInsuranceConsentChecked(true);
                            }
                            setEditVisibleFields(prev => ({ ...prev, vehicle_insurance: checked }));
                          }}
                          className="w-4 h-4 accent-emerald-500 rounded cursor-pointer"
                        />
                        <span className="text-xs font-medium text-white">{t.toggleShowVehicleInsurance}</span>
                      </label>
                    </div>
                  </div>

                  <button
                    type="submit"
                    disabled={isLoading || subscription?.status === 'cancelled'}
                    className="w-full bg-[#FF2A2A] hover:bg-red-600 disabled:opacity-40 disabled:cursor-not-allowed text-white font-bold text-sm py-4 rounded-2xl shadow-xl transition"
                  >
                    {subscription?.status === 'cancelled'
                      ? (lang === 'bm' ? 'Penyuntingan Disekat (Langganan Tamat)' : 'Editing Blocked (Subscription Lapsed)')
                      : (isLoading ? t.savingBtn : t.saveBtn)}
                  </button>
                </form>
              </div>
            </div>
          )}

          {/* PAGE 6: PUBLIC EMERGENCY RESPONSE PAGE (PIECE 4 & PIECE 3) */}
          {page === 'emergency' && viewingProfile && (
            <div className="max-w-2xl mx-auto space-y-8 py-2">

              {/* Return link */}
              <div className="flex justify-between items-center px-2">
                <button
                  onClick={() => {
                    window.history.pushState({}, '', '/');
                    setPage('home');
                  }}
                  className="text-xs text-white/70 hover:text-white flex items-center gap-1.5 liquid-glass-pill px-4 py-2 rounded-full transition"
                >
                  <ArrowRight size={14} className="rotate-180 text-[#FF2A2A]" />
                  <span>{lang === 'bm' ? 'Portal jagamy' : 'jagamy Portal'}</span>
                </button>

                <button
                  onClick={toggleLanguage}
                  className="text-xs text-white/70 hover:text-white flex items-center gap-1.5 liquid-glass-pill px-3.5 py-2 rounded-full transition"
                >
                  <Globe size={14} className="text-[#FF2A2A]" />
                  <span>{lang.toUpperCase()}</span>
                </button>
              </div>

              {/* NON-BLOCKING EMERGENCY CONSENT BANNER (Feature 5) */}
              <div className="liquid-glass border border-white/15 rounded-2xl p-3.5 text-center shadow-lg text-xs text-white/90 leading-relaxed">
                <span className="inline-flex items-center justify-center gap-2">
                  <ShieldAlert size={14} className="text-[#FF2A2A] shrink-0 inline" />
                  <span>{t.emergencyConsentBanner}</span>
                </span>
              </div>

              {/* PRIVATE PROFILE SCREEN (Feature 2 & Feature 3) */}
              {(viewingProfile.is_hidden || (viewingProfile as any).is_private) ? (
                <div className="liquid-glass-strong rounded-[2.5rem] p-8 sm:p-12 text-center space-y-6 border border-white/15 shadow-2xl">
                  <div className="w-20 h-20 rounded-3xl bg-slate-800/80 text-white/60 flex items-center justify-center mx-auto border border-white/10">
                    <Lock size={36} className="text-white/60" />
                  </div>

                  <div className="space-y-3">
                    <span className="text-[11px] font-mono font-black text-amber-400 tracking-wider uppercase px-3.5 py-1 rounded-full bg-amber-500/10 border border-amber-500/20">
                      {lang === 'bm' ? 'STATUS: DIRAHASIAKAN' : 'STATUS: PRIVATE'}
                    </span>
                    <h2 className="text-2xl sm:text-3xl font-black text-white tracking-tight">
                      {t.profilePrivateNotice}
                    </h2>
                    <p className="text-sm text-white/70 max-w-md mx-auto leading-relaxed">
                      {t.profilePrivateSubtitle}
                    </p>
                  </div>

                  <div className="pt-4 border-t border-white/10">
                    <p className="text-xs text-white/50">
                      {t.poweredBy}
                    </p>
                  </div>
                </div>
              ) : viewingProfile.is_active === false ? (
                <div className="liquid-glass-strong rounded-[2.5rem] p-8 sm:p-12 text-center space-y-6 border border-red-500/40 shadow-2xl">
                  <div className="w-20 h-20 rounded-3xl bg-red-500/20 text-[#FF2A2A] flex items-center justify-center mx-auto border border-red-500/30">
                    <ShieldOff size={40} className="animate-pulse" />
                  </div>

                  <div className="space-y-3">
                    <span className="text-[11px] font-mono font-black text-red-400 tracking-wider uppercase px-3 py-1 rounded-full bg-red-500/20 border border-red-500/30">
                      {t.qrStatusDeactivated}
                    </span>
                    <h2 className="text-2xl sm:text-3xl font-black text-white tracking-tight">
                      {t.emergencyDeactivatedTitle}
                    </h2>
                    <p className="text-sm text-white/70 max-w-md mx-auto leading-relaxed">
                      {t.emergencyDeactivatedMsg}
                    </p>
                  </div>

                  <div className="pt-4 border-t border-white/10">
                    <p className="text-xs text-white/50">
                      {t.poweredBy}
                    </p>
                  </div>
                </div>
              ) : (
                <>

                  {/* Emergency Visual Banner — High-Contrast Obsidian Crimson */}
                  <div className="liquid-glass-strong rounded-[2.25rem] border border-red-500/45 bg-gradient-to-br from-[#FF2A2A]/25 via-[#180A0D]/90 to-[#0B0E17]/95 text-white p-5 sm:p-7 space-y-4 shadow-[0_0_45px_rgba(255,42,42,0.18)] relative overflow-hidden">
                    <div className="flex items-center justify-between gap-3">
                      <div className="flex items-center gap-2.5">
                        <div className="w-9 h-9 rounded-xl bg-[#FF2A2A] flex items-center justify-center shadow-[0_0_20px_rgba(255,42,42,0.5)]">
                          <ShieldAlert size={20} className="text-white animate-pulse" />
                        </div>
                        <span className="font-display font-black text-xs sm:text-sm tracking-[0.18em] uppercase text-red-200">
                          {t.emergencyHeader}
                        </span>
                      </div>
                      <img src="/logo.png" alt="JAGAMY" className="w-8 h-8 object-contain shrink-0" />
                    </div>

                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pt-1">
                      <div className="space-y-2 min-w-0">
                        {viewingUser && (
                          <h1 className="text-2xl sm:text-3xl font-black tracking-tight text-white break-words">
                            {viewingUser.full_name}
                          </h1>
                        )}
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-semibold bg-emerald-500/15 text-emerald-300 border border-emerald-500/30">
                            <CheckCircle size={13} className="text-emerald-400 shrink-0" />
                            <span>
                              {scanStatus.success
                                ? (lang === 'bm' ? 'Maklumat Perubatan Dimuatkan & Imbasan Dirakam' : 'Medical Profile Loaded & Scan Logged')
                                : (lang === 'bm' ? 'Maklumat Perubatan Dimuatkan' : 'Medical Profile Loaded')}
                            </span>
                          </span>
                          {viewingStickers && viewingStickers.length > 0 && (
                            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-semibold bg-emerald-500/15 text-emerald-300 border border-emerald-500/30">
                              <ShieldCheck size={13} className="text-emerald-400 shrink-0" />
                              <span>{t.verifiedPhysicalSticker}</span>
                            </span>
                          )}
                        </div>
                      </div>

                      {/* BLOOD TYPE (GIANT LUMINOUS CRIMSON BADGE) */}
                      {viewingProfile.visible_fields?.blood_type !== false && viewingProfile.blood_type && (
                        <div className="bg-[#FF2A2A]/15 border border-red-500/45 rounded-2xl px-5 py-3 text-center shrink-0 shadow-[0_0_24px_rgba(255,42,42,0.2)]">
                          <span className="text-[10px] font-mono font-black text-red-200/80 tracking-wider uppercase block">
                            {t.bloodTypeHeader}
                          </span>
                          <p className="text-5xl sm:text-6xl font-display font-black text-[#FF4D4D] tracking-tighter leading-none mt-1">
                            {viewingProfile.blood_type}
                          </p>
                        </div>
                      )}
                    </div>
                  </div>

                  {/* CORE MEDICAL DATA CARD — OBSIDIAN LIQUID GLASS */}
                  <div className="liquid-glass-strong rounded-[2.25rem] shadow-2xl border border-white/15 overflow-hidden text-white">
                    <div className="p-6 sm:p-7 space-y-5">

                      {/* CRITICAL ALLERGIES WARNING BOX */}
                      {viewingProfile.visible_fields?.allergies !== false && (
                        <div className="bg-amber-500/12 border border-amber-400/40 p-5 rounded-2xl space-y-1.5 shadow-[0_0_25px_rgba(245,158,11,0.08)]">
                          <span className="text-[10px] font-mono font-black text-amber-300 tracking-wider uppercase flex items-center gap-1.5">
                            <ShieldAlert size={13} className="text-amber-400" />
                            <span>{t.allergiesHeader}</span>
                          </span>
                          <p className="text-xl font-black text-white leading-relaxed select-all">
                            {viewingProfile.allergies || t.noAllergies}
                          </p>
                        </div>
                      )}

                      {/* Conditions */}
                      {viewingProfile.visible_fields?.conditions !== false && (
                        <div className="border-b border-white/10 pb-4 space-y-1">
                          <span className="text-[10px] font-mono font-bold text-white/45 tracking-wider uppercase">
                            {t.conditionsHeader}
                          </span>
                          <p className="text-base text-white font-bold leading-relaxed">
                            {viewingProfile.conditions || t.noConditions}
                          </p>
                        </div>
                      )}

                      {/* Medications */}
                      {viewingProfile.visible_fields?.medications !== false && (
                        <div className="border-b border-white/10 pb-4 space-y-1">
                          <span className="text-[10px] font-mono font-bold text-white/45 tracking-wider uppercase">
                            {t.medicationsHeader}
                          </span>
                          <p className="text-base text-white/90 font-semibold leading-relaxed">
                            {viewingProfile.medications || t.noMedications}
                          </p>
                        </div>
                      )}

                      {/* Organ Donor & Doctor Contact */}
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        {viewingProfile.visible_fields?.organ_donor !== false && (
                          <div className="flex items-center gap-2.5 bg-white/[0.04] px-4 py-3.5 rounded-2xl border border-white/10">
                            <Heart size={18} className={viewingProfile.organ_donor ? "text-[#FF4D4D] fill-[#FF4D4D] shrink-0" : "text-white/30 shrink-0"} />
                            <span className="text-xs font-bold text-white/90">
                              {viewingProfile.organ_donor ? t.organDonorYes : t.organDonorNo}
                            </span>
                          </div>
                        )}

                        {viewingProfile.doctor_contact && (
                          <div className="bg-white/[0.04] px-4 py-3.5 rounded-2xl border border-white/10 space-y-1">
                            <span className="text-[10px] font-mono font-bold text-white/45 uppercase block">
                              {t.doctorContactHeader}
                            </span>
                            <p className="text-xs font-semibold text-white/90">{viewingProfile.doctor_contact}</p>
                          </div>
                        )}
                      </div>

                    </div>
                  </div>

                  {/* Feature 6: Optional Insurance Information Section on Public Emergency Page */}
                  {(() => {
                    const hasMedical = viewingProfile.visible_fields?.medical_insurance === true &&
                      (!!viewingProfile.medical_insurance_provider || !!viewingProfile.medical_insurance_policy_number || !!viewingProfile.medical_insurance_hotline);

                    const hasVehicle = viewingProfile.visible_fields?.vehicle_insurance === true &&
                      (!!viewingProfile.vehicle_insurance_provider || !!viewingProfile.vehicle_insurance_policy_number || !!viewingProfile.vehicle_insurance_hotline);

                    if (!hasMedical && !hasVehicle) {
                      return null;
                    }

                    return (
                      <div className="liquid-glass-card border border-white/12 rounded-[2.25rem] p-6 sm:p-8 space-y-5 shadow-2xl text-white">
                        <div className="space-y-1">
                          <h3 className="text-base font-black text-white uppercase tracking-wider flex items-center gap-2">
                            <Shield size={18} className="text-slate-400" />
                            <span>{t.publicInsuranceTitle}</span>
                          </h3>
                          <p className="text-xs text-slate-400">
                            {t.publicInsuranceCaption}
                          </p>
                        </div>

                        <div className="space-y-4">
                          {/* Medical Insurance Subsection */}
                          {hasMedical && (
                            <div className="bg-white/5 border border-white/10 rounded-2xl p-4 sm:p-5 space-y-3">
                              <span className="text-[10px] font-mono font-bold text-slate-400 uppercase tracking-wider block">
                                {t.medicalInsuranceHeading}
                              </span>

                              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                {viewingProfile.medical_insurance_provider && (
                                  <div>
                                    <span className="text-[10px] text-slate-400 font-mono block">
                                      {t.medicalInsuranceProviderLabel}
                                    </span>
                                    <p className="text-sm font-bold text-white pt-0.5">
                                      {viewingProfile.medical_insurance_provider}
                                    </p>
                                  </div>
                                )}

                                {viewingProfile.medical_insurance_policy_number && (
                                  <div>
                                    <span className="text-[10px] text-slate-400 font-mono block">
                                      {t.medicalInsurancePolicyLabel}
                                    </span>
                                    <p className="text-sm font-mono font-bold text-slate-200 pt-0.5">
                                      {viewingProfile.medical_insurance_policy_number}
                                    </p>
                                  </div>
                                )}
                              </div>

                              {viewingProfile.medical_insurance_hotline && (
                                <div className="pt-1">
                                  <a
                                    href={`tel:${viewingProfile.medical_insurance_hotline.replace(/[^\d+]/g, '')}`}
                                    className="w-full bg-slate-800 hover:bg-slate-700 border border-slate-600/50 py-3 px-4 rounded-xl flex items-center justify-center gap-2 text-white font-bold text-xs shadow-md transition hover:scale-[1.01]"
                                  >
                                    <PhoneCall size={14} className="text-emerald-400" />
                                    <span>{t.callMedicalHotlineBtn}</span>
                                  </a>
                                </div>
                              )}
                            </div>
                          )}

                          {/* Vehicle Insurance Subsection */}
                          {hasVehicle && (
                            <div className="bg-white/5 border border-white/10 rounded-2xl p-4 sm:p-5 space-y-3">
                              <span className="text-[10px] font-mono font-bold text-slate-400 uppercase tracking-wider block">
                                {t.vehicleInsuranceHeading}
                              </span>

                              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                {viewingProfile.vehicle_insurance_provider && (
                                  <div>
                                    <span className="text-[10px] text-slate-400 font-mono block">
                                      {t.vehicleInsuranceProviderLabel}
                                    </span>
                                    <p className="text-sm font-bold text-white pt-0.5">
                                      {viewingProfile.vehicle_insurance_provider}
                                    </p>
                                  </div>
                                )}

                                {viewingProfile.vehicle_insurance_policy_number && (
                                  <div>
                                    <span className="text-[10px] text-slate-400 font-mono block">
                                      {t.vehicleInsurancePolicyLabel}
                                    </span>
                                    <p className="text-sm font-mono font-bold text-slate-200 pt-0.5">
                                      {viewingProfile.vehicle_insurance_policy_number}
                                    </p>
                                  </div>
                                )}
                              </div>

                              {viewingProfile.vehicle_insurance_hotline && (
                                <div className="pt-1">
                                  <a
                                    href={`tel:${viewingProfile.vehicle_insurance_hotline.replace(/[^\d+]/g, '')}`}
                                    className="w-full bg-slate-800 hover:bg-slate-700 border border-slate-600/50 py-3 px-4 rounded-xl flex items-center justify-center gap-2 text-white font-bold text-xs shadow-md transition hover:scale-[1.01]"
                                  >
                                    <PhoneCall size={14} className="text-amber-400" />
                                    <span>{t.callVehicleHotlineBtn}</span>
                                  </a>
                                </div>
                              )}
                            </div>
                          )}
                        </div>
                      </div>
                    );
                  })()}

                  {/* EMERGENCY CONTACTS (PIECE 4 SECURITY: TAP-TO-CALL BUTTONS ONLY, NO RAW PHONE TEXT) */}
                  {viewingProfile.visible_fields?.contacts !== false && (
                    <div className="space-y-4">
                      <span className="text-xs font-mono font-black tracking-widest text-emerald-400 uppercase block text-center">
                        {t.emergencyContactsHeader}
                      </span>

                      {viewingContacts.length === 0 ? (
                        <div className="liquid-glass-card p-6 rounded-[2rem] border border-white/10 text-center text-sm font-semibold text-white/50">
                          {lang === 'bm' ? 'Tiada waris didaftarkan.' : 'No emergency contacts registered.'}
                        </div>
                      ) : (
                        <div className="space-y-3">
                          {viewingContacts.map((contact, index) => {
                            const cleanPhone = contact.phone.replace(/[^\d+]/g, '');
                            return (
                              <a
                                key={contact.id || index}
                                href={`tel:${cleanPhone}`}
                                aria-label={`${t.tapToCall} ${contact.name} (${contact.relationship || (lang === 'bm' ? 'Waris Terdekat' : 'Emergency Contact')})`}
                                className="w-full liquid-glass-card hover:bg-white/[0.08] border border-emerald-500/30 hover:border-emerald-400/60 py-5 px-6 rounded-[2rem] flex items-center justify-between text-white shadow-xl transition-all hover:scale-[1.01] group focus-visible:ring-2 focus-visible:ring-emerald-400"
                              >
                                <div className="space-y-1 text-left">
                                  <span className="text-[10px] font-mono font-bold text-emerald-400 uppercase">
                                    {lang === 'bm' ? 'WARIS' : 'CONTACT'} {index + 1}
                                  </span>
                                  <h4 className="text-lg font-black tracking-tight text-white">{contact.name}</h4>
                                  <p className="text-xs font-bold text-white/55">{contact.relationship || (lang === 'bm' ? 'Waris Terdekat' : 'Emergency Contact')}</p>
                                </div>

                                <div className="bg-emerald-500 text-slate-950 px-5 py-3 rounded-2xl font-black text-xs shadow-[0_0_20px_rgba(16,185,129,0.3)] flex items-center gap-2 group-hover:bg-emerald-400 transition">
                                  <PhoneCall size={18} className="animate-pulse" />
                                  <span>{t.tapToCall}</span>
                                </div>
                              </a>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  )}

                  {/* FEATURE 4: SITE SAFETY OFFICER CONTACT (B2B ONLY - TAP-TO-CALL ONLY, NO RAW PHONE TEXT) */}
                  {viewingProfile.organization_id && (viewingProfile.safety_officer_name || viewingProfile.safety_officer_phone) && (
                    <div className="space-y-4 pt-4 border-t border-white/10">
                      <div className="text-center space-y-1.5">
                        <span className="text-xs font-mono font-black tracking-widest text-amber-400 uppercase block">
                          {t.siteSafetyOfficerContactTitle}
                        </span>
                        {viewingProfile.site_location && (
                          <span className="inline-flex items-center gap-1.5 text-[11px] font-mono text-white/70 bg-white/[0.06] border border-white/10 px-3 py-1 rounded-full">
                            <MapPin size={12} className="text-[#FF4D4D]" />
                            <span>{viewingProfile.site_location}</span>
                          </span>
                        )}
                      </div>

                      {viewingProfile.safety_officer_phone ? (
                        <a
                          href={`tel:${viewingProfile.safety_officer_phone.replace(/[^\d+]/g, '')}`}
                          aria-label={`${t.callSafetyOfficerBtn} ${viewingProfile.safety_officer_name || ''}`}
                          className="w-full liquid-glass-card hover:bg-white/[0.08] border border-amber-500/35 hover:border-amber-400/60 py-5 px-6 rounded-[2rem] flex items-center justify-between text-white shadow-xl transition-all hover:scale-[1.01] group focus-visible:ring-2 focus-visible:ring-amber-400"
                        >
                          <div className="space-y-1 text-left">
                            <span className="text-[10px] font-mono font-bold text-amber-400 uppercase">
                              {lang === 'bm' ? 'PEGAWAI KESELAMATAN (SHO / SSS)' : 'SAFETY OFFICER (SHO / SSS)'}
                            </span>
                            <h4 className="text-lg font-black tracking-tight text-white">
                              {viewingProfile.safety_officer_name || (lang === 'bm' ? 'Pegawai Keselamatan Tapak' : 'Site Safety Officer')}
                            </h4>
                            <p className="text-xs font-bold text-white/55">
                              {lang === 'bm' ? 'Hubungan Kecemasan Tapak / Syarikat' : 'Site / Company Safety Dispatch'}
                            </p>
                          </div>

                          <div className="bg-[#FF2A2A] text-white px-5 py-3 rounded-2xl font-black text-xs shadow-[0_0_20px_rgba(255,42,42,0.35)] flex items-center gap-2 group-hover:bg-red-500 transition">
                            <PhoneCall size={18} className="animate-pulse" />
                            <span>{t.callSafetyOfficerBtn}</span>
                          </div>
                        </a>
                      ) : (
                        <div className="liquid-glass-card p-5 rounded-[2rem] border border-white/10 text-center">
                          <h4 className="text-base font-black text-white">{viewingProfile.safety_officer_name}</h4>
                          <p className="text-xs text-white/55">{lang === 'bm' ? 'Pegawai Keselamatan Tapak' : 'Site Safety Officer'}</p>
                        </div>
                      )}
                    </div>
                  )}

                  {/* Instructions for First Responders */}
                  <div className="liquid-glass border border-white/10 p-5 rounded-[2rem] space-y-2 text-white/75 text-xs text-center font-sans">
                    <p className="font-bold text-white uppercase tracking-wider">{t.firstResponderHeading}</p>
                    <p>{t.firstResponderNotice}</p>
                  </div>

                  {/* Public Footer */}
                  <div className="flex items-center justify-center gap-2 pt-3">
                    <img src="/logo.png" alt="JAGAMY" className="w-5 h-5 object-contain opacity-80" />
                    <p className="text-white/55 font-semibold tracking-wider text-xs">
                      {t.poweredBy}
                    </p>
                  </div>
                </>
              )}

            </div>
          )}

          {/* PRIVACY NOTICE PAGE (/privacy) */}
          {page === 'privacy' && (
            <React.Suspense fallback={<div className="min-h-[50vh] flex items-center justify-center text-white/50 text-xs">Memuatkan dasar privasi...</div>}>
              <PrivacyNotice
                lang={lang}
                onToggleLanguage={toggleLanguage}
                onBack={() => {
                  window.history.pushState({}, '', '/');
                  setPage('home');
                }}
              />
            </React.Suspense>
          )}

          {/* TERMS OF SERVICE PAGE (/terms) */}
          {page === 'terms' && (
            <React.Suspense fallback={<div className="min-h-[50vh] flex items-center justify-center text-white/50 text-xs">Memuatkan terma perkhidmatan...</div>}>
              <TermsOfService
                lang={lang}
                onToggleLanguage={toggleLanguage}
                onBack={() => {
                  window.history.pushState({}, '', '/');
                  setPage('home');
                }}
              />
            </React.Suspense>
          )}

          {/* FIELD COLLECTION PAGE (/field-collect/:id) */}
          {page === 'field-collect' && fieldCollectOrgId && (
            <React.Suspense fallback={<div className="min-h-[50vh] flex items-center justify-center text-white/50 text-xs">Memuatkan modul tapak...</div>}>
              <FieldCollectPage
                organizationId={fieldCollectOrgId}
                lang={lang}
                onToggleLanguage={toggleLanguage}
                onBackToHome={() => {
                  window.history.pushState({}, '', '/');
                  setPage('home');
                }}
              />
            </React.Suspense>
          )}

          {/* B2B WORKFORCE SAFETY PORTAL (/workforce) */}
          {page === 'workforce' && user && (
            <React.Suspense fallback={<div className="min-h-[50vh] flex items-center justify-center text-white/50 text-xs">Memuatkan Portal Keselamatan Pekerja...</div>}>
              <WorkforcePortalPage
                lang={lang}
                initialOrgId={workforceOrgId}
                showToast={showToast}
                onBackHome={() => {
                  window.history.pushState({}, '', '/');
                  setPage('dashboard');
                }}
                onToggleLanguage={toggleLanguage}
                onGoLanding={() => {
                  window.history.pushState({}, '', '/');
                  setPage('home');
                }}
                onOpenAdmin={user.is_admin ? async () => {
                  setPage('admin-dashboard');
                  window.history.pushState({}, '', '/admin/dashboard');
                  await checkAdminAccessServer(user.id);
                  await loadAdminOverview(user.id);
                } : undefined}
                onSignOut={handleSignOut}
                userFullName={user.full_name}
                isAdmin={Boolean(user.is_admin)}
              />
            </React.Suspense>
          )}

          {/* PUBLIC SITE SAFETY QR QUICK REPORT (/site-report/:siteCode) */}
          {page === 'site-report' && siteReportCode && (
            <React.Suspense fallback={<div className="min-h-[50vh] flex items-center justify-center text-white/50 text-xs">Memuatkan borang tapak...</div>}>
              <SiteQuickReportPage
                siteCode={siteReportCode}
                lang={lang}
                onToggleLanguage={toggleLanguage}
                onBackHome={() => {
                  window.history.pushState({}, '', '/');
                  setPage('home');
                }}
              />
            </React.Suspense>
          )}


        </main>

        {/* Global Footer — Excluded inside Admin & Workforce Workspaces */}
        {!isWorkspaceShell && page !== 'emergency' && page !== 'field-collect' && page !== 'site-report' && (
          <footer className="relative overflow-hidden bg-[#04060B] border-t border-white/[0.08] mt-20 text-left">
            <div
              className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_60%_50%_at_50%_0%,rgba(255,42,42,0.06),transparent_70%)]"
              aria-hidden="true"
            />
            <div className="relative max-w-[1280px] mx-auto px-6 sm:px-8 pt-16 pb-10">
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-[1.55fr_0.95fr_1.15fr_0.95fr] gap-10 lg:gap-12 pb-12">
                {/* Column 1: Brand + Micro-Tagline + Direct Enquiry Pill */}
                <div>
                  <div className="flex items-center gap-2.5">
                    <img src="/logo.png" alt="JAGAMY" className="h-8 w-auto object-contain" />
                    <span className="font-display font-extrabold text-xl tracking-tight text-white">
                      JAGA<span className="text-[#FF2A2A]">MY</span>
                    </span>
                  </div>
                  <p className="font-mono text-[10px] tracking-[0.22em] text-slate-400 uppercase leading-relaxed mt-3">
                    {lang === 'bm'
                      ? 'QR KECEMASAN · KESELAMATAN PEKERJA · DIBINA DI MALAYSIA'
                      : 'EMERGENCY QR · WORKFORCE SAFETY · BUILT IN MALAYSIA'}
                  </p>
                  <p className="font-mono text-[10px] tracking-[0.22em] text-slate-500 uppercase mt-7">
                    {lang === 'bm' ? 'PERTANYAAN PANTAS' : 'DIRECT ENQUIRY'}
                  </p>
                  <p className="text-xs text-slate-400 mt-1.5 leading-relaxed max-w-xs">
                    {lang === 'bm'
                      ? 'Dapatkan sebut harga korporat B2B atau bantuan pelekat peribadi.'
                      : 'Request a B2B workforce quote or personal sticker support.'}
                  </p>
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      const sender = footerEnquiryEmail.trim();
                      const subject = encodeURIComponent(
                        lang === 'bm' ? 'Pertanyaan JAGA (B2B / Peribadi)' : 'JAGA Enquiry (B2B / Personal)'
                      );
                      const body = encodeURIComponent(
                        sender
                          ? `${lang === 'bm' ? 'E-mel saya:' : 'My email:'} ${sender}\n\n${lang === 'bm' ? 'Saya ingin bertanya mengenai JAGA.' : 'I would like to enquire about JAGA.'}`
                          : lang === 'bm'
                            ? 'Saya ingin bertanya mengenai JAGA.'
                            : 'I would like to enquire about JAGA.'
                      );
                      window.location.href = `mailto:jagamybiz@gmail.com?subject=${subject}&body=${body}`;
                      setFooterEnquiryEmail('');
                      showToast(
                        lang === 'bm'
                          ? 'Membuka e-mel pertanyaan ke jagamybiz@gmail.com...'
                          : 'Opening email enquiry to jagamybiz@gmail.com...',
                        'success'
                      );
                    }}
                    className="mt-4 flex items-center gap-2 max-w-sm"
                  >
                    <input
                      type="email"
                      id="footer-enquiry-email"
                      name="footerEnquiryEmail"
                      value={footerEnquiryEmail}
                      onChange={(e) => setFooterEnquiryEmail(e.target.value)}
                      placeholder="you@company.com"
                      aria-label={lang === 'bm' ? 'Alamat e-mel anda' : 'Your email address'}
                      className="flex-1 min-w-0 h-11 px-4 rounded-full bg-white/[0.03] border border-white/[0.12] focus:border-[#FF2A2A]/60 text-xs text-white placeholder:text-slate-500 outline-none transition-colors"
                    />
                    <button
                      type="submit"
                      aria-label={lang === 'bm' ? 'Hantar pertanyaan e-mel' : 'Send email enquiry'}
                      className="w-11 h-11 shrink-0 rounded-full bg-[#FF2A2A]/15 hover:bg-[#FF2A2A]/25 border border-[#FF2A2A]/45 text-[#FF4D4D] hover:text-white flex items-center justify-center transition-all cursor-pointer"
                    >
                      <Send size={15} />
                    </button>
                  </form>
                </div>

                {/* Column 2: Quick Links */}
                <div>
                  <h4 className="font-mono text-[11px] tracking-[0.22em] text-slate-500 uppercase mb-5">
                    {lang === 'bm' ? 'PAUTAN PANTAS' : 'QUICK LINKS'}
                  </h4>
                  <ul className="space-y-3 text-sm text-slate-300">
                    <li>
                      <button
                        type="button"
                        onClick={() => {
                          window.history.pushState({}, '', '/');
                          setPage('home');
                          window.scrollTo({ top: 0, behavior: 'smooth' });
                        }}
                        className="hover:text-white transition-colors cursor-pointer"
                      >
                        {lang === 'bm' ? 'Utama' : 'Home'}
                      </button>
                    </li>
                    <li>
                      <button
                        type="button"
                        onClick={() => {
                          setPage('shop');
                          window.scrollTo({ top: 0, behavior: 'smooth' });
                        }}
                        className="hover:text-white transition-colors cursor-pointer"
                      >
                        {lang === 'bm' ? 'Kedai Pelekat' : 'Shop Stickers'}
                      </button>
                    </li>
                    <li>
                      <button
                        type="button"
                        onClick={() => {
                          setPage('activate');
                          window.scrollTo({ top: 0, behavior: 'smooth' });
                        }}
                        className="hover:text-white transition-colors cursor-pointer"
                      >
                        {lang === 'bm' ? 'Aktifkan QR' : 'Activate QR'}
                      </button>
                    </li>
                    <li>
                      <a href="/company-profile" className="hover:text-white transition-colors">
                        {lang === 'bm' ? 'Profil Syarikat' : 'Company Profile'}
                      </a>
                    </li>
                    <li>
                      <button
                        type="button"
                        onClick={() => {
                          window.history.pushState({}, '', '/privacy');
                          setPage('privacy');
                          window.scrollTo({ top: 0, behavior: 'smooth' });
                        }}
                        className="hover:text-white transition-colors cursor-pointer"
                      >
                        {t.footerPrivacy}
                      </button>
                    </li>
                    <li>
                      <button
                        type="button"
                        onClick={() => {
                          window.history.pushState({}, '', '/terms');
                          setPage('terms');
                          window.scrollTo({ top: 0, behavior: 'smooth' });
                        }}
                        className="hover:text-white transition-colors cursor-pointer"
                      >
                        {t.footerTerms}
                      </button>
                    </li>
                  </ul>
                </div>

                {/* Column 3: Contact */}
                <div>
                  <h4 className="font-mono text-[11px] tracking-[0.22em] text-slate-500 uppercase mb-5">
                    {lang === 'bm' ? 'HUBUNGI' : 'CONTACT'}
                  </h4>
                  <div className="space-y-3 text-sm text-slate-300">
                    <p>Sungai Petani, Kedah</p>
                    <p>Malaysia</p>
                    <a
                      href="tel:+601171113184"
                      className="block hover:text-white transition-colors font-mono text-[13px]"
                    >
                      +60 11-7111 3184
                    </a>
                    <a
                      href="mailto:jagamybiz@gmail.com"
                      className="block hover:text-white transition-colors"
                    >
                      jagamybiz@gmail.com
                    </a>
                    <div className="pt-2 flex items-center gap-2 font-mono text-[10px] tracking-[0.18em] text-emerald-400 uppercase">
                      <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse shrink-0" />
                      <span>{lang === 'bm' ? 'QR KECEMASAN 24/7 AKTIF' : '24/7 EMERGENCY QR LIVE'}</span>
                    </div>
                  </div>
                </div>

                {/* Column 4: Social */}
                <div>
                  <h4 className="font-mono text-[11px] tracking-[0.22em] text-slate-500 uppercase mb-5">
                    {lang === 'bm' ? 'SOSIAL' : 'SOCIAL'}
                  </h4>
                  <div className="space-y-3.5 text-sm text-slate-300">
                    <a
                      href="https://www.instagram.com/jagamy_official/"
                      target="_blank"
                      rel="noopener noreferrer"
                      className="flex items-center gap-2.5 hover:text-white transition-colors group"
                      title="Official Instagram @jagamy_official"
                    >
                      <Instagram size={15} className="text-slate-400 group-hover:text-white transition-colors" />
                      <span>Instagram</span>
                      <ArrowUpRight
                        size={13}
                        className="text-slate-500 group-hover:text-white group-hover:translate-x-0.5 group-hover:-translate-y-0.5 transition-all"
                      />
                    </a>
                    <a
                      href="https://www.tiktok.com/@jagamy_official"
                      target="_blank"
                      rel="noopener noreferrer"
                      className="flex items-center gap-2.5 hover:text-white transition-colors group"
                      title="Official TikTok @jagamy_official"
                    >
                      <TikTokIcon size={15} className="text-slate-400 group-hover:text-white transition-colors" />
                      <span>TikTok</span>
                      <ArrowUpRight
                        size={13}
                        className="text-slate-500 group-hover:text-white group-hover:translate-x-0.5 group-hover:-translate-y-0.5 transition-all"
                      />
                    </a>
                    <a
                      href="https://wa.me/601171113184?text=Hello%20JAGA%20Technologies%2C%20I%20would%20like%20to%20discuss%20a%20business%20enquiry."
                      target="_blank"
                      rel="noopener noreferrer"
                      className="flex items-center gap-2.5 hover:text-white transition-colors group"
                      title="WhatsApp Business"
                    >
                      <PhoneCall size={15} className="text-slate-400 group-hover:text-white transition-colors" />
                      <span>WhatsApp</span>
                      <ArrowUpRight
                        size={13}
                        className="text-slate-500 group-hover:text-white group-hover:translate-x-0.5 group-hover:-translate-y-0.5 transition-all"
                      />
                    </a>
                    <a
                      href="/founder"
                      className="flex items-center gap-2.5 hover:text-white transition-colors group"
                    >
                      <Building2 size={15} className="text-slate-400 group-hover:text-white transition-colors" />
                      <span>{lang === 'bm' ? 'Kad Pengasas' : 'Founder Card'}</span>
                      <ArrowUpRight
                        size={13}
                        className="text-slate-500 group-hover:text-white group-hover:translate-x-0.5 group-hover:-translate-y-0.5 transition-all"
                      />
                    </a>
                  </div>
                </div>
              </div>

              {/* Bottom Hairline Trust & Legal Strip */}
              <div className="border-t border-white/[0.08] pt-7 space-y-4">
                <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
                  <div className="flex flex-wrap items-center gap-x-6 gap-y-2 font-mono text-[10px] tracking-[0.18em] text-slate-400 uppercase">
                    <span>
                      <span className="text-[#FF2A2A] font-bold mr-1.5">+</span>PDPA 2010 COMPLIANT
                    </span>
                    <span>
                      <span className="text-[#FF2A2A] font-bold mr-1.5">+</span>SSM REGISTERED (JM1050899-T)
                    </span>
                    <span>
                      <span className="text-[#FF2A2A] font-bold mr-1.5">+</span>24/7 APP-FREE QR
                    </span>
                    <span>
                      <span className="text-[#FF2A2A] font-bold mr-1.5">+</span>BUILT IN MALAYSIA
                    </span>
                  </div>
                  <div className="flex flex-wrap items-center gap-4">
                    <p className="font-mono text-[11px] text-slate-500">
                      © 2026 JAGA TECHNOLOGIES · 202603261151 (JM1050899-T)
                    </p>
                    <button
                      type="button"
                      onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
                      className="font-mono text-[10px] uppercase tracking-[0.18em] text-slate-400 hover:text-white px-3 py-1 rounded-full bg-white/[0.03] hover:bg-white/[0.08] border border-white/[0.08] transition cursor-pointer"
                    >
                      {lang === 'bm' ? 'Ke Atas ↑' : 'Top ↑'}
                    </button>
                  </div>
                </div>
                <p className="text-[11px] text-slate-600 leading-relaxed">
                  {lang === 'bm'
                    ? 'JAGA menyediakan akses maklumat kecemasan dan tidak menggantikan 999, perkhidmatan ambulans, atau tindak balas kecemasan profesional.'
                    : 'JAGA provides emergency information access and does not replace 999, ambulance services, or professional emergency response.'}
                </p>
              </div>
            </div>
          </footer>
        )}

      </div>

    </div>
  );
}
