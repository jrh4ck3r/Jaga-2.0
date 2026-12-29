import React, { useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { ArrowUpRight, Plus } from 'lucide-react';
import { getT, Language } from '../lib/translations';

interface FaqSectionProps {
  lang: Language;
}

export function FaqSection({ lang }: FaqSectionProps) {
  const t = getT(lang);
  const [openId, setOpenId] = useState<string | null>(null);

  const toggleItem = (id: string) => {
    setOpenId((prev) => (prev === id ? null : id));
  };

  return (
    <section
      aria-label={t.faqTitle}
      className="pt-12 sm:pt-16 pb-4 max-w-[1120px] mx-auto w-full"
    >
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-14 items-start">
        {/* LEFT STICKY EDITORIAL COLUMN (4 COLS) */}
        <div className="lg:col-span-4 lg:sticky lg:top-28 space-y-5">
          <span className="text-[10px] font-mono uppercase tracking-[0.26em] text-white/40 block">
            {t.faqBadge}
          </span>

          <h2 className="text-3xl sm:text-[34px] font-display font-semibold text-white tracking-[-0.025em] leading-[1.15]">
            {t.faqTitle}
          </h2>

          <p className="text-xs sm:text-sm text-white/55 leading-relaxed">
            {t.faqSubtitle}
          </p>

          <div className="border-t border-white/[0.08] pt-5 space-y-2">
            <p className="text-xs text-white/45">
              {lang === 'bm' ? 'Masih ada soalan khusus?' : 'Still have a specific question?'}
            </p>
            <a
              href="mailto:jagamybiz@gmail.com"
              className="inline-flex items-center gap-1.5 text-xs font-mono text-white/80 hover:text-white underline underline-offset-4 decoration-white/25 hover:decoration-white/75 transition"
            >
              <span>jagamybiz@gmail.com</span>
              <ArrowUpRight size={13} className="text-[#FF2A2A]" />
            </a>
          </div>
        </div>

        {/* RIGHT SINGLE OBSIDIAN GALLERY FRAME (8 COLS) */}
        <div
          data-flashlight
          className="lg:col-span-8 rounded-[28px] bg-[#06080F]/90 border border-white/[0.09] backdrop-blur-xl overflow-hidden relative"
        >
          <div
            className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-white/25 to-transparent"
            aria-hidden="true"
          />

          <div
            role="region"
            aria-label={t.faqTitle}
            className="divide-y divide-white/[0.07]"
          >
            {t.faqItems.map((item, idx) => {
              const isOpen = openId === item.id;
              const buttonId = `faq-btn-${item.id}`;
              const answerId = `faq-answer-${item.id}`;

              return (
                <div key={item.id}>
                  <button
                    id={buttonId}
                    type="button"
                    aria-expanded={isOpen}
                    aria-controls={answerId}
                    onClick={() => toggleItem(item.id)}
                    className="w-full py-5 px-6 sm:px-8 flex items-center justify-between text-left gap-5 hover:bg-white/[0.018] transition-colors duration-200 group cursor-pointer select-none"
                  >
                    <div className="flex items-baseline gap-4 min-w-0">
                      <span
                        className={`font-mono text-[11px] tracking-wider shrink-0 transition-colors ${
                          isOpen
                            ? 'text-[#FF2A2A]'
                            : 'text-white/30 group-hover:text-white/55'
                        }`}
                      >
                        {String(idx + 1).padStart(2, '0')}
                      </span>
                      <span
                        className={`text-sm sm:text-[15px] font-medium leading-snug transition-all duration-200 group-hover:translate-x-0.5 ${
                          isOpen
                            ? 'text-white'
                            : 'text-white/80 group-hover:text-white'
                        }`}
                      >
                        {item.question}
                      </span>
                    </div>

                    <Plus
                      size={16}
                      aria-hidden="true"
                      className={`shrink-0 transition-transform duration-300 ${
                        isOpen
                          ? 'rotate-45 text-[#FF2A2A]'
                          : 'text-white/35 group-hover:text-white/75'
                      }`}
                    />
                  </button>

                  <AnimatePresence initial={false}>
                    {isOpen && (
                      <motion.div
                        id={answerId}
                        role="region"
                        aria-labelledby={buttonId}
                        initial={{ height: 0, opacity: 0 }}
                        animate={{ height: 'auto', opacity: 1 }}
                        exit={{ height: 0, opacity: 0 }}
                        transition={{ duration: 0.25, ease: 'easeInOut' }}
                        className="overflow-hidden"
                      >
                        <div className="pl-[52px] sm:pl-[60px] pr-6 sm:pr-10 pb-6 text-xs sm:text-sm text-white/55 leading-relaxed font-normal">
                          {item.answer}
                        </div>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </section>
  );
}
