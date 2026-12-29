import React, { useRef, useState } from 'react';

export interface TiltedCardProps {
  children: React.ReactNode;
  className?: string;
  maxTilt?: number;
  scaleOnHover?: number;
  glare?: boolean;
}

export function TiltedCard({
  children,
  className = '',
  maxTilt = 10,
  scaleOnHover = 1.02,
  glare = true,
}: TiltedCardProps) {
  const outerRef = useRef<HTMLDivElement>(null);
  const [transform, setTransform] = useState('rotateX(0deg) rotateY(0deg) scale3d(1, 1, 1)');
  const [glareState, setGlareState] = useState({ x: 50, y: 50, opacity: 0 });
  const [isHovering, setIsHovering] = useState(false);

  const shouldDisable = () => {
    if (typeof window === 'undefined') return true;
    const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    const coarse = window.matchMedia?.('(pointer: coarse)').matches;
    return Boolean(reduced || coarse);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (shouldDisable()) return;
    const el = outerRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const px = (e.clientX - rect.left) / Math.max(1, rect.width);
    const py = (e.clientY - rect.top) / Math.max(1, rect.height);
    const rotY = (px - 0.5) * maxTilt * 2;
    const rotX = (0.5 - py) * maxTilt * 2;
    setIsHovering(true);
    setTransform(
      `rotateX(${rotX.toFixed(2)}deg) rotateY(${rotY.toFixed(2)}deg) scale3d(${scaleOnHover}, ${scaleOnHover}, 1)`
    );
    if (glare) {
      setGlareState({ x: px * 100, y: py * 100, opacity: 0.22 });
    }
  };

  const handlePointerLeave = () => {
    setIsHovering(false);
    setTransform('rotateX(0deg) rotateY(0deg) scale3d(1, 1, 1)');
    setGlareState((prev) => ({ ...prev, opacity: 0 }));
  };

  return (
    <div
      ref={outerRef}
      onPointerMove={handlePointerMove}
      onPointerLeave={handlePointerLeave}
      className={className}
      style={{ perspective: '900px' }}
    >
      <div
        className="relative w-full h-full will-change-transform"
        style={{
          transform,
          transformStyle: 'preserve-3d',
          transition: isHovering
            ? 'transform 90ms ease-out'
            : 'transform 420ms cubic-bezier(0.22, 1, 0.36, 1)',
        }}
      >
        {children}
        {glare && (
          <span
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 rounded-3xl transition-opacity duration-300 z-10"
            style={{
              opacity: glareState.opacity,
              background: `radial-gradient(240px circle at ${glareState.x}% ${glareState.y}%, rgba(255,255,255,0.55), transparent 70%)`,
            }}
          />
        )}
      </div>
    </div>
  );
}
