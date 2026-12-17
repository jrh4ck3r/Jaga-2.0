import React, { useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { ChevronDown, HelpCircle } from 'lucide-react';
import { getT, Language } from '../lib/translations';

interface FaqSectionProps {
  lang: Language;
}

export function FaqSection({ lang }: FaqSectionProps) {
  const t = getT(lang);
  const [openId, setOpenId] = useState<string | null>(null);

  const toggleItem = (id: string) => {
    setOpenId(prev => (prev === id ? null : id));
  };

  return (
    <section 
      aria-label={t.faqTitle}
      className="pt-12 sm:pt-16 pb-4 space-y-8 max-w-4xl mx-auto w-full px-2 sm:px-4"
    >
      {/* Section Header */}
      <div className="text-center space-y-3">
        <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-red-500/10 border border-red-500/30 text-[11px] font-mono font-bold text-[#FF2A2A] tracking-wider uppercase">
          <HelpCircle size={13} className="shrink-0" />
          <span>{t.faqBadge}</span>
        </div>

        <h2 className="text-3xl sm:text-4xl font-display font-extrabold text-white tracking-tight">
          {t.faqTitle}
        </h2>

        <p className="text-xs sm:text-sm text-white/65 max-w-xl mx-auto leading-relaxed pt-1">
          {t.faqSubtitle}
        </p>
      </div>

      {/* Accordion List */}
      <div 
        role="region" 
        aria-label={t.faqTitle}
        className="space-y-3"
      >
        {t.faqItems.map((item, idx) => {
          const isOpen = openId === item.id;
          const buttonId = `faq-btn-${item.id}`;
          const answerId = `faq-answer-${item.id}`;

          return (
            <div
              key={item.id}
              className={`sentinel-card rounded-2xl transition-all duration-300 ${
                isOpen 
                  ? 'border-red-500/45 border-l-2 border-l-[#FF2A2A] bg-white/[0.04] shadow-lg shadow-red-500/10' 
                  : 'hover:border-white/20'
              }`}
            >
              <button
                id={buttonId}
                type="button"
                aria-expanded={isOpen}
                aria-controls={answerId}
                onClick={() => toggleItem(item.id)}
                className="w-full min-h-[52px] py-4 sm:py-5 px-5 sm:px-6 flex items-center justify-between text-left gap-4 focus-visible:ring-2 focus-visible:ring-[#FF2A2A] rounded-2xl transition-colors duration-200 group cursor-pointer select-none"
              >
                <div className="flex items-center gap-3.5 min-w-0">
                  <span className={`font-mono text-xs font-bold shrink-0 ${isOpen ? 'text-[#FF2A2A]' : 'text-white/35 group-hover:text-white/60'}`}>
                    {String(idx + 1).padStart(2, '0')}
                  </span>
                  <span className={`text-sm sm:text-base font-bold transition-colors duration-200 ${
                    isOpen ? 'text-white' : 'text-white/90 group-hover:text-white'
                  }`}>
                    {item.question}
                  </span>
                </div>

                <div 
                  className={`w-8 h-8 rounded-full flex items-center justify-center shrink-0 transition-transform duration-300 ${
                    isOpen 
                      ? 'bg-red-500/20 text-[#FF2A2A] rotate-180 border border-red-500/30' 
                      : 'bg-white/5 text-white/50 group-hover:text-white group-hover:bg-white/10 border border-white/10'
                  }`}
                  aria-hidden="true"
                >
                  <ChevronDown size={18} />
                </div>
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
                    <div className="px-5 sm:px-6 pb-5 pt-1 text-xs sm:text-sm text-white/70 leading-relaxed border-t border-white/5 font-normal">
                      {item.answer}
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          );
        })}
      </div>
    </section>
  );
}
