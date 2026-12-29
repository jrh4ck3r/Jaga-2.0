import React from 'react';
import { motion } from 'motion/react';
import { ArrowRight, QrCode } from 'lucide-react';
import type { Language } from '../lib/translations';
import { BlurText, GlareHover } from './reactbits';
import { getB2BWhatsAppUrl } from '../../shared/b2bPricing';

export function ScrollSignalDivider({ code }: { code: string }) {
  return (
    <div className="relative py-2 flex items-center justify-center select-none" aria-hidden="true">
      <motion.div
        initial={{ scaleX: 0, opacity: 0 }}
        whileInView={{ scaleX: 1, opacity: 1 }}
        viewport={{ once: true, amount: 0.6 }}
        transition={{ duration: 0.7, ease: [0.22, 1, 0.36, 1] }}
        className="w-full h-px origin-center bg-gradient-to-r from-transparent via-white/[0.14] to-transparent"
      />
      <motion.div
        initial={{ opacity: 0, scale: 0.9 }}
        whileInView={{ opacity: 1, scale: 1 }}
        viewport={{ once: true, amount: 0.6 }}
        transition={{ duration: 0.4, delay: 0.12 }}
        className="absolute px-3 py-0.5 rounded-full bg-[#04060B] border border-white/[0.09] inline-flex items-center gap-1.5"
      >
        <span className="w-1 h-1 rounded-full bg-[#FF2A2A]" />
        <span className="font-mono text-[9px] tracking-[0.22em] text-white/40 uppercase">{code}</span>
      </motion.div>
    </div>
  );
}

export function PublicPageTransition({
  pageKey,
  children,
}: {
  pageKey: string;
  children: React.ReactNode;
}) {
  return (
    <motion.div
      key={pageKey}
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
    >
      {children}
    </motion.div>
  );
}

interface ClosingConversionStageProps {
  lang: Language;
  onGetProtectedB2C: () => void;
}

export function ClosingConversionStage({ lang, onGetProtectedB2C }: ClosingConversionStageProps) {
  const bm = lang === 'bm';
  return (
    <section
      aria-label={bm ? 'Mulakan perlindungan JAGA' : 'Start JAGA protection'}
      data-flashlight
      className="rounded-3xl bg-[#07090F]/85 backdrop-blur-xl border border-white/[0.08] px-6 py-12 sm:px-12 sm:py-14 text-center relative overflow-hidden"
    >
      <div
        className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-white/20 to-transparent"
        aria-hidden="true"
      />
      <div
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            'radial-gradient(ellipse 55% 60% at 50% 0%, rgba(255,42,42,0.11) 0%, transparent 70%)',
        }}
        aria-hidden="true"
      />

      <div className="relative z-10 max-w-2xl mx-auto space-y-5">
        <div className="inline-flex items-center gap-2 px-3.5 py-1 rounded-full bg-white/[0.04] border border-white/[0.09] font-mono text-[10px] uppercase tracking-[0.2em] text-white/65">
          <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
          <span>{bm ? '24/7 TANPA APLIKASI · PDPA 2010' : '24/7 APP-FREE · PDPA 2010'}</span>
        </div>

        <BlurText
          as="h2"
          text={bm ? 'Bersedia apabila setiap saat bermakna.' : 'Ready when every second matters.'}
          className="text-3xl sm:text-4xl font-display font-bold text-white tracking-[-0.025em] justify-center"
        />

        <p className="text-xs sm:text-sm text-white/55 leading-relaxed max-w-lg mx-auto">
          {bm
            ? 'Lindungi diri anda di jalan raya atau lengkapkan seluruh pasukan tapak kerja dengan identiti QR kecemasan JAGA.'
            : 'Equip yourself on the road or deploy verified emergency QR readiness across your entire Malaysian workforce.'}
        </p>

        <div className="pt-2 flex flex-wrap items-center justify-center gap-3">
          <GlareHover className="rounded-full inline-flex" glareColor="rgba(255, 42, 42, 0.22)">
            <button
              type="button"
              onClick={onGetProtectedB2C}
              className="bg-white hover:bg-white/90 text-slate-950 font-semibold text-xs sm:text-sm px-7 py-3.5 rounded-full shadow-lg transition flex items-center gap-2 cursor-pointer"
            >
              <QrCode size={15} />
              <span>{bm ? 'Dapatkan Perlindungan Peribadi' : 'Get Personal Protection'}</span>
              <ArrowRight size={14} />
            </button>
          </GlareHover>

          <a
            href={getB2BWhatsAppUrl()}
            target="_blank"
            rel="noopener noreferrer"
            className="bg-white/[0.04] hover:bg-white/[0.09] text-white/90 font-semibold text-xs sm:text-sm px-6 py-3.5 rounded-full border border-white/[0.11] transition inline-flex items-center gap-2"
          >
            <span>{bm ? 'Sebut Harga Tenaga Kerja (B2B)' : 'Request Workforce Quote (B2B)'}</span>
            <ArrowRight size={14} className="text-[#FF2A2A]" />
          </a>
        </div>
      </div>
    </section>
  );
}
