import React from 'react';
import { motion } from 'motion/react';

export interface AnimatedContentProps {
  children: React.ReactNode;
  distance?: number;
  direction?: 'vertical' | 'horizontal';
  delay?: number;
  duration?: number;
  scale?: number;
  className?: string;
}

export function AnimatedContent({
  children,
  distance = 28,
  direction = 'vertical',
  delay = 0,
  duration = 0.6,
  scale = 1,
  className = '',
}: AnimatedContentProps) {
  const prefersReduced =
    typeof window !== 'undefined' &&
    window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

  if (prefersReduced) {
    return <div className={className}>{children}</div>;
  }

  const initial =
    direction === 'horizontal'
      ? { opacity: 0, x: distance, scale }
      : { opacity: 0, y: distance, scale };

  return (
    <motion.div
      className={className}
      initial={initial}
      whileInView={{ opacity: 1, x: 0, y: 0, scale: 1 }}
      viewport={{ once: true, amount: 0.12 }}
      transition={{
        duration,
        delay,
        ease: [0.22, 1, 0.36, 1],
      }}
    >
      {children}
    </motion.div>
  );
}
