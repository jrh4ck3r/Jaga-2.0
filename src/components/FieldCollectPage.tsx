import React, { useState, useEffect, useRef } from 'react';
import { 
  ShieldAlert, 
  UserCheck, 
  MapPin, 
  PhoneCall, 
  Heart, 
  CheckCircle2, 
  AlertTriangle, 
  Lock, 
  HardHat, 
  Truck, 
  Globe, 
  ArrowRight,
  Sparkles,
  RefreshCw
} from 'lucide-react';
import { getT, Language } from '../lib/translations';
import { Organization } from '../types';

interface FieldCollectPageProps {
  organizationId: string;
  lang: Language;
  onToggleLanguage: () => void;
  onBackToHome: () => void;
}

export function FieldCollectPage({
  organizationId,
  lang,
  onToggleLanguage,
  onBackToHome
}: FieldCollectPageProps) {
  const t = getT(lang);
  const workerInputRef = useRef<HTMLInputElement>(null);

  // Authentication gate state
  // Saved field access code for this org
  const [fieldAccessCode, setFieldAccessCode] = useState<string>(() => {
    return sessionStorage.getItem(`jaga_field_code_${organizationId}`) || '';
  });

  // Authentication gate state
  const [isAuthenticated, setIsAuthenticated] = useState<boolean>(() => {
    return !!sessionStorage.getItem(`jaga_field_code_${organizationId}`);
  });
  const [accessCodeInput, setAccessCodeInput] = useState<string>('');
  const [authError, setAuthError] = useState<string>('');

  // Org data state
  const [org, setOrg] = useState<Organization | null>(null);
  const [isLoadingOrg, setIsLoadingOrg] = useState<boolean>(true);
  const [orgError, setOrgError] = useState<string>('');

  // Persistent collector name
  const [collectedBy, setCollectedBy] = useState<string>(() => {
    return localStorage.getItem('jaga_field_collector') || '';
  });

  // Worker form fields
  const [fullName, setFullName] = useState<string>('');
  const [workerPhone, setWorkerPhone] = useState<string>('');
  const [bloodType, setBloodType] = useState<string>('Unknown');
  const [allergies, setAllergies] = useState<string>('');
  const [conditions, setConditions] = useState<string>('');
  const [medications, setMedications] = useState<string>('');
  const [emergencyContactName, setEmergencyContactName] = useState<string>('');
  const [emergencyContactPhone, setEmergencyContactPhone] = useState<string>('');
  const [emergencyContactRel, setEmergencyContactRel] = useState<string>('');
  const [safetyOfficerName, setSafetyOfficerName] = useState<string>('');
  const [safetyOfficerPhone, setSafetyOfficerPhone] = useState<string>('');
  const [siteLocation, setSiteLocation] = useState<string>('');
  const [equipmentOperated, setEquipmentOperated] = useState<string>('');
  const [vehicleType, setVehicleType] = useState<string>('');
  const [vehiclePlate, setVehiclePlate] = useState<string>('');
  const [consentConfirmed, setConsentConfirmed] = useState<boolean>(false);
  const [contactConsentConfirmed, setContactConsentConfirmed] = useState<boolean>(false);

  // Submission status
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const [successBanner, setSuccessBanner] = useState<string>('');
  const [errorMessage, setErrorMessage] = useState<string>('');
  const [entryCount, setEntryCount] = useState<number>(() => {
    const saved = sessionStorage.getItem(`jaga_fc_count_${organizationId}`);
    return saved ? parseInt(saved, 10) : 0;
  });

  // Load organization details if code already saved
  useEffect(() => {
    const fetchOrg = async () => {
      if (!organizationId) {
        setOrgError(lang === 'bm' ? 'ID Organisasi tidak ditemui.' : 'Organization ID missing.');
        setIsLoadingOrg(false);
        return;
      }

      const existingCode = sessionStorage.getItem(`jaga_field_code_${organizationId}`);
      if (!existingCode) {
        setIsLoadingOrg(false);
        return;
      }

      setIsLoadingOrg(true);
      try {
        const res = await fetch(`/api/organizations/${organizationId}/field-info?code=${encodeURIComponent(existingCode)}`, { cache: 'no-store' });
        if (res.ok) {
          const data = await res.json();
          if (data.success && data.organization) {
            setOrg(data.organization);
            setIsAuthenticated(true);
          } else {
            sessionStorage.removeItem(`jaga_field_code_${organizationId}`);
            setIsAuthenticated(false);
            setOrgError(data.error || (lang === 'bm' ? 'Organisasi tidak sah.' : 'Invalid organization.'));
          }
        } else {
          sessionStorage.removeItem(`jaga_field_code_${organizationId}`);
          setIsAuthenticated(false);
        }
      } catch (err) {
        console.error('Failed to load org for field collect:', err);
        setOrgError(lang === 'bm' ? 'Ralat rangkaian.' : 'Network error.');
      } finally {
        setIsLoadingOrg(false);
      }
    };

    fetchOrg();
  }, [organizationId, lang]);

  // Handle password gate submit with real server-side validation
  const handleAuthSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanCode = accessCodeInput.trim().toUpperCase();
    if (!cleanCode) {
      setAuthError(lang === 'bm' ? 'Sila masukkan kod akses organisasi anda.' : 'Please enter your organization access code.');
      return;
    }

    setAuthError('');
    setIsLoadingOrg(true);
    try {
      const res = await fetch(`/api/organizations/${organizationId}/field-info?code=${encodeURIComponent(cleanCode)}`, { cache: 'no-store' });
      const data = await res.json().catch(() => null);

      if (res.ok && data?.success && data?.organization) {
        sessionStorage.setItem(`jaga_field_code_${organizationId}`, cleanCode);
        setFieldAccessCode(cleanCode);
        setOrg(data.organization);
        setIsAuthenticated(true);
        setAuthError('');
        setTimeout(() => workerInputRef.current?.focus(), 150);
      } else {
        setAuthError(lang === 'bm' ? 'Kod akses tidak sah atau organisasi tidak dijumpai.' : 'Invalid access code or organization not found.');
      }
    } catch (err) {
      setAuthError(lang === 'bm' ? 'Ralat rangkaian. Sila cuba lagi.' : 'Network error. Please try again.');
    } finally {
      setIsLoadingOrg(false);
    }
  };

  // Handle collector name change and persist
  const handleCollectorChange = (val: string) => {
    setCollectedBy(val);
    localStorage.setItem('jaga_field_collector', val);
  };

  // Reset form for next worker while retaining session values
  const resetFormForNextWorker = () => {
    setFullName('');
    setWorkerPhone('');
    setBloodType('Unknown');
    setAllergies('');
    setConditions('');
    setMedications('');
    setEmergencyContactName('');
    setEmergencyContactPhone('');
    setEmergencyContactRel('');
    // Notice: we can retain safety officer and site location as defaults for convenience if the user wishes,
    // but clearing worker personal fields is essential.
    setVehiclePlate('');
    setEquipmentOperated('');
    setConsentConfirmed(false);
    setContactConsentConfirmed(false);
    setTimeout(() => workerInputRef.current?.focus(), 100);
  };

  // Handle form submission
  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage('');

    if (!collectedBy.trim()) {
      setErrorMessage(lang === 'bm' ? 'Sila masukkan nama pengumpul.' : 'Please enter collected by name.');
      return;
    }

    if (!fullName.trim()) {
      setErrorMessage(lang === 'bm' ? 'Sila masukkan nama penuh pekerja.' : 'Please enter worker full name.');
      return;
    }

    if (!emergencyContactName.trim() || !emergencyContactPhone.trim()) {
      setErrorMessage(lang === 'bm' ? 'Nama dan nombor telefon hubungan kecemasan wajib diisi.' : 'Emergency contact name and phone number are both required.');
      return;
    }

    if (!safetyOfficerPhone.trim()) {
      setErrorMessage(lang === 'bm' ? 'Nombor telefon pegawai keselamatan tapak (Safety Officer) wajib diisi.' : 'Site safety officer phone number is required.');
      return;
    }

    if (!consentConfirmed) {
      setErrorMessage(lang === 'bm' ? 'Persetujuan lisan pekerja wajib disahkan.' : 'Worker verbal consent is required.');
      return;
    }

    if (!contactConsentConfirmed) {
      setErrorMessage(lang === 'bm' ? 'Persetujuan perkongsian maklumat hubungan kecemasan dan pegawai keselamatan wajib disahkan.' : 'Confirmation of permission to share emergency contact and safety officer details is required.');
      return;
    }

    setIsSubmitting(true);
    try {
      const codeToSend = fieldAccessCode || sessionStorage.getItem(`jaga_field_code_${organizationId}`) || '';
      const payload = {
        organization_id: organizationId,
        field_access_code: codeToSend,
        collected_by: collectedBy.trim(),
        full_name: fullName.trim(),
        worker_phone: workerPhone.trim() || null,
        blood_type: bloodType,
        allergies: allergies.trim(),
        conditions: conditions.trim(),
        medications: medications.trim(),
        emergency_contact_name: emergencyContactName.trim(),
        emergency_contact_phone: emergencyContactPhone.trim(),
        emergency_contact_relationship: emergencyContactRel.trim(),
        safety_officer_name: safetyOfficerName.trim(),
        safety_officer_phone: safetyOfficerPhone.trim(),
        site_location: siteLocation.trim(),
        equipment_operated: equipmentOperated.trim(),
        vehicle_type: vehicleType.trim(),
        vehicle_plate: vehiclePlate.trim(),
        consent_confirmed: true,
        contact_consent_confirmed: true
      };

      const res = await fetch('/api/field-collections', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });

      const data = await res.json();
      if (res.ok && data.success) {
        const submittedName = fullName.trim();
        const nextCount = entryCount + 1;
        setEntryCount(nextCount);
        sessionStorage.setItem(`jaga_fc_count_${organizationId}`, nextCount.toString());

        setSuccessBanner(
          lang === 'bm'
            ? `Berjaya! Rekod "${submittedName}" disimpan ke barisan semakan (Pending).`
            : `Success! Record for "${submittedName}" saved to review queue (Pending).`
        );
        resetFormForNextWorker();
        window.scrollTo({ top: 0, behavior: 'smooth' });
      } else {
        setErrorMessage(data.error || (lang === 'bm' ? 'Gagal menyimpan rekod pekerja.' : 'Failed to save record.'));
      }
    } catch (err) {
      console.error('Submit field collect error:', err);
      setErrorMessage(lang === 'bm' ? 'Ralat pelayan semasa menghantar.' : 'Server error during submission.');
    } finally {
      setIsSubmitting(false);
    }
  };

  // If not authenticated via shared pass-gate
  if (!isAuthenticated) {
    return (
      <div className="min-h-screen bg-transparent text-white flex flex-col justify-center items-center px-4 py-12">
        <div className="max-w-md w-full liquid-glass-strong rounded-3xl p-8 border border-white/20 shadow-2xl text-center space-y-6">
          <div className="w-16 h-16 rounded-2xl bg-[#FF2A2A]/20 text-[#FF2A2A] flex items-center justify-center mx-auto border border-[#FF2A2A]/30">
            <Lock size={30} />
          </div>

          <div className="space-y-2">
            <span className="text-[10px] font-mono font-black text-amber-400 uppercase tracking-widest px-3 py-1 rounded-full bg-amber-500/10 border border-amber-500/20">
              Jaga Field Collector Portal
            </span>
            <h2 className="text-2xl font-black text-white tracking-tight">
              {lang === 'bm' ? 'Akses Pengumpulan Tapak' : 'Worksite Collection Access'}
            </h2>
            <p className="text-xs text-white/70 leading-relaxed">
              {lang === 'bm'
                ? 'Portal ini dikhaskan untuk kegunaan dalaman pasukan Jaga. Sila masukkan kod laluan akses petugas.'
                : 'This portal is restricted to Jaga internal team members. Please enter your shared access code.'}
            </p>
          </div>

          <form onSubmit={handleAuthSubmit} className="space-y-4 text-left">
            <div className="space-y-1.5">
              <label className="text-[11px] font-mono text-white/70 uppercase">
                {lang === 'bm' ? 'Kod Laluan Akses' : 'Access Code'}
              </label>
              <input
                type="password"
                value={accessCodeInput}
                onChange={(e) => setAccessCodeInput(e.target.value)}
                placeholder="cth. jaga2026"
                className="w-full bg-slate-900/90 border border-white/20 rounded-2xl py-3.5 px-4 text-sm text-white placeholder-white/30 focus:outline-none focus:border-[#FF2A2A] transition"
                autoFocus
              />
            </div>

            {authError && (
              <p className="text-xs text-red-400 font-semibold text-center">{authError}</p>
            )}

            <button
              type="submit"
              className="w-full bg-[#FF2A2A] hover:bg-red-600 text-white font-bold text-sm py-3.5 rounded-2xl shadow-xl transition"
            >
              {lang === 'bm' ? 'Buka Borang Pengumpulan' : 'Unlock Collection Form'}
            </button>
          </form>

          <div className="pt-2 border-t border-white/10 flex justify-between items-center text-xs text-white/50">
            <button onClick={onBackToHome} className="hover:text-white transition">
              {lang === 'bm' ? 'Kembali ke Jaga' : 'Back to Jaga'}
            </button>
            <button onClick={onToggleLanguage} className="hover:text-white flex items-center gap-1">
              <Globe size={13} /> {lang.toUpperCase()}
            </button>
          </div>
        </div>
      </div>
    );
  }

  // Loading or Error State for Org
  if (isLoadingOrg) {
    return (
      <div className="min-h-screen bg-transparent text-white flex items-center justify-center">
        <div className="text-center space-y-3">
          <RefreshCw size={28} className="animate-spin text-[#FF2A2A] mx-auto" />
          <p className="text-xs font-mono text-white/70 uppercase tracking-widest">
            {lang === 'bm' ? 'Memuatkan Maklumat Organisasi...' : 'Loading Organization Info...'}
          </p>
        </div>
      </div>
    );
  }

  if (orgError || !org) {
    return (
      <div className="min-h-screen bg-transparent text-white flex items-center justify-center p-4">
        <div className="max-w-md w-full liquid-glass rounded-3xl p-8 border border-red-500/30 text-center space-y-4">
          <AlertTriangle size={36} className="text-red-400 mx-auto" />
          <h2 className="text-xl font-bold text-white">{lang === 'bm' ? 'Ralat Organisasi' : 'Organization Error'}</h2>
          <p className="text-xs text-white/70">{orgError}</p>
          <button
            onClick={onBackToHome}
            className="liquid-glass hover:bg-white/10 px-5 py-2.5 rounded-2xl text-xs font-bold text-white transition"
          >
            {lang === 'bm' ? 'Kembali ke Laman Utama' : 'Return to Home'}
          </button>
        </div>
      </div>
    );
  }

  const isConstruction = org.category === 'construction_heavy_machinery';
  const isFleet = org.category === 'fleet_gig_logistics';

  return (
    <div className="min-h-screen bg-transparent text-white selection:bg-[#FF2A2A] selection:text-white pb-16">
      {/* Top Mobile-First Header Bar */}
      <header className="sticky top-0 z-30 liquid-glass border-b border-white/10 backdrop-blur-xl px-4 py-3">
        <div className="max-w-xl mx-auto flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-[#FF2A2A] flex items-center justify-center text-white font-black text-sm shadow-md">
              J
            </div>
            <div>
              <div className="flex items-center gap-1.5">
                <span className="text-xs font-black tracking-tight text-white">{org.name}</span>
                <span className="text-[9px] font-mono font-bold uppercase px-2 py-0.5 rounded-full bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">
                  {isConstruction ? (lang === 'bm' ? 'Pembinaan' : 'Construction') : isFleet ? (lang === 'bm' ? 'Logistik' : 'Fleet') : (lang === 'bm' ? 'Korporat' : 'Corporate')}
                </span>
              </div>
              <p className="text-[10px] text-white/50 font-mono">
                {lang === 'bm' ? 'Kemasukan Data Lapangan' : 'Worksite Field Entry'} | {entryCount} {lang === 'bm' ? 'rekod sesi ini' : 'records this session'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={onToggleLanguage}
              className="text-xs text-white/80 hover:text-white px-2.5 py-1.5 rounded-xl liquid-glass border border-white/10 flex items-center gap-1 transition"
            >
              <Globe size={13} className="text-[#FF2A2A]" />
              <span className="font-mono font-bold text-[11px]">{lang.toUpperCase()}</span>
            </button>
          </div>
        </div>
      </header>

      {/* Main Container */}
      <main className="max-w-xl mx-auto px-4 pt-6 space-y-6">
        {/* Rapid Data Entry Banner */}
        <div className="liquid-glass rounded-3xl p-5 border border-white/10 space-y-2">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2 text-xs font-mono font-bold text-amber-400 uppercase tracking-wider">
              {isConstruction ? <HardHat size={16} /> : isFleet ? <Truck size={16} /> : <UserCheck size={16} />}
              <span>{t.fieldCollectTitle}</span>
            </div>
            <span className="text-[10px] font-mono text-white/40">1-2 min / worker</span>
          </div>
          <p className="text-xs text-white/70 leading-relaxed">
            {t.fieldCollectSubtitle}
          </p>
        </div>

        {/* Success Banner */}
        {successBanner && (
          <div className="bg-emerald-500/15 border-2 border-emerald-500/40 rounded-3xl p-4 flex items-start gap-3 shadow-lg animate-in fade-in duration-300">
            <CheckCircle2 size={20} className="text-emerald-400 shrink-0 mt-0.5" />
            <div className="space-y-1">
              <h4 className="text-xs font-black text-emerald-300 uppercase tracking-wider">
                {lang === 'bm' ? 'Berjaya Disimpan' : 'Record Saved'}
              </h4>
              <p className="text-xs text-white/90 leading-relaxed">{successBanner}</p>
            </div>
          </div>
        )}

        {/* Error Banner */}
        {errorMessage && (
          <div className="bg-red-500/15 border-2 border-red-500/40 rounded-3xl p-4 flex items-start gap-3 shadow-lg">
            <AlertTriangle size={20} className="text-red-400 shrink-0 mt-0.5" />
            <div className="space-y-1">
              <h4 className="text-xs font-black text-red-300 uppercase tracking-wider">
                {lang === 'bm' ? 'Sila Semak' : 'Attention'}
              </h4>
              <p className="text-xs text-white/90 leading-relaxed">{errorMessage}</p>
            </div>
          </div>
        )}

        {/* THE FAST ENTRY FORM */}
        <form onSubmit={handleSubmit} className="space-y-6">
          {/* Section 0: Field Collector Name (Persistent) */}
          <div className="liquid-glass-strong rounded-3xl p-5 border border-white/15 space-y-2">
            <label className="text-[11px] font-mono font-bold text-amber-400 uppercase tracking-wider block">
              {t.fieldCollectorName} *
            </label>
            <input
              type="text"
              value={collectedBy}
              onChange={(e) => handleCollectorChange(e.target.value)}
              placeholder={t.fieldCollectorPlaceholder}
              className="w-full bg-slate-900/90 border border-white/20 rounded-2xl py-3 px-4 text-sm text-white placeholder-white/30 focus:outline-none focus:border-amber-400 transition"
              required
            />
            <p className="text-[10px] text-white/50">
              {lang === 'bm'
                ? 'Nama ini disimpan automatik dalam pelayar untuk sesi ini.'
                : 'Saved automatically across entries in this session.'}
            </p>
          </div>

          {/* Section 1: Worker Core Identity */}
          <div className="liquid-glass rounded-3xl p-5 border border-white/10 space-y-4">
            <div className="border-b border-white/10 pb-2">
              <h3 className="text-xs font-mono font-bold text-white uppercase tracking-wider">
                1. {lang === 'bm' ? 'Identiti Pekerja' : 'Worker Identity'}
              </h3>
            </div>

            <div className="space-y-1.5">
              <label className="text-[11px] font-mono text-white/70 uppercase">
                {t.workerFullName} *
              </label>
              <input
                ref={workerInputRef}
                type="text"
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder={t.workerFullNamePlaceholder}
                className="w-full bg-slate-900/90 border border-white/20 rounded-2xl py-3 px-4 text-sm text-white placeholder-white/30 focus:outline-none focus:border-[#FF2A2A] transition"
                required
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-[11px] font-mono text-white/70 uppercase">
                {t.workerPhoneLabel}
              </label>
              <input
                type="tel"
                value={workerPhone}
                onChange={(e) => setWorkerPhone(e.target.value)}
                placeholder={t.workerPhonePlaceholder}
                className="w-full bg-slate-900/90 border border-white/20 rounded-2xl py-3 px-4 text-sm text-white placeholder-white/30 focus:outline-none focus:border-[#FF2A2A] transition"
              />
              <p className="text-[10px] text-white/40">
                {lang === 'bm'
                  ? 'Nombor telefon sendiri pekerja untuk tuntutan akaun masa depan dan sandaran amaran kecemasan (pilihan).'
                  : 'Worker personal phone number for potential future account claim and fallback alerts (optional).'}
              </p>
            </div>

            <div className="space-y-1.5">
              <label className="text-[11px] font-mono text-white/70 uppercase">
                {t.bloodTypeHeader}
              </label>
              <select
                value={bloodType}
                onChange={(e) => setBloodType(e.target.value)}
                className="w-full bg-slate-900/90 border border-white/20 rounded-2xl py-3 px-4 text-sm text-white focus:outline-none focus:border-[#FF2A2A] transition"
              >
                <option value="Unknown">{lang === 'bm' ? 'Tidak Pasti (Unknown)' : 'Unknown'}</option>
                <option value="O+">O+</option>
                <option value="A+">A+</option>
                <option value="B+">B+</option>
                <option value="AB+">AB+</option>
                <option value="O-">O-</option>
                <option value="A-">A-</option>
                <option value="B-">B-</option>
                <option value="AB-">AB-</option>
              </select>
            </div>
          </div>

          {/* Section 2: Critical Medical Details */}
          <div className="liquid-glass rounded-3xl p-5 border border-white/10 space-y-4">
            <div className="border-b border-white/10 pb-2">
              <h3 className="text-xs font-mono font-bold text-white uppercase tracking-wider">
                2. {lang === 'bm' ? 'Maklumat Perubatan Kecemasan' : 'Medical Details'}
              </h3>
            </div>

            <div className="space-y-1.5">
              <label className="text-[11px] font-mono text-white/70 uppercase">
                {t.allergiesHeader}
              </label>
              <input
                type="text"
                value={allergies}
                onChange={(e) => setAllergies(e.target.value)}
                placeholder={lang === 'bm' ? 'cth. Alahan Penicillin, Kekacang, Tiada' : 'e.g. Penicillin, Peanuts, None'}
                className="w-full bg-slate-900/90 border border-white/20 rounded-2xl py-3 px-4 text-sm text-white placeholder-white/30 focus:outline-none focus:border-[#FF2A2A] transition"
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-[11px] font-mono text-white/70 uppercase">
                {t.conditionsHeader}
              </label>
              <input
                type="text"
                value={conditions}
                onChange={(e) => setConditions(e.target.value)}
                placeholder={lang === 'bm' ? 'cth. Asma, Kencing Manis, Darah Tinggi' : 'e.g. Asthma, Diabetes, Hypertension'}
                className="w-full bg-slate-900/90 border border-white/20 rounded-2xl py-3 px-4 text-sm text-white placeholder-white/30 focus:outline-none focus:border-[#FF2A2A] transition"
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-[11px] font-mono text-white/70 uppercase">
                {t.medicationsHeader}
              </label>
              <input
                type="text"
                value={medications}
                onChange={(e) => setMedications(e.target.value)}
                placeholder={lang === 'bm' ? 'cth. Inhaler Salbutamol, Insulin' : 'e.g. Inhaler, Insulin'}
                className="w-full bg-slate-900/90 border border-white/20 rounded-2xl py-3 px-4 text-sm text-white placeholder-white/30 focus:outline-none focus:border-[#FF2A2A] transition"
              />
            </div>
          </div>

          {/* Section 3: Next of Kin Emergency Contact */}
          <div className="liquid-glass rounded-3xl p-5 border border-white/10 space-y-4">
            <div className="border-b border-white/10 pb-2">
              <h3 className="text-xs font-mono font-bold text-white uppercase tracking-wider">
                3. {t.emergencyContactsHeader}
              </h3>
            </div>

            <div className="space-y-1.5">
              <label className="text-[11px] font-mono text-white/70 uppercase">
                {lang === 'bm' ? 'Nama Waris Terdekat' : 'Emergency Contact Name'}
              </label>
              <input
                type="text"
                value={emergencyContactName}
                onChange={(e) => setEmergencyContactName(e.target.value)}
                placeholder={lang === 'bm' ? 'cth. Siti Aminah' : 'e.g. Sarah Jenkins'}
                className="w-full bg-slate-900/90 border border-white/20 rounded-2xl py-3 px-4 text-sm text-white placeholder-white/30 focus:outline-none focus:border-[#FF2A2A] transition"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <label className="text-[11px] font-mono text-white/70 uppercase">
                  {lang === 'bm' ? 'No. Telefon Waris' : 'Contact Phone'}
                </label>
                <input
                  type="tel"
                  value={emergencyContactPhone}
                  onChange={(e) => setEmergencyContactPhone(e.target.value)}
                  placeholder="012-3456789"
                  className="w-full bg-slate-900/90 border border-white/20 rounded-2xl py-3 px-4 text-sm text-white placeholder-white/30 focus:outline-none focus:border-[#FF2A2A] transition"
                />
              </div>

              <div className="space-y-1.5">
                <label className="text-[11px] font-mono text-white/70 uppercase">
                  {lang === 'bm' ? 'Hubungan' : 'Relationship'}
                </label>
                <input
                  type="text"
                  value={emergencyContactRel}
                  onChange={(e) => setEmergencyContactRel(e.target.value)}
                  placeholder={lang === 'bm' ? 'cth. Isteri, Ibu, Abang' : 'e.g. Spouse, Mother, Brother'}
                  className="w-full bg-slate-900/90 border border-white/20 rounded-2xl py-3 px-4 text-sm text-white placeholder-white/30 focus:outline-none focus:border-[#FF2A2A] transition"
                />
              </div>
            </div>
          </div>

          {/* Section 4: Site Safety Officer & Worksite Context */}
          <div className="liquid-glass rounded-3xl p-5 border border-white/10 space-y-4">
            <div className="border-b border-white/10 pb-2">
              <h3 className="text-xs font-mono font-bold text-amber-400 uppercase tracking-wider">
                4. {t.siteSafetyOfficerContactTitle} & {lang === 'bm' ? 'Konteks Operasi' : 'Work Context'}
              </h3>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <label className="text-[11px] font-mono text-white/70 uppercase">
                  {t.safetyOfficerNameLabel}
                </label>
                <input
                  type="text"
                  value={safetyOfficerName}
                  onChange={(e) => setSafetyOfficerName(e.target.value)}
                  placeholder={t.safetyOfficerNamePlaceholder}
                  className="w-full bg-slate-900/90 border border-white/20 rounded-2xl py-3 px-4 text-sm text-white placeholder-white/30 focus:outline-none focus:border-amber-400 transition"
                />
              </div>

              <div className="space-y-1.5">
                <label className="text-[11px] font-mono text-white/70 uppercase">
                  {t.safetyOfficerPhoneLabel} *
                </label>
                <input
                  type="tel"
                  value={safetyOfficerPhone}
                  onChange={(e) => setSafetyOfficerPhone(e.target.value)}
                  placeholder={t.safetyOfficerPhonePlaceholder}
                  className="w-full bg-slate-900/90 border border-white/20 rounded-2xl py-3 px-4 text-sm text-white placeholder-white/30 focus:outline-none focus:border-amber-400 transition"
                  required
                />
              </div>
            </div>

            {/* Category Conditional Fields: Construction */}
            {(isConstruction || org.category === 'other') && (
              <div className="pt-2 border-t border-white/10 space-y-3">
                <span className="text-[10px] font-mono text-emerald-400 uppercase block">
                  {lang === 'bm' ? 'Maklumat Tapak Pembinaan / Projek' : 'Construction Site Details'}
                </span>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="space-y-1.5">
                    <label className="text-[11px] font-mono text-white/70 uppercase">
                      {t.siteLocationLabel}
                    </label>
                    <input
                      type="text"
                      value={siteLocation}
                      onChange={(e) => setSiteLocation(e.target.value)}
                      placeholder={t.siteLocationPlaceholder}
                      className="w-full bg-slate-900/90 border border-white/20 rounded-2xl py-3 px-4 text-sm text-white placeholder-white/30 focus:outline-none focus:border-emerald-400 transition"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <label className="text-[11px] font-mono text-white/70 uppercase">
                      {t.equipmentOperatedLabel}
                    </label>
                    <input
                      type="text"
                      value={equipmentOperated}
                      onChange={(e) => setEquipmentOperated(e.target.value)}
                      placeholder={t.equipmentOperatedPlaceholder}
                      className="w-full bg-slate-900/90 border border-white/20 rounded-2xl py-3 px-4 text-sm text-white placeholder-white/30 focus:outline-none focus:border-emerald-400 transition"
                    />
                  </div>
                </div>
              </div>
            )}

            {/* Category Conditional Fields: Fleet / Logistics */}
            {(isFleet || org.category === 'other') && (
              <div className="pt-2 border-t border-white/10 space-y-3">
                <span className="text-[10px] font-mono text-sky-400 uppercase block">
                  {lang === 'bm' ? 'Maklumat Armada / Kenderaan' : 'Fleet / Vehicle Details'}
                </span>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="space-y-1.5">
                    <label className="text-[11px] font-mono text-white/70 uppercase">
                      {t.vehicleTypeLabel}
                    </label>
                    <input
                      type="text"
                      value={vehicleType}
                      onChange={(e) => setVehicleType(e.target.value)}
                      placeholder={t.vehicleTypePlaceholder}
                      className="w-full bg-slate-900/90 border border-white/20 rounded-2xl py-3 px-4 text-sm text-white placeholder-white/30 focus:outline-none focus:border-sky-400 transition"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <label className="text-[11px] font-mono text-white/70 uppercase">
                      {t.vehiclePlateLabel}
                    </label>
                    <input
                      type="text"
                      value={vehiclePlate}
                      onChange={(e) => setVehiclePlate(e.target.value)}
                      placeholder={t.vehiclePlatePlaceholder}
                      className="w-full bg-slate-900/90 border border-white/20 rounded-2xl py-3 px-4 text-sm text-white placeholder-white/30 focus:outline-none focus:border-sky-400 uppercase transition"
                    />
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Section 5: Consent Confirmations (MANDATORY) */}
          <div className="bg-amber-500/10 border-2 border-amber-500/30 rounded-3xl p-5 space-y-4 shadow-xl">
            <label className="flex items-start gap-3 cursor-pointer">
              <input
                type="checkbox"
                checked={consentConfirmed}
                onChange={(e) => setConsentConfirmed(e.target.checked)}
                className="mt-1 w-5 h-5 rounded-lg border-2 border-amber-400 bg-slate-900 text-amber-500 focus:ring-0 cursor-pointer"
                required
              />
              <span className="text-xs text-amber-200 leading-relaxed font-semibold">
                {t.verbalConsentCheckbox}
              </span>
            </label>

            <label className="flex items-start gap-3 cursor-pointer pt-3 border-t border-amber-500/20">
              <input
                type="checkbox"
                checked={contactConsentConfirmed}
                onChange={(e) => setContactConsentConfirmed(e.target.checked)}
                className="mt-1 w-5 h-5 rounded-lg border-2 border-amber-400 bg-slate-900 text-amber-500 focus:ring-0 cursor-pointer"
                required
              />
              <span className="text-xs text-amber-200 leading-relaxed font-semibold">
                {lang === 'bm'
                  ? 'Pekerja mengesahkan mereka mempunyai kebenaran daripada individu hubungan kecemasan dan pegawai keselamatan yang disenaraikan untuk berkongsi nama dan nombor telefon mereka.'
                  : 'Worker confirms they have permission from the emergency contact and safety officer listed to share their name and phone number.'}
              </span>
            </label>
          </div>

          {/* Submit Action Button */}
          <button
            type="submit"
            disabled={isSubmitting || !consentConfirmed || !contactConsentConfirmed}
            className="w-full bg-[#FF2A2A] hover:bg-red-600 disabled:opacity-40 disabled:cursor-not-allowed text-white font-bold text-sm py-4 rounded-2xl shadow-xl transition flex items-center justify-center gap-2"
          >
            {isSubmitting ? (
              <>
                <RefreshCw size={18} className="animate-spin" />
                <span>{lang === 'bm' ? 'Menyimpan Rekod...' : 'Saving Record...'}</span>
              </>
            ) : (
              <>
                <CheckCircle2 size={18} />
                <span>{t.submitWorkerEntryBtn}</span>
              </>
            )}
          </button>
        </form>
      </main>
    </div>
  );
}
