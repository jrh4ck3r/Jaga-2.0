import React, { useState } from 'react';
import { motion } from 'motion/react';
import { ArrowRight } from 'lucide-react';
import type { Language } from '../lib/translations';
import { B2B_CONTACT, estimateB2BAnnualPlan } from '../../shared/b2bPricing';
import { GlareHover } from './reactbits';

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
  { id: 'infrastructure', labelEn: 'Infra', labelBm: 'Infra', workers: 150, sites: 5, adminHrsPerSitePerWk: 8 },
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

    const renderTrack = (val: number, min: number, max: number) => {
      const pct = Math.min(100, Math.max(0, ((val - min) / (max - min)) * 100));
      return {
        background: `linear-gradient(to right, rgba(255,255,255,0.85) 0%, rgba(255,255,255,0.85) ${pct}%, rgba(255,255,255,0.10) ${pct}%, rgba(255,255,255,0.10) 100%)`,
      };
    };

    return (
                  <section id="safety-calculator" className="scroll-mt-24 max-w-4xl mx-auto">
                    <div
                      data-flashlight
                      className="rounded-3xl bg-[#07090F]/80 backdrop-blur-xl border border-white/[0.08] px-6 py-6 sm:px-8 sm:py-7 relative overflow-hidden"
                    >
                      <div
                        className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-white/15 to-transparent"
                        aria-hidden="true"
                      />

                      {/* Row 1: Slim Header + Quiet Presets */}
                      <div className="pb-5 border-b border-white/[0.06] flex flex-wrap items-baseline justify-between gap-3">
                        <div className="flex flex-wrap items-baseline gap-2.5">
                          <span className="text-[10px] font-mono uppercase tracking-[0.22em] text-white/40">
                            {bm ? 'ANGGARAN' : 'ESTIMATOR'}
                          </span>
                          <h2 className="text-lg sm:text-xl font-display font-semibold text-white tracking-[-0.02em]">
                            {bm ? 'Kos keselamatan tapak' : 'Site safety cost'}
                          </h2>
                        </div>

                        <div className="flex flex-wrap items-center gap-4">
                          {PRESETS.map((preset) => {
                            const selected = activePreset === preset.id;
                            return (
                              <button
                                key={preset.id}
                                type="button"
                                onClick={() => applyPreset(preset)}
                                className={`relative text-[11px] font-medium pb-1 transition cursor-pointer ${selected
                                    ? 'text-white'
                                    : 'text-white/35 hover:text-white/75'
                                  }`}
                              >
                                <span>{bm ? preset.labelBm : preset.labelEn}</span>
                                {selected && (
                                  <motion.span
                                    layoutId="calc-preset-underline"
                                    transition={{ type: 'spring', stiffness: 450, damping: 34 }}
                                    className="absolute inset-x-0 bottom-0 h-[1.5px] bg-[#FF2A2A]"
                                    aria-hidden="true"
                                  />
                                )}
                              </button>
                            );
                          })}
                        </div>
                      </div>

                      {/* Row 2: 3-Column Horizontal Hairline Sliders */}
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-6 py-5 border-b border-white/[0.06]">
                        <div className="space-y-2.5">
                          <div className="flex items-baseline justify-between gap-2">
                            <label htmlFor="calc-workers-range" className="text-[11px] text-white/45 font-medium">
                              {bm ? 'Pekerja' : 'Workers'}
                            </label>
                            <span className="text-sm font-mono font-semibold text-white tabular-nums">
                              {workers}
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
                            style={renderTrack(workers, 5, 500)}
                            aria-label={bm ? 'Pelaras jumlah pekerja' : 'Workers covered slider'}
                            className="luxury-slider w-full"
                          />
                        </div>

                          <div className="space-y-2.5">
                            <div className="flex items-baseline justify-between gap-2">
                              <label htmlFor="calc-sites-range" className="text-[11px] text-white/45 font-medium">
                                {bm ? 'Tapak aktif' : 'Active sites'}
                              </label>
                              <span className="text-sm font-mono font-semibold text-white tabular-nums">
                                {sites}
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
                              style={renderTrack(sites, 1, 20)}
                              aria-label={bm ? 'Pelaras bilangan tapak' : 'Active sites slider'}
                              className="luxury-slider w-full"
                            />
                          </div>

                            <div className="space-y-2.5">
                              <div className="flex items-baseline justify-between gap-2">
                                <label htmlFor="calc-hours-range" className="text-[11px] text-white/45 font-medium">
                                  {bm ? 'Jam admin / mg' : 'Admin hrs / wk'}
                                </label>
                                <span className="text-sm font-mono font-semibold text-white tabular-nums">
                                  {adminHrsPerSitePerWk}h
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
                                style={renderTrack(adminHrsPerSitePerWk, 1, 25)}
                                aria-label={bm ? 'Pelaras jam admin seminggu' : 'Safety admin hours per site slider'}
                                className="luxury-slider w-full"
                              />
                            </div>
                          </div>

                                {/* Row 3: Single-Row Tabular Readout + Compact Actions */}
                                <div className="pt-5 flex flex-col md:flex-row md:items-center justify-between gap-5">
                                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 sm:gap-0 divide-y sm:divide-y-0 sm:divide-x divide-white/[0.07] flex-1">
                                    <div className="pb-3 sm:pb-0 sm:pr-5">
                                      <span className="text-[10px] font-mono uppercase tracking-[0.14em] text-white/40 block">
                                        {bm ? 'Manual / thn' : 'Manual / yr'}
                                      </span>
                                      <div className="text-2xl sm:text-[26px] font-display font-bold text-white tabular-nums leading-tight mt-0.5">
                                        RM {annualAdminCost.toLocaleString('en-MY')}
                                      </div>
                                      <span className="text-[10.5px] font-mono text-white/35 block mt-0.5">
                                        {annualAdminHours.toLocaleString('en-MY')}h · {workingDaysLost}d
                                      </span>
                                    </div>

                                      <div className="py-3 sm:py-0 sm:px-5">
                                        <span className="text-[10px] font-mono uppercase tracking-[0.14em] text-white/40 block">
                                          JAGA {estimate.tierName}
                                        </span>
                                        <div className="text-lg sm:text-xl font-mono font-semibold text-emerald-400 tabular-nums leading-tight mt-1">
                                          {estimate.displayAmount}
                                        </div>
                                        <span className="text-[10.5px] font-mono text-white/35 block mt-0.5">
                                          {estimate.tierId === 'enterprise'
                                            ? (bm ? 'Kontrak tersuai' : 'Custom contract')
                                            : (bm ? '12 bln · percuma 2 bln' : '12m · 2 mo free')}
                                        </span>
                                      </div>

                                          <div className="pt-3 sm:pt-0 sm:pl-5">
                                            <span className="text-[10px] font-mono uppercase tracking-[0.14em] text-white/40 block">
                                              {estimatedNetValue > 0
                                                ? (bm ? 'Lebihan Thn-1' : 'Yr-1 headroom')
                                                : (bm ? 'Triage QR' : 'QR triage')}
                                            </span>
                                            <div className="text-lg sm:text-xl font-mono font-semibold text-white/90 tabular-nums leading-tight mt-1">
                                              {estimatedNetValue > 0
                                                ? `RM ${estimatedNetValue.toLocaleString('en-MY')}`
                                                : '< 2s'}
                                            </div>
                                            <span className="text-[10.5px] font-mono text-white/35 block mt-0.5 truncate">
                                              {estimate.includedStickersLabel[lang]}
                                            </span>
                                          </div>
                                        </div>

                                        <div className="flex items-center gap-4 shrink-0">
                                          <GlareHover className="rounded-full inline-flex shrink-0" glareColor="rgba(255, 42, 42, 0.22)">
                                            <a
                                              href={whatsappHref}
                                              target="_blank"
                                              rel="noopener noreferrer"
                                              className="bg-white hover:bg-white/90 text-slate-950 font-semibold text-xs px-5 py-2.5 rounded-full transition inline-flex items-center gap-1.5 whitespace-nowrap"
                                            >
                                              <span>{bm ? 'Mohon Cadangan' : 'Request Proposal'}</span>
                                              <ArrowRight size={13} />
                                            </a>
                                          </GlareHover>

                                          <button
                                            type="button"
                                            onClick={handleEmailBreakdown}
                                            className="text-xs text-white/45 hover:text-white transition underline underline-offset-4 decoration-white/20 hover:decoration-white/60 cursor-pointer whitespace-nowrap"
                                          >
                                            {bm ? 'Emel' : 'Email'}
                                          </button>
                                        </div>
                                      </div>

                                      {/* Single-line whisper footnote */}
                                      <p className="mt-4 pt-3 border-t border-white/[0.04] text-[10px] text-white/30 leading-relaxed">
                                        {bm
                                          ? 'Penanda aras ilustrasi RM 16/jam. JAGA tidak menggantikan 999 atau mengesahkan pematuhan JKKP.'
                                          : 'Illustrative RM 16/hr benchmark. JAGA does not replace 999 or certify DOSH compliance.'}
                                      </p>
                                    </div>
                                  </section>
                                  );
}
