import React, { useState, useEffect } from 'react';
import {
  X,
  Pencil,
  CheckCircle2,
  RefreshCw,
  QrCode,
  ShieldCheck,
  Heart,
  PhoneCall,
  HardHat
} from 'lucide-react';
import { Language } from '../lib/translations';
import { Organization } from '../types';
import { db } from '../lib/db';

interface AdminEditWorkerModalProps {
  org: Organization;
  worker: any;
  lang: Language;
  onClose: () => void;
  onSaved: () => Promise<void>;
  showToast: (msg: string, type?: 'success' | 'error' | 'info') => void;
}

const BLOOD_TYPES = ['O+', 'A+', 'B+', 'AB+', 'O-', 'A-', 'B-', 'AB-', 'Unknown'];
const RELATIONSHIPS = ['Spouse', 'Parent', 'Sibling', 'Supervisor', 'Colleague'];

export function AdminEditWorkerModal({
  org,
  worker,
  lang,
  onClose,
  onSaved,
  showToast
}: AdminEditWorkerModalProps) {
  const [isLoadingDetails, setIsLoadingDetails] = useState<boolean>(true);
  const [isSaving, setIsSaving] = useState<boolean>(false);

  const [fullName, setFullName] = useState<string>(worker?.full_name || worker?.profile_label || '');
  const [workerPhone, setWorkerPhone] = useState<string>(worker?.worker_phone || '');
  const [bloodType, setBloodType] = useState<string>(worker?.blood_type || 'Unknown');
  const [allergies, setAllergies] = useState<string>(worker?.allergies || '');
  const [conditions, setConditions] = useState<string>(worker?.conditions || '');
  const [medications, setMedications] = useState<string>(worker?.medications || '');

  const [contactName, setContactName] = useState<string>(worker?.emergency_contact?.name || '');
  const [contactPhone, setContactPhone] = useState<string>(worker?.emergency_contact?.phone || '');
  const [contactRelationship, setContactRelationship] = useState<string>(
    worker?.emergency_contact?.relationship || 'Contact'
  );

  const [safetyOfficerName, setSafetyOfficerName] = useState<string>(
    worker?.safety_officer_name || org.contact_person || ''
  );
  const [safetyOfficerPhone, setSafetyOfficerPhone] = useState<string>(
    worker?.safety_officer_phone || org.contact_phone || ''
  );
  const [siteLocation, setSiteLocation] = useState<string>(worker?.site_location || '');
  const [equipmentOperated, setEquipmentOperated] = useState<string>(worker?.equipment_operated || '');
  const [vehicleType, setVehicleType] = useState<string>(worker?.vehicle_type || '');
  const [vehiclePlate, setVehiclePlate] = useState<string>(worker?.vehicle_plate || '');
  const [editReason, setEditReason] = useState<string>('');

  useEffect(() => {
    let active = true;
    const loadFresh = async () => {
      setIsLoadingDetails(true);
      try {
        const authHeaders = await db.getAuthHeaders();
        const res = await fetch(`/api/admin/organizations/${org.id}/workers/${worker.id}`, {
          headers: { ...authHeaders },
          cache: 'no-store'
        });
        const data = await res.json();
        if (active && res.ok && data.success && data.worker) {
          const w = data.worker;
          setFullName(w.full_name || '');
          setWorkerPhone(w.worker_phone || '');
          setBloodType(w.blood_type || 'Unknown');
          setAllergies(w.allergies || '');
          setConditions(w.conditions || '');
          setMedications(w.medications || '');
          setContactName(w.emergency_contact?.name || '');
          setContactPhone(w.emergency_contact?.phone || '');
          setContactRelationship(w.emergency_contact?.relationship || 'Contact');
          setSafetyOfficerName(w.safety_officer_name || org.contact_person || '');
          setSafetyOfficerPhone(w.safety_officer_phone || org.contact_phone || '');
          setSiteLocation(w.site_location || '');
          setEquipmentOperated(w.equipment_operated || '');
          setVehicleType(w.vehicle_type || '');
          setVehiclePlate(w.vehicle_plate || '');
        }
      } catch (err) {
        console.error('Error loading worker details for edit:', err);
      } finally {
        if (active) setIsLoadingDetails(false);
      }
    };
    loadFresh();
    return () => {
      active = false;
    };
  }, [org.id, org.contact_person, org.contact_phone, worker.id]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!fullName.trim() || fullName.trim().length < 2) {
      showToast(
        lang === 'bm'
          ? 'Nama pekerja mestilah sekurang-kurangnya 2 aksara.'
          : 'Worker full name must be at least 2 characters.',
        'error'
      );
      return;
    }
    if (!contactName.trim() || !contactPhone.trim()) {
      showToast(
        lang === 'bm'
          ? 'Nama dan nombor telefon waris kecemasan wajib diisi.'
          : 'Emergency contact name and phone are both required.',
        'error'
      );
      return;
    }
    if (!safetyOfficerPhone.trim()) {
      showToast(
        lang === 'bm'
          ? 'Nombor telefon pegawai keselamatan wajib diisi.'
          : 'Safety officer phone number is required.',
        'error'
      );
      return;
    }

    setIsSaving(true);
    try {
      const authHeaders = await db.getAuthHeaders();
      const res = await fetch(`/api/admin/organizations/${org.id}/workers/${worker.id}`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          ...authHeaders
        },
        body: JSON.stringify({
          full_name: fullName.trim(),
          worker_phone: workerPhone.trim() || null,
          blood_type: bloodType || 'Unknown',
          allergies: allergies.trim(),
          conditions: conditions.trim(),
          medications: medications.trim(),
          emergency_contact_name: contactName.trim(),
          emergency_contact_phone: contactPhone.trim(),
          emergency_contact_relationship: contactRelationship.trim() || 'Contact',
          safety_officer_name: safetyOfficerName.trim(),
          safety_officer_phone: safetyOfficerPhone.trim(),
          site_location: siteLocation.trim(),
          equipment_operated: equipmentOperated.trim(),
          vehicle_type: vehicleType.trim(),
          vehicle_plate: vehiclePlate.trim(),
          reason: editReason.trim() || undefined
        })
      });

      const data = await res.json();
      if (!res.ok || !data.success) {
        showToast(
          data.error || (lang === 'bm' ? 'Gagal mengemaskini butiran pekerja.' : 'Failed to update worker details.'),
          'error'
        );
        return;
      }

      showToast(
        lang === 'bm'
          ? `Butiran ${fullName.trim()} berjaya dikemaskini!`
          : `Updated ${fullName.trim()} successfully!`,
        'success'
      );
      await onSaved();
      onClose();
    } catch {
      showToast(
        lang === 'bm' ? 'Ralat rangkaian semasa menyimpan.' : 'Network error while saving changes.',
        'error'
      );
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-md">
      <div className="w-full max-w-3xl liquid-glass-strong rounded-3xl border border-white/20 shadow-2xl flex flex-col max-h-[92vh] overflow-hidden">
        {/* Header */}
        <div className="px-6 py-4 border-b border-white/10 flex items-center justify-between gap-4 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-2xl bg-amber-500/20 border border-amber-500/30 flex items-center justify-center shrink-0">
              <Pencil size={18} className="text-amber-400" />
            </div>
            <div className="min-w-0">
              <h3 className="text-lg font-black text-white truncate">
                {lang === 'bm' ? `Edit Pekerja — ${org.name}` : `Edit Worker — ${org.name}`}
              </h3>
              <div className="flex items-center gap-2 text-xs text-white/60">
                <span>{worker?.sticker?.pin ? `QR PIN: ${worker.sticker.pin}` : `ID: ${worker.id.slice(0, 8)}...`}</span>
                {isLoadingDetails && (
                  <span className="inline-flex items-center gap-1 text-amber-300 font-mono text-[10px]">
                    <RefreshCw size={11} className="animate-spin" />
                    {lang === 'bm' ? 'Memuatkan...' : 'Syncing...'}
                  </span>
                )}
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="text-white/50 hover:text-white p-2 rounded-xl hover:bg-white/10 transition cursor-pointer shrink-0"
          >
            <X size={20} />
          </button>
        </div>

        {/* Form Body */}
        <form id="edit-worker-form" onSubmit={handleSubmit} className="p-6 overflow-y-auto space-y-5 flex-1">
          {/* QR Preservation Notice */}
          <div className="bg-emerald-500/10 border border-emerald-500/25 rounded-2xl px-4 py-2.5 flex items-center gap-2.5 text-xs text-emerald-200">
            <QrCode size={16} className="text-emerald-400 shrink-0" />
            <span>
              {lang === 'bm'
                ? 'Kod QR & PIN sedia ada kekal aktif serta-merta. Anda hanya perlu cetak semula pelekat jika nama pekerja yang tercetak berubah.'
                : 'Existing QR sticker & PIN stay active with zero downtime. You only need to reprint a physical sticker if the printed worker name changed.'}
            </span>
          </div>

          {/* Section 1: Identity & Medical */}
          <div className="bg-white/5 border border-white/10 rounded-2xl p-4 space-y-4">
            <div className="flex items-center gap-2 text-xs font-mono uppercase font-bold text-red-300">
              <Heart size={14} className="text-red-400" />
              <span>{lang === 'bm' ? 'Identiti & Profil Perubatan' : 'Identity & Medical Info'}</span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
              <div>
                <label className="text-xs font-bold text-white/80 block mb-1">
                  {lang === 'bm' ? 'Nama Penuh Pekerja *' : 'Worker Full Name *'}
                </label>
                <input
                  type="text"
                  required
                  value={fullName}
                  onChange={e => setFullName(e.target.value)}
                  className="w-full bg-slate-900/80 border border-white/15 rounded-xl px-3.5 py-2 text-xs text-white focus:outline-none focus:border-amber-400"
                />
              </div>

              <div>
                <label className="text-xs font-bold text-white/80 block mb-1">
                  {lang === 'bm' ? 'Telefon Pekerja (Pilihan)' : 'Worker Phone (Optional)'}
                </label>
                <input
                  type="text"
                  value={workerPhone}
                  onChange={e => setWorkerPhone(e.target.value)}
                  placeholder="012-3456789"
                  className="w-full bg-slate-900/80 border border-white/15 rounded-xl px-3.5 py-2 text-xs text-white placeholder-white/30 focus:outline-none focus:border-amber-400"
                />
              </div>
            </div>

            <div>
              <label className="text-xs font-bold text-white/80 block mb-1.5">
                {lang === 'bm' ? 'Jenis Darah' : 'Blood Type'}
              </label>
              <div className="flex flex-wrap gap-1.5">
                {BLOOD_TYPES.map(bt => (
                  <button
                    key={bt}
                    type="button"
                    onClick={() => setBloodType(bt)}
                    className={`px-2.5 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer ${
                      bloodType === bt
                        ? 'bg-red-600 text-white shadow'
                        : 'bg-white/10 text-white/70 hover:bg-white/15'
                    }`}
                  >
                    {bt}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              <div>
                <label className="text-[11px] font-semibold text-white/70 block mb-1">
                  {lang === 'bm' ? 'Alahan Ubat / Makanan' : 'Allergies'}
                </label>
                <input
                  type="text"
                  value={allergies}
                  onChange={e => setAllergies(e.target.value)}
                  placeholder={lang === 'bm' ? 'Tiada / Penicillin' : 'None / Penicillin'}
                  className="w-full bg-slate-900/80 border border-white/15 rounded-xl px-3 py-2 text-xs text-white placeholder-white/30 focus:outline-none focus:border-amber-400"
                />
              </div>
              <div>
                <label className="text-[11px] font-semibold text-white/70 block mb-1">
                  {lang === 'bm' ? 'Penyakit Kronik' : 'Medical Conditions'}
                </label>
                <input
                  type="text"
                  value={conditions}
                  onChange={e => setConditions(e.target.value)}
                  placeholder={lang === 'bm' ? 'Asma / Diabetes' : 'Asthma / Diabetes'}
                  className="w-full bg-slate-900/80 border border-white/15 rounded-xl px-3 py-2 text-xs text-white placeholder-white/30 focus:outline-none focus:border-amber-400"
                />
              </div>
              <div>
                <label className="text-[11px] font-semibold text-white/70 block mb-1">
                  {lang === 'bm' ? 'Ubatan Semasa' : 'Medications'}
                </label>
                <input
                  type="text"
                  value={medications}
                  onChange={e => setMedications(e.target.value)}
                  className="w-full bg-slate-900/80 border border-white/15 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-amber-400"
                />
              </div>
            </div>
          </div>

          {/* Section 2: Emergency Contact */}
          <div className="bg-white/5 border border-white/10 rounded-2xl p-4 space-y-3.5">
            <div className="flex items-center gap-2 text-xs font-mono uppercase font-bold text-emerald-300">
              <PhoneCall size={14} className="text-emerald-400" />
              <span>{lang === 'bm' ? 'Kontak Kecemasan (Waris)' : 'Emergency Contact (Next-of-Kin)'}</span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
              <div>
                <label className="text-xs font-bold text-white/80 block mb-1">
                  {lang === 'bm' ? 'Nama Waris *' : 'Contact Name *'}
                </label>
                <input
                  type="text"
                  required
                  value={contactName}
                  onChange={e => setContactName(e.target.value)}
                  className="w-full bg-slate-900/80 border border-white/15 rounded-xl px-3.5 py-2 text-xs text-white focus:outline-none focus:border-amber-400"
                />
              </div>
              <div>
                <label className="text-xs font-bold text-white/80 block mb-1">
                  {lang === 'bm' ? 'Telefon Waris *' : 'Contact Phone *'}
                </label>
                <input
                  type="text"
                  required
                  value={contactPhone}
                  onChange={e => setContactPhone(e.target.value)}
                  placeholder="012-3456789"
                  className="w-full bg-slate-900/80 border border-white/15 rounded-xl px-3.5 py-2 text-xs text-white placeholder-white/30 focus:outline-none focus:border-amber-400"
                />
              </div>
            </div>

            <div>
              <label className="text-[11px] font-semibold text-white/70 block mb-1.5">
                {lang === 'bm' ? 'Hubungan' : 'Relationship'}
              </label>
              <div className="flex flex-wrap items-center gap-1.5">
                {RELATIONSHIPS.map(rel => (
                  <button
                    key={rel}
                    type="button"
                    onClick={() => setContactRelationship(rel)}
                    className={`px-3 py-1 rounded-lg text-xs font-semibold transition cursor-pointer ${
                      contactRelationship === rel
                        ? 'bg-amber-500 text-slate-950 font-bold'
                        : 'bg-white/10 text-white/70 hover:bg-white/15'
                    }`}
                  >
                    {rel}
                  </button>
                ))}
                <input
                  type="text"
                  value={contactRelationship}
                  onChange={e => setContactRelationship(e.target.value)}
                  placeholder={lang === 'bm' ? 'Lain-lain...' : 'Custom...'}
                  className="bg-slate-900/80 border border-white/15 rounded-lg px-3 py-1 text-xs text-white placeholder-white/30 focus:outline-none focus:border-amber-400 w-36"
                />
              </div>
            </div>
          </div>

          {/* Section 3: Worksite & Safety Officer */}
          <div className="bg-white/5 border border-white/10 rounded-2xl p-4 space-y-3.5">
            <div className="flex items-center gap-2 text-xs font-mono uppercase font-bold text-amber-300">
              <HardHat size={14} className="text-amber-400" />
              <span>{lang === 'bm' ? 'Maklumat Tapak & Pegawai Keselamatan' : 'Worksite & Safety Officer'}</span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              <div>
                <label className="text-[11px] font-semibold text-white/70 block mb-1">
                  {lang === 'bm' ? 'Nama Pegawai Keselamatan' : 'Safety Officer Name'}
                </label>
                <input
                  type="text"
                  value={safetyOfficerName}
                  onChange={e => setSafetyOfficerName(e.target.value)}
                  className="w-full bg-slate-900/80 border border-white/15 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-amber-400"
                />
              </div>
              <div>
                <label className="text-[11px] font-semibold text-white/70 block mb-1">
                  {lang === 'bm' ? 'Telefon Pegawai Keselamatan *' : 'Safety Officer Phone *'}
                </label>
                <input
                  type="text"
                  required
                  value={safetyOfficerPhone}
                  onChange={e => setSafetyOfficerPhone(e.target.value)}
                  placeholder="012-3456789"
                  className="w-full bg-slate-900/80 border border-white/15 rounded-xl px-3 py-2 text-xs text-white placeholder-white/30 focus:outline-none focus:border-amber-400"
                />
              </div>
              <div>
                <label className="text-[11px] font-semibold text-white/70 block mb-1">
                  {lang === 'bm' ? 'Lokasi Tapak' : 'Site Location'}
                </label>
                <input
                  type="text"
                  value={siteLocation}
                  onChange={e => setSiteLocation(e.target.value)}
                  className="w-full bg-slate-900/80 border border-white/15 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-amber-400"
                />
              </div>
              <div>
                <label className="text-[11px] font-semibold text-white/70 block mb-1">
                  {lang === 'bm' ? 'Jentera Dikendali' : 'Equipment Operated'}
                </label>
                <input
                  type="text"
                  value={equipmentOperated}
                  onChange={e => setEquipmentOperated(e.target.value)}
                  className="w-full bg-slate-900/80 border border-white/15 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-amber-400"
                />
              </div>
              <div>
                <label className="text-[11px] font-semibold text-white/70 block mb-1">
                  {lang === 'bm' ? 'Jenis Kenderaan' : 'Vehicle Type'}
                </label>
                <input
                  type="text"
                  value={vehicleType}
                  onChange={e => setVehicleType(e.target.value)}
                  className="w-full bg-slate-900/80 border border-white/15 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-amber-400"
                />
              </div>
              <div>
                <label className="text-[11px] font-semibold text-white/70 block mb-1">
                  {lang === 'bm' ? 'No. Plat Kenderaan' : 'Vehicle Plate'}
                </label>
                <input
                  type="text"
                  value={vehiclePlate}
                  onChange={e => setVehiclePlate(e.target.value)}
                  className="w-full bg-slate-900/80 border border-white/15 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-amber-400"
                />
              </div>
            </div>
          </div>

          {/* Audit Reason */}
          <div>
            <label className="flex items-center gap-1.5 text-[11px] font-semibold text-white/60 mb-1">
              <ShieldCheck size={13} className="text-amber-400" />
              <span>{lang === 'bm' ? 'Sebab Kemaskini (Untuk Rekod Audit — Pilihan)' : 'Edit Reason (Audit Trail — Optional)'}</span>
            </label>
            <input
              type="text"
              value={editReason}
              onChange={e => setEditReason(e.target.value)}
              placeholder={lang === 'bm' ? 'cth. Kemaskini nombor waris & lokasi tapak baharu' : 'e.g. Updated emergency contact & reassigned site'}
              className="w-full bg-slate-900/80 border border-white/15 rounded-xl px-3.5 py-2 text-xs text-white placeholder-white/30 focus:outline-none focus:border-amber-400"
            />
          </div>
        </form>

        {/* Footer */}
        <div className="px-6 py-4 border-t border-white/10 flex items-center justify-end gap-2.5 shrink-0 bg-slate-950/50">
          <button
            type="button"
            onClick={onClose}
            disabled={isSaving}
            className="px-4 py-2.5 rounded-xl bg-white/10 hover:bg-white/15 text-xs font-bold text-white cursor-pointer"
          >
            {lang === 'bm' ? 'Batal' : 'Cancel'}
          </button>
          <button
            type="submit"
            form="edit-worker-form"
            disabled={isSaving || isLoadingDetails}
            className="px-5 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 disabled:opacity-40 text-xs font-black text-slate-950 flex items-center gap-1.5 shadow-lg transition cursor-pointer"
          >
            {isSaving ? <RefreshCw size={14} className="animate-spin" /> : <CheckCircle2 size={14} />}
            <span>{lang === 'bm' ? 'Simpan Perubahan' : 'Save Changes'}</span>
          </button>
        </div>
      </div>
    </div>
  );
}
