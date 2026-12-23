import React, { useState } from 'react';
import { ArrowRight } from 'lucide-react';
import type { Language } from '../lib/translations';
import { B2B_CONTACT, estimateB2BAnnualPlan } from '../../shared/b2bPricing';

interface WorkforceSafetyCalculatorProps {
  lang: Language;
  showToast: (msg: string, type?: 'success' | 'error' | 'info') => void;
}

type PresetId = 'contractor' | 'factory' | 'logistics' | 'infrastructure';

interface PresetConfig {
  id: PresetId;
  labelEn: string;
  labelBm: string;
  workers: number;
  sites: number;
  adminHrsPerSitePerWk: number;
}

const PRESETS: readonly PresetConfig[] = [
  { id: 'contractor', labelEn: 'Contractor', labelBm: 'Kontraktor', workers: 35, sites: 2, adminHrsPerSitePerWk: 6 },
  { id: 'factory', labelEn: 'Factory', labelBm: 'Kilang', workers: 80, sites: 1, adminHrsPerSitePerWk: 10 },
  { id: 'logistics', labelEn: 'Logistics', labelBm: 'Logistik', workers: 45, sites: 3, adminHrsPerSitePerWk: 5 },
  { id: 'infrastructure', labelEn: 'Infrastructure', labelBm: 'Infrastruktur', workers: 150, sites: 5, adminHrsPerSitePerWk: 8 },
];

const HOURLY_RATE_MYR = 16; // Illustrative benchmark: RM 2,768/month ÷ 173 working hours/month

export function WorkforceSafetyCalculator({ lang, showToast }: WorkforceSafetyCalculatorProps) {
  const bm = lang === 'bm';
  const [activePreset, setActivePreset] = useState<PresetId | null>('contractor');
  const [workers, setWorkers] = useState<number>(35);
  const [sites, setSites] = useState<number>(2);
  const [adminHrsPerSitePerWk, setAdminHrsPerSitePerWk] = useState<number>(6);

  const applyPreset = (p: PresetConfig) => {
    setActivePreset(p.id);
    setWorkers(p.workers);
    setSites(p.sites);
    setAdminHrsPerSitePerWk(p.adminHrsPerSitePerWk);
  };

  const clampWorkers = (n: number) => {
    setActivePreset(null);
    setWorkers(Math.min(500, Math.max(5, Math.round(n))));
  };

  const clampSites = (n: number) => {
    setActivePreset(null);
    setSites(Math.min(20, Math.max(1, Math.round(n))));
  };

  const clampHrs = (n: number) => {
    setActivePreset(null);
    setAdminHrsPerSitePerWk(Math.min(25, Math.max(1, Math.round(n))));
  };

  const annualAdminHours = sites * adminHrsPerSitePerWk * 52;
  const annualAdminCost = Math.round(annualAdminHours * HOURLY_RATE_MYR);
  const workingDaysLost = Math.round(annualAdminHours / 8);

  const estimate = estimateB2BAnnualPlan(workers, sites);
  const jagaYearOneTotal = estimate.annualAmount;
  const estimatedNetValue = Math.max(0, annualAdminCost - jagaYearOneTotal);

  const whatsappSummary = encodeURIComponent(
    bm
      ? `Hai JAGA Technologies, kami ingin sebut harga B2B (${estimate.tierName}, Pelan 12 Bulan) untuk ${workers} pekerja merentas ${sites} tapak (${adminHrsPerSitePerWk} jam admin/tapak/minggu ≈ RM ${annualAdminCost.toLocaleString('en-MY')}/tahun vs ${estimate.displayAmount}/tahun).`
      : `Hello JAGA Technologies, we would like a B2B quotation (${estimate.tierName}, 12-Month Plan) for ${workers} workers across ${sites} site(s) (${adminHrsPerSitePerWk} admin hrs/site/wk ≈ RM ${annualAdminCost.toLocaleString('en-MY')}/yr vs ${estimate.displayAmount}/yr).`
  );
  const whatsappHref = `${B2B_CONTACT.whatsappUrlBase}?text=${whatsappSummary}`;

  const handleEmailBreakdown = () => {
    const subject = encodeURIComponent(
      bm
        ? `Anggaran Keselamatan JAGA - ${workers} Pekerja, ${sites} Tapak`
        : `JAGA Workforce Estimate - ${workers} Workers, ${sites} Site(s)`
    );
    const bodyText = [
      'JAGA Workforce Safety Estimate',
      '--------------------------------------------------',
      `${bm ? 'Pekerja dilindungi' : 'Workers covered'}: ${workers}`,
      `${bm ? 'Tapak aktif' : 'Active sites'}: ${sites}`,
      `${bm ? 'Jam admin / tapak / minggu' : 'Admin hrs / site / wk'}: ${adminHrsPerSitePerWk} hrs`,
      `${bm ? 'Jumlah jam admin tahunan' : 'Annual admin hours'}: ${annualAdminHours.toLocaleString('en-MY')} hrs (${workingDaysLost} workdays)`,
      `${bm ? 'Anggaran admin manual / thn' : 'Estimated manual admin / yr'}: RM ${annualAdminCost.toLocaleString('en-MY')}`,
      `${bm ? 'Pelan B2B Disyorkan' : 'Recommended B2B Plan'}: JAGA Workforce ${estimate.tierName} (${estimate.displayAmount}/yr, ${estimate.breakdownLabel[lang]})`,
      `${bm ? 'Anggaran lebihan nilai Tahun 1' : 'Estimated Year-1 headroom'}: RM ${estimatedNetValue.toLocaleString('en-MY')}`,
    ].join('\n');

    window.location.href = `mailto:${B2B_CONTACT.email}?subject=${subject}&body=${encodeURIComponent(bodyText)}`;
    showToast(
      bm
        ? `Membuka draf emel pecahan kiraan ke ${B2B_CONTACT.email}...`
        : `Opening breakdown email to ${B2B_CONTACT.email}...`,
      'success'
    );
  };

  const renderLuxuryTrack = (val: number, min: number, max: number) => {
    const pct = Math.min(100, Math.max(0, ((val - min) / (max - min)) * 100));
    return {
      background: `linear-gradient(to right, rgba(255,255,255,0.88) 0%, rgba(255,255,255,0.88) ${pct}%, rgba(255,255,255,0.12) ${pct}%, rgba(255,255,255,0.12) 100%)`,
    };
  };

  return (
    <section id="safety-calculator" className="scroll-mt-24 max-w-[1120px] mx-auto">
      <div className="rounded-[28px] bg-[#06080F]/90 border border-white/[0.09] backdrop-blur-xl overflow-hidden relative">
        <div
          className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-white/25 to-transparent"
          aria-hidden="true"
        />

        <div className="grid grid-cols-1 lg:grid-cols-12 divide-y lg:divide-y-0 lg:divide-x divide-white/[0.07]">
          {/* LEFT PANEL: QUIET EDITORIAL CONTROLS */}
          <div className="lg:col-span-6 p-7 sm:p-10 flex flex-col justify-between gap-7">
            <div>
              <span className="text-[10px] font-mono uppercase tracking-[0.26em] text-white/40 block">
                {bm ? 'ANGGARAN TENAGA KERJA' : 'WORKFORCE ESTIMATOR'}
              </span>
              <h2 className="text-2xl sm:text-[28px] font-display font-semibold text-white tracking-[-0.02em] leading-snug mt-2">
                {bm ? 'Nilai kos operasi keselamatan tapak.' : 'Quantify your site safety footprint.'}
              </h2>
            </div>

            {/* Borderless Text-Tab Sector Selector */}
            <div className="flex flex-wrap items-center gap-5 border-b border-white/[0.07] pb-2.5">
              {PRESETS.map((preset) => {
                const selected = activePreset === preset.id;
                return (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => applyPreset(preset)}
                    className={`text-xs font-medium transition cursor-pointer relative pb-2.5 -mb-[11px] ${selected
                      ? 'text-white border-b border-[#FF2A2A]'
                      : 'text-white/40 hover:text-white/75 border-b border-transparent'
                      }`}
                  >
                    {bm ? preset.labelBm : preset.labelEn}
                  </button>
                );
              })}
            </div>

            {/* 3 Minimal Hairline Sliders */}
            <div className="space-y-6">
              <div className="space-y-2.5">
                <div className="flex items-baseline justify-between gap-4">
                  <label htmlFor="calc-workers-range" className="text-xs text-white/55 font-medium">
                    {bm ? 'Pekerja dilindungi' : 'Workers covered'}
                  </label>
                  <span className="text-sm font-mono font-semibold text-white tabular-nums">
                    {workers} {bm ? 'pekerja' : 'workers'}
                  </span>
                </div>
                <input
                  id="calc-workers-range"
                  name="calcWorkers"
                  type="range"
                  min={5}
                  max={500}
                  step={5}
                  value={workers}
                  onChange={(e) => clampWorkers(Number(e.target.value))}
                  style={renderLuxuryTrack(workers, 5, 500)}
                  aria-label={bm ? 'Pelaras jumlah pekerja' : 'Workers covered slider'}
                  className="luxury-slider w-full"
                />
              </div>

              <div className="space-y-2.5">
                <div className="flex items-baseline justify-between gap-4">
                  <label htmlFor="calc-sites-range" className="text-xs text-white/55 font-medium">
                    {bm ? 'Tapak projek aktif' : 'Active sites'}
                  </label>
                  <span className="text-sm font-mono font-semibold text-white tabular-nums">
                    {sites} {bm ? 'tapak' : sites === 1 ? 'site' : 'sites'}
                  </span>
                </div>
                <input
                  id="calc-sites-range"
                  name="calcSites"
                  type="range"
                  min={1}
                  max={20}
                  step={1}
                  value={sites}
                  onChange={(e) => clampSites(Number(e.target.value))}
                  style={renderLuxuryTrack(sites, 1, 20)}
                  aria-label={bm ? 'Pelaras bilangan tapak' : 'Active sites slider'}
                  className="luxury-slider w-full"
                />
              </div>

              <div className="space-y-2.5">
                <div className="flex items-baseline justify-between gap-4">
                  <label htmlFor="calc-hours-range" className="text-xs text-white/55 font-medium">
                    {bm ? 'Jam admin tapak / minggu' : 'Safety admin per site'}
                  </label>
                  <span className="text-sm font-mono font-semibold text-white tabular-nums">
                    {adminHrsPerSitePerWk} {bm ? 'jam / mg' : 'hrs / wk'}
                  </span>
                </div>
                <input
                  id="calc-hours-range"
                  name="calcAdminHours"
                  type="range"
                  min={1}
                  max={25}
                  step={1}
                  value={adminHrsPerSitePerWk}
                  onChange={(e) => clampHrs(Number(e.target.value))}
                  style={renderLuxuryTrack(adminHrsPerSitePerWk, 1, 25)}
                  aria-label={bm ? 'Pelaras jam admin seminggu' : 'Safety admin hours per site slider'}
                  className="luxury-slider w-full"
                />
              </div>
            </div>
          </div>

          {/* RIGHT PANEL: SCULPTURAL READOUT & HAIRLINE SUMMARY */}
          <div className="lg:col-span-6 p-7 sm:p-10 flex flex-col justify-between gap-7 bg-gradient-to-b from-white/[0.015] to-transparent">
            <div>
              <span className="text-[10px] font-mono uppercase tracking-[0.26em] text-white/40 block">
                {bm ? 'ANGGARAN ADMIN MANUAL / TAHUN' : 'ESTIMATED MANUAL ADMIN / YEAR'}
              </span>
              <div className="text-5xl sm:text-[56px] font-display font-semibold text-white tracking-[-0.035em] leading-none tabular-nums mt-2.5">
                <span className="text-xl font-normal text-white/45 mr-2">RM</span>
                {annualAdminCost.toLocaleString('en-MY')}
              </div>
              <p className="text-xs text-white/50 font-mono mt-3">
                {annualAdminHours.toLocaleString('en-MY')} hrs · {workingDaysLost} {bm ? 'hari kerja merentas' : 'working days across'}{' '}
                {sites} {bm ? 'tapak' : sites === 1 ? 'site' : 'sites'}
              </p>
            </div>

            {/* Single Minimal Hairline Summary List */}
            <div className="divide-y divide-white/[0.07] border-y border-white/[0.07]">
              <div className="py-3.5 flex items-baseline justify-between gap-4">
                <div>
                  <p className="text-xs font-medium text-white/85">
                    {bm
                      ? `JAGA Workforce ${estimate.tierName} (12 Bulan)`
                      : `JAGA Workforce ${estimate.tierName} (12-Month Plan)`}
                  </p>
                  <p className="text-[11px] text-white/40 mt-0.5">
                    {estimate.breakdownLabel[lang]}
                  </p>
                </div>
                <span className="text-base font-mono font-semibold text-emerald-400 tabular-nums shrink-0">
                  {estimate.displayAmount}
                </span>
              </div>

              <div className="py-3.5 flex items-baseline justify-between gap-4">
                {estimatedNetValue > 0 ? (
                  <>
                    <div>
                      <p className="text-xs font-medium text-white/85">
                        {bm ? 'Anggaran Lebihan Nilai Tahun 1' : 'Estimated Year-1 Headroom'}
                      </p>
                      <p className="text-[11px] text-white/40 mt-0.5">
                        {bm
                          ? `${estimate.includedStickersLabel.bm} · Pertukaran tempat RM0 · Pindahan bank terus`
                          : `${estimate.includedStickersLabel.en} · Free seat swaps · Direct bank transfer`}
                      </p>
                    </div>
                    <span className="text-base font-mono font-semibold text-white tabular-nums shrink-0">
                      RM {estimatedNetValue.toLocaleString('en-MY')}
                    </span>
                  </>
                ) : (
                  <>
                    <div>
                      <p className="text-xs font-medium text-white/85">
                        {bm ? 'Triage QR Kecemasan' : 'Emergency QR Triage'}
                      </p>
                      <p className="text-[11px] text-white/40 mt-0.5">
                        {bm
                          ? `${estimate.includedStickersLabel.bm} · Pertukaran tempat RM0 · Pindahan bank terus`
                          : `${estimate.includedStickersLabel.en} · Free seat swaps · Direct bank transfer`}
                      </p>
                    </div>
                    <span className="text-base font-mono font-semibold text-white tabular-nums shrink-0">
                      &lt; 2 sec
                    </span>
                  </>
                )}
              </div>
            </div>

            {/* Clean Minimal Action Row + Whisper Footnote */}
            <div>
              <div className="flex flex-wrap items-center gap-6">
                <a
                  href={whatsappHref}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="bg-white hover:bg-white/90 text-slate-950 font-semibold text-xs px-6 py-3 rounded-full transition inline-flex items-center gap-2"
                >
                  <span>{bm ? 'Mohon Cadangan B2B' : 'Request B2B Proposal'}</span>
                  <ArrowRight size={13} />
                </a>

                <button
                  type="button"
                  onClick={handleEmailBreakdown}
                  className="text-xs text-white/55 hover:text-white transition underline underline-offset-4 decoration-white/25 hover:decoration-white/70 cursor-pointer"
                >
                  {bm ? 'Emel pecahan kiraan' : 'Email breakdown'}
                </button>
              </div>

              <p className="text-[10px] text-white/35 leading-relaxed mt-3">
                {bm
                  ? 'Penanda aras ilustrasi RM 16/jam (RM 2,768 ÷ 173 jam/bln). JAGA tidak menggantikan 999 atau mengesahkan pematuhan JKKP.'
                  : 'Illustrative RM 16/hr benchmark (RM 2,768 ÷ 173 hrs/mo). JAGA does not replace 999 or certify DOSH compliance.'}
              </p>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
