import React, { useRef } from 'react';

export interface BorderGlowProps {
  children: React.ReactNode;
  className?: string;
  glowColor?: string;
  secondaryColor?: string;
  borderRadius?: string;
}

export function BorderGlow({
  children,
  className = '',
  glowColor = 'rgba(255, 42, 42, 0.7)',
  secondaryColor = 'rgba(255, 120, 120, 0.25)',
  borderRadius = '1.5rem',
}: BorderGlowProps) {
  const wrapRef = useRef<HTMLDivElement>(null);

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const el = wrapRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    el.style.setProperty('--bg-x', `${e.clientX - rect.left}px`);
    el.style.setProperty('--bg-y', `${e.clientY - rect.top}px`);
    el.style.setProperty('--bg-op', '1');
  };

  const handlePointerLeave = () => {
    wrapRef.current?.style.setProperty('--bg-op', '0');
  };

  return (
    <div
      ref={wrapRef}
      onPointerMove={handlePointerMove}
      onPointerLeave={handlePointerLeave}
      className={`relative ${className}`}
      style={{ borderRadius }}
    >
      {children}
      <span
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 z-20 transition-opacity duration-300"
        style={{
          borderRadius,
          padding: '1.5px',
          opacity: 'var(--bg-op, 0)',
          background: `radial-gradient(260px circle at var(--bg-x, 50%) var(--bg-y, 50%), ${glowColor}, ${secondaryColor} 45%, transparent 72%)`,
          WebkitMask:
            'linear-gradient(#fff 0 0) content-box, linear-gradient(#fff 0 0)',
          WebkitMaskComposite: 'xor',
          mask: 'linear-gradient(#fff 0 0) content-box, linear-gradient(#fff 0 0)',
          maskComposite: 'exclude',
        }}
      />
    </div>
  );
}
