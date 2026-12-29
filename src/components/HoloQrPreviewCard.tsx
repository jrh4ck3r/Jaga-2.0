import React, { useEffect, useRef, useState } from 'react';
import { motion, useMotionValue, useSpring } from 'motion/react';
import QRCode from 'qrcode';
import { QrCode as QrIcon } from 'lucide-react';
import type { Language } from '../lib/translations';

interface HoloQrPreviewCardProps {
  lang: Language;
}

export function HoloQrPreviewCard({ lang }: HoloQrPreviewCardProps) {
  const bm = lang === 'bm';
  const ref = useRef<HTMLDivElement>(null);
  const [qrUrl, setQrUrl] = useState<string | null>(null);
  const [hovered, setHovered] = useState(false);
  const [sheen, setSheen] = useState({ x: 50, y: 35 });

  const rxRaw = useMotionValue(0);
  const ryRaw = useMotionValue(0);
  const rotateX = useSpring(rxRaw, { stiffness: 260, damping: 24 });
  const rotateY = useSpring(ryRaw, { stiffness: 260, damping: 24 });

  useEffect(() => {
    let active = true;
    QRCode.toDataURL('https://jagamy.com', {
      width: 220,
      margin: 1,
      errorCorrectionLevel: 'M',
      color: { dark: '#04060B', light: '#FFFFFF' },
    })
      .then((url) => {
        if (active) setQrUrl(url);
      })
      .catch(() => {
        // Fallback stays as clean icon
      });
    return () => {
      active = false;
    };
  }, []);

  const handleMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const el = ref.current;
    if (!el) return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const rect = el.getBoundingClientRect();
    const px = (e.clientX - rect.left) / Math.max(1, rect.width);
    const py = (e.clientY - rect.top) / Math.max(1, rect.height);
    ryRaw.set((px - 0.5) * 18);
    rxRaw.set((0.5 - py) * 18);
    setSheen({ x: px * 100, y: py * 100 });
  };

  const handleLeave = () => {
    setHovered(false);
    rxRaw.set(0);
    ryRaw.set(0);
    setSheen({ x: 50, y: 35 });
  };

  return (
    <div className="w-full lg:w-[34%] flex justify-center" style={{ perspective: '960px' }}>
      <motion.div
        ref={ref}
        onPointerEnter={() => setHovered(true)}
        onPointerMove={handleMove}
        onPointerLeave={handleLeave}
        style={{
          rotateX,
          rotateY,
          transformStyle: 'preserve-3d',
        }}
        className="w-full max-w-[290px] rounded-3xl bg-[#06080F]/95 border border-white/[0.11] p-6 text-center space-y-4 relative shadow-[0_24px_56px_-18px_rgba(0,0,0,0.85)] select-none"
      >
        {/* Specular pointer sheen */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 rounded-3xl transition-opacity duration-300"
          style={{
            opacity: hovered ? 1 : 0.45,
            background: `radial-gradient(220px circle at ${sheen.x}% ${sheen.y}%, rgba(255,255,255,0.10), rgba(255,42,42,0.06) 45%, transparent 72%)`,
          }}
        />

        {/* Top hairline highlight */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 top-0 h-px rounded-t-3xl bg-gradient-to-r from-transparent via-white/25 to-transparent"
        />

        {/* Layer 3 (Highest depth): Live status pill */}
        <div
          style={{ transform: 'translateZ(32px)' }}
          className="relative z-10 inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white/[0.04] border border-white/[0.10] font-mono text-[10px] font-semibold text-white/80"
        >
          <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
          <span>{bm ? 'Aktif 24/7 · Tanpa Aplikasi' : 'Active 24/7 · App-Free'}</span>
        </div>

        {/* Layer 2 (Mid depth): Real QR Tile + Optical Crimson Sweep */}
        <div
          style={{ transform: 'translateZ(20px)' }}
          className="relative z-10 w-28 h-28 mx-auto rounded-2xl bg-white p-2 flex items-center justify-center shadow-[0_14px_30px_rgba(0,0,0,0.55)] overflow-hidden"
        >
          {qrUrl ? (
            <img src={qrUrl} alt="JAGAMY Emergency QR Preview" className="w-full h-full object-contain block" />
          ) : (
            <QrIcon size={72} className="text-slate-950" />
          )}

          {/* Optical crimson scan line */}
          <motion.div
            aria-hidden="true"
            animate={
              hovered
                ? { top: ['6%', '90%', '6%'], opacity: [0.95, 0.95, 0.95] }
                : { top: ['10%', '86%', '10%'], opacity: [0.0, 0.7, 0.0] }
            }
            transition={{
              duration: hovered ? 1.8 : 3.6,
              repeat: Infinity,
              ease: 'easeInOut',
            }}
            className="pointer-events-none absolute inset-x-1 h-[2px] bg-[#FF2A2A] shadow-[0_0_12px_2px_rgba(255,42,42,0.75)]"
          />
        </div>

        {/* Layer 3: Caption */}
        <div style={{ transform: 'translateZ(28px)' }} className="relative z-10 space-y-1">
          <div className="text-sm font-display font-bold text-white tracking-tight">
            JAGA<span className="text-[#FF2A2A]">MY</span> Personal QR
          </div>
          <p className="text-[11.5px] text-white/55 leading-relaxed">
            {bm
              ? 'Jenis darah, alahan ubat & panggilan terus waris.'
              : 'Blood type, drug allergies & one-tap emergency calling.'}
          </p>
        </div>
      </motion.div>
    </div>
  );
}
export default HoloQrPreviewCard;
