import { useEffect } from 'react';

const LIGHT_RADIUS = 280;

export function BorderFlashlightObserver() {
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const finePointer = window.matchMedia('(hover: hover) and (pointer: fine)').matches;
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (!finePointer || reduced) return;

    let rafId = 0;
    let lastX = -9999;
    let lastY = -9999;
    let active = false;

    const update = () => {
      rafId = 0;
      const cards = document.querySelectorAll<HTMLElement>('[data-flashlight]');
      if (!active) {
        cards.forEach((el) => {
          el.style.setProperty('--fl-op', '0');
        });
        return;
      }

      const rects: Array<{ el: HTMLElement; rect: DOMRect }> = [];
      cards.forEach((el) => {
        rects.push({ el, rect: el.getBoundingClientRect() });
      });

      for (const { el, rect } of rects) {
        const x = lastX - rect.left;
        const y = lastY - rect.top;
        const dx = Math.max(0, -x, x - rect.width);
        const dy = Math.max(0, -y, y - rect.height);
        const dist = Math.hypot(dx, dy);
        if (dist < LIGHT_RADIUS) {
          el.style.setProperty('--fl-x', `${x}px`);
          el.style.setProperty('--fl-y', `${y}px`);
          el.style.setProperty('--fl-op', '1');
        } else {
          el.style.setProperty('--fl-op', '0');
        }
      }
    };

    const schedule = () => {
      if (!rafId) rafId = window.requestAnimationFrame(update);
    };

    const onPointerMove = (e: PointerEvent) => {
      lastX = e.clientX;
      lastY = e.clientY;
      active = true;
      schedule();
    };

    const onClear = () => {
      active = false;
      schedule();
    };

    const onScroll = () => {
      if (active) schedule();
    };

    document.addEventListener('pointermove', onPointerMove, { passive: true });
    document.addEventListener('pointerleave', onClear);
    window.addEventListener('blur', onClear);
    window.addEventListener('scroll', onScroll, { passive: true });

    return () => {
      if (rafId) window.cancelAnimationFrame(rafId);
      document.removeEventListener('pointermove', onPointerMove);
      document.removeEventListener('pointerleave', onClear);
      window.removeEventListener('blur', onClear);
      window.removeEventListener('scroll', onScroll);
    };
  }, []);

  return null;
}
