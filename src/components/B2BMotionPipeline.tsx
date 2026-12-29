import React, { useEffect, useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  Building2,
  Users,
  QrCode,
  CreditCard,
  Download,
  HardHat,
  Briefcase,
  Truck,
  ShieldCheck,
  Printer,
} from 'lucide-react';
import type { Language } from '../lib/translations';

interface B2BProps {
  lang: Language;
}

export function B2BWorkflowPipeline({ lang }: B2BProps) {
  const bm = lang === 'bm';
  const [activeIdx, setActiveIdx] = useState(0);
  const [paused, setPaused] = useState(false);
  const [reduced, setReduced] = useState(false);

  useEffect(() => {
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    setReduced(mq.matches);
    const onChange = (e: MediaQueryListEvent) => setReduced(e.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  useEffect(() => {
    if (paused || reduced) return;
    const id = window.setInterval(() => {
      setActiveIdx((prev) => (prev + 1) % 5);
    }, 3600);
    return () => window.clearInterval(id);
  }, [paused, reduced]);

  const steps = [
    {
      idx: '01',
      icon: <Building2 size={16} />,
      label: bm ? 'Daftar Syarikat' : 'Register Company',
      detail: bm
        ? 'Wujudkan ruang kerja organisasi dengan akses berasaskan peranan dan daftar tapak.'
        : 'Create your organization workspace with role-based access and site registries.',
    },
    {
      idx: '02',
      icon: <Users size={16} />,
      label: bm ? 'Daftar Pekerja' : 'Onboard Workers',
      detail: bm
        ? 'Kumpul maklumat kecemasan melalui pautan lapangan dan luluskan dengan pengesahan admin.'
        : 'Collect emergency records via field links and approve them through admin review.',
    },
    {
      idx: '03',
      icon: <QrCode size={16} />,
      label: bm ? 'Agih ID QR' : 'Assign QR ID',
      detail: bm
        ? 'Jana helaian QR pukal A4 dan pautkan pelekat kalis cuaca ke topi keselamatan atau pas.'
        : 'Generate bulk A4 QR sheets and attach weatherproof stickers to helmets or passes.',
    },
    {
      idx: '04',
      icon: <CreditCard size={16} />,
      label: bm ? 'Urus Bil' : 'Manage Billing',
      detail: bm
        ? 'Pindahan bank terus melalui Sebut Harga, Invois 7 hari, dan tempoh ehsan pembaharuan 14 hari.'
        : 'Direct bank transfer via Quotation, 7-day Invoice, and 14-day renewal grace period.',
    },
    {
      idx: '05',
      icon: <Download size={16} />,
      label: bm ? 'Muat Turun Dokumen' : 'Download Documents',
      detail: bm
        ? 'Akses resit rasmi, laporan keselamatan PDF bulanan, dan rekod sedia audit pada bila-bila masa.'
        : 'Access official receipts, monthly PDF safety reports, and audit-ready records anytime.',
    },
  ];

  const activeStep = steps[activeIdx];

  return (
    <div
      className="rounded-2xl bg-[#07090F]/80 backdrop-blur-xl border border-white/[0.08] overflow-hidden relative"
      data-flashlight
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onFocus={() => setPaused(true)}
      onBlur={() => setPaused(false)}
    >
      <div className="grid grid-cols-1 sm:grid-cols-5 divide-y sm:divide-y-0 sm:divide-x divide-white/[0.07]">
        {steps.map((step, i) => {
          const active = activeIdx === i;
          return (
            <button
              key={step.idx}
              type="button"
              onClick={() => setActiveIdx(i)}
              onMouseEnter={() => setActiveIdx(i)}
              aria-pressed={active}
              className="p-4 sm:p-5 flex sm:flex-col items-center sm:items-start justify-between gap-3 text-left relative cursor-pointer transition-colors hover:bg-white/[0.02]"
            >
              {active && (
                <motion.div
                  layoutId="b2b-pipeline-active"
                  transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                  className="pointer-events-none absolute inset-0 bg-white/[0.035]"
                  aria-hidden="true"
                >
                  <div className="absolute inset-x-0 top-0 h-[2px] bg-[#FF2A2A]" />
                </motion.div>
              )}

              <div className="relative z-10 flex items-center justify-between w-full">
                <span
                  className={`font-mono text-[10px] font-bold transition-colors ${
                    active ? 'text-[#FF2A2A]' : 'text-white/35'
                  }`}
                >
                  {step.idx}
                </span>
                <span
                  className={`transition-colors ${
                    active ? 'text-[#FF2A2A]' : 'text-white/45'
                  }`}
                >
                  {step.icon}
                </span>
              </div>

              <span
                className={`relative z-10 text-xs font-semibold transition-colors whitespace-nowrap sm:whitespace-normal ${
                  active ? 'text-white' : 'text-white/65'
                }`}
              >
                {step.label}
              </span>
            </button>
          );
        })}
      </div>

      {/* Slim Animated Operational Telemetry Bar */}
      <div className="border-t border-white/[0.07] bg-white/[0.015] px-5 py-2.5 flex items-center justify-between gap-4 min-h-[40px]">
        <div className="flex items-center gap-2.5 min-w-0">
          <span className="w-1.5 h-1.5 rounded-full bg-[#FF2A2A] shrink-0" />
          <AnimatePresence mode="wait">
            <motion.p
              key={`${lang}-${activeStep.idx}`}
              initial={{ opacity: 0, y: 4 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -4 }}
              transition={{ duration: 0.18 }}
              className="text-[11px] font-mono text-white/65 truncate sm:whitespace-normal"
            >
              <span className="text-white/90 font-semibold mr-2">{activeStep.idx}:</span>
              {activeStep.detail}
            </motion.p>
          </AnimatePresence>
        </div>
        <span className="hidden md:inline font-mono text-[10px] text-white/30 uppercase tracking-[0.16em] shrink-0">
          {bm ? 'ALIRAN B2B' : 'B2B PIPELINE'}
        </span>
      </div>
    </div>
  );
}

export function B2BSectorMarquee({ lang }: B2BProps) {
  const bm = lang === 'bm';
  const items = bm
    ? [
        { icon: <HardHat size={13} className="text-amber-400" />, text: 'PEMBINAAN & SIVIL' },
        { icon: <Briefcase size={13} className="text-white/65" />, text: 'KILANG PERKILANGAN' },
        { icon: <Building2 size={13} className="text-emerald-400" />, text: 'FASILITI & M&E' },
        { icon: <Truck size={13} className="text-[#FF2A2A]" />, text: 'LOGISTIK & ARMADA' },
        { icon: <ShieldCheck size={13} className="text-emerald-400" />, text: 'KEBENARAN JELAS PDPA 2010' },
        { icon: <QrCode size={13} className="text-white/65" />, text: 'QR TANPA APLIKASI 24/7' },
        { icon: <Printer size={13} className="text-amber-400" />, text: 'PELEKAT A4 KALIS CUACA' },
      ]
    : [
        { icon: <HardHat size={13} className="text-amber-400" />, text: 'CONSTRUCTION & CIVIL' },
        { icon: <Briefcase size={13} className="text-white/65" />, text: 'MANUFACTURING PLANTS' },
        { icon: <Building2 size={13} className="text-emerald-400" />, text: 'FACILITIES & M&E' },
        { icon: <Truck size={13} className="text-[#FF2A2A]" />, text: 'LOGISTICS & FLEET' },
        { icon: <ShieldCheck size={13} className="text-emerald-400" />, text: 'PDPA 2010 EXPLICIT CONSENT' },
        { icon: <QrCode size={13} className="text-white/65" />, text: '24/7 APP-FREE QR' },
        { icon: <Printer size={13} className="text-amber-400" />, text: 'A4 WEATHERPROOF STICKERS' },
      ];

  const loopItems = [...items, ...items];

  return (
    <div className="rounded-2xl bg-[#07090F]/70 border border-white/[0.07] py-3.5 px-5 flex items-center gap-5 overflow-hidden">
      <span className="text-[10px] font-mono font-semibold uppercase tracking-[0.2em] text-white/40 shrink-0 whitespace-nowrap">
        {bm ? 'SEKTOR SESUAI' : 'BUILT FOR SECTORS'}
      </span>

      <div
        className="flex-1 overflow-hidden relative"
        style={{
          WebkitMaskImage: 'linear-gradient(90deg, transparent 0%, black 7%, black 93%, transparent 100%)',
          maskImage: 'linear-gradient(90deg, transparent 0%, black 7%, black 93%, transparent 100%)',
        }}
      >
        <div className="jaga-marquee-track flex items-center gap-8 w-max">
          {loopItems.map((item, idx) => (
            <span
              key={`${item.text}-${idx}`}
              className="inline-flex items-center gap-2 font-mono text-[10.5px] tracking-[0.14em] text-white/65 whitespace-nowrap"
            >
              {item.icon}
              <span>{item.text}</span>
            </span>
          ))}
        </div>
      </div>
    </div>
  );
}
