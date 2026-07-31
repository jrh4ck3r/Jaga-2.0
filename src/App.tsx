import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'motion/react';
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
  Twitter,
  Linkedin,
  Instagram
} from 'lucide-react';
import QRCode from 'qrcode';
import { db } from './lib/db';
import { getT, Language } from './lib/translations';
import { User, Profile, EmergencyContact, Scan } from './types';

export default function App() {
  const [lang, setLang] = useState<Language>('bm');
  const [page, setPage] = useState<'home' | 'login' | 'register' | 'dashboard' | 'edit' | 'emergency'>('home');
  
  // Auth state
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [contacts, setContacts] = useState<EmergencyContact[]>([]);
  const [scans, setScans] = useState<Scan[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  
  // Forms & Temp States
  const [loginEmail, setLoginEmail] = useState('');
  const [loginPassword, setLoginPassword] = useState('');
  const [regEmail, setRegEmail] = useState('');
  const [regPassword, setRegPassword] = useState('');
  const [regConfirmPassword, setRegConfirmPassword] = useState('');
  const [regFullName, setRegFullName] = useState('');
  const [regPhone, setRegPhone] = useState('');
  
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
  
  // Global Notification Alerts
  const [toast, setToast] = useState<{ message: string; type: 'success' | 'error' } | null>(null);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [activePlan, setActivePlan] = useState<'free' | 'personal' | 'family'>('personal');
  const [qrCodeDataUrl, setQrCodeDataUrl] = useState<string>('');
  const [configStatus, setConfigStatus] = useState<{ supabaseConfigured: boolean; twilioConfigured: boolean } | null>(null);

  const t = getT(lang);

  // Parse path or queries for deep links on startup (e.g. /p/[id] or ?p=[id])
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

      // Check URL search parameters or window pathname
      const pathSegments = window.location.pathname.split('/');
      const pIndex = pathSegments.indexOf('p');
      let profileId = '';

      if (pIndex !== -1 && pathSegments[pIndex + 1]) {
        profileId = pathSegments[pIndex + 1].split('?')[0].replace(/\/$/, '');
      } else {
        const urlParams = new URLSearchParams(window.location.search);
        profileId = urlParams.get('p') || '';
      }

      if (profileId) {
        // We are on the Public Emergency Page!
        setViewingProfileId(profileId);
        setPage('emergency');
        await loadPublicProfile(profileId);
      } else {
        // Standard user session load
        const currentUser = await db.getSessionUser();
        if (currentUser) {
          setUser(currentUser);
          await loadUserData(currentUser.id);
          setPage('dashboard');
        } else {
          setPage('home');
        }
      }
      setIsLoading(false);
    };

    handleUrlRouting();
  }, []);

  // Quick helper to display visual notifications
  const showToast = (message: string, type: 'success' | 'error' = 'success') => {
    setToast({ message, type });
    setTimeout(() => setToast(null), 4000);
  };

  // Pre-load all user profile information, scans, and emergency contacts
  const loadUserData = async (userId: string) => {
    try {
      const userProfile = await db.getProfileByUserId(userId);
      if (userProfile) {
        setProfile(userProfile);
        setEditBloodType(userProfile.blood_type);
        setEditAllergies(userProfile.allergies || '');
        setEditConditions(userProfile.conditions || '');
        setEditMedications(userProfile.medications || '');
        setEditOrganDonor(userProfile.organ_donor || false);
        setEditDoctorContact(userProfile.doctor_contact || '');

        const userContacts = await db.getContactsByProfileId(userProfile.id);
        setContacts(userContacts);

        // Pre-fill contacts edit state up to 3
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
            dark: '#0f172a',
            light: '#ffffff'
          }
        });
        setQrCodeDataUrl(qrUrl);

        // Load scan history logs
        const userScans = await db.getScansByProfileId(userProfile.id);
        setScans(userScans);
      }
    } catch (err) {
      console.error('Error loading user profile:', err);
    }
  };

  // Load public profile when scanned by first responder or tested
  const loadPublicProfile = async (profileId: string) => {
    setScanStatus({ sending: true, sent: false, success: false, cooldown: false, message: 'Mengesan lokasi & menghantar amaran...' });
    
    try {
      let targetProfile: Profile | null = null;
      let targetUser: User | null = null;
      let targetContacts: EmergencyContact[] = [];

      // 1. Fetch via server-side service-role API route (/api/profile/:id) to safely load emergency contacts without requiring client auth
      try {
        const apiRes = await fetch(`/api/profile/${profileId}`, { cache: 'no-store' });
        if (apiRes.ok) {
          const apiData = await apiRes.json();
          if (apiData.success && apiData.profile) {
            targetProfile = apiData.profile;
            targetUser = apiData.user;
            targetContacts = apiData.contacts || [];
          }
        }
      } catch (apiErr) {
        console.warn('API profile fetch fallback to client helper:', apiErr);
      }

      // 2. Client fallback if API route is unavailable (e.g., local demo mode)
      if (!targetProfile) {
        targetProfile = await db.getProfileById(profileId);
        if (targetProfile) {
          targetUser = await db.getUserForProfile(profileId);
          targetContacts = await db.getContactsByProfileId(targetProfile.id);
        }
      }

      if (!targetProfile) {
        setViewingProfile(null);
        setScanStatus({ sending: false, sent: false, success: false, cooldown: false, message: 'Profil kecemasan tidak dijumpai.' });
        showToast('Profil kecemasan tidak dijumpai / Emergency Profile not found.', 'error');
        return;
      }

      setViewingProfile(targetProfile);
      setViewingUser(targetUser);
      setViewingContacts(targetContacts);

      // Trigger automatic SMS alert dispatch with fallback info for local/simulation mode
      const res = await fetch('/api/scan', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-cache' },
        cache: 'no-store',
        body: JSON.stringify({
          profileId: targetProfile.id,
          profile_id: targetProfile.id,
          fallbackName: targetUser?.full_name || 'Penunggang Jaga',
          fallbackContacts: targetContacts.map(c => ({ name: `${c.name} (${c.relationship})`, phone: c.phone })),
          userAgent: navigator.userAgent
        })
      });

      const data = await res.json();
      if (data.contacts && data.contacts.length > 0) {
        setViewingContacts(data.contacts);
      }
      const isSmsSent = !!data.smsSent;
      
      // Persist scan history locally so dashboard updates in real time
      await db.logScan(targetProfile.id, data.loggedDetails?.ip || '127.0.0.1', navigator.userAgent, isSmsSent);
      
      // If current logged in user owns this profile, reload scan logs
      if (profile && profile.id === targetProfile.id) {
        const updatedScans = await db.getScansByProfileId(profile.id);
        setScans(updatedScans);
      }

      if (res.ok && data.success) {
        const isAlertSent = !!(data.alertSent ?? data.smsSent);
        const isCooldown = !!(data.cooldownActive || data.cooldown);

        if (isCooldown) {
          setScanStatus({
            sending: false,
            sent: false,
            success: true,
            cooldown: true,
            message: data.message || 'SMS amaran telah dihantar baru-baru ini (Tempoh bertenang 30 minit aktif).'
          });
        } else if (isAlertSent) {
          setScanStatus({
            sending: false,
            sent: true,
            success: true,
            cooldown: false,
            message: data.message || 'SMS amaran kecemasan berjaya dihantar kepada waris terdekat!'
          });
        } else {
          setScanStatus({
            sending: false,
            sent: false,
            success: true,
            cooldown: false,
            message: data.message || 'Imbasan dirakam. Tiada SMS dihantar.'
          });
        }
      } else {
        setScanStatus({
          sending: false,
          sent: false,
          success: false,
          cooldown: false,
          message: data.error || 'Gagal menghantar SMS amaran automatik.'
        });
      }

    } catch (err) {
      console.error('Error loading public emergency profile:', err);
      setScanStatus({ sending: false, sent: false, success: false, cooldown: false, message: 'Maklumat profil berjaya dimuatkan.' });
    }
  };

  // Authentication: Register
  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    if (regPassword !== regConfirmPassword) {
      showToast('Kata laluan tidak sepadan / Passwords do not match.', 'error');
      return;
    }
    if (regPassword.length < 6) {
      showToast('Kata laluan sekurang-kurangnya 6 aksara / Password must be at least 6 characters.', 'error');
      return;
    }

    setIsLoading(true);
    const { user: registeredUser, error } = await db.signUp(regEmail, regPassword, regFullName, regPhone);
    setIsLoading(false);

    if (error) {
      showToast(error, 'error');
    } else if (registeredUser) {
      setUser(registeredUser);
      showToast('Akaun anda berjaya dicipta! Selamat datang ke Jaga.', 'success');
      await loadUserData(registeredUser.id);
      setPage('edit'); // Send to Edit page to fill medical details directly
    }
  };

  // Authentication: Log In
  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!loginEmail || !loginPassword) {
      showToast('Sila masukkan emel dan kata laluan / Please enter email and password.', 'error');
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
      showToast('Selamat kembali / Welcome back!', 'success');
      setPage('dashboard');
    }
  };

  // Sign out helper
  const handleSignOut = async () => {
    await db.logout();
    setUser(null);
    setProfile(null);
    setContacts([]);
    setScans([]);
    setLoginEmail('');
    setLoginPassword('');
    showToast('Anda telah log keluar / Signed out successfully.', 'success');
    setPage('home');
  };

  // Save/Update full Profile information
  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !profile) return;

    // Validate partial contacts
    const hasIncomplete = editContacts.some(
      c => (c.name.trim() !== '' && c.phone.trim() === '') || (c.name.trim() === '' && c.phone.trim() !== '')
    );

    if (hasIncomplete) {
      showToast('Sila masukkan nama dan no. telefon waris dengan lengkap / Please complete both contact name and phone number.', 'error');
      return;
    }

    setIsLoading(true);
    
    // Validate and clean contacts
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

    const { success, error } = await db.updateProfileAndContacts(updatedProfile, filteredContacts);
    setIsLoading(false);

    if (success) {
      showToast(t.saveSuccess, 'success');
      await loadUserData(user.id);
      setPage('dashboard');
    } else {
      showToast(error || 'Failed to save.', 'error');
    }
  };

  // Copy Emergency profile QR link to clipboard with fallback
  const handleCopyLink = () => {
    if (!profile) return;
    const absoluteUrl = `${window.location.origin}/p/${profile.id}`;
    
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(absoluteUrl)
        .then(() => showToast(t.copiedLink, 'success'))
        .catch(() => copyFallback(absoluteUrl));
    } else {
      copyFallback(absoluteUrl);
    }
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
      showToast(t.copiedLink, 'success');
    } catch (err) {
      showToast(text, 'success');
    }
  };

  // Toggle Language Helper
  const toggleLanguage = () => {
    setLang(prev => (prev === 'bm' ? 'en' : 'bm'));
  };

  // Simulation test scan from dashboard
  const handleTestScan = () => {
    if (!profile) return;
    const url = `/p/${profile.id}`;
    window.open(url, '_blank');
  };

  return (
    <div className={`min-h-screen font-sans flex flex-col selection:bg-[#E8231A] selection:text-white relative bg-[#0A0F1A] text-white ${page === 'emergency' ? 'emergency-bg' : ''}`}>
      
      {/* 1. Full-screen Autoplay Looping Video Background */}
      {page !== 'emergency' && (
        <>
          <video 
            autoPlay 
            loop 
            muted 
            playsInline 
            className="fixed inset-0 w-full h-full object-cover z-0 opacity-40 pointer-events-none filter brightness-90 saturate-125"
          >
            <source src="https://d8j0ntlcm91z4.cloudfront.net/user_38xzZboKViGWJOttwIXH07lWA1P/hf_20260315_073750_51473149-4350-4920-ae24-c8214286f323.mp4" type="video/mp4" />
          </video>
          {/* Subtle dark gradient overlay for deep liquid glass readability */}
          <div className="fixed inset-0 bg-gradient-to-b from-[#0A0F1A]/80 via-[#0A0F1A]/60 to-[#0A0F1A]/90 z-0 pointer-events-none"></div>
        </>
      )}
      
      {/* Visual Toast Notification Banner */}
      <AnimatePresence>
        {toast && (
          <motion.div 
            initial={{ opacity: 0, y: -50 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -50 }}
            className="fixed top-5 left-1/2 -translate-x-1/2 z-50 px-5 py-3 rounded-full shadow-2xl flex items-center gap-3 text-xs font-semibold tracking-wide border transition-all duration-300 liquid-glass-strong"
            style={{
              borderColor: toast.type === 'success' ? 'rgba(16, 185, 129, 0.4)' : 'rgba(232, 35, 26, 0.6)',
              backgroundColor: toast.type === 'success' ? 'rgba(16, 185, 129, 0.2)' : 'rgba(232, 35, 26, 0.25)',
              color: '#FFFFFF'
            }}
          >
            {toast.type === 'success' ? <CheckCircle size={18} className="text-emerald-400" /> : <AlertTriangle size={18} className="text-[#E8231A]" />}
            {toast.message}
          </motion.div>
        )}
      </AnimatePresence>

      {/* Top Local Mode Warning if Supabase is unconfigured */}
      {page !== 'emergency' && configStatus && !configStatus.supabaseConfigured && (
        <div className="relative z-20 bg-amber-500/10 border-b border-amber-500/20 backdrop-blur-md text-amber-200 py-2 px-4 text-xs font-medium text-center flex items-center justify-center gap-2">
          <ShieldAlert size={14} className="text-amber-400 animate-pulse shrink-0" />
          <span>{t.localModeWarning}</span>
        </div>
      )}

      {/* Main Container Floating Above Video */}
      <div className="relative z-10 flex-1 flex flex-col min-h-screen">
        
        {/* Floating Top Nav Bar (Non-emergency view) */}
        {page !== 'emergency' && (
          <header className="sticky top-0 z-40 px-4 sm:px-6 lg:px-8 py-4">
            <div className="max-w-7xl mx-auto liquid-glass rounded-full px-6 h-16 flex items-center justify-between shadow-2xl">
              
              {/* Brand Logo */}
              <button 
                onClick={() => setPage('home')}
                className="flex items-center gap-3 group focus:outline-none"
              >
                <div className="w-9 h-9 bg-[#E8231A] text-white font-black flex items-center justify-center text-xl rounded-lg shadow-lg shadow-red-950/40 group-hover:scale-105 transition-transform duration-300">
                  J
                </div>
                <span className="font-display font-extrabold text-xl tracking-tighter text-white">
                  JAGA<span className="text-[#E8231A]">.MY</span>
                </span>
              </button>

              {/* Desktop Nav Actions */}
              <div className="hidden md:flex items-center gap-4">
                
                {/* Language Switcher Pill */}
                <button 
                  onClick={toggleLanguage}
                  className="liquid-glass-pill px-3.5 py-1.5 rounded-full text-xs font-medium text-white/80 hover:text-white flex items-center gap-2 hover:scale-105 transition-all"
                  title={t.toggleLanguage}
                >
                  <Globe size={14} className="text-[#E8231A]" />
                  <span>{lang.toUpperCase()}</span>
                </button>

                <nav className="flex items-center gap-2">
                  <button 
                    onClick={() => setPage('home')}
                    className={`px-4 py-1.5 rounded-full text-xs font-medium transition-all ${page === 'home' ? 'bg-white/15 text-white font-semibold' : 'text-white/70 hover:text-white'}`}
                  >
                    {t.home}
                  </button>

                  {user ? (
                    <>
                      <button 
                        onClick={() => setPage('dashboard')}
                        className={`px-4 py-1.5 rounded-full text-xs font-medium transition-all ${page === 'dashboard' ? 'bg-white/15 text-white font-semibold' : 'text-white/70 hover:text-white'}`}
                      >
                        {t.dashboard}
                      </button>

                      <div className="flex items-center gap-3 pl-3 border-l border-white/10">
                        <span className="text-xs text-white/60 max-w-[120px] truncate">
                          {user.full_name}
                        </span>
                        <button 
                          onClick={handleSignOut}
                          className="liquid-glass-pill p-2 rounded-full text-white/60 hover:text-[#E8231A] transition"
                          title={t.logout}
                        >
                          <LogOut size={14} />
                        </button>
                      </div>
                    </>
                  ) : (
                    <div className="flex items-center gap-2 pl-2">
                      <button 
                        onClick={() => setPage('login')}
                        className="text-white/80 hover:text-white text-xs font-semibold py-2 px-4 transition"
                      >
                        {t.login}
                      </button>
                      <button 
                        onClick={() => setPage('register')}
                        className="bg-[#E8231A] hover:bg-red-600 text-white text-xs font-bold py-2 px-5 rounded-full shadow-lg hover:shadow-red-900/30 transition-all hover:scale-105"
                      >
                        {t.register}
                      </button>
                    </div>
                  )}
                </nav>

              </div>

              {/* Mobile menu toggle */}
              <div className="flex items-center gap-2 md:hidden">
                <button 
                  onClick={toggleLanguage}
                  className="liquid-glass-pill p-2 rounded-full text-xs text-white/90"
                  title={t.toggleLanguage}
                >
                  <Globe size={16} className="text-[#E8231A]" />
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
                  className="md:hidden mt-2 max-w-7xl mx-auto liquid-glass-strong rounded-3xl p-5 overflow-hidden space-y-3"
                >
                  <button 
                    onClick={() => { setPage('home'); setMobileMenuOpen(false); }}
                    className="block w-full text-left py-2 text-white/90 font-medium text-sm"
                  >
                    {t.home}
                  </button>
                  
                  {user ? (
                    <>
                      <button 
                        onClick={() => { setPage('dashboard'); setMobileMenuOpen(false); }}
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
                          className="flex items-center gap-1 text-[#E8231A] font-medium py-1 px-2 text-xs"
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
                        className="w-full py-2.5 text-center text-white bg-[#E8231A] font-bold text-xs rounded-xl"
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
          <div className="fixed inset-0 bg-[#0A0F1A]/80 backdrop-blur-md z-50 flex flex-col items-center justify-center gap-4">
            <div className="w-12 h-12 border-4 border-white/20 border-t-[#E8231A] rounded-full animate-spin"></div>
            <p className="text-xs font-mono tracking-widest uppercase text-white/60">Memuatkan Platform Jaga...</p>
          </div>
        )}

        {/* Main Content Body */}
        <main className="flex-1 w-full max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6">

          {/* PAGE 1: HERO & LANDING (Editorial Liquid Glass Aesthetic) */}
          {page === 'home' && (
            <div className="space-y-16 py-4">
              
              {/* TWO-PANEL SPLIT HERO LAYOUT */}
              <div className="flex flex-col lg:flex-row gap-8 items-stretch min-h-[640px]">
                
                {/* LEFT PANEL (54% Width) */}
                <div className="w-full lg:w-[54%] liquid-glass-strong rounded-[2.5rem] p-8 lg:p-12 flex flex-col justify-between space-y-8 glass-border-gradient">
                  
                  {/* Top Header inside Left Panel */}
                  <div className="space-y-6">
                    <div className="flex items-center gap-3">
                      <div className="w-10 h-10 bg-[#E8231A] flex items-center justify-center font-bold text-xl rounded-lg text-white shadow-lg shadow-red-950/40">
                        J
                      </div>
                      <span className="text-2xl font-bold tracking-tighter text-white font-display">JAGA<span className="text-[#E8231A]">.MY</span></span>
                    </div>

                    <p className="text-[#E8231A] font-serif text-xs tracking-widest uppercase italic">
                      {lang === 'bm' ? 'Sistem Identiti Kecemasan Penunggang Motor' : 'Motorcyclist Emergency Identity System'}
                    </p>

                    <h1 className="text-4xl sm:text-5xl lg:text-6xl font-medium leading-[1.1] tracking-tight text-white font-display">
                      {lang === 'bm' ? (
                        <>
                          <span className="block">Kalau accident,</span>
                          <span className="block font-normal">siapa tahu kau ada</span>
                          <span className="block font-serif italic text-[#E8231A]">alahan dadah?</span>
                        </>
                      ) : (
                        <>
                          <span className="block">In an accident,</span>
                          <span className="block font-normal">who knows you have</span>
                          <span className="block font-serif italic text-[#E8231A]">drug allergies?</span>
                        </>
                      )}
                    </h1>

                    <p className="text-white/70 text-sm sm:text-base max-w-lg leading-relaxed">
                      {t.heroSubtitle}
                    </p>
                  </div>

                  {/* Actions & Pills */}
                  <div className="space-y-6 pt-2">
                    <div className="flex flex-wrap items-center gap-4">
                      <button 
                        onClick={() => setPage(user ? 'dashboard' : 'register')}
                        className="bg-[#E8231A] hover:bg-red-600 text-white font-bold text-sm px-8 py-4 rounded-full shadow-xl shadow-red-950/40 transition-all duration-300 hover:scale-105 active:scale-95 flex items-center gap-3"
                      >
                        <QrCode size={18} />
                        <span>{t.getStarted}</span>
                      </button>

                      <button 
                        onClick={() => {
                          const element = document.getElementById('how-it-works-section');
                          element?.scrollIntoView({ behavior: 'smooth' });
                        }}
                        className="liquid-glass-pill px-6 py-4 rounded-full text-white/90 hover:text-white font-semibold text-xs hover:scale-105 transition-all"
                      >
                        {t.howItWorks}
                      </button>
                    </div>

                    {/* Three Feature Pills */}
                    <div className="flex flex-wrap gap-2 pt-2">
                      <span className="liquid-glass px-4 py-2 rounded-full text-xs text-white/80 flex items-center gap-1.5">
                        <Sparkles size={12} className="text-[#E8231A]" />
                        {lang === 'bm' ? 'Pelekat QR Helmet' : 'Helmet QR Tag'}
                      </span>
                      <span className="liquid-glass px-4 py-2 rounded-full text-xs text-white/80 flex items-center gap-1.5">
                        <Wand2 size={12} className="text-[#E8231A]" />
                        {lang === 'bm' ? 'SMS Twilio Serta-Merta' : 'Instant Twilio SMS'}
                      </span>
                      <span className="liquid-glass px-4 py-2 rounded-full text-xs text-white/80 flex items-center gap-1.5">
                        <BookOpen size={12} className="text-[#E8231A]" />
                        {lang === 'bm' ? 'Akses First Responder' : 'First Responder Access'}
                      </span>
                    </div>
                  </div>

                  {/* Bottom Stats Callout in Left Panel */}
                  <div className="pt-6 border-t border-white/10 flex flex-col sm:flex-row items-start sm:items-end justify-between gap-4">
                    <div className="space-y-1">
                      <div className="flex items-center gap-3 border-l-2 border-[#E8231A] pl-3">
                        <p className="text-3xl font-black text-white font-display">18</p>
                        <p className="text-[10px] uppercase text-white/60 leading-tight font-mono">
                          {lang === 'bm' ? 'Nyawa terkorban di jalan raya' : 'Malaysians die on roads'} <br />{lang === 'bm' ? 'Malaysia setiap hari' : 'every single day'}
                        </p>
                      </div>
                      <p className="text-[10px] font-mono tracking-wider text-white/40 uppercase pt-2">
                        66% PENUNGGANG MOTOSIKAL • JAGA MALAYSIA © 2026
                      </p>
                    </div>

                    <div className="liquid-glass p-3 rounded-2xl flex items-center gap-3 shrink-0">
                      <div className="w-12 h-12 bg-white rounded-lg flex items-center justify-center p-1">
                        <QrCode size={36} className="text-slate-900" />
                      </div>
                      <div>
                        <p className="text-[10px] font-bold uppercase tracking-wider text-white">Imbas Untuk Uji</p>
                        <p className="text-[10px] text-white/60">Demo Profil v2.0</p>
                      </div>
                    </div>
                  </div>

                </div>

                {/* RIGHT PANEL (46% Width) — Live Interactive Card Preview */}
                <div className="w-full lg:w-[46%] liquid-glass-card rounded-[2.5rem] p-6 lg:p-8 flex flex-col justify-between space-y-6 glass-border-gradient">
                  
                  {/* Top Bar inside Right Panel */}
                  <div className="flex items-center justify-between">
                    <div className="liquid-glass-pill px-4 py-2 rounded-full flex items-center gap-3">
                      <a href="https://twitter.com" target="_blank" rel="noreferrer" className="text-white/60 hover:text-white transition">
                        <Twitter size={14} />
                      </a>
                      <a href="https://linkedin.com" target="_blank" rel="noreferrer" className="text-white/60 hover:text-white transition">
                        <Linkedin size={14} />
                      </a>
                      <a href="https://instagram.com" target="_blank" rel="noreferrer" className="text-white/60 hover:text-white transition">
                        <Instagram size={14} />
                      </a>
                      <ArrowRight size={12} className="text-white/40" />
                    </div>

                    <button 
                      onClick={() => setPage(user ? 'dashboard' : 'register')}
                      className="liquid-glass-pill px-4 py-2 rounded-full text-xs font-semibold text-white hover:bg-white/20 transition flex items-center gap-2"
                    >
                      <Sparkles size={13} className="text-[#E8231A]" />
                      <span>{user ? t.dashboard : t.register}</span>
                    </button>
                  </div>

                  {/* Interactive Emergency Medical ID Card Mockup Floating in Glass */}
                  <div className="bg-gradient-to-b from-white/10 to-black/50 backdrop-blur-3xl rounded-[2rem] border border-white/20 overflow-hidden shadow-2xl relative">
                    
                    {/* Card Header */}
                    <div className="bg-[#E8231A] p-6 text-white text-center relative shrink-0">
                      <div className="flex justify-between items-center mb-3 text-[10px] uppercase font-bold tracking-[0.2em] text-white/80">
                        <span>BM / EN</span>
                        <span>Emergency Medical ID</span>
                      </div>
                      <p className="text-[10px] text-white/80 uppercase tracking-widest mb-1">Kumpulan Darah / Blood Type</p>
                      <h2 className="text-8xl font-black font-display leading-none mb-3">B+</h2>
                      <div className="bg-white text-[#E8231A] py-1 px-3 inline-block rounded-full text-[10px] font-extrabold uppercase tracking-widest animate-pulse shadow-md">
                        Critical Alert Active
                      </div>
                    </div>

                    {/* Card Body */}
                    <div className="p-6 space-y-5 bg-black/40 text-white">
                      <div>
                        <h3 className="text-[10px] font-bold uppercase text-white/50 tracking-widest mb-1">Alahan / Allergies</h3>
                        <p className="text-lg font-black text-[#E8231A] leading-tight">PENICILLIN, ASPIRIN, NSAIDs</p>
                      </div>

                      <div>
                        <h3 className="text-[10px] font-bold uppercase text-white/50 tracking-widest mb-1">Kesihatan / Conditions</h3>
                        <p className="text-xs font-medium text-white/90 leading-relaxed">Type 2 Diabetes, High Blood Pressure. Takes Metformin daily.</p>
                      </div>

                      <div className="space-y-2.5 pt-1">
                        <h3 className="text-[10px] font-bold uppercase text-white/50 tracking-widest">Emergency Contacts</h3>
                        
                        <div className="w-full bg-white/10 hover:bg-white/15 p-3 rounded-2xl flex justify-between items-center transition border border-white/10">
                          <div className="text-left">
                            <p className="text-[10px] text-white/50 uppercase">Siti Aminah (Wife)</p>
                            <p className="text-xs font-bold text-white">+60 12-345 6789</p>
                          </div>
                          <div className="w-7 h-7 rounded-full bg-white/20 flex items-center justify-center text-xs font-bold text-white">→</div>
                        </div>

                        <div className="w-full bg-white/5 hover:bg-white/10 p-3 rounded-2xl flex justify-between items-center transition border border-white/5">
                          <div className="text-left">
                            <p className="text-[10px] text-white/50 uppercase">Azlan Ishak (Brother)</p>
                            <p className="text-xs font-bold text-white">+60 19-876 5432</p>
                          </div>
                          <div className="w-7 h-7 rounded-full bg-white/10 flex items-center justify-center text-xs font-bold text-white">→</div>
                        </div>
                      </div>
                    </div>

                    <div className="p-3 text-center border-t border-white/10 bg-black/60 shrink-0">
                      <p className="text-[10px] text-white/40 uppercase tracking-widest">Powered by Jaga.my • Malaysia</p>
                    </div>

                  </div>

                  {/* Bottom Side-by-Side Feature Cards */}
                  <div className="grid grid-cols-2 gap-4 pt-2">
                    <div className="liquid-glass p-4 rounded-2xl space-y-1">
                      <div className="flex items-center gap-2 text-[#E8231A]">
                        <Wand2 size={16} />
                        <span className="text-xs font-bold uppercase tracking-wider text-white">Processing</span>
                      </div>
                      <p className="text-[11px] text-white/60 leading-tight">SMS amaran automatik ke telefon waris.</p>
                    </div>

                    <div className="liquid-glass p-4 rounded-2xl space-y-1">
                      <div className="flex items-center gap-2 text-[#E8231A]">
                        <BookOpen size={16} />
                        <span className="text-xs font-bold uppercase tracking-wider text-white">Akses 24/7</span>
                      </div>
                      <p className="text-[11px] text-white/60 leading-tight">Imbasan QR sedia digunakan sebarang peranti.</p>
                    </div>
                  </div>

                </div>

              </div>

              {/* STATS SECTION */}
              <div className="liquid-glass-strong rounded-[2.5rem] p-8 lg:p-12 text-center space-y-8 glass-border-gradient">
                <h2 className="text-white/50 text-xs font-mono tracking-widest font-bold uppercase">{t.statTitle}</h2>
                
                <div className="grid grid-cols-1 md:grid-cols-2 gap-8 items-center">
                  <div className="liquid-glass p-8 rounded-3xl space-y-2">
                    <p className="text-5xl lg:text-6xl font-black text-[#E8231A] font-display">{t.statValue1}</p>
                    <p className="text-base text-white font-semibold">{t.statDesc1}</p>
                    <p className="text-xs text-white/40">Sumber: Laporan Polis Diraja Malaysia (PDRM)</p>
                  </div>

                  <div className="liquid-glass p-8 rounded-3xl space-y-2">
                    <p className="text-5xl lg:text-6xl font-black text-white font-display">{t.statValue2}</p>
                    <p className="text-base text-white/90 font-semibold">{t.statDesc2}</p>
                    <p className="text-xs text-white/40">Daripada jumlah kemalangan maut adalah penunggang & pembonceng motosikal.</p>
                  </div>
                </div>
              </div>

              {/* HOW IT WORKS SECTION */}
              <div id="how-it-works-section" className="space-y-10 scroll-mt-24">
                <div className="text-center space-y-3">
                  <h2 className="font-display font-extrabold text-3xl sm:text-4xl text-white tracking-tight">{t.howItWorks}</h2>
                  <div className="w-16 h-1 bg-[#E8231A] mx-auto rounded-full"></div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                  
                  {/* Step 1 */}
                  <div className="liquid-glass rounded-3xl p-8 space-y-4 hover:scale-105 transition-all duration-300 glass-border-gradient">
                    <div className="w-12 h-12 bg-[#E8231A]/20 text-[#E8231A] rounded-2xl flex items-center justify-center">
                      <FileText size={24} />
                    </div>
                    <h3 className="font-display font-bold text-xl text-white">{t.step1Title}</h3>
                    <p className="text-white/70 text-xs sm:text-sm leading-relaxed">{t.step1Desc}</p>
                  </div>

                  {/* Step 2 */}
                  <div className="liquid-glass rounded-3xl p-8 space-y-4 hover:scale-105 transition-all duration-300 glass-border-gradient">
                    <div className="w-12 h-12 bg-[#E8231A]/20 text-[#E8231A] rounded-2xl flex items-center justify-center">
                      <QrCode size={24} />
                    </div>
                    <h3 className="font-display font-bold text-xl text-white">{t.step2Title}</h3>
                    <p className="text-white/70 text-xs sm:text-sm leading-relaxed">{t.step2Desc}</p>
                  </div>

                  {/* Step 3 */}
                  <div className="liquid-glass rounded-3xl p-8 space-y-4 hover:scale-105 transition-all duration-300 glass-border-gradient">
                    <div className="w-12 h-12 bg-[#E8231A]/20 text-[#E8231A] rounded-2xl flex items-center justify-center">
                      <MapPin size={24} />
                    </div>
                    <h3 className="font-display font-bold text-xl text-white">{t.step3Title}</h3>
                    <p className="text-white/70 text-xs sm:text-sm leading-relaxed">{t.step3Desc}</p>
                  </div>

                </div>
              </div>

              {/* PRICING PLANS */}
              <div className="space-y-10">
                <div className="text-center space-y-3">
                  <h2 className="font-display font-extrabold text-3xl sm:text-4xl text-white tracking-tight">{t.pricingTitle}</h2>
                  <div className="w-16 h-1 bg-[#E8231A] mx-auto rounded-full"></div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-8 max-w-5xl mx-auto">
                  
                  {/* Free Plan */}
                  <div 
                    onClick={() => setActivePlan('free')}
                    className={`liquid-glass rounded-3xl p-8 flex flex-col justify-between space-y-6 cursor-pointer transition-all duration-300 ${activePlan === 'free' ? 'ring-2 ring-white/40' : ''}`}
                  >
                    <div className="space-y-4">
                      <span className="text-xs font-bold uppercase tracking-widest text-white/50">{t.tierFreeTitle}</span>
                      <p className="text-4xl font-display font-black text-white">{t.tierFreePrice}</p>
                      <p className="text-xs text-white/60 leading-relaxed">{t.tierFreeDesc}</p>
                      <div className="h-px bg-white/10 my-4"></div>
                      <ul className="space-y-2.5 text-xs text-white/80">
                        <li className="flex items-center gap-2"><Check size={14} className="text-emerald-400" /> {t.feature1}</li>
                        <li className="flex items-center gap-2"><Check size={14} className="text-emerald-400" /> {t.feature2}</li>
                        <li className="flex items-center gap-2 text-white/30"><X size={14} className="text-red-500" /> {t.feature3}</li>
                        <li className="flex items-center gap-2"><Check size={14} className="text-emerald-400" /> {t.feature4}</li>
                      </ul>
                    </div>
                    <button 
                      onClick={() => setPage(user ? 'dashboard' : 'register')}
                      className="w-full py-3 liquid-glass-pill rounded-full text-xs font-bold text-white hover:bg-white/20 transition"
                    >
                      {t.selectPlan}
                    </button>
                  </div>

                  {/* Personal Plan (Recommended) */}
                  <div 
                    onClick={() => setActivePlan('personal')}
                    className={`liquid-glass-strong rounded-3xl p-8 flex flex-col justify-between space-y-6 cursor-pointer relative transition-all duration-300 ring-2 ring-[#E8231A] shadow-2xl ${activePlan === 'personal' ? 'scale-105' : ''}`}
                  >
                    <div className="absolute -top-3.5 right-6 bg-[#E8231A] text-white text-[10px] font-bold uppercase tracking-wider px-3 py-1 rounded-full shadow-lg">
                      POPULAR
                    </div>
                    <div className="space-y-4">
                      <span className="text-xs font-bold uppercase tracking-widest text-[#E8231A]">{t.tierPersonalTitle}</span>
                      <p className="text-4xl font-display font-black text-white">{t.tierPersonalPrice}</p>
                      <p className="text-xs text-white/70 leading-relaxed">{t.tierPersonalDesc}</p>
                      <div className="h-px bg-white/10 my-4"></div>
                      <ul className="space-y-2.5 text-xs text-white/90">
                        <li className="flex items-center gap-2"><Check size={14} className="text-[#E8231A]" /> {t.feature1}</li>
                        <li className="flex items-center gap-2"><Check size={14} className="text-[#E8231A]" /> {t.feature2}</li>
                        <li className="flex items-center gap-2"><Check size={14} className="text-[#E8231A]" /> {t.feature3}</li>
                        <li className="flex items-center gap-2"><Check size={14} className="text-[#E8231A]" /> {t.feature4}</li>
                      </ul>
                    </div>
                    <button 
                      onClick={() => setPage(user ? 'dashboard' : 'register')}
                      className="w-full py-3.5 bg-[#E8231A] hover:bg-red-600 text-white font-extrabold text-xs rounded-full shadow-lg shadow-red-950/40 transition hover:scale-105"
                    >
                      {t.selectPlan}
                    </button>
                  </div>

                  {/* Family Plan */}
                  <div 
                    onClick={() => setActivePlan('family')}
                    className={`liquid-glass rounded-3xl p-8 flex flex-col justify-between space-y-6 cursor-pointer transition-all duration-300 ${activePlan === 'family' ? 'ring-2 ring-white/40' : ''}`}
                  >
                    <div className="space-y-4">
                      <span className="text-xs font-bold uppercase tracking-widest text-white/50">{t.tierFamilyTitle}</span>
                      <p className="text-4xl font-display font-black text-white">{t.tierFamilyPrice}</p>
                      <p className="text-xs text-white/60 leading-relaxed">{t.tierFamilyDesc}</p>
                      <div className="h-px bg-white/10 my-4"></div>
                      <ul className="space-y-2.5 text-xs text-white/80">
                        <li className="flex items-center gap-2"><Check size={14} className="text-emerald-400" /> {t.feature1} (5 Orang)</li>
                        <li className="flex items-center gap-2"><Check size={14} className="text-emerald-400" /> {t.feature2}</li>
                        <li className="flex items-center gap-2"><Check size={14} className="text-emerald-400" /> {t.feature3}</li>
                        <li className="flex items-center gap-2"><Check size={14} className="text-emerald-400" /> {t.feature4}</li>
                      </ul>
                    </div>
                    <button 
                      onClick={() => setPage(user ? 'dashboard' : 'register')}
                      className="w-full py-3 liquid-glass-pill rounded-full text-xs font-bold text-white hover:bg-white/20 transition"
                    >
                      {t.selectPlan}
                    </button>
                  </div>

                </div>
              </div>

            </div>
          )}

          {/* PAGE 2: LOG IN */}
          {page === 'login' && (
            <div className="py-12 flex justify-center">
              <div className="w-full max-w-md liquid-glass-strong rounded-[2.5rem] p-8 sm:p-10 space-y-6 shadow-2xl glass-border-gradient">
                
                <div className="text-center space-y-2">
                  <h1 className="font-display font-black text-3xl text-white">{t.welcomeBack}</h1>
                  <p className="text-xs text-white/60">{t.loginSubtitle}</p>
                </div>

                <form onSubmit={handleLogin} className="space-y-4">
                  <div className="space-y-1.5">
                    <label className="text-xs font-semibold text-white/80">{t.emailLabel} *</label>
                    <input 
                      type="email" 
                      required 
                      value={loginEmail}
                      onChange={(e) => setLoginEmail(e.target.value)}
                      placeholder="email@example.com"
                      className="w-full liquid-glass border border-white/20 focus:border-[#E8231A] rounded-2xl px-4 py-3 text-sm text-white focus:outline-none transition"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <label className="text-xs font-semibold text-white/80">{t.passwordLabel} *</label>
                    <input 
                      type="password" 
                      required 
                      value={loginPassword}
                      onChange={(e) => setLoginPassword(e.target.value)}
                      placeholder="******"
                      className="w-full liquid-glass border border-white/20 focus:border-[#E8231A] rounded-2xl px-4 py-3 text-sm text-white focus:outline-none transition"
                    />
                  </div>

                  <button 
                    type="submit"
                    className="w-full mt-2 py-3.5 bg-[#E8231A] hover:bg-red-600 text-white font-bold text-sm rounded-full shadow-xl shadow-red-950/40 hover:scale-105 active:scale-95 transition-all"
                  >
                    {t.login}
                  </button>
                </form>

                <div className="text-center pt-2">
                  <button 
                    onClick={() => setPage('register')}
                    className="text-xs font-medium text-white/60 hover:text-white transition"
                  >
                    {t.dontHaveAccount}
                  </button>
                </div>

              </div>
            </div>
          )}

          {/* PAGE 3: REGISTER */}
          {page === 'register' && (
            <div className="py-8 flex justify-center">
              <div className="w-full max-w-md liquid-glass-strong rounded-[2.5rem] p-8 sm:p-10 space-y-6 shadow-2xl glass-border-gradient">
                
                <div className="text-center space-y-2">
                  <h1 className="font-display font-black text-3xl text-white">{t.createAccount}</h1>
                  <p className="text-xs text-white/60">{t.registerSubtitle}</p>
                </div>

                <form onSubmit={handleRegister} className="space-y-4">
                  <div className="space-y-1.5">
                    <label className="text-xs font-semibold text-white/80">{t.fullNameLabel} *</label>
                    <input 
                      type="text" 
                      required 
                      value={regFullName}
                      onChange={(e) => setRegFullName(e.target.value)}
                      placeholder="Mohd Ali bin Kassim"
                      className="w-full liquid-glass border border-white/20 focus:border-[#E8231A] rounded-2xl px-4 py-3 text-sm text-white focus:outline-none transition"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <label className="text-xs font-semibold text-white/80">{t.emailLabel} *</label>
                    <input 
                      type="email" 
                      required 
                      value={regEmail}
                      onChange={(e) => setRegEmail(e.target.value)}
                      placeholder="ali.kassim@example.com"
                      className="w-full liquid-glass border border-white/20 focus:border-[#E8231A] rounded-2xl px-4 py-3 text-sm text-white focus:outline-none transition"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <label className="text-xs font-semibold text-white/80">{t.phoneLabel} *</label>
                    <input 
                      type="tel" 
                      required 
                      value={regPhone}
                      onChange={(e) => setRegPhone(e.target.value)}
                      placeholder="+60123456789"
                      className="w-full liquid-glass border border-white/20 focus:border-[#E8231A] rounded-2xl px-4 py-3 text-sm text-white focus:outline-none transition"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <label className="text-xs font-semibold text-white/80">{t.passwordLabel} *</label>
                    <input 
                      type="password" 
                      required 
                      value={regPassword}
                      onChange={(e) => setRegPassword(e.target.value)}
                      placeholder="Sekurang-kurangnya 6 aksara"
                      className="w-full liquid-glass border border-white/20 focus:border-[#E8231A] rounded-2xl px-4 py-3 text-sm text-white focus:outline-none transition"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <label className="text-xs font-semibold text-white/80">{t.confirmPasswordLabel} *</label>
                    <input 
                      type="password" 
                      required 
                      value={regConfirmPassword}
                      onChange={(e) => setRegConfirmPassword(e.target.value)}
                      placeholder="Ulang kata laluan"
                      className="w-full liquid-glass border border-white/20 focus:border-[#E8231A] rounded-2xl px-4 py-3 text-sm text-white focus:outline-none transition"
                    />
                  </div>

                  <button 
                    type="submit"
                    className="w-full mt-2 py-3.5 bg-[#E8231A] hover:bg-red-600 text-white font-bold text-sm rounded-full shadow-xl shadow-red-950/40 hover:scale-105 active:scale-95 transition-all"
                  >
                    {t.register}
                  </button>
                </form>

                <div className="text-center pt-2">
                  <button 
                    onClick={() => setPage('login')}
                    className="text-xs font-medium text-white/60 hover:text-white transition"
                  >
                    {t.alreadyHaveAccount}
                  </button>
                </div>

              </div>
            </div>
          )}

          {/* PAGE 4: DASHBOARD */}
          {page === 'dashboard' && profile && (
            <div className="space-y-10 py-4">
              
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch">
                
                {/* QR Panel Column */}
                <div className="lg:col-span-5 liquid-glass-strong rounded-[2.5rem] p-6 sm:p-8 flex flex-col items-center justify-between text-center space-y-6 shadow-2xl glass-border-gradient">
                  <h2 className="font-display font-extrabold text-xl text-white">{t.myQrCode}</h2>

                  {qrCodeDataUrl ? (
                    <div className="space-y-4 flex flex-col items-center">
                      <div className="bg-white p-4 rounded-3xl shadow-2xl border-4 border-white/30">
                        <img src={qrCodeDataUrl} alt="Jaga Medical Emergency QR Code" className="w-52 h-52 block rounded-xl" />
                      </div>
                      <p className="text-xs text-white/70 max-w-sm leading-relaxed">
                        {t.qrInstructions}
                      </p>
                    </div>
                  ) : (
                    <div className="w-52 h-52 liquid-glass animate-pulse rounded-2xl"></div>
                  )}

                  <div className="w-full space-y-3">
                    {qrCodeDataUrl && (
                      <a 
                        href={qrCodeDataUrl} 
                        download={`jaga-qr-${profile.id}.png`}
                        className="w-full py-3.5 bg-[#E8231A] hover:bg-red-600 text-white text-xs font-bold rounded-full flex items-center justify-center gap-2 shadow-lg hover:scale-105 transition duration-300"
                      >
                        <Download size={16} />
                        {t.downloadQr}
                      </a>
                    )}

                    <button 
                      onClick={handleCopyLink}
                      className="w-full py-3 liquid-glass-pill text-white/90 hover:text-white text-xs font-semibold rounded-full flex items-center justify-center gap-2 hover:scale-105 transition duration-300"
                    >
                      <Copy size={14} />
                      {t.copyEmergencyLink}
                    </button>
                  </div>

                </div>

                {/* Medical details Overview */}
                <div className="lg:col-span-7 liquid-glass-strong rounded-[2.5rem] p-6 sm:p-8 flex flex-col justify-between space-y-6 shadow-2xl glass-border-gradient">
                  
                  <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 border-b border-white/10 pb-5">
                    <div className="space-y-1">
                      <span className="text-[10px] tracking-widest font-mono font-bold text-[#E8231A] uppercase">Emergency Identity Card</span>
                      <h2 className="font-display font-extrabold text-2xl text-white tracking-tight">{user?.full_name}</h2>
                    </div>
                    <button 
                      onClick={() => setPage('edit')}
                      className="px-5 py-2.5 bg-[#E8231A]/20 hover:bg-[#E8231A]/30 border border-[#E8231A]/40 text-white text-xs font-bold rounded-full transition duration-300 flex items-center gap-2"
                    >
                      <Edit3 size={14} />
                      {t.editProfileBtn}
                    </button>
                  </div>

                  {/* Grid of Medical Data */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 py-2">
                    
                    <div className="space-y-1 liquid-glass p-4 rounded-2xl">
                      <p className="text-white/50 text-[10px] font-mono tracking-wider font-bold uppercase">{t.bloodTypeLabel}</p>
                      <p className="text-3xl font-display font-black text-[#E8231A]">{profile.blood_type}</p>
                    </div>

                    <div className="space-y-1 liquid-glass p-4 rounded-2xl">
                      <p className="text-white/50 text-[10px] font-mono tracking-wider font-bold uppercase">{t.organDonorLabel}</p>
                      <p className="text-sm font-semibold text-white flex items-center gap-1.5 mt-1">
                        <Heart size={16} className={profile.organ_donor ? "text-[#E8231A]" : "text-white/40"} />
                        {profile.organ_donor ? t.organDonorYes : t.organDonorNo}
                      </p>
                    </div>

                    <div className="sm:col-span-2 space-y-1">
                      <p className="text-white/60 text-xs font-semibold">{t.allergiesLabel}</p>
                      <p className="text-sm liquid-glass border-red-500/30 text-red-200 px-4 py-3 rounded-2xl font-medium min-h-[45px]">
                        {profile.allergies || t.noAllergies}
                      </p>
                    </div>

                    <div className="space-y-1">
                      <p className="text-white/60 text-xs font-semibold">{t.conditionsLabel}</p>
                      <p className="text-sm liquid-glass px-4 py-3 rounded-2xl text-white/80 min-h-[45px]">
                        {profile.conditions || t.noConditions}
                      </p>
                    </div>

                    <div className="space-y-1">
                      <p className="text-white/60 text-xs font-semibold">{t.medicationsLabel}</p>
                      <p className="text-sm liquid-glass px-4 py-3 rounded-2xl text-white/80 min-h-[45px]">
                        {profile.medications || t.noMedications}
                      </p>
                    </div>

                  </div>

                  {/* Emergency contacts summary */}
                  <div className="space-y-3 pt-2">
                    <p className="text-xs font-mono font-bold tracking-widest text-white/60 uppercase">{t.emergencyContactsTitle}</p>
                    {contacts.length === 0 ? (
                      <p className="text-xs text-amber-300 bg-amber-500/10 border border-amber-500/20 px-3 py-2 rounded-xl">
                        Anda belum mempunyai waris berdaftar! Sila tambah maklumat waris di bahagian Edit.
                      </p>
                    ) : (
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                        {contacts.map((contact, i) => (
                          <div key={contact.id || i} className="liquid-glass px-3.5 py-2.5 rounded-2xl text-xs space-y-1">
                            <span className="text-[10px] font-mono text-white/40 font-bold uppercase">Priority {contact.priority_order}</span>
                            <p className="font-semibold text-white truncate">{contact.name}</p>
                            <p className="text-white/60 text-[11px]">{contact.phone}</p>
                            <p className="text-[10px] text-[#E8231A] font-medium">{contact.relationship}</p>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                </div>

              </div>

              {/* Test QR Scan Action Panel */}
              <div className="liquid-glass-strong rounded-[2.5rem] p-6 sm:p-8 flex flex-col md:flex-row items-center justify-between gap-6 border border-[#E8231A]/40 glass-border-gradient">
                <div className="space-y-2 text-center md:text-left">
                  <h3 className="font-display font-extrabold text-xl text-white flex items-center gap-2 justify-center md:justify-start">
                    <ShieldAlert className="text-[#E8231A] animate-bounce" size={22} />
                    Sila Uji Kod QR Anda Sebelum Digunakan!
                  </h3>
                  <p className="text-xs sm:text-sm text-white/70 max-w-2xl">
                    Gunakan butang di bawah untuk membuka profil kecemasan awam anda. Ini akan merakam imbasan percubaan dan menghantar amaran SMS percubaan kepada waris terdekat.
                  </p>
                </div>
                <button 
                  onClick={handleTestScan}
                  className="w-full md:w-auto bg-[#E8231A] hover:bg-red-600 text-white font-bold text-xs px-8 py-4 rounded-full shadow-lg hover:scale-105 transition-all flex items-center justify-center gap-2 shrink-0"
                >
                  {t.testScanBtn}
                  <ExternalLink size={15} />
                </button>
              </div>

              {/* Scan History Log List */}
              <div className="liquid-glass-strong rounded-[2.5rem] p-6 sm:p-8 space-y-6 shadow-2xl glass-border-gradient">
                <div className="flex items-center gap-2.5 border-b border-white/10 pb-4">
                  <Clock size={20} className="text-white/60" />
                  <h3 className="font-display font-bold text-lg text-white">{t.scanHistory}</h3>
                </div>

                {scans.length === 0 ? (
                  <div className="text-center py-8 text-white/50 text-xs space-y-2">
                    <p>{t.noScans}</p>
                  </div>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse">
                      <thead>
                        <tr className="border-b border-white/10 text-[10px] font-mono text-white/40 uppercase tracking-widest">
                          <th className="pb-3">{t.scannedAt}</th>
                          <th className="pb-3">{t.location}</th>
                          <th className="pb-3 text-right">{t.smsStatus}</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-white/10 text-xs">
                        {scans.map((scan) => (
                          <tr key={scan.id} className="hover:bg-white/5">
                            <td className="py-3.5 font-mono text-white/80">
                              {new Date(scan.scanned_at).toLocaleString('ms-MY')}
                            </td>
                            <td className="py-3.5 text-white/60 truncate max-w-[200px]" title={scan.user_agent}>
                              IP: {scan.ip_address} <span className="text-[10px] text-white/40">({scan.user_agent.split(' ')[0]})</span>
                            </td>
                            <td className="py-3.5 text-right">
                              <span className={`inline-flex items-center gap-1 font-mono font-bold uppercase text-[10px] px-3 py-1 rounded-full ${scan.sms_sent ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30' : 'liquid-glass text-white/50'}`}>
                                {scan.sms_sent ? t.smsSent : t.smsNotSent}
                              </span>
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

          {/* PAGE 5: EDIT MEDICAL PROFILE */}
          {page === 'edit' && profile && (
            <div className="max-w-3xl mx-auto py-4">
              <form onSubmit={handleSaveProfile} className="space-y-8">
                
                <div className="flex items-center justify-between border-b border-white/10 pb-4">
                  <h1 className="font-display font-black text-2xl text-white">{t.editTitle}</h1>
                  <button 
                    type="button" 
                    onClick={() => setPage('dashboard')}
                    className="text-white/60 hover:text-white text-xs font-semibold"
                  >
                    {t.cancelBtn}
                  </button>
                </div>

                {/* SECTION: MEDICAL DETAILS */}
                <div className="liquid-glass-strong rounded-[2.5rem] p-6 sm:p-8 space-y-6 shadow-2xl glass-border-gradient">
                  <h3 className="font-display font-bold text-lg text-[#E8231A] border-b border-white/10 pb-2">
                    {t.medicalDetails}
                  </h3>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                    
                    {/* Blood Type */}
                    <div className="space-y-2">
                      <label className="text-xs font-semibold text-white/80">{t.bloodTypeLabel} *</label>
                      <select 
                        value={editBloodType}
                        onChange={(e) => setEditBloodType(e.target.value as Profile['blood_type'])}
                        className="w-full liquid-glass border border-white/20 focus:border-[#E8231A] rounded-2xl px-4 py-3 text-sm text-white focus:outline-none transition"
                      >
                        <option value="Unknown" className="bg-[#0A0F1A] text-white">Unknown / Tidak Diketahui</option>
                        <option value="A+" className="bg-[#0A0F1A] text-white">A+</option>
                        <option value="A-" className="bg-[#0A0F1A] text-white">A-</option>
                        <option value="B+" className="bg-[#0A0F1A] text-white">B+</option>
                        <option value="B-" className="bg-[#0A0F1A] text-white">B-</option>
                        <option value="AB+" className="bg-[#0A0F1A] text-white">AB+</option>
                        <option value="AB-" className="bg-[#0A0F1A] text-white">AB-</option>
                        <option value="O+" className="bg-[#0A0F1A] text-white">O+</option>
                        <option value="O-" className="bg-[#0A0F1A] text-white">O-</option>
                      </select>
                    </div>

                    {/* Registered Organ Donor? */}
                    <div className="space-y-2 flex flex-col justify-end pb-3.5">
                      <label className="flex items-center gap-3 cursor-pointer text-white/80 hover:text-white select-none">
                        <input 
                          type="checkbox" 
                          checked={editOrganDonor}
                          onChange={(e) => setEditOrganDonor(e.target.checked)}
                          className="w-5 h-5 liquid-glass text-[#E8231A] rounded-lg focus:ring-1 focus:ring-[#E8231A]"
                        />
                        <span className="text-xs font-semibold">{t.organDonorLabel}</span>
                      </label>
                    </div>

                    {/* Allergies */}
                    <div className="md:col-span-2 space-y-2">
                      <label className="text-xs font-semibold text-white/80 flex items-center gap-1">
                        {t.allergiesLabel} * 
                        <span className="text-[10px] text-[#E8231A] font-medium">(Penting untuk First Responder)</span>
                      </label>
                      <textarea 
                        value={editAllergies}
                        onChange={(e) => setEditAllergies(e.target.value)}
                        placeholder={t.allergiesPlaceholder}
                        rows={3}
                        className="w-full liquid-glass border border-white/20 focus:border-[#E8231A] rounded-2xl px-4 py-3 text-sm text-white focus:outline-none transition font-sans"
                      />
                    </div>

                    {/* Chronic conditions */}
                    <div className="space-y-2">
                      <label className="text-xs font-semibold text-white/80">{t.conditionsLabel}</label>
                      <textarea 
                        value={editConditions}
                        onChange={(e) => setEditConditions(e.target.value)}
                        placeholder={t.conditionsPlaceholder}
                        rows={3}
                        className="w-full liquid-glass border border-white/20 focus:border-[#E8231A] rounded-2xl px-4 py-3 text-sm text-white focus:outline-none transition font-sans"
                      />
                    </div>

                    {/* Medications */}
                    <div className="space-y-2">
                      <label className="text-xs font-semibold text-white/80">{t.medicationsLabel}</label>
                      <textarea 
                        value={editMedications}
                        onChange={(e) => setEditMedications(e.target.value)}
                        placeholder={t.medicationsPlaceholder}
                        rows={3}
                        className="w-full liquid-glass border border-white/20 focus:border-[#E8231A] rounded-2xl px-4 py-3 text-sm text-white focus:outline-none transition font-sans"
                      />
                    </div>

                    {/* Doctor Contact */}
                    <div className="md:col-span-2 space-y-2">
                      <label className="text-xs font-semibold text-white/80">{t.doctorContactLabel}</label>
                      <input 
                        type="text"
                        value={editDoctorContact}
                        onChange={(e) => setEditDoctorContact(e.target.value)}
                        placeholder="Contoh: Dr. Hazim (Klinik Kesihatan Kampung Baru) - +603-26914444"
                        className="w-full liquid-glass border border-white/20 focus:border-[#E8231A] rounded-2xl px-4 py-3 text-sm text-white focus:outline-none transition"
                      />
                    </div>

                  </div>
                </div>

                {/* SECTION: EMERGENCY CONTACTS */}
                <div className="liquid-glass-strong rounded-[2.5rem] p-6 sm:p-8 space-y-6 shadow-2xl glass-border-gradient">
                  <div className="border-b border-white/10 pb-2 flex items-center justify-between">
                    <h3 className="font-display font-bold text-lg text-white">
                      {t.emergencyContactsTitle}
                    </h3>
                    <span className="text-[10px] font-mono font-bold uppercase text-white/40">Maksimum 3 Waris</span>
                  </div>

                  <div className="space-y-6 divide-y divide-white/10">
                    {editContacts.map((contact, index) => (
                      <div key={index} className={`space-y-4 ${index > 0 ? 'pt-6' : ''}`}>
                        <span className="text-xs font-mono font-bold tracking-wider text-white/50">WARIS #{index + 1}</span>
                        
                        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                          <div className="space-y-1.5">
                            <label className="text-[11px] font-semibold text-white/70">{t.contactName} *</label>
                            <input 
                              type="text" 
                              placeholder="Cth: Siti Aminah"
                              value={contact.name}
                              onChange={(e) => {
                                const newC = [...editContacts];
                                newC[index].name = e.target.value;
                                setEditContacts(newC);
                              }}
                              className="w-full liquid-glass border border-white/20 focus:border-[#E8231A] rounded-xl px-3 py-2 text-xs text-white focus:outline-none transition"
                            />
                          </div>

                          <div className="space-y-1.5">
                            <label className="text-[11px] font-semibold text-white/70">{t.contactPhone} *</label>
                            <input 
                              type="tel" 
                              placeholder="Cth: +60172345678"
                              value={contact.phone}
                              onChange={(e) => {
                                const newC = [...editContacts];
                                newC[index].phone = e.target.value;
                                setEditContacts(newC);
                              }}
                              className="w-full liquid-glass border border-white/20 focus:border-[#E8231A] rounded-xl px-3 py-2 text-xs text-white focus:outline-none transition"
                            />
                          </div>

                          <div className="space-y-1.5">
                            <label className="text-[11px] font-semibold text-white/70">{t.contactRelationship} *</label>
                            <input 
                              type="text" 
                              placeholder="Cth: Isteri / Ibu / Bapa"
                              value={contact.relationship}
                              onChange={(e) => {
                                const newC = [...editContacts];
                                newC[index].relationship = e.target.value;
                                setEditContacts(newC);
                              }}
                              className="w-full liquid-glass border border-white/20 focus:border-[#E8231A] rounded-xl px-3 py-2 text-xs text-white focus:outline-none transition"
                            />
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                {/* ACTION BUTTONS */}
                <div className="flex flex-col sm:flex-row items-center gap-4">
                  <button 
                    type="submit"
                    className="w-full bg-[#E8231A] hover:bg-red-600 text-white font-bold text-base py-4 rounded-full shadow-xl hover:scale-105 active:scale-95 transition-all flex items-center justify-center gap-2"
                  >
                    {t.saveBtn}
                  </button>
                  <button 
                    type="button"
                    onClick={() => setPage('dashboard')}
                    className="w-full sm:w-1/3 liquid-glass-pill text-white/70 hover:text-white py-4 rounded-full transition text-sm font-semibold"
                  >
                    {t.cancelBtn}
                  </button>
                </div>

              </form>
            </div>
          )}

          {/* PAGE 6: PUBLIC EMERGENCY RESPONSE PAGE */}
          {page === 'emergency' && viewingProfile && (
            <div className="max-w-2xl mx-auto space-y-8 py-2">
              
              {/* Return to Home Portal link for first responders / testers */}
              <div className="flex justify-between items-center px-2">
                <button 
                  onClick={() => {
                    window.history.pushState({}, '', '/');
                    setPage('home');
                  }}
                  className="text-xs text-white/70 hover:text-white flex items-center gap-1.5 liquid-glass-pill px-4 py-2 rounded-full transition"
                >
                  <ArrowRight size={14} className="rotate-180 text-[#E8231A]" />
                  <span>Portal Jaga.my</span>
                </button>

                <button 
                  onClick={toggleLanguage}
                  className="text-xs text-white/70 hover:text-white flex items-center gap-1.5 liquid-glass-pill px-3.5 py-2 rounded-full transition"
                >
                  <Globe size={14} className="text-[#E8231A]" />
                  <span>{lang.toUpperCase()}</span>
                </button>
              </div>

              {/* Emergency Visual Banner */}
              <div className="bg-[#E8231A] text-white p-6 rounded-[2.5rem] text-center space-y-3 shadow-2xl relative overflow-hidden">
                <div className="flex items-center justify-center gap-2">
                  <ShieldAlert size={28} className="animate-pulse" />
                  <h1 className="font-display font-black text-xl sm:text-2xl tracking-widest uppercase">
                    {t.emergencyHeader}
                  </h1>
                </div>

                {viewingUser && (
                  <p className="text-2xl font-black tracking-tight bg-white text-slate-900 px-6 py-2.5 rounded-full inline-block max-w-full truncate shadow-lg">
                    {viewingUser.full_name}
                  </p>
                )}

                {/* SMS Dispatch State Indicator */}
                <div className="bg-black/25 p-3 rounded-2xl text-xs space-y-1 inline-block w-full backdrop-blur-md">
                  <span className="font-mono text-[10px] font-bold uppercase tracking-wider block text-red-200">
                    {t.alertStatusTitle}
                  </span>
                  {scanStatus.sending ? (
                    <span className="flex items-center justify-center gap-2 font-semibold text-white">
                      <div className="w-3.5 h-3.5 border-2 border-white border-t-transparent rounded-full animate-spin"></div>
                      {t.alertStatusSending}
                    </span>
                  ) : scanStatus.cooldown ? (
                    <span className="font-medium text-slate-200 flex items-center justify-center gap-1.5 bg-black/40 py-1.5 px-3 rounded-xl border border-white/10 text-center">
                      <Clock size={14} className="text-amber-300 shrink-0" />
                      <span>{t.cooldownNotice}</span>
                    </span>
                  ) : scanStatus.sent ? (
                    <span className="font-semibold text-emerald-300 flex items-center justify-center gap-1.5">
                      <CheckCircle size={14} className="animate-bounce text-emerald-400" />
                      {t.alertStatusSent}
                    </span>
                  ) : (
                    <span className="font-semibold text-slate-300">{scanStatus.message || 'SMS Offline Simulation'}</span>
                  )}
                </div>

              </div>

              {/* CRITICAL CORE MEDICAL DATA CARD */}
              <div className="bg-white rounded-[2.5rem] shadow-2xl border-4 border-[#E8231A] overflow-hidden text-slate-900">
                
                {/* BLOOD TYPE */}
                <div className="bg-red-50/50 border-b-2 border-slate-100 p-8 text-center space-y-1">
                  <span className="text-[11px] font-mono font-black text-slate-500 tracking-wider uppercase">
                    {t.bloodTypeHeader}
                  </span>
                  <p className="text-8xl font-display font-black text-[#E8231A] tracking-tighter leading-none">
                    {viewingProfile.blood_type}
                  </p>
                </div>

                <div className="p-6 sm:p-8 space-y-6">
                  
                  {/* ALLERGIES */}
                  <div className="bg-red-50 border-2 border-red-200 p-5 rounded-2xl space-y-1.5">
                    <span className="text-[10px] font-mono font-black text-[#E8231A] tracking-wider uppercase">
                      {t.allergiesHeader}
                    </span>
                    <p className="text-xl font-black text-[#E8231A] leading-relaxed select-all">
                      {viewingProfile.allergies || t.noAllergies}
                    </p>
                  </div>

                  {/* Conditions */}
                  <div className="border-b border-slate-100 pb-4 space-y-1">
                    <span className="text-[10px] font-mono font-bold text-slate-400 tracking-wider uppercase">
                      {t.conditionsHeader}
                    </span>
                    <p className="text-base text-slate-900 font-bold leading-relaxed">
                      {viewingProfile.conditions || t.noConditions}
                    </p>
                  </div>

                  {/* Medications */}
                  <div className="border-b border-slate-100 pb-4 space-y-1">
                    <span className="text-[10px] font-mono font-bold text-slate-400 tracking-wider uppercase">
                      {t.medicationsHeader}
                    </span>
                    <p className="text-base text-slate-800 font-semibold leading-relaxed">
                      {viewingProfile.medications || t.noMedications}
                    </p>
                  </div>

                  {/* Organ Donor status */}
                  <div className="flex items-center gap-2 bg-slate-50 px-4 py-3 rounded-2xl border border-slate-100">
                    <Heart size={18} className={viewingProfile.organ_donor ? "text-[#E8231A] fill-[#E8231A]" : "text-slate-300"} />
                    <span className="text-xs font-bold text-slate-800">
                      {viewingProfile.organ_donor ? t.organDonorYes : t.organDonorNo}
                    </span>
                  </div>

                  {/* Doctor Contact */}
                  {viewingProfile.doctor_contact && (
                    <div className="bg-slate-50 p-4 rounded-2xl border border-slate-100 space-y-1">
                      <span className="text-[10px] font-mono font-bold text-slate-400 uppercase">
                        {t.doctorContactHeader}
                      </span>
                      <p className="text-xs font-semibold text-slate-800">{viewingProfile.doctor_contact}</p>
                    </div>
                  )}

                </div>
              </div>

              {/* EMERGENCY CONTACTS */}
              <div className="space-y-4">
                <span className="text-xs font-mono font-black tracking-widest text-[#E8231A] uppercase block text-center">
                  {t.emergencyContactsHeader}
                </span>

                {viewingContacts.length === 0 ? (
                  <div className="bg-white p-6 rounded-3xl border border-slate-200 text-center text-sm font-semibold text-slate-500">
                    Tiada waris didaftarkan / No emergency contacts registered.
                  </div>
                ) : (
                  <div className="space-y-3">
                    {viewingContacts.map((contact, index) => {
                      const cleanPhone = contact.phone.replace(/[^\d+]/g, '');
                      const waPhone = cleanPhone.replace(/^\+/, '');
                      return (
                        <div 
                          key={contact.id || index}
                          className="w-full bg-white border-2 border-slate-200 py-4 px-6 rounded-3xl flex items-center justify-between text-slate-900 shadow-lg"
                        >
                          <div className="space-y-1 text-left">
                            <span className="text-[9px] font-mono font-bold text-[#E8231A] uppercase">
                              Waris {index + 1} ({contact.relationship})
                            </span>
                            <h4 className="text-base font-black tracking-tight">{contact.name}</h4>
                            <p className="text-xs text-slate-500 font-mono font-semibold">{contact.phone}</p>
                          </div>
                          
                          <div className="flex items-center gap-2 shrink-0">
                            <a 
                              href={`https://wa.me/${waPhone}?text=KECEMASAN:%20Salam,%20profil%20kecemasan%20Jaga%20untuk%20${encodeURIComponent(viewingUser?.full_name || 'penunggang')}%20telah%20diimbas.`}
                              target="_blank"
                              rel="noreferrer"
                              className="bg-emerald-600 hover:bg-emerald-500 text-white px-3.5 py-3 rounded-full text-xs font-bold shadow-md transition hover:scale-105 flex items-center gap-1"
                              title="WhatsApp Waris"
                            >
                              WhatsApp
                            </a>
                            <a 
                              href={`tel:${cleanPhone}`}
                              className="bg-[#E8231A] hover:bg-red-600 text-white p-3.5 rounded-full shadow-md hover:scale-105 transition"
                              title={t.tapToCall}
                            >
                              <PhoneCall size={18} />
                            </a>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Instructions for First Responders */}
              <div className="bg-white/80 backdrop-blur-md border border-slate-200 p-5 rounded-3xl space-y-2 text-slate-700 text-xs text-center font-sans">
                <p className="font-bold text-slate-900 uppercase tracking-wider">{t.firstResponderHeading}</p>
                <p>Sila simpan rekod kecemasan ini jika perlu. Hubungi Hospital kecemasan (999) dengan segera.</p>
              </div>

              {/* Public Footer */}
              <p className="text-white/60 font-semibold tracking-wider text-xs text-center pt-4">
                {t.poweredBy}
              </p>

            </div>
          )}

        </main>

        {/* Global Footer */}
        {page !== 'emergency' && (
          <footer className="liquid-glass border-t border-white/10 py-8 mt-16 text-center text-xs text-white/50 font-medium">
            <div className="max-w-7xl mx-auto px-4 space-y-3">
              <p className="text-white font-display font-extrabold text-sm tracking-tight flex items-center justify-center gap-2">
                <span className="bg-[#E8231A] text-white px-2 py-0.5 rounded text-xs font-black">J</span>
                JAGA MALAYSIA
              </p>
              <p>Copyright © 2026 Jaga.my — Emergency Medical Identity & Contact Tags for Motorcyclists. Made in Malaysia.</p>
            </div>
          </footer>
        )}

      </div>

    </div>
  );
}
