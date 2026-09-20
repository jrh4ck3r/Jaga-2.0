import React from 'react';
import { ArrowLeft, Globe, Shield, Lock, Scale, Clock, CheckCircle2, Mail, FileText, AlertTriangle } from 'lucide-react';
import { Language, getT } from '../lib/translations';

interface PrivacyNoticeProps {
  lang: Language;
  onToggleLanguage: () => void;
  onBack: () => void;
}

export const PrivacyNotice: React.FC<PrivacyNoticeProps> = ({
  lang,
  onToggleLanguage,
  onBack
}) => {
  const t = getT(lang);

  return (
    <div className="max-w-4xl mx-auto py-8 px-4 sm:px-6">
      {/* Top Controls */}
      <div className="flex justify-between items-center mb-8">
        <button
          onClick={onBack}
          className="text-xs text-white/80 hover:text-white flex items-center gap-2 liquid-glass-pill px-4 py-2.5 rounded-full transition hover:scale-105"
        >
          <ArrowLeft size={16} className="text-[#FF2A2A]" />
          <span className="font-bold">{t.privacyNavBack}</span>
        </button>

        <button
          onClick={onToggleLanguage}
          className="text-xs text-white/80 hover:text-white flex items-center gap-2 liquid-glass-pill px-4 py-2.5 rounded-full transition hover:scale-105"
        >
          <Globe size={16} className="text-[#FF2A2A]" />
          <span className="font-bold">{lang === 'bm' ? 'English Version' : 'Versi Bahasa Malaysia'}</span>
        </button>
      </div>

      {/* Main Glass Document Container */}
      <div className="liquid-glass-strong rounded-[2.5rem] p-6 sm:p-12 space-y-10 border border-white/20 shadow-2xl">
        {/* Document Header */}
        <div className="border-b border-white/10 pb-8 text-center sm:text-left space-y-3">
          <div className="inline-flex items-center gap-2 bg-[#FF2A2A]/15 border border-[#FF2A2A]/40 text-[#FF4D4D] px-4 py-1.5 rounded-full text-xs font-mono font-bold uppercase tracking-wider">
            <Shield size={14} />
            <span>PDPA Section 40 Compliance</span>
          </div>
          <h1 className="text-3xl sm:text-4xl font-black text-white tracking-tight">
            {t.privacyTitle}
          </h1>
          <p className="text-xs sm:text-sm text-white/60 font-mono">
            {t.privacyLastUpdated}
          </p>
        </div>

        {/* Section 1: What We Collect */}
        <section className="space-y-4">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-white/10 flex items-center justify-center text-white border border-white/15">
              <FileText size={18} />
            </div>
            <h2 className="text-xl font-black text-white">{t.privacySec1Title}</h2>
          </div>
          <div className="bg-white/5 border border-white/10 rounded-2xl p-5 sm:p-6 space-y-3">
            <ul className="space-y-2.5">
              {t.privacySec1Items.map((item: string, idx: number) => (
                <li key={idx} className="flex items-start gap-3 text-sm text-white/85 leading-relaxed">
                  <span className="w-1.5 h-1.5 rounded-full bg-[#FF2A2A] mt-2 shrink-0"></span>
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          </div>
        </section>

        {/* Section 2: Why We Collect It */}
        <section className="space-y-4">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-red-500/15 flex items-center justify-center text-[#FF4D4D] border border-red-500/30">
              <AlertTriangle size={18} />
            </div>
            <h2 className="text-xl font-black text-white">{t.privacySec2Title}</h2>
          </div>
          <div className="bg-white/5 border border-white/10 rounded-2xl p-5 sm:p-6">
            <p className="text-sm sm:text-base text-white/90 leading-relaxed font-medium">
              {t.privacySec2Content}
            </p>
          </div>
        </section>

        {/* Section 3: Who Can See It */}
        <section className="space-y-4">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-blue-500/15 flex items-center justify-center text-blue-400 border border-blue-500/30">
              <Shield size={18} />
            </div>
            <h2 className="text-xl font-black text-white">{t.privacySec3Title}</h2>
          </div>
          <div className="bg-white/5 border border-white/10 rounded-2xl p-5 sm:p-6 space-y-3">
            <ul className="space-y-2.5">
              {t.privacySec3Items.map((item: string, idx: number) => (
                <li key={idx} className="flex items-start gap-3 text-sm text-white/85 leading-relaxed">
                  <CheckCircle2 size={16} className="text-emerald-400 mt-0.5 shrink-0" />
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          </div>
        </section>

        {/* Section 4: Legal Basis */}
        <section className="space-y-4">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-amber-500/15 flex items-center justify-center text-amber-400 border border-amber-500/30">
              <Scale size={18} />
            </div>
            <h2 className="text-xl font-black text-white">{t.privacySec4Title}</h2>
          </div>
          <div className="bg-gradient-to-br from-amber-500/10 via-white/5 to-transparent border border-amber-500/30 rounded-2xl p-5 sm:p-6 space-y-3">
            <p className="text-sm text-white/90 leading-relaxed">
              {t.privacySec4P1}
            </p>
            <p className="text-sm text-white/80 leading-relaxed pt-2 border-t border-white/10">
              {t.privacySec4P2}
            </p>
          </div>
        </section>

        {/* Section 5: How Long We Keep It */}
        <section className="space-y-4">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-purple-500/15 flex items-center justify-center text-purple-400 border border-purple-500/30">
              <Clock size={18} />
            </div>
            <h2 className="text-xl font-black text-white">{t.privacySec5Title}</h2>
          </div>
          <div className="bg-white/5 border border-white/10 rounded-2xl p-5 sm:p-6">
            <p className="text-sm text-white/85 leading-relaxed">
              {t.privacySec5Content}
            </p>
          </div>
        </section>

        {/* Section 6: Your Rights */}
        <section className="space-y-4">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-emerald-500/15 flex items-center justify-center text-emerald-400 border border-emerald-500/30">
              <CheckCircle2 size={18} />
            </div>
            <h2 className="text-xl font-black text-white">{t.privacySec6Title}</h2>
          </div>
          <div className="bg-white/5 border border-white/10 rounded-2xl p-5 sm:p-6 space-y-3">
            <p className="text-xs text-white/60 uppercase font-mono tracking-wider font-bold">
              {t.privacySec6Intro}
            </p>
            <ul className="space-y-2.5">
              {t.privacySec6Items.map((item: string, idx: number) => (
                <li key={idx} className="flex items-start gap-3 text-sm text-white/85 leading-relaxed">
                  <span className="w-2 h-2 rounded-full bg-emerald-400 mt-1.5 shrink-0"></span>
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          </div>
        </section>

        {/* Section 7: Security */}
        <section className="space-y-4">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-white/10 flex items-center justify-center text-white border border-white/15">
              <Lock size={18} />
            </div>
            <h2 className="text-xl font-black text-white">{t.privacySec7Title}</h2>
          </div>
          <div className="bg-white/5 border border-white/10 rounded-2xl p-5 sm:p-6">
            <p className="text-sm text-white/85 leading-relaxed">
              {t.privacySec7Content}
            </p>
          </div>
        </section>

        {/* Section 8: Contact */}
        <section className="space-y-4">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-[#FF2A2A]/15 flex items-center justify-center text-[#FF4D4D] border border-[#FF2A2A]/30">
              <Mail size={18} />
            </div>
            <h2 className="text-xl font-black text-white">{t.privacySec8Title}</h2>
          </div>
          <div className="bg-white/5 border border-white/10 rounded-2xl p-5 sm:p-6 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
            <div>
              <p className="text-sm text-white/80">{t.privacySec8Content}</p>
              <a
                href={`mailto:${t.privacySec8Email}`}
                className="text-base font-mono font-bold text-[#FF4D4D] hover:underline"
              >
                {t.privacySec8Email}
              </a>
            </div>
            <a
              href={`mailto:${t.privacySec8Email}`}
              className="bg-[#FF2A2A] hover:bg-red-600 text-white font-black text-xs px-5 py-3 rounded-xl transition shadow-lg hover:scale-105"
            >
              Email Support
            </a>
          </div>
        </section>

        {/* Bottom Back Button */}
        <div className="pt-6 border-t border-white/10 text-center">
          <button
            onClick={onBack}
            className="text-xs text-white/60 hover:text-white transition underline"
          >
            {t.privacyNavBack}
          </button>
        </div>
      </div>
    </div>
  );
};
