import React, { useMemo } from 'react';
import { motion } from 'motion/react';

export interface BlurTextProps {
  text: string;
  className?: string;
  as?: 'h1' | 'h2' | 'h3' | 'p' | 'span';
  delay?: number;
  animateOnMount?: boolean;
  direction?: 'top' | 'bottom';
}

export function BlurText({
  text,
  className = '',
  as = 'p',
  delay = 55,
  animateOnMount = false,
  direction = 'bottom',
}: BlurTextProps) {
  const words = useMemo(() => text.split(' ').filter(Boolean), [text]);
  const prefersReduced =
    typeof window !== 'undefined' &&
    window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

  const Tag = as;

  if (prefersReduced) {
    return <Tag className={className}>{text}</Tag>;
  }

  const offsetY = direction === 'top' ? -14 : 14;

  return (
    <Tag className={className} aria-label={text}>
      {words.map((word, index) => (
        <motion.span
          key={`${word}-${index}`}
          aria-hidden="true"
          className="inline-block will-change-[transform,filter,opacity]"
          initial={{ filter: 'blur(8px)', opacity: 0, y: offsetY }}
          {...(animateOnMount
            ? { animate: { filter: 'blur(0px)', opacity: 1, y: 0 } }
            : {
                whileInView: { filter: 'blur(0px)', opacity: 1, y: 0 },
                viewport: { once: true, amount: 0.2 },
              })}
          transition={{
            duration: 0.55,
            delay: (index * delay) / 1000,
            ease: [0.22, 1, 0.36, 1],
          }}
        >
          {word}
          {index < words.length - 1 ? '\u00A0' : ''}
        </motion.span>
      ))}
    </Tag>
  );
}
