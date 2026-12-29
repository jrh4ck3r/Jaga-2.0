import React from 'react';

export interface GlareHoverProps {
  children: React.ReactNode;
  className?: string;
  glareColor?: string;
}

export function GlareHover({
  children,
  className = '',
  glareColor = 'rgba(255, 255, 255, 0.34)',
}: GlareHoverProps) {
  return (
    <div className={`relative overflow-hidden group ${className}`}>
      {children}
      <span
        aria-hidden="true"
        className="pointer-events-none motion-reduce:hidden absolute inset-y-0 -left-1/2 w-1/2 -skew-x-25 -translate-x-full group-hover:translate-x-[360%] transition-transform duration-700 ease-out z-10"
        style={{
          background: `linear-gradient(90deg, transparent 0%, ${glareColor} 50%, transparent 100%)`,
        }}
      />
    </div>
  );
}
