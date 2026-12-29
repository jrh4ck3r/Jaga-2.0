import React, { useEffect, useRef, useState } from 'react';

const LIGHT_RADIUS = 280;

/** Zero-render pointer flashlight updating --fl-x, --fl-y, --fl-op across [data-pf-card] surfaces. */
export function useProfileFlashlight() {
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const fine = window.matchMedia('(hover: hover) and (pointer: fine)').matches;
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (!fine || reduced) return;

    let rafId = 0;
    let lastX = -9999;
    let lastY = -9999;
    let active = false;

    const update = () => {
      rafId = 0;
      const cards = document.querySelectorAll<HTMLElement>('[data-pf-card]');
      if (!active) {
        cards.forEach((el) => el.style.setProperty('--fl-op', '0'));
        return;
      }
      const rects: Array<{ el: HTMLElement; rect: DOMRect }> = [];
      cards.forEach((el) => rects.push({ el, rect: el.getBoundingClientRect() }));

      for (const { el, rect } of rects) {
        const x = lastX - rect.left;
        const y = lastY - rect.top;
        const dx = Math.max(0, -x, x - rect.width);
        const dy = Math.max(0, -y, y - rect.height);
        if (Math.hypot(dx, dy) < LIGHT_RADIUS) {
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

    const onMove = (e: PointerEvent) => {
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

    document.addEventListener('pointermove', onMove, { passive: true });
    document.addEventListener('pointerleave', onClear);
    window.addEventListener('blur', onClear);
    window.addEventListener('scroll', onScroll, { passive: true });

    return () => {
      if (rafId) window.cancelAnimationFrame(rafId);
      document.removeEventListener('pointermove', onMove);
      document.removeEventListener('pointerleave', onClear);
      window.removeEventListener('blur', onClear);
      window.removeEventListener('scroll', onScroll);
    };
  }, []);
}

/** Fixed 1.5px optical crimson scroll progress filament (hidden in print & reduced motion). */
export function ScrollProgressFilament() {
  const barRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const bar = barRef.current;
    if (!bar) return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

    let rafId = 0;
    const render = () => {
      rafId = 0;
      const max = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
      const progress = Math.min(1, Math.max(0, window.scrollY / max));
      bar.style.transform = `scaleX(${progress.toFixed(4)})`;
    };
    const schedule = () => {
      if (!rafId) rafId = window.requestAnimationFrame(render);
    };

    render();
    window.addEventListener('scroll', schedule, { passive: true });
    window.addEventListener('resize', schedule);
    return () => {
      if (rafId) window.cancelAnimationFrame(rafId);
      window.removeEventListener('scroll', schedule);
      window.removeEventListener('resize', schedule);
    };
  }, []);

  return <div ref={barRef} className="pf-scroll-filament" aria-hidden="true" />;
}

interface Tilt3DCardProps {
  className?: string;
  maxTilt?: number;
  children: React.ReactNode;
}

/** Pure CSS 3D perspective specimen tilt card with specular sheen (zero vendor deps). */
export function Tilt3DCard({ className = '', maxTilt = 9, children }: Tilt3DCardProps) {
  const ref = useRef<HTMLDivElement>(null);
  const [hovered, setHovered] = useState(false);

  const handleMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const el = ref.current;
    if (!el) return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const rect = el.getBoundingClientRect();
    const px = (e.clientX - rect.left) / Math.max(1, rect.width);
    const py = (e.clientY - rect.top) / Math.max(1, rect.height);
    const ry = (px - 0.5) * maxTilt * 2;
    const rx = (0.5 - py) * maxTilt * 2;
    el.style.transform = `perspective(1000px) rotateX(${rx.toFixed(2)}deg) rotateY(${ry.toFixed(2)}deg)`;
    el.style.setProperty('--sheen-x', `${(px * 100).toFixed(1)}%`);
    el.style.setProperty('--sheen-y', `${(py * 100).toFixed(1)}%`);
  };

  const handleLeave = () => {
    setHovered(false);
    const el = ref.current;
    if (!el) return;
    el.style.transform = 'perspective(1000px) rotateX(0deg) rotateY(0deg)';
    el.style.setProperty('--sheen-x', '50%');
    el.style.setProperty('--sheen-y', '28%');
  };

  return (
    <div
      ref={ref}
      className={`pf-tilt-card ${hovered ? 'is-hovered' : ''} ${className}`}
      onPointerEnter={() => setHovered(true)}
      onPointerMove={handleMove}
      onPointerLeave={handleLeave}
    >
      <div className="pf-tilt-sheen" aria-hidden="true" />
      {children}
    </div>
  );
}

// Simplified regional land polygons [lon, lat] for crisp zero-dependency 2D Canvas 3D orb
const ORB_LAND_POLYGONS: Array<Array<[number, number]>> = [
  [[99.8, 6.6], [100.5, 6.7], [102.2, 6.1], [103.5, 4.1], [104.2, 1.4], [103.4, 1.3], [101.4, 2.8], [100.1, 5.5]],
  [[109.2, 1.2], [111.0, 2.2], [114.2, 4.0], [116.8, 6.9], [118.8, 5.2], [117.7, 1.6], [115.6, -3.2], [111.4, -3.0], [109.1, 0.2]],
  [[95.2, 5.6], [98.6, 3.2], [101.6, 0.9], [105.9, -4.6], [104.8, -5.8], [100.0, -1.0], [95.0, 4.2]],
  [[105.4, -6.2], [111.5, -6.7], [114.4, -7.8], [114.2, -8.6], [106.0, -7.3]],
  [[120.0, 18.6], [123.5, 16.0], [126.2, 9.2], [125.6, 6.2], [122.4, 8.2], [120.2, 14.6]],
  [[92.0, 22.0], [96.0, 26.5], [108.0, 34.0], [120.0, 40.5], [132.0, 45.0], [138.0, 56.0], [130.0, 68.0], [85.0, 70.0], [60.0, 64.0], [52.0, 48.0], [66.0, 36.0], [78.0, 28.0]],
  [[97.0, 19.0], [104.5, 21.5], [109.2, 16.0], [109.2, 11.4], [105.0, 9.2], [100.6, 13.5], [100.0, 10.0], [97.4, 16.0]],
  [[108.0, 21.5], [114.0, 22.2], [122.0, 31.2], [120.5, 36.2], [129.0, 35.2], [120.0, 40.5], [108.0, 34.0]],
  [[130.2, 31.5], [136.0, 34.5], [142.0, 40.0], [144.8, 43.8], [140.2, 43.8], [133.5, 34.8]],
  [[68.0, 24.0], [72.0, 34.0], [80.0, 29.0], [92.0, 22.0], [86.5, 20.0], [77.5, 8.1], [72.0, 18.0]],
  [[35.0, 31.0], [45.0, 36.0], [58.0, 26.0], [59.8, 22.4], [52.0, 15.0], [43.5, 12.6], [38.0, 22.0]],
  [[113.8, -22.2], [122.0, -17.5], [131.0, -12.0], [142.5, -10.8], [150.5, -22.0], [153.4, -28.0], [149.8, -37.2], [140.0, -38.0], [128.0, -32.2], [115.2, -34.0]],
];

const MY_HUBS: ReadonlyArray<[number, number]> = [
  [3.14, 101.69],  // Kuala Lumpur
  [5.65, 100.49],  // Kedah / Penang
  [1.49, 103.74],  // Johor Bahru
  [1.55, 110.35],  // Kuching
  [5.98, 116.07],  // Kota Kinabalu
];

const ORB_ARCS: ReadonlyArray<[number, number, number, number, number]> = [
  [3.14, 101.69, 5.65, 100.49, 0.25],
  [3.14, 101.69, 1.49, 103.74, 0.48],
  [3.14, 101.69, 1.55, 110.35, 0.1],
  [3.14, 101.69, 5.98, 116.07, 0.62],
  [1.55, 110.35, 5.98, 116.07, 0.8],
];

interface OrbPoint {
  x: number;
  y: number;
  z: number;
  land: boolean;
  my: boolean;
}

function buildOrbPoints(): OrbPoint[] {
  const cw = 360;
  const ch = 180;
  const off = document.createElement('canvas');
  off.width = cw;
  off.height = ch;
  const octx = off.getContext('2d');
  if (octx) {
    octx.fillStyle = '#000';
    octx.fillRect(0, 0, cw, ch);
    octx.fillStyle = '#fff';
    for (const poly of ORB_LAND_POLYGONS) {
      octx.beginPath();
      poly.forEach(([lon, lat], i) => {
        const px = lon + 180;
        const py = 90 - lat;
        if (i === 0) octx.moveTo(px, py);
        else octx.lineTo(px, py);
      });
      octx.closePath();
      octx.fill();
    }
  }
  const pixels = octx ? octx.getImageData(0, 0, cw, ch).data : null;
  const pts: OrbPoint[] = [];
  const total = 2200;
  const golden = Math.PI * (3 - Math.sqrt(5));

  for (let i = 0; i < total; i++) {
    const yNorm = 1 - (i / (total - 1)) * 2;
    const rPlane = Math.sqrt(Math.max(0, 1 - yNorm * yNorm));
    const phi = golden * i;
    const x = Math.cos(phi) * rPlane;
    const z = Math.sin(phi) * rPlane;
    const lat = (Math.asin(Math.max(-1, Math.min(1, yNorm))) * 180) / Math.PI;
    const lon = (Math.atan2(x, z) * 180) / Math.PI;

    const px = Math.min(cw - 1, Math.max(0, Math.floor(lon + 180)));
    const py = Math.min(ch - 1, Math.max(0, Math.floor(90 - lat)));
    const land = pixels ? pixels[(py * cw + px) * 4] > 120 : false;
    const my =
      land &&
      ((lat >= 1.1 && lat <= 6.9 && lon >= 99.6 && lon <= 104.4) ||
        (lat >= 0.85 && lat <= 7.1 && lon >= 109.5 && lon <= 119.3));

    const grat = !land && i % 4 === 0 && (Math.abs(((lat + 90) % 20) - 10) > 8.6 || Math.abs(((lon + 180) % 20) - 10) > 8.6);
    if (!land && !grat) continue;
    pts.push({ x, y: yNorm, z, land, my });
  }
  return pts;
}

function llToUnit(latDeg: number, lonDeg: number): [number, number, number] {
  const phi = ((90 - latDeg) * Math.PI) / 180;
  const theta = (lonDeg * Math.PI) / 180;
  return [Math.sin(phi) * Math.sin(theta), Math.cos(phi), Math.sin(phi) * Math.cos(theta)];
}

/** Pure HTML5 2D Canvas 3D orthographic Malaysia Signal Orb (zero Three.js / WebGL vendor leak). */
export function Canvas3DMalaysiaOrb({ size = 212 }: { size?: number }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = size * dpr;
    canvas.height = size * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const cx = size / 2;
    const cy = size / 2;
    const R = size * 0.41;
    const baseLon = (-108 * Math.PI) / 180;
    const baseLat = (15 * Math.PI) / 180;
    const pts = buildOrbPoints();
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    let ptrX = 0;
    let ptrY = 0;
    let visible = true;
    let rafId = 0;

    const rotVec = (x: number, y: number, z: number, ry: number, rx: number): [number, number, number] => {
      const cyr = Math.cos(ry);
      const syr = Math.sin(ry);
      const x1 = x * cyr + z * syr;
      const z1 = -x * syr + z * cyr;
      const cxr = Math.cos(rx);
      const sxr = Math.sin(rx);
      const y2 = y * cxr - z1 * sxr;
      const z2 = y * sxr + z1 * cxr;
      return [x1, y2, z2];
    };

    const draw = (tSec: number) => {
      ctx.clearRect(0, 0, size, size);
      const ry = baseLon + (reduced ? 0 : Math.sin(tSec * 0.35) * 0.24) + ptrX * 0.22;
      const rx = baseLat + ptrY * 0.14;

      // Subtle outer atmospheric glow
      const halo = ctx.createRadialGradient(cx, cy, R * 0.85, cx, cy, R * 1.24);
      halo.addColorStop(0, 'rgba(255, 42, 42, 0.20)');
      halo.addColorStop(0.55, 'rgba(255, 42, 42, 0.05)');
      halo.addColorStop(1, 'rgba(255, 42, 42, 0)');
      ctx.fillStyle = halo;
      ctx.beginPath();
      ctx.arc(cx, cy, R * 1.24, 0, Math.PI * 2);
      ctx.fill();

      // Core obsidian shaded sphere
      const core = ctx.createRadialGradient(cx - R * 0.28, cy - R * 0.3, R * 0.1, cx, cy, R);
      core.addColorStop(0, '#101829');
      core.addColorStop(0.65, '#070a12');
      core.addColorStop(1, '#04060b');
      ctx.fillStyle = core;
      ctx.beginPath();
      ctx.arc(cx, cy, R, 0, Math.PI * 2);
      ctx.fill();

      // Subtle tilted orbital ring (back pass)
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(-0.24);
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.11)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.ellipse(0, 0, R * 1.18, R * 0.34, 0, Math.PI, Math.PI * 2);
      ctx.stroke();
      ctx.restore();

      // Dot-matrix continents + Malaysia spotlight
      for (let i = 0; i < pts.length; i++) {
        const p = pts[i];
        const [x, y, z] = rotVec(p.x, p.y, p.z, ry, rx);
        if (z < -0.04) continue;
        const sx = cx + x * R;
        const sy = cy - y * R;
        const fade = Math.min(1, Math.max(0, (z + 0.04) / 0.32));

        if (p.my) {
          ctx.fillStyle = `rgba(255, 74, 74, ${(0.95 * fade).toFixed(3)})`;
          ctx.beginPath();
          ctx.arc(sx, sy, 2.05, 0, Math.PI * 2);
          ctx.fill();
        } else if (p.land) {
          ctx.fillStyle = `rgba(218, 228, 242, ${(0.62 * fade).toFixed(3)})`;
          ctx.beginPath();
          ctx.arc(sx, sy, 1.25, 0, Math.PI * 2);
          ctx.fill();
        } else {
          ctx.fillStyle = `rgba(148, 163, 184, ${(0.16 * fade).toFixed(3)})`;
          ctx.fillRect(sx - 0.5, sy - 0.5, 1, 1);
        }
      }

      // Great-circle signal arcs + traveling laser comets
      for (const [lat1, lon1, lat2, lon2, phase] of ORB_ARCS) {
        const [ax, ay, az] = llToUnit(lat1, lon1);
        const [bx, by, bz] = llToUnit(lat2, lon2);
        const steps = 20;
        const cometT = reduced ? 0.5 : (tSec * 0.42 + phase) % 1;
        ctx.beginPath();
        let started = false;
        let cometPos: [number, number] | null = null;
        for (let k = 0; k <= steps; k++) {
          const u = k / steps;
          let mx = ax + (bx - ax) * u;
          let my = ay + (by - ay) * u;
          let mz = az + (bz - az) * u;
          const len = Math.hypot(mx, my, mz) || 1;
          const lift = 1 + Math.sin(u * Math.PI) * 0.16;
          mx = (mx / len) * lift;
          my = (my / len) * lift;
          mz = (mz / len) * lift;
          const [rxp, ryp, rzp] = rotVec(mx, my, mz, ry, rx);
          if (rzp < -0.02) {
            started = false;
            continue;
          }
          const px = cx + rxp * R;
          const py = cy - ryp * R;
          if (!started) {
            ctx.moveTo(px, py);
            started = true;
          } else {
            ctx.lineTo(px, py);
          }
          if (Math.abs(u - cometT) < 0.055) cometPos = [px, py];
        }
        ctx.strokeStyle = 'rgba(255, 42, 42, 0.35)';
        ctx.lineWidth = 1;
        ctx.stroke();

        if (cometPos) {
          ctx.fillStyle = '#ffffff';
          ctx.beginPath();
          ctx.arc(cometPos[0], cometPos[1], 1.9, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      // 5 Malaysian hub beacons + pulsing radar rings
      MY_HUBS.forEach(([lat, lon], idx) => {
        const [hx, hy, hz] = llToUnit(lat, lon);
        const [x, y, z] = rotVec(hx, hy, hz, ry, rx);
        if (z < 0) return;
        const sx = cx + x * R;
        const sy = cy - y * R;
        const pulse = reduced ? 0.5 : (tSec * 0.85 + idx * 0.2) % 1;
        ctx.strokeStyle = `rgba(255, 42, 42, ${(1 - pulse) * 0.8})`;
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.arc(sx, sy, 3 + pulse * 8.5, 0, Math.PI * 2);
        ctx.stroke();

        ctx.fillStyle = '#ff3b3b';
        ctx.beginPath();
        ctx.arc(sx, sy, 2.3, 0, Math.PI * 2);
        ctx.fill();
      });

      // Fresnel rim ring
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.16)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.arc(cx, cy, R, 0, Math.PI * 2);
      ctx.stroke();

      // Tilted orbital ring (front pass)
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(-0.24);
      ctx.strokeStyle = 'rgba(255, 42, 42, 0.24)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.ellipse(0, 0, R * 1.18, R * 0.34, 0, 0, Math.PI);
      ctx.stroke();
      ctx.restore();
    };

    const onMove = (e: PointerEvent) => {
      const rect = canvas.getBoundingClientRect();
      ptrX = ((e.clientX - rect.left) / Math.max(1, rect.width) - 0.5) * 2;
      ptrY = ((e.clientY - rect.top) / Math.max(1, rect.height) - 0.5) * 2;
    };
    const onLeave = () => {
      ptrX = 0;
      ptrY = 0;
    };

    const io = new IntersectionObserver((entries) => {
      visible = entries[0]?.isIntersecting ?? true;
    }, { threshold: 0.05 });
    io.observe(canvas);

    draw(0);
    if (!reduced) {
      const start = performance.now();
      const tick = (now: number) => {
        rafId = window.requestAnimationFrame(tick);
        if (!document.hidden && visible) {
          draw((now - start) * 0.001);
        }
      };
      rafId = window.requestAnimationFrame(tick);
      canvas.addEventListener('pointermove', onMove, { passive: true });
      canvas.addEventListener('pointerleave', onLeave);
    }

    return () => {
      if (rafId) window.cancelAnimationFrame(rafId);
      io.disconnect();
      canvas.removeEventListener('pointermove', onMove);
      canvas.removeEventListener('pointerleave', onLeave);
    };
  }, [size]);

  return (
    <canvas
      ref={canvasRef}
      width={size}
      height={size}
      className="pf-malaysia-orb"
      aria-label="Interactive 3D Malaysia QR network orb"
      style={{ width: size, height: size }}
    />
  );
}
