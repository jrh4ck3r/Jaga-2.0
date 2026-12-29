import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import QRCode from 'qrcode';
import { motion, AnimatePresence } from 'motion/react';

export type SculptureInspectMode = 'studio' | 'scan' | 'exploded';

interface DaylightQrSculptureCanvasProps {
  lang?: 'en' | 'bm';
}

function roundedRectShape(w: number, h: number, r: number): THREE.Shape {
  const s = new THREE.Shape();
  const hw = w / 2;
  const hh = h / 2;
  s.moveTo(-hw + r, -hh);
  s.lineTo(hw - r, -hh);
  s.quadraticCurveTo(hw, -hh, hw, -hh + r);
  s.lineTo(hw, hh - r);
  s.quadraticCurveTo(hw, hh, hw - r, hh);
  s.lineTo(-hw + r, hh);
  s.quadraticCurveTo(-hw, hh, -hw, hh - r);
  s.lineTo(-hw, -hh + r);
  s.quadraticCurveTo(-hw, -hh, -hw + r, -hh);
  return s;
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

function drawArcText(
  ctx: CanvasRenderingContext2D,
  text: string,
  cx: number,
  cy: number,
  radius: number,
  centerAngle: number,
  spacingRad: number,
  clockwise: boolean
) {
  const total = (text.length - 1) * spacingRad;
  let angle = clockwise ? centerAngle - total / 2 : centerAngle + total / 2;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    ctx.save();
    ctx.translate(cx + Math.cos(angle) * radius, cy + Math.sin(angle) * radius);
    ctx.rotate(clockwise ? angle + Math.PI / 2 : angle - Math.PI / 2);
    ctx.fillText(ch, 0, 0);
    ctx.restore();
    angle += clockwise ? spacingRad : -spacingRad;
  }
}

async function createAcrylicCardTexture(): Promise<THREE.CanvasTexture> {
  const W = 768;
  const H = 1080;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d')!;

  const bg = ctx.createLinearGradient(0, 0, W, H);
  bg.addColorStop(0, '#FCFBF8');
  bg.addColorStop(0.55, '#F4F1EA');
  bg.addColorStop(1, '#EBE7DE');
  ctx.fillStyle = bg;
  drawRoundedRect(ctx, 18, 18, W - 36, H - 36, 54);
  ctx.fill();

  ctx.strokeStyle = 'rgba(255, 255, 255, 0.9)';
  ctx.lineWidth = 4;
  drawRoundedRect(ctx, 22, 22, W - 44, H - 44, 52);
  ctx.stroke();

  ctx.fillStyle = '#111113';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = '700 44px "Plus Jakarta Sans", Arial, sans-serif';
  ctx.fillText('SCAN FOR', W / 2, 132);
  ctx.font = '800 46px "Plus Jakarta Sans", Arial, sans-serif';
  ctx.fillText('EMERGENCY INFO', W / 2, 188);

  const qrBoxSize = 420;
  const qrX = (W - qrBoxSize) / 2;
  const qrY = 250;
  ctx.save();
  ctx.shadowColor = 'rgba(17, 17, 19, 0.10)';
  ctx.shadowBlur = 24;
  ctx.shadowOffsetY = 8;
  ctx.fillStyle = '#FFFFFF';
  drawRoundedRect(ctx, qrX, qrY, qrBoxSize, qrBoxSize, 34);
  ctx.fill();
  ctx.restore();

  ctx.strokeStyle = 'rgba(17, 17, 19, 0.08)';
  ctx.lineWidth = 2;
  drawRoundedRect(ctx, qrX, qrY, qrBoxSize, qrBoxSize, 34);
  ctx.stroke();

  const qrCanvas = document.createElement('canvas');
  await QRCode.toCanvas(qrCanvas, 'https://jagamy.com', {
    width: 368,
    margin: 1,
    errorCorrectionLevel: 'M',
    color: { dark: '#111113', light: '#FFFFFF' },
  });
  ctx.drawImage(qrCanvas, qrX + 26, qrY + 26, 368, 368);

  ctx.fillStyle = '#111113';
  ctx.font = '700 32px "JetBrains Mono", monospace';
  ctx.fillText('JAGAMY.COM', W / 2, 728);

  const pillW = 470;
  const pillH = 74;
  const pillX = (W - pillW) / 2;
  ctx.fillStyle = '#EAE6DC';
  drawRoundedRect(ctx, pillX, 774, pillW, pillH, 37);
  ctx.fill();
  ctx.strokeStyle = 'rgba(17, 17, 19, 0.10)';
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.fillStyle = '#1A1A1D';
  ctx.font = '600 30px "Plus Jakarta Sans", Arial, sans-serif';
  ctx.fillText('Blood Type O+', W / 2, 774 + pillH / 2 + 1);

  ctx.fillStyle = '#EAE6DC';
  drawRoundedRect(ctx, pillX, 866, pillW, pillH, 37);
  ctx.fill();
  ctx.strokeStyle = 'rgba(17, 17, 19, 0.10)';
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.fillStyle = '#1A1A1D';
  ctx.font = '600 30px "Plus Jakarta Sans", Arial, sans-serif';
  ctx.fillText('Emergency Contact', W / 2, 866 + pillH / 2 + 1);

  const callW = 340;
  const callH = 76;
  const callX = (W - callW) / 2;
  ctx.save();
  ctx.shadowColor = 'rgba(220, 30, 40, 0.35)';
  ctx.shadowBlur = 18;
  ctx.shadowOffsetY = 6;
  ctx.fillStyle = '#DC1E28';
  drawRoundedRect(ctx, callX, 958, callW, callH, 38);
  ctx.fill();
  ctx.restore();
  ctx.fillStyle = '#FFFFFF';
  ctx.font = '700 32px "Plus Jakarta Sans", Arial, sans-serif';
  ctx.fillText('1-Tap Call', W / 2, 958 + callH / 2 + 1);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  tex.needsUpdate = true;
  return tex;
}

function createAcrylicBackTexture(): THREE.CanvasTexture {
  const W = 768;
  const H = 1080;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d')!;

  const bg = ctx.createLinearGradient(0, 0, W, H);
  bg.addColorStop(0, '#121318');
  bg.addColorStop(0.6, '#0B0C10');
  bg.addColorStop(1, '#181920');
  ctx.fillStyle = bg;
  drawRoundedRect(ctx, 18, 18, W - 36, H - 36, 54);
  ctx.fill();

  ctx.strokeStyle = 'rgba(255, 255, 255, 0.14)';
  ctx.lineWidth = 3;
  drawRoundedRect(ctx, 42, 42, W - 84, H - 84, 40);
  ctx.stroke();

  // Crimson machined stripe across upper back
  ctx.fillStyle = '#DC1E28';
  drawRoundedRect(ctx, 84, 150, W - 168, 18, 9);
  ctx.fill();

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = 'rgba(255, 255, 255, 0.5)';
  ctx.font = '700 24px "JetBrains Mono", monospace';
  ctx.fillText('JAGA TECHNOLOGIES', W / 2, 232);

  ctx.fillStyle = '#FFFFFF';
  ctx.font = '800 50px "Plus Jakarta Sans", Arial, sans-serif';
  ctx.fillText('VERIFIED', W / 2, 390);
  ctx.fillText('EMERGENCY ID', W / 2, 452);

  ctx.fillStyle = 'rgba(255, 255, 255, 0.08)';
  drawRoundedRect(ctx, 110, 540, W - 220, 210, 28);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.14)';
  ctx.lineWidth = 2;
  ctx.stroke();

  ctx.fillStyle = '#34D399';
  ctx.font = '700 28px "JetBrains Mono", monospace';
  ctx.fillText('PDPA 2010 COMPLIANT', W / 2, 608);

  ctx.fillStyle = 'rgba(255, 255, 255, 0.72)';
  ctx.font = '600 26px "Plus Jakarta Sans", Arial, sans-serif';
  ctx.fillText('Instant camera access.', W / 2, 668);
  ctx.fillText('No app or login required.', W / 2, 706);

  ctx.fillStyle = '#FF4D4D';
  ctx.font = '700 32px "JetBrains Mono", monospace';
  ctx.fillText('JAGAMY.COM', W / 2, 870);

  ctx.fillStyle = 'rgba(255, 255, 255, 0.35)';
  ctx.font = '600 20px "JetBrains Mono", monospace';
  ctx.fillText('MALAYSIA · SSM JM1050899-T', W / 2, 922);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  tex.needsUpdate = true;
  return tex;
}

async function createHelmetStickerTexture(): Promise<THREE.CanvasTexture> {
  const S = 768;
  const cx = S / 2;
  const cy = S / 2;
  const canvas = document.createElement('canvas');
  canvas.width = S;
  canvas.height = S;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#F7F5F0';
  ctx.beginPath();
  ctx.arc(cx, cy, S / 2 - 4, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = '#DC1E28';
  ctx.beginPath();
  ctx.arc(cx, cy, S / 2 - 18, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = '#FFFFFF';
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.arc(cx, cy, S / 2 - 40, 0, Math.PI * 2);
  ctx.stroke();

  ctx.fillStyle = '#151619';
  ctx.beginPath();
  ctx.arc(cx, cy, S / 2 - 45, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = '#FFFFFF';
  ctx.font = '800 56px "Plus Jakarta Sans", Arial, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  drawArcText(ctx, 'JAGA EMERGENCY ID', cx, cy, 272, -Math.PI / 2, 0.165, true);
  drawArcText(ctx, 'SCAN IN ACCIDENT', cx, cy, 272, Math.PI / 2, 0.172, false);

  const qSize = 310;
  ctx.fillStyle = '#FFFFFF';
  drawRoundedRect(ctx, cx - qSize / 2, cy - qSize / 2, qSize, qSize, 26);
  ctx.fill();

  const qrCanvas = document.createElement('canvas');
  await QRCode.toCanvas(qrCanvas, 'https://jagamy.com', {
    width: 274,
    margin: 1,
    errorCorrectionLevel: 'M',
    color: { dark: '#111113', light: '#FFFFFF' },
  });
  ctx.drawImage(qrCanvas, cx - 137, cy - 137, 274, 274);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  tex.needsUpdate = true;
  return tex;
}

export default function DaylightQrSculptureCanvas({ lang = 'en' }: DaylightQrSculptureCanvasProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const modeRef = useRef<SculptureInspectMode>('studio');
  const dragTargetRef = useRef({ yaw: 0, pitch: 0 });
  const [inspectMode, setInspectMode] = useState<SculptureInspectMode>('studio');
  const [isDragging, setIsDragging] = useState(false);
  const [webglFailed, setWebglFailed] = useState(false);

  const handleModeChange = (mode: SculptureInspectMode) => {
    setInspectMode(mode);
    modeRef.current = mode;
    // Ease user drag back cleanly to the mode's showcase angle
    dragTargetRef.current = { yaw: 0, pitch: 0 };
  };

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: true,
        alpha: true,
        powerPreference: 'high-performance',
      });
    } catch {
      setWebglFailed(true);
      return;
    }

    const getSize = () => ({
      w: Math.max(1, container.clientWidth || 520),
      h: Math.max(1, container.clientHeight || 520),
    });

    const { w, h } = getSize();
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(w, h);
    renderer.shadowMap.enabled = false;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.domElement.style.display = 'block';
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();

    const camera = new THREE.PerspectiveCamera(34, w / h, 0.1, 60);
    camera.position.set(0, 0.12, 10.6);
    camera.lookAt(0.08, -0.14, 0);

    // Dark-stage studio lighting rig matching the original JAGA Sentinel #04060B hero
    const hemi = new THREE.HemisphereLight(0xf8fafc, 0x1e293b, 1.25);
    scene.add(hemi);

    const keyLight = new THREE.DirectionalLight(0xffffff, 2.25);
    keyLight.position.set(3.2, 4.4, 7.6);
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0xdbeafe, 1.1);
    rimLight.position.set(-4.5, 2.2, 4.0);
    scene.add(rimLight);

    const crimsonRim = new THREE.DirectionalLight(0xff2a2a, 0.95);
    crimsonRim.position.set(4.2, -1.6, -5.2);
    scene.add(crimsonRim);

    const stageGroup = new THREE.Group();
    scene.add(stageGroup);

    // --- OBJECT 1: Frosted Crystal Acrylic Emergency ID Card ---
    const cardGroup = new THREE.Group();
    const cardW = 2.46;
    const cardH = 3.46;
    const cardDepth = 0.14;
    const cardShape = roundedRectShape(cardW, cardH, 0.24);
    const cardGeo = new THREE.ExtrudeGeometry(cardShape, {
      depth: cardDepth,
      bevelEnabled: true,
      bevelThickness: 0.045,
      bevelSize: 0.04,
      bevelSegments: 5,
    });
    cardGeo.center();

    const acrylicMat = new THREE.MeshPhysicalMaterial({
      color: 0xfbfaf6,
      roughness: 0.17,
      metalness: 0.02,
      clearcoat: 1.0,
      clearcoatRoughness: 0.11,
      transparent: true,
      opacity: 0.94,
    });
    const acrylicMesh = new THREE.Mesh(cardGeo, acrylicMat);
    acrylicMesh.castShadow = true;
    acrylicMesh.receiveShadow = true;
    cardGroup.add(acrylicMesh);

    // Brushed titanium side clamps
    const clampMat = new THREE.MeshStandardMaterial({
      color: 0xb5b0a7,
      metalness: 0.86,
      roughness: 0.24,
    });
    const clampGeo = new THREE.BoxGeometry(0.11, 0.98, cardDepth + 0.13);
    const leftClamp = new THREE.Mesh(clampGeo, clampMat);
    leftClamp.position.set(-cardW / 2 - 0.03, 0.05, 0);
    leftClamp.castShadow = true;
    const rightClamp = new THREE.Mesh(clampGeo, clampMat);
    rightClamp.position.set(cardW / 2 + 0.03, 0.05, 0);
    rightClamp.castShadow = true;
    cardGroup.add(leftClamp, rightClamp);

    // Printed front face plate
    const cardFaceGeo = new THREE.PlaneGeometry(cardW - 0.12, cardH - 0.12);
    const cardFaceMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.42,
      metalness: 0.0,
      transparent: true,
      opacity: 0.98,
    });
    const cardFaceMesh = new THREE.Mesh(cardFaceGeo, cardFaceMat);
    cardFaceMesh.position.set(0, 0, cardDepth / 2 + 0.048);
    cardGroup.add(cardFaceMesh);

    // Engineered obsidian back plate (visible when user drags 360°)
    const backTex = createAcrylicBackTexture();
    const cardBackGeo = new THREE.PlaneGeometry(cardW - 0.12, cardH - 0.12);
    const cardBackMat = new THREE.MeshStandardMaterial({
      map: backTex,
      roughness: 0.48,
      metalness: 0.15,
    });
    const cardBackMesh = new THREE.Mesh(cardBackGeo, cardBackMat);
    cardBackMesh.rotation.y = Math.PI;
    cardBackMesh.position.set(0, 0, -(cardDepth / 2 + 0.048));
    cardGroup.add(cardBackMesh);

    // 3D Crimson Scan Laser Bar + Wide Halo (illuminates in 'scan' mode)
    const laserBarGeo = new THREE.BoxGeometry(cardW - 0.28, 0.048, 0.025);
    const laserBarMat = new THREE.MeshBasicMaterial({
      color: 0xff2432,
      transparent: true,
      opacity: 0,
    });
    const laserBar = new THREE.Mesh(laserBarGeo, laserBarMat);
    laserBar.position.set(0, 0, cardDepth / 2 + 0.18);
    cardGroup.add(laserBar);

    const laserHaloGeo = new THREE.PlaneGeometry(cardW - 0.2, 0.34);
    const laserHaloMat = new THREE.MeshBasicMaterial({
      color: 0xdc1e28,
      transparent: true,
      opacity: 0,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const laserHalo = new THREE.Mesh(laserHaloGeo, laserHaloMat);
    laserHalo.position.set(0, 0, cardDepth / 2 + 0.16);
    cardGroup.add(laserHalo);

    cardGroup.position.set(-1.12, 0.22, 0.28);
    cardGroup.rotation.set(0.05, 0.14, 0.07);
    stageGroup.add(cardGroup);

    // --- OBJECT 2: Circular Matte-Black & Signal-Red Helmet QR Sticker ---
    const discGroup = new THREE.Group();
    const discRadius = 1.00;
    const discThickness = 0.075;
    const discGeo = new THREE.CylinderGeometry(discRadius, discRadius, discThickness, 64);
    discGeo.rotateX(Math.PI / 2);

    const discEdgeMat = new THREE.MeshStandardMaterial({
      color: 0xf4f1ea,
      roughness: 0.32,
      metalness: 0.05,
    });
    const discMesh = new THREE.Mesh(discGeo, discEdgeMat);
    discMesh.castShadow = true;
    discMesh.receiveShadow = true;
    discGroup.add(discMesh);

    const stickerFaceGeo = new THREE.CircleGeometry(discRadius - 0.008, 64);
    const stickerFaceMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.36,
      metalness: 0.06,
    });
    const stickerFaceMesh = new THREE.Mesh(stickerFaceGeo, stickerFaceMat);
    stickerFaceMesh.position.set(0, 0, discThickness / 2 + 0.004);
    discGroup.add(stickerFaceMesh);

    const stickerBackGeo = new THREE.CircleGeometry(discRadius - 0.008, 64);
    const stickerBackMat = new THREE.MeshStandardMaterial({
      color: 0x151619,
      roughness: 0.65,
      metalness: 0.08,
    });
    const stickerBackMesh = new THREE.Mesh(stickerBackGeo, stickerBackMat);
    stickerBackMesh.rotation.y = Math.PI;
    stickerBackMesh.position.set(0, 0, -(discThickness / 2 + 0.004));
    discGroup.add(stickerBackMesh);

    discGroup.position.set(1.48, -0.02, 0.08);
    discGroup.rotation.set(0.04, -0.14, -0.08);
    stageGroup.add(discGroup);

    // 3D Crimson Scan Ring around the circular helmet sticker (lights up in 'scan' mode)
    const discScanRingGeo = new THREE.TorusGeometry(discRadius + 0.08, 0.018, 12, 72);
    const discScanRingMat = new THREE.MeshBasicMaterial({
      color: 0xff2a2a,
      transparent: true,
      opacity: 0,
    });
    const discScanRing = new THREE.Mesh(discScanRingGeo, discScanRingMat);
    discScanRing.position.set(0, 0, discThickness / 2 + 0.04);
    discGroup.add(discScanRing);

    // Subtle 3D Orbital Telemetry Particle Ring + Micro Studio Dust (GLSL Points)
    const ringCount = 420;
    const dustCount = 120;
    const totalPts = ringCount + dustCount;
    const ptPos = new Float32Array(totalPts * 3);
    const ptSize = new Float32Array(totalPts);
    const ptAccent = new Float32Array(totalPts);

    for (let i = 0; i < ringCount; i++) {
      const a = (i / ringCount) * Math.PI * 2;
      const spread = (((i * 37) % 100) / 100 - 0.5) * 0.24;
      const rx = 2.95 + spread;
      const ry = 0.08 * Math.sin(a * 3.0) + (((i * 53) % 100) / 100 - 0.5) * 0.14;
      const rz = 2.15 + spread * 0.7;
      ptPos[i * 3] = Math.cos(a) * rx;
      ptPos[i * 3 + 1] = ry;
      ptPos[i * 3 + 2] = Math.sin(a) * rz;
      ptSize[i] = 0.65 + ((i * 29) % 100) / 130;
      ptAccent[i] = i % 5 === 0 ? 1.0 : 0.15;
    }

    for (let i = 0; i < dustCount; i++) {
      const idx = ringCount + i;
      const t1 = Math.sin(i * 12.9898) * 43758.5453;
      const t2 = Math.sin(i * 78.233) * 19341.123;
      const t3 = Math.sin(i * 45.164) * 28491.771;
      const r1 = t1 - Math.floor(t1);
      const r2 = t2 - Math.floor(t2);
      const r3 = t3 - Math.floor(t3);
      ptPos[idx * 3] = (r1 - 0.5) * 7.2;
      ptPos[idx * 3 + 1] = (r2 - 0.5) * 5.0;
      ptPos[idx * 3 + 2] = (r3 - 0.5) * 3.4 - 0.8;
      ptSize[idx] = 0.42 + r1 * 0.55;
      ptAccent[idx] = i % 4 === 0 ? 0.85 : 0.0;
    }

    const orbitGeo = new THREE.BufferGeometry();
    orbitGeo.setAttribute('position', new THREE.BufferAttribute(ptPos, 3));
    orbitGeo.setAttribute('a_size', new THREE.BufferAttribute(ptSize, 1));
    orbitGeo.setAttribute('a_accent', new THREE.BufferAttribute(ptAccent, 1));

    const orbitMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: {
        u_time: { value: 0 },
        u_boost: { value: 0 },
      },
      vertexShader: `
        attribute float a_size;
        attribute float a_accent;
        uniform float u_time;
        uniform float u_boost;
        varying float v_accent;
        varying float v_alpha;
        void main() {
          vec3 p = position;
          p.y += sin(u_time * 0.65 + p.x * 0.8) * 0.05;
          vec4 mv = modelViewMatrix * vec4(p, 1.0);
          gl_PointSize = (18.0 + u_boost * 6.0) * a_size * (1.0 / max(1.0, -mv.z));
          gl_Position = projectionMatrix * mv;
          v_accent = a_accent;
          v_alpha = 0.28 + u_boost * 0.26 + 0.12 * smoothstep(-3.0, 2.0, p.z);
        }
      `,
      fragmentShader: `
        precision highp float;
        varying float v_accent;
        varying float v_alpha;
        void main() {
          float d = length(gl_PointCoord - 0.5);
          float a = smoothstep(0.5, 0.0, d);
          a *= a;
          vec3 baseCol = mix(vec3(0.96, 0.98, 1.0), vec3(1.0, 0.17, 0.17), v_accent);
          gl_FragColor = vec4(baseCol, a * v_alpha);
        }
      `,
    });

    const orbitGroup = new THREE.Group();
    orbitGroup.position.set(0.18, 0.02, -0.55);
    orbitGroup.rotation.x = 0.36;
    orbitGroup.rotation.z = -0.14;
    const orbitPoints = new THREE.Points(orbitGeo, orbitMat);
    orbitGroup.add(orbitPoints);
    stageGroup.add(orbitGroup);

    let disposed = false;
    let cardTex: THREE.CanvasTexture | null = null;
    let stickerTex: THREE.CanvasTexture | null = null;

    Promise.all([createAcrylicCardTexture(), createHelmetStickerTexture()])
      .then(([ct, st]) => {
        if (disposed) {
          ct.dispose();
          st.dispose();
          return;
        }
        cardTex = ct;
        stickerTex = st;
        cardFaceMat.map = cardTex;
        cardFaceMat.needsUpdate = true;
        stickerFaceMat.map = stickerTex;
        stickerFaceMat.needsUpdate = true;
        renderer.render(scene, camera);
      })
      .catch(() => {
        // Keep clean geometric daylight fallback
      });

    // Pointer parallax + interactive 360° drag orbit
    const pointerTarget = { x: 0, y: 0 };
    const pointerCurrent = { x: 0, y: 0 };
    const dragCurrent = { yaw: 0, pitch: 0 };
    let dragging = false;
    let lastPtrX = 0;
    let lastPtrY = 0;
    let scrollTarget = 0;
    let scrollCurrent = 0;

    const onWindowPointerMove = (e: PointerEvent) => {
      pointerTarget.x = (e.clientX / Math.max(1, window.innerWidth)) * 2 - 1;
      pointerTarget.y = (e.clientY / Math.max(1, window.innerHeight)) * 2 - 1;
    };

    const onDragStart = (e: PointerEvent) => {
      if ((e.target as HTMLElement)?.closest('button')) return;
      dragging = true;
      setIsDragging(true);
      lastPtrX = e.clientX;
      lastPtrY = e.clientY;
      try {
        container.setPointerCapture(e.pointerId);
      } catch {
        // Ignore capture failures on synthetic events
      }
    };

    const onDragMove = (e: PointerEvent) => {
      if (!dragging) return;
      const dx = e.clientX - lastPtrX;
      const dy = e.clientY - lastPtrY;
      lastPtrX = e.clientX;
      lastPtrY = e.clientY;
      dragTargetRef.current.yaw += dx * 0.0095;
      dragTargetRef.current.pitch = Math.max(
        -0.55,
        Math.min(0.55, dragTargetRef.current.pitch + dy * 0.0065)
      );
    };

    const onDragEnd = () => {
      dragging = false;
      setIsDragging(false);
    };

    const onScroll = () => {
      scrollTarget = Math.max(0, Math.min(1, window.scrollY / Math.max(1, window.innerHeight)));
    };

    const onResize = () => {
      const next = getSize();
      camera.aspect = next.w / next.h;
      const tanHalfFov = Math.tan(THREE.MathUtils.degToRad(34 / 2));
      const minZForWidth = 3.15 / (tanHalfFov * Math.max(0.7, camera.aspect));
      camera.position.z = Math.max(10.4, Math.min(14.0, minZForWidth));
      camera.updateProjectionMatrix();
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
      renderer.setSize(next.w, next.h);
      if (prefersReduced) renderer.render(scene, camera);
    };

    let isVisible = true;
    const io = new IntersectionObserver(
      (entries) => {
        isVisible = entries[0]?.isIntersecting ?? true;
      },
      { threshold: 0.05 }
    );
    io.observe(container);

    onResize();
    window.addEventListener('pointermove', onWindowPointerMove, { passive: true });
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onResize);
    container.addEventListener('pointerdown', onDragStart);
    container.addEventListener('pointermove', onDragMove);
    container.addEventListener('pointerup', onDragEnd);
    container.addEventListener('pointercancel', onDragEnd);

    let rafId = 0;
    const clock = new THREE.Clock();

    if (prefersReduced) {
      renderer.render(scene, camera);
    } else {
      const animate = () => {
        rafId = window.requestAnimationFrame(animate);
        if (document.hidden || !isVisible) return;

        const t = clock.getElapsedTime();
        const mode = modeRef.current;

        pointerCurrent.x += (pointerTarget.x - pointerCurrent.x) * 0.06;
        pointerCurrent.y += (pointerTarget.y - pointerCurrent.y) * 0.06;
        dragCurrent.yaw += (dragTargetRef.current.yaw - dragCurrent.yaw) * 0.085;
        dragCurrent.pitch += (dragTargetRef.current.pitch - dragCurrent.pitch) * 0.085;
        scrollCurrent += (scrollTarget - scrollCurrent) * 0.06;

        const floatCard = Math.sin(t * 0.95) * 0.06;
        const floatDisc = Math.sin(t * 0.95 + 1.4) * 0.07;

        // Mode-specific 3D targets
        const targetCardX = mode === 'scan' ? -1.06 : mode === 'exploded' ? -1.16 : -1.12;
        const targetCardZ = mode === 'scan' ? 0.72 : mode === 'exploded' ? 0.24 : 0.28;
        const targetCardRotY = mode === 'scan' ? 0.02 : mode === 'exploded' ? 0.42 : 0.14;
        const targetCardRotZ = mode === 'scan' ? 0.0 : mode === 'exploded' ? 0.05 : 0.07;

        cardGroup.position.x += (targetCardX - pointerCurrent.x * 0.10 - cardGroup.position.x) * 0.08;
        cardGroup.position.y += (0.22 + floatCard + scrollCurrent * 0.22 - cardGroup.position.y) * 0.08;
        cardGroup.position.z += (targetCardZ - cardGroup.position.z) * 0.08;

        cardGroup.rotation.x += (0.04 + pointerCurrent.y * 0.08 + dragCurrent.pitch - cardGroup.rotation.x) * 0.08;
        cardGroup.rotation.y += (targetCardRotY + pointerCurrent.x * 0.15 + dragCurrent.yaw - scrollCurrent * 0.22 - cardGroup.rotation.y) * 0.08;
        cardGroup.rotation.z += (targetCardRotZ - pointerCurrent.x * 0.02 - cardGroup.rotation.z) * 0.08;

        // Exploded hardware layers interpolation
        const faceZTarget = mode === 'exploded' ? 0.52 : cardDepth / 2 + 0.048;
        const backZTarget = mode === 'exploded' ? -0.52 : -(cardDepth / 2 + 0.048);
        const clampOffset = mode === 'exploded' ? 0.34 : 0.03;
        const acrylicZTarget = mode === 'exploded' ? -0.06 : 0;

        cardFaceMesh.position.z += (faceZTarget - cardFaceMesh.position.z) * 0.09;
        cardBackMesh.position.z += (backZTarget - cardBackMesh.position.z) * 0.09;
        leftClamp.position.x += (-(cardW / 2 + clampOffset) - leftClamp.position.x) * 0.09;
        rightClamp.position.x += (cardW / 2 + clampOffset - rightClamp.position.x) * 0.09;
        acrylicMesh.position.z += (acrylicZTarget - acrylicMesh.position.z) * 0.09;

        // Helmet disc positioning per mode
        const discXTarget = mode === 'exploded' ? 1.66 : mode === 'scan' ? 1.56 : 1.48;
        const discZTarget = mode === 'exploded' ? -0.35 : mode === 'scan' ? -0.16 : 0.08;
        const discRotYTarget = mode === 'exploded' ? -0.22 : -0.14;
        discGroup.position.x += (discXTarget + pointerCurrent.x * 0.16 - discGroup.position.x) * 0.08;
        discGroup.position.y += (-0.02 + floatDisc - scrollCurrent * 0.15 - discGroup.position.y) * 0.08;
        discGroup.position.z += (discZTarget - discGroup.position.z) * 0.08;
        discGroup.rotation.x += (0.04 + pointerCurrent.y * 0.1 + dragCurrent.pitch * 0.6 - discGroup.rotation.x) * 0.08;
        discGroup.rotation.y += (discRotYTarget + pointerCurrent.x * 0.2 + dragCurrent.yaw * 0.6 + scrollCurrent * 0.26 - discGroup.rotation.y) * 0.08;
        discGroup.rotation.z = -0.08 + Math.sin(t * 0.5) * 0.025;

        // 3D Scan Laser Beam sweep in 'scan' mode
        const laserActive = mode === 'scan';
        const targetBarOp = laserActive ? 0.96 : 0;
        const targetHaloOp = laserActive ? 0.26 : 0;
        laserBarMat.opacity += (targetBarOp - laserBarMat.opacity) * 0.12;
        laserHaloMat.opacity += (targetHaloOp - laserHaloMat.opacity) * 0.12;

        const sweepY = Math.sin(t * 2.4) * (cardH * 0.36);
        laserBar.position.y = sweepY;
        laserHalo.position.y = sweepY;

        // Synchronize helmet sticker scan ring & orbital particle halo
        const targetRingOp = laserActive ? 0.78 + Math.sin(t * 4.5) * 0.16 : 0;
        discScanRingMat.opacity += (targetRingOp - discScanRingMat.opacity) * 0.1;
        const ringScale = laserActive ? 1.0 + Math.sin(t * 3.0) * 0.045 : 0.96;
        discScanRing.scale.setScalar(ringScale);

        orbitMat.uniforms.u_time.value = t;
        const targetBoost = laserActive ? 1.0 : mode === 'exploded' ? 0.55 : 0.0;
        orbitMat.uniforms.u_boost.value += (targetBoost - orbitMat.uniforms.u_boost.value) * 0.08;
        orbitPoints.rotation.y = t * (laserActive ? 0.18 : 0.09) + dragCurrent.yaw * 0.25;

        camera.position.x = pointerCurrent.x * 0.18;
        camera.position.y = 0.12 - pointerCurrent.y * 0.08;
        camera.lookAt(0.08, -0.14, 0);

        renderer.render(scene, camera);
      };
      rafId = window.requestAnimationFrame(animate);
    }

    return () => {
      disposed = true;
      window.cancelAnimationFrame(rafId);
      io.disconnect();
      window.removeEventListener('pointermove', onWindowPointerMove);
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onResize);
      container.removeEventListener('pointerdown', onDragStart);
      container.removeEventListener('pointermove', onDragMove);
      container.removeEventListener('pointerup', onDragEnd);
      container.removeEventListener('pointercancel', onDragEnd);
      cardGeo.dispose();
      acrylicMat.dispose();
      clampGeo.dispose();
      clampMat.dispose();
      cardFaceGeo.dispose();
      cardFaceMat.dispose();
      cardBackGeo.dispose();
      cardBackMat.dispose();
      backTex.dispose();
      laserBarGeo.dispose();
      laserBarMat.dispose();
      laserHaloGeo.dispose();
      laserHaloMat.dispose();
      discScanRingGeo.dispose();
      discScanRingMat.dispose();
      orbitGeo.dispose();
      orbitMat.dispose();
      discGeo.dispose();
      discEdgeMat.dispose();
      stickerFaceGeo.dispose();
      stickerFaceMat.dispose();
      stickerBackGeo.dispose();
      stickerBackMat.dispose();
      cardTex?.dispose();
      stickerTex?.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, []);

  if (webglFailed) {
    return (
      <div className="w-full h-full flex items-center justify-center p-6">
        <div className="liquid-glass rounded-3xl p-6 max-w-[280px] text-center space-y-3 border border-white/15">
          <p className="font-mono text-[10px] font-bold uppercase tracking-[0.2em] text-white/60">
            SCAN FOR EMERGENCY INFO
          </p>
          <div className="w-36 h-36 mx-auto rounded-2xl bg-white text-slate-950 flex items-center justify-center font-mono text-xs font-bold">
            JAGAMY QR
          </div>
          <span className="inline-block bg-[#FF2A2A] text-white text-xs font-bold px-4 py-1.5 rounded-full">
            1-Tap Call
          </span>
        </div>
      </div>
    );
  }

  const modes: Array<{ id: SculptureInspectMode; labelEn: string; labelBm: string; hudEn: string; hudBm: string }> = [
    {
      id: 'studio',
      labelEn: '01 Studio',
      labelBm: '01 Studio',
      hudEn: '61x64MM UV-RESISTANT QR · DUAL B2B & B2C HARDWARE',
      hudBm: 'QR KALIS UV 61x64MM · PERKAKASAN B2B & B2C',
    },
    {
      id: 'scan',
      labelEn: '02 Scan Laser',
      labelBm: '02 Imbas Laser',
      hudEn: 'OPTICAL TRIAGE < 2.0S · APP-FREE BROWSER DECODE',
      hudBm: 'IMBASAN OPTIK < 2.0S · AKSES PELAYAR TANPA APLIKASI',
    },
    {
      id: 'exploded',
      labelEn: '03 Exploded 3D',
      labelBm: '03 Lapisan 3D',
      hudEn: 'FROSTED ACRYLIC + UV POLYMER + ANODIZED CLAMP',
      hudBm: 'AKRILIK + POLIMER UV + KLIP ANODIZED',
    },
  ];
  const activeModeMeta = modes.find((m) => m.id === inspectMode) ?? modes[0];

  return (
    <div
      ref={containerRef}
      aria-label="Interactive 3D JAGA Emergency ID Card and Helmet QR Sticker"
      className={`w-full h-full min-h-[360px] sm:min-h-[420px] lg:min-h-[480px] relative select-none touch-pan-y ${
        isDragging ? 'cursor-grabbing' : 'cursor-grab'
      }`}
    >
      {/* Floating Interactive 3D Mode Dock — Dark JAGA Sentinel Style */}
      <div className="pointer-events-none absolute inset-x-0 bottom-1.5 sm:bottom-2.5 flex flex-col items-center gap-1.5 z-10 px-2">
        <div className="h-4 flex items-center justify-center overflow-hidden">
          <AnimatePresence mode="wait">
            <motion.span
              key={`${lang}-${activeModeMeta.id}`}
              initial={{ opacity: 0, y: 4 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -4 }}
              transition={{ duration: 0.18 }}
              className="font-mono text-[9px] sm:text-[9.5px] font-semibold uppercase tracking-[0.16em] text-white/50 text-center whitespace-nowrap"
            >
              {lang === 'bm' ? activeModeMeta.hudBm : activeModeMeta.hudEn}
            </motion.span>
          </AnimatePresence>
        </div>
        <div
          className="pointer-events-auto inline-flex items-center gap-1 p-1 rounded-full bg-[#0B0D14]/85 backdrop-blur-xl border border-white/15 shadow-2xl"
          role="tablist"
          aria-label={lang === 'bm' ? 'Mod paparan 3D' : '3D inspection mode'}
        >
          {modes.map((m) => {
            const active = inspectMode === m.id;
            return (
              <button
                key={m.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => handleModeChange(m.id)}
                className={`relative px-3 sm:px-3.5 py-1.5 rounded-full font-mono text-[10px] font-bold uppercase tracking-[0.08em] transition-colors whitespace-nowrap cursor-pointer ${
                  active
                    ? m.id === 'scan'
                      ? 'text-white'
                      : 'text-slate-950'
                    : 'text-white/65 hover:text-white'
                }`}
              >
                {active && (
                  <motion.span
                    layoutId="hero-3d-mode-pill"
                    transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                    className={`absolute inset-0 rounded-full shadow-sm ${
                      m.id === 'scan' ? 'bg-[#FF2A2A]' : 'bg-white'
                    }`}
                    aria-hidden="true"
                  />
                )}
                <span className="relative z-10">{lang === 'bm' ? m.labelBm : m.labelEn}</span>
              </button>
            );
          })}
        </div>
        <span className="font-mono text-[8.5px] uppercase tracking-[0.2em] text-white/30">
          {lang === 'bm' ? 'SERET UNTUK PUTAR 360°' : 'DRAG TO ROTATE 360°'}
        </span>
      </div>
    </div>
  );
}
