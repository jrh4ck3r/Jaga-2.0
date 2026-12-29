import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { motion, AnimatePresence } from 'motion/react';
import { FileText, QrCode, MapPin } from 'lucide-react';
import { getT, type Language } from '../lib/translations';
import { CountUp } from './reactbits';

interface SentinelTriageStage3DProps {
  lang: Language;
}

const STAGE_META = [
  {
    id: 'vault',
    idx: '01',
    hudEn: '01 · PDPA VAULT SEALED',
    hudBm: '01 · BILIK KEBAL PDPA TERKUNCI',
    accent: 0x10b981,
  },
  {
    id: 'matrix',
    idx: '02',
    hudEn: '02 · QR MATRIX ENCODED',
    hudBm: '02 · MATRIKS QR DIKODKAN',
    accent: 0xff2a2a,
  },
  {
    id: 'triage',
    idx: '03',
    hudEn: '03 · < 2.0S LIVE TRIAGE',
    hudBm: '03 · TRIAGE LANGSUNG < 2.0S',
    accent: 0xff4545,
  },
] as const;

// Simplified world land polygons in [lon, lat] degrees for crisp procedural dot-matrix continents
const LAND_POLYGONS: Array<Array<[number, number]>> = [
  // Peninsular Malaysia (high precision)
  [[99.8, 6.6], [100.3, 6.8], [101.2, 6.3], [102.2, 6.2], [103.1, 5.2], [103.5, 4.1], [103.6, 2.7], [104.3, 1.4], [103.4, 1.3], [102.4, 2.1], [101.4, 2.8], [100.6, 4.1], [100.1, 5.5]],
  // Borneo (Sarawak, Sabah, Kalimantan)
  [[109.2, 1.2], [111.0, 2.2], [113.2, 3.2], [115.2, 4.8], [116.8, 6.9], [118.2, 6.5], [119.2, 5.2], [118.4, 3.8], [117.7, 1.6], [116.2, -1.8], [114.6, -3.5], [111.6, -3.1], [109.6, -1.2], [109.0, 0.3]],
  // Sumatra
  [[95.2, 5.6], [97.4, 4.2], [99.6, 2.6], [101.6, 0.9], [104.0, -1.0], [105.9, -4.6], [104.8, -5.8], [102.2, -3.4], [99.8, -0.8], [97.4, 1.8], [95.0, 4.2]],
  // Java
  [[105.4, -6.2], [108.4, -6.4], [111.5, -6.7], [114.4, -7.8], [114.2, -8.6], [110.2, -8.1], [106.0, -7.3]],
  // Sulawesi
  [[119.2, 0.8], [122.0, 1.2], [124.8, 1.4], [124.2, 0.2], [122.6, -2.5], [121.6, -5.4], [119.4, -5.2], [118.9, -2.5]],
  // Philippines
  [[120.0, 18.6], [122.6, 17.8], [124.2, 13.5], [126.4, 9.2], [125.6, 6.2], [123.0, 7.6], [121.8, 10.6], [120.2, 14.6]],
  // Indochina + Thailand + Myanmar + China + East Asia
  [[92.2, 21.8], [96.0, 26.5], [102.0, 29.0], [108.0, 34.0], [116.0, 40.5], [124.0, 41.0], [130.0, 42.5], [134.5, 48.0], [139.0, 54.0], [142.0, 62.0], [130.0, 70.0], [105.0, 73.0], [72.0, 71.0], [60.0, 68.0], [50.0, 54.0], [56.0, 42.0], [65.0, 37.0], [72.0, 35.0], [78.0, 28.0], [88.0, 23.0]],
  // Southeast Asia peninsula detail
  [[97.0, 19.0], [100.5, 20.8], [104.5, 21.5], [108.0, 21.2], [109.2, 16.0], [109.2, 11.4], [105.0, 9.2], [102.4, 12.2], [100.6, 13.5], [100.0, 10.0], [98.5, 11.5], [97.4, 16.0]],
  // China coast fill
  [[108.0, 21.5], [114.0, 22.2], [120.2, 25.4], [122.0, 31.2], [120.5, 36.2], [126.0, 38.2], [129.0, 35.2], [122.0, 40.2], [116.0, 40.0], [108.0, 34.0]],
  // Japan
  [[130.2, 31.5], [133.5, 33.8], [138.0, 35.2], [141.6, 39.2], [145.0, 43.8], [141.2, 44.5], [139.2, 39.0], [135.4, 35.6], [130.0, 33.2]],
  // India + Sri Lanka
  [[68.0, 24.0], [72.0, 34.0], [80.0, 29.0], [89.0, 26.0], [92.0, 22.0], [86.5, 20.0], [80.2, 13.0], [77.5, 8.1], [74.0, 14.0], [70.0, 20.5]],
  // Arabia + Middle East
  [[34.5, 31.5], [40.0, 37.5], [50.0, 36.0], [58.0, 26.0], [59.8, 22.4], [52.0, 15.0], [43.5, 12.6], [39.0, 21.0], [35.0, 29.0]],
  // Europe
  [[-9.2, 38.8], [-9.0, 43.0], [-2.0, 48.5], [5.0, 52.8], [10.0, 57.2], [18.0, 60.0], [28.0, 66.0], [58.0, 67.0], [52.0, 52.0], [40.0, 45.0], [28.0, 41.0], [18.0, 42.0], [12.0, 44.0], [6.0, 43.2], [0.0, 39.0], [-5.5, 36.0]],
  // Scandinavia
  [[5.0, 60.0], [12.0, 66.0], [24.0, 70.5], [31.0, 69.0], [22.0, 62.0], [14.0, 56.5], [8.5, 58.0]],
  // Africa
  [[-17.2, 14.8], [-12.0, 27.0], [-5.8, 35.8], [10.2, 37.0], [24.0, 32.0], [32.8, 31.0], [41.5, 15.0], [51.2, 11.8], [41.0, -3.0], [35.0, -24.0], [20.0, -34.8], [14.5, -24.0], [11.5, -6.0], [8.5, 4.0], [-4.0, 5.2], [-15.0, 10.5]],
  // Australia
  [[113.8, -22.2], [122.0, -17.5], [131.0, -12.0], [142.5, -10.8], [150.5, -22.0], [153.4, -28.0], [149.8, -37.2], [140.0, -38.0], [128.0, -32.2], [115.2, -34.0]],
  // New Guinea
  [[131.2, -1.6], [139.0, -3.0], [147.8, -6.2], [150.5, -10.4], [142.0, -8.8], [135.5, -4.4]],
  // North America
  [[-166.0, 60.0], [-148.0, 70.0], [-112.0, 68.0], [-82.0, 66.0], [-64.0, 60.0], [-54.0, 48.0], [-70.0, 42.0], [-80.0, 26.0], [-92.0, 28.0], [-97.0, 20.0], [-86.0, 10.0], [-92.0, 14.5], [-108.0, 24.0], [-118.0, 34.0], [-126.0, 49.0], [-146.0, 60.0]],
  // South America
  [[-80.0, 9.0], [-64.0, 10.0], [-50.0, 1.0], [-34.8, -7.2], [-39.0, -16.0], [-48.0, -28.0], [-60.0, -40.0], [-68.0, -54.5], [-74.0, -44.0], [-72.0, -18.0], [-81.0, -5.0]],
];

const SOLID_SPHERE_VERTEX = `
varying vec3 vNormalW;
varying vec3 vViewDir;
varying vec3 vLocalPos;

void main() {
  vLocalPos = position;
  vec4 worldPos = modelMatrix * vec4(position, 1.0);
  vNormalW = normalize(mat3(modelMatrix) * normal);
  vViewDir = normalize(cameraPosition - worldPos.xyz);
  gl_Position = projectionMatrix * viewMatrix * worldPos;
}
`;

const SOLID_SPHERE_FRAGMENT = `
precision highp float;

uniform vec3 u_accentColor;
uniform float u_stage;
uniform float u_scanY;

varying vec3 vNormalW;
varying vec3 vViewDir;
varying vec3 vLocalPos;

void main() {
  float ndv = max(0.0, dot(normalize(vViewDir), normalize(vNormalW)));
  float fresnel = pow(1.0 - ndv, 3.0);

  vec3 deepOcean = vec3(0.015, 0.025, 0.055);
  vec3 upperLit = vec3(0.05, 0.075, 0.14);
  float lightGrad = smoothstep(-1.1, 1.2, vLocalPos.y) * 0.65 + ndv * 0.35;
  vec3 col = mix(deepOcean, upperLit, lightGrad);

  // Fresnel rim glow
  col += u_accentColor * fresnel * 0.58;
  col += vec3(0.85, 0.90, 1.0) * pow(1.0 - ndv, 6.0) * 0.25;

  // Stage 2 optical latitude scan band
  float scanActive = smoothstep(0.45, 1.0, u_stage) * (1.0 - smoothstep(1.35, 1.9, u_stage));
  float scanBand = exp(-pow((vLocalPos.y - u_scanY) / 0.13, 2.0)) * scanActive;
  col += vec3(1.0, 0.22, 0.22) * scanBand * 0.65;

  gl_FragColor = vec4(col, 1.0);
}
`;

const ATMOSPHERE_VERTEX = `
varying vec3 vNormalW;
varying vec3 vViewDir;
void main() {
  vec4 worldPos = modelMatrix * vec4(position, 1.0);
  vNormalW = normalize(mat3(modelMatrix) * normal);
  vViewDir = normalize(cameraPosition - worldPos.xyz);
  gl_Position = projectionMatrix * viewMatrix * worldPos;
}
`;

const ATMOSPHERE_FRAGMENT = `
precision highp float;
uniform vec3 u_accentColor;
varying vec3 vNormalW;
varying vec3 vViewDir;
void main() {
  float rim = pow(clamp(0.72 - dot(normalize(vNormalW), normalize(vViewDir)), 0.0, 1.0), 4.4);
  gl_FragColor = vec4(u_accentColor, rim * 0.36);
}
`;

const DOT_VERTEX = `
attribute float a_kind;     // 1.0 = land, 0.0 = ocean graticule
attribute float a_malaysia; // 1.0 = Malaysia spotlight
attribute float a_phase;

uniform float u_time;
uniform float u_pointSize;
uniform float u_stage;
uniform float u_scanY;

varying float v_kind;
varying float v_malaysia;
varying float v_scanGlow;
varying float v_facing;

void main() {
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  vec3 normalV = normalize(normalMatrix * normalize(position));
  v_facing = normalV.z;

  float scanActive = smoothstep(0.45, 1.0, u_stage) * (1.0 - smoothstep(1.35, 1.9, u_stage));
  float band = exp(-pow((position.y - u_scanY) / 0.16, 2.0));
  v_scanGlow = band * scanActive;

  float myPulse = a_malaysia * (0.18 * sin(u_time * 3.0 + a_phase));
  float sizeBase = mix(0.55, 1.05, a_kind) + a_malaysia * 0.55 + myPulse + v_scanGlow * 0.55;
  gl_PointSize = u_pointSize * sizeBase * (1.0 / max(1.0, -mv.z));
  gl_Position = projectionMatrix * mv;

  v_kind = a_kind;
  v_malaysia = a_malaysia;
}
`;

const DOT_FRAGMENT = `
precision highp float;

uniform vec3 u_accentColor;
uniform vec3 u_scanColor;

varying float v_kind;
varying float v_malaysia;
varying float v_scanGlow;
varying float v_facing;

void main() {
  if (v_facing < -0.05) discard;

  vec2 uv = gl_PointCoord - 0.5;
  float d = length(uv);
  float alpha = smoothstep(0.5, 0.06, d);

  vec3 graticuleCol = vec3(0.42, 0.52, 0.68);
  vec3 landCol = mix(vec3(0.76, 0.84, 0.94), u_accentColor, 0.22);
  vec3 myCol = mix(vec3(1.0, 0.96, 0.96), u_accentColor, 0.55);

  vec3 col = mix(graticuleCol, landCol, v_kind);
  col = mix(col, myCol, v_malaysia);
  col = mix(col, u_scanColor, v_scanGlow * 0.85);

  float baseOp = mix(0.14, 0.72, v_kind);
  baseOp = mix(baseOp, 1.0, v_malaysia);
  baseOp *= smoothstep(-0.05, 0.28, v_facing);
  baseOp = min(1.0, baseOp + v_scanGlow * 0.45);

  gl_FragColor = vec4(col, alpha * baseOp);
}
`;

const ARC_VERTEX = `
attribute float a_t;
varying float v_t;
void main() {
  v_t = a_t;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`;

const ARC_FRAGMENT = `
precision highp float;
uniform float u_time;
uniform float u_speed;
uniform float u_phase;
uniform float u_intensity;
uniform vec3 u_baseColor;
uniform vec3 u_cometColor;
varying float v_t;
void main() {
  float head = fract(u_time * u_speed + u_phase);
  float delta = head - v_t;
  if (delta < 0.0) delta += 1.0;
  float comet = smoothstep(0.32, 0.0, delta);
  float alpha = (0.14 + pow(comet, 2.2) * 0.95) * u_intensity;
  vec3 col = mix(u_baseColor, u_cometColor, pow(comet, 1.6));
  gl_FragColor = vec4(col, alpha);
}
`;

function latLonToVec3(latDeg: number, lonDeg: number, r: number): THREE.Vector3 {
  const phi = THREE.MathUtils.degToRad(90 - latDeg);
  const theta = THREE.MathUtils.degToRad(lonDeg);
  return new THREE.Vector3(
    r * Math.sin(phi) * Math.sin(theta),
    r * Math.cos(phi),
    r * Math.sin(phi) * Math.cos(theta)
  );
}

function buildContinentalDotGeometry(sampleCount = 7200, radius = 1.312) {
  const cw = 360;
  const ch = 180;
  const canvas = document.createElement('canvas');
  canvas.width = cw;
  canvas.height = ch;
  const ctx = canvas.getContext('2d');

  if (ctx) {
    ctx.fillStyle = '#000';
    ctx.fillRect(0, 0, cw, ch);
    ctx.fillStyle = '#fff';
    for (const poly of LAND_POLYGONS) {
      ctx.beginPath();
      poly.forEach(([lon, lat], i) => {
        const x = lon + 180;
        const y = 90 - lat;
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      });
      ctx.closePath();
      ctx.fill();
    }
  }

  const pixels = ctx ? ctx.getImageData(0, 0, cw, ch).data : null;
  const posArr: number[] = [];
  const kindArr: number[] = [];
  const myArr: number[] = [];
  const phaseArr: number[] = [];

  const golden = Math.PI * (3 - Math.sqrt(5));
  for (let i = 0; i < sampleCount; i++) {
    const yNorm = 1 - (i / Math.max(1, sampleCount - 1)) * 2;
    const rPlane = Math.sqrt(Math.max(0, 1 - yNorm * yNorm));
    const phiRad = golden * i;
    const x = Math.cos(phiRad) * rPlane;
    const z = Math.sin(phiRad) * rPlane;

    const latDeg = THREE.MathUtils.radToDeg(Math.asin(THREE.MathUtils.clamp(yNorm, -1, 1)));
    const lonDeg = THREE.MathUtils.radToDeg(Math.atan2(x, z));

    const px = Math.min(cw - 1, Math.max(0, Math.floor(lonDeg + 180)));
    const py = Math.min(ch - 1, Math.max(0, Math.floor(90 - latDeg)));
    const isLand = pixels ? pixels[(py * cw + px) * 4] > 120 : false;

    const isMalaysia =
      isLand &&
      ((latDeg >= 1.1 && latDeg <= 6.9 && lonDeg >= 99.6 && lonDeg <= 104.4) ||
        (latDeg >= 0.85 && latDeg <= 7.1 && lonDeg >= 109.5 && lonDeg <= 119.3));

    const nearLat = Math.abs(((latDeg + 90) % 18) - 9) > 8.1;
    const nearLon = Math.abs(((lonDeg + 180) % 18) - 9) > 8.1;
    const isGraticule = !isLand && (nearLat || nearLon) && i % 2 === 0;

    if (!isLand && !isGraticule) continue;

    posArr.push(x * radius, yNorm * radius, z * radius);
    kindArr.push(isLand ? 1.0 : 0.0);
    myArr.push(isMalaysia ? 1.0 : 0.0);
    phaseArr.push(i * 0.07);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(posArr, 3));
  geo.setAttribute('a_kind', new THREE.Float32BufferAttribute(kindArr, 1));
  geo.setAttribute('a_malaysia', new THREE.Float32BufferAttribute(myArr, 1));
  geo.setAttribute('a_phase', new THREE.Float32BufferAttribute(phaseArr, 1));
  return geo;
}

export function SentinelTriageStage3D({ lang }: SentinelTriageStage3DProps) {
  const t = getT(lang);
  const bm = lang === 'bm';
  const stageRef = useRef<HTMLDivElement>(null);
  const activeStepRef = useRef<number>(0);
  const [activeStep, setActiveStep] = useState<number>(0);
  const [isPaused, setIsPaused] = useState(false);
  const [webglFailed, setWebglFailed] = useState(false);
  const [reducedMotion, setReducedMotion] = useState(false);
  const dragYawRef = useRef(0);

  activeStepRef.current = activeStep;

  useEffect(() => {
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    setReducedMotion(mq.matches);
    const onChange = (e: MediaQueryListEvent) => setReducedMotion(e.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  useEffect(() => {
    if (isPaused || reducedMotion) return;
    const timer = window.setInterval(() => {
      setActiveStep((prev) => (prev + 1) % 3);
    }, 4600);
    return () => window.clearInterval(timer);
  }, [isPaused, reducedMotion]);

  useEffect(() => {
    const container = stageRef.current;
    if (!container) return;

    const prefersReduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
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
      w: Math.max(1, container.clientWidth || 480),
      h: Math.max(1, container.clientHeight || 390),
    });

    const { w, h } = getSize();
    renderer.setClearColor(0x000000, 0);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.75));
    renderer.setSize(w, h);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.domElement.style.display = 'block';
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(35, w / h, 0.1, 40);
    camera.position.set(0, 0, 5.15);

    const currentAccent = new THREE.Color(STAGE_META[0].accent);
    const targetAccent = new THREE.Color(STAGE_META[0].accent);

    // Orient Malaysia (~108° E, ~4° N) straight toward the camera on load
    const baseLonRot = -THREE.MathUtils.degToRad(108);
    const baseLatRot = THREE.MathUtils.degToRad(14);

    const globeRoot = new THREE.Group();
    globeRoot.rotation.set(baseLatRot, baseLonRot, -0.06);
    scene.add(globeRoot);

    // 1. Solid depth-occluding obsidian core sphere with Fresnel rim
    const coreGeo = new THREE.SphereGeometry(1.3, 64, 64);
    const coreMat = new THREE.ShaderMaterial({
      vertexShader: SOLID_SPHERE_VERTEX,
      fragmentShader: SOLID_SPHERE_FRAGMENT,
      uniforms: {
        u_accentColor: { value: currentAccent },
        u_stage: { value: 0 },
        u_scanY: { value: 0 },
      },
    });
    const coreMesh = new THREE.Mesh(coreGeo, coreMat);
    globeRoot.add(coreMesh);

    // 2. Outer volumetric atmospheric glow halo (BackSide)
    const haloGeo = new THREE.SphereGeometry(1.48, 48, 48);
    const haloMat = new THREE.ShaderMaterial({
      vertexShader: ATMOSPHERE_VERTEX,
      fragmentShader: ATMOSPHERE_FRAGMENT,
      side: THREE.BackSide,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: {
        u_accentColor: { value: currentAccent },
      },
    });
    scene.add(new THREE.Mesh(haloGeo, haloMat));

    // 3. Procedural Dot-Matrix Continents + Malaysia Spotlight
    const dotGeo = buildContinentalDotGeometry(7400, 1.314);
    const dotMat = new THREE.ShaderMaterial({
      vertexShader: DOT_VERTEX,
      fragmentShader: DOT_FRAGMENT,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: {
        u_time: { value: 0 },
        u_pointSize: { value: 19 },
        u_stage: { value: 0 },
        u_scanY: { value: 0 },
        u_accentColor: { value: currentAccent },
        u_scanColor: { value: new THREE.Color(0xff2a2a) },
      },
    });
    globeRoot.add(new THREE.Points(dotGeo, dotMat));

    // 4. Clean Dual Tilted Architectural Orbital Rings + Tick Marks
    const orbitGroup = new THREE.Group();
    orbitGroup.rotation.set(0.32, 0.2, -0.22);
    scene.add(orbitGroup);

    const makeOrbitLoop = (rad: number, opacity: number, colorHex: number) => {
      const pts: THREE.Vector3[] = [];
      const segs = 128;
      for (let i = 0; i < segs; i++) {
        const a = (i / segs) * Math.PI * 2;
        pts.push(new THREE.Vector3(Math.cos(a) * rad, 0, Math.sin(a) * rad));
      }
      const g = new THREE.BufferGeometry().setFromPoints(pts);
      const m = new THREE.LineBasicMaterial({ color: colorHex, transparent: true, opacity });
      return { line: new THREE.LineLoop(g, m), g, m };
    };
    const outerLoop1 = makeOrbitLoop(1.74, 0.16, 0xffffff);
    const outerLoop2 = makeOrbitLoop(1.92, 0.09, 0xff2a2a);
    orbitGroup.add(outerLoop1.line, outerLoop2.line);

    const tickPts: THREE.Vector3[] = [];
    for (let i = 0; i < 64; i++) {
      const a = (i / 64) * Math.PI * 2;
      const inner = 1.71;
      const outer = i % 8 === 0 ? 1.79 : 1.75;
      tickPts.push(new THREE.Vector3(Math.cos(a) * inner, 0, Math.sin(a) * inner));
      tickPts.push(new THREE.Vector3(Math.cos(a) * outer, 0, Math.sin(a) * outer));
    }
    const tickGeo = new THREE.BufferGeometry().setFromPoints(tickPts);
    const tickMat = new THREE.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.2 });
    orbitGroup.add(new THREE.LineSegments(tickGeo, tickMat));

    // 5. Real Malaysian Hub Beacons + Vertical Light Spikes + Pulsing Surface Rings
    const myHubs: Array<[string, number, number]> = [
      ['Kuala Lumpur', 3.14, 101.69],
      ['Kedah/Penang', 5.65, 100.49],
      ['Johor Bahru', 1.49, 103.74],
      ['Kuching', 1.55, 110.35],
      ['Kota Kinabalu', 5.98, 116.07],
    ];
    const relayHubs: Array<[number, number]> = [
      [35.68, 139.69], // Tokyo
      [25.2, 55.27],   // Dubai
      [-33.86, 151.2], // Sydney
    ];

    const hubDotGeo = new THREE.SphereGeometry(0.024, 12, 12);
    const hubDotMat = new THREE.MeshBasicMaterial({ color: 0xff3b3b });
    const relayDotGeo = new THREE.SphereGeometry(0.017, 10, 10);
    const relayDotMat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.65 });
    const ringGeo = new THREE.RingGeometry(0.032, 0.045, 28);
    const ringMat = new THREE.MeshBasicMaterial({
      color: 0xff2a2a,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.72,
      depthWrite: false,
    });
    const spikeGeo = new THREE.CylinderGeometry(0.004, 0.011, 0.22, 8);
    spikeGeo.translate(0, 0.11, 0);
    const spikeMat = new THREE.MeshBasicMaterial({
      color: 0xff4545,
      transparent: true,
      opacity: 0.78,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });

    const pulseRings: THREE.Mesh[] = [];
    const spikes: THREE.Mesh[] = [];
    const upVec = new THREE.Vector3(0, 1, 0);

    myHubs.forEach(([, lat, lon]) => {
      const pos = latLonToVec3(lat, lon, 1.318);
      const normal = pos.clone().normalize();
      const quat = new THREE.Quaternion().setFromUnitVectors(upVec, normal);

      const dot = new THREE.Mesh(hubDotGeo, hubDotMat);
      dot.position.copy(pos);
      globeRoot.add(dot);

      const ring = new THREE.Mesh(ringGeo, ringMat);
      ring.position.copy(pos.clone().multiplyScalar(1.003));
      ring.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), normal);
      pulseRings.push(ring);
      globeRoot.add(ring);

      const spike = new THREE.Mesh(spikeGeo, spikeMat);
      spike.position.copy(pos);
      spike.quaternion.copy(quat);
      spikes.push(spike);
      globeRoot.add(spike);
    });

    relayHubs.forEach(([lat, lon]) => {
      const rDot = new THREE.Mesh(relayDotGeo, relayDotMat);
      rDot.position.copy(latLonToVec3(lat, lon, 1.318));
      globeRoot.add(rDot);
    });

    // 6. Shader-Animated Shooting Laser Comets Along Elevated 3D Signal Arcs
    const arcSpecs: Array<[number, number, number, number, number, number]> = [
      [3.14, 101.69, 5.65, 100.49, 1.48, 0.42],  // KL -> Kedah/Penang
      [3.14, 101.69, 1.49, 103.74, 1.46, 0.36],  // KL -> JB
      [3.14, 101.69, 1.55, 110.35, 1.62, 0.32],  // KL -> Kuching
      [3.14, 101.69, 5.98, 116.07, 1.72, 0.28],  // KL -> Kota Kinabalu
      [1.55, 110.35, 5.98, 116.07, 1.56, 0.38],  // Kuching -> Kota Kinabalu
      [3.14, 101.69, 35.68, 139.69, 1.98, 0.22], // KL -> Tokyo
      [3.14, 101.69, 25.2, 55.27, 1.96, 0.24],   // KL -> Dubai
    ];

    const arcGeos: THREE.BufferGeometry[] = [];
    const arcMats: THREE.ShaderMaterial[] = [];

    arcSpecs.forEach(([lat1, lon1, lat2, lon2, peakR, speed], i) => {
      const a = latLonToVec3(lat1, lon1, 1.318);
      const b = latLonToVec3(lat2, lon2, 1.318);
      const mid = a.clone().add(b).multiplyScalar(0.5).normalize().multiplyScalar(peakR);
      const curve = new THREE.QuadraticBezierCurve3(a, mid, b);
      const segs = 56;
      const pts = curve.getPoints(segs);
      const tArr = new Float32Array(segs + 1);
      for (let k = 0; k <= segs; k++) tArr[k] = k / segs;

      const geo = new THREE.BufferGeometry().setFromPoints(pts);
      geo.setAttribute('a_t', new THREE.BufferAttribute(tArr, 1));
      arcGeos.push(geo);

      const mat = new THREE.ShaderMaterial({
        vertexShader: ARC_VERTEX,
        fragmentShader: ARC_FRAGMENT,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        uniforms: {
          u_time: { value: 0 },
          u_speed: { value: speed },
          u_phase: { value: i * 0.19 },
          u_intensity: { value: 0.72 },
          u_baseColor: { value: new THREE.Color(0xff2a2a) },
          u_cometColor: { value: new THREE.Color(0xffffff) },
        },
      });
      arcMats.push(mat);
      globeRoot.add(new THREE.Line(geo, mat));
    });

    // Pointer parallax + 360° drag-to-rotate
    const pointer = { x: 0, y: 0 };
    const pointerSmooth = { x: 0, y: 0 };
    let dragging = false;
    let lastX = 0;
    let dragSmooth = 0;
    let isVisible = true;
    let stageSmooth = 0;

    const onPointerMove = (e: PointerEvent) => {
      const rect = container.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;
      pointer.x = ((e.clientX - rect.left) / rect.width - 0.5) * 2;
      pointer.y = ((e.clientY - rect.top) / rect.height - 0.5) * 2;
    };

    const onDragStart = (e: PointerEvent) => {
      dragging = true;
      lastX = e.clientX;
      try {
        container.setPointerCapture(e.pointerId);
      } catch {
        // Ignore synthetic event errors
      }
    };

    const onDragMove = (e: PointerEvent) => {
      if (!dragging) return;
      const dx = e.clientX - lastX;
      lastX = e.clientX;
      dragYawRef.current += dx * 0.0085;
    };

    const onDragEnd = () => {
      dragging = false;
    };

    const onResize = () => {
      const next = getSize();
      camera.aspect = next.w / next.h;
      camera.position.z = next.w < 420 ? 5.9 : 5.05;
      camera.updateProjectionMatrix();
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.75));
      renderer.setSize(next.w, next.h);
      if (prefersReduced) renderer.render(scene, camera);
    };

    const io = new IntersectionObserver(
      (entries) => {
        isVisible = entries[0]?.isIntersecting ?? true;
      },
      { threshold: 0.05 }
    );
    io.observe(container);

    onResize();
    window.addEventListener('resize', onResize);
    container.addEventListener('pointermove', onPointerMove, { passive: true });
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

        const tSec = clock.getElapsedTime();
        const targetIdx = activeStepRef.current;

        stageSmooth += (targetIdx - stageSmooth) * 0.06;
        targetAccent.setHex(STAGE_META[targetIdx].accent);
        currentAccent.lerp(targetAccent, 0.055);

        pointerSmooth.x += (pointer.x - pointerSmooth.x) * 0.06;
        pointerSmooth.y += (pointer.y - pointerSmooth.y) * 0.06;
        dragSmooth += (dragYawRef.current - dragSmooth) * 0.08;

        const scanY = Math.sin(tSec * 1.9) * 1.18;
        coreMat.uniforms.u_stage.value = stageSmooth;
        coreMat.uniforms.u_scanY.value = scanY;

        dotMat.uniforms.u_time.value = tSec;
        dotMat.uniforms.u_stage.value = stageSmooth;
        dotMat.uniforms.u_scanY.value = scanY;

        // Keep Malaysia & SE Asia gracefully framed front-and-center while draggable 360°
        globeRoot.rotation.y = baseLonRot + Math.sin(tSec * 0.32) * 0.24 + dragSmooth + pointerSmooth.x * 0.16;
        globeRoot.rotation.x = baseLatRot + pointerSmooth.y * 0.12;
        orbitGroup.rotation.y = tSec * 0.08 + dragSmooth * 0.35;

        // Pulsing radar rings & vertical spikes intensify in Stage 03
        const spikeLift = targetIdx === 2 ? 1.35 : targetIdx === 1 ? 1.05 : 0.85;
        pulseRings.forEach((ring, i) => {
          const cycle = (tSec * 0.8 + i * 0.22) % 1;
          ring.scale.setScalar(0.85 + cycle * 1.9);
        });
        ringMat.opacity = targetIdx === 2 ? 0.72 : 0.42;
        spikes.forEach((sp, i) => {
          sp.scale.y = spikeLift + Math.sin(tSec * 3.0 + i) * 0.14;
        });

        const arcTargetIntensity = targetIdx === 2 ? 1.2 : targetIdx === 1 ? 0.88 : 0.52;
        arcMats.forEach((m) => {
          m.uniforms.u_time.value = tSec;
          m.uniforms.u_intensity.value += (arcTargetIntensity - m.uniforms.u_intensity.value) * 0.08;
        });

        renderer.render(scene, camera);
      };
      rafId = window.requestAnimationFrame(animate);
    }

    return () => {
      window.cancelAnimationFrame(rafId);
      io.disconnect();
      window.removeEventListener('resize', onResize);
      container.removeEventListener('pointermove', onPointerMove);
      container.removeEventListener('pointerdown', onDragStart);
      container.removeEventListener('pointermove', onDragMove);
      container.removeEventListener('pointerup', onDragEnd);
      container.removeEventListener('pointercancel', onDragEnd);
      coreGeo.dispose();
      coreMat.dispose();
      haloGeo.dispose();
      haloMat.dispose();
      dotGeo.dispose();
      dotMat.dispose();
      outerLoop1.g.dispose();
      outerLoop1.m.dispose();
      outerLoop2.g.dispose();
      outerLoop2.m.dispose();
      tickGeo.dispose();
      tickMat.dispose();
      hubDotGeo.dispose();
      hubDotMat.dispose();
      relayDotGeo.dispose();
      relayDotMat.dispose();
      ringGeo.dispose();
      ringMat.dispose();
      spikeGeo.dispose();
      spikeMat.dispose();
      arcGeos.forEach((g) => g.dispose());
      arcMats.forEach((m) => m.dispose());
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, []);

  const steps = [
    { idx: '01', icon: <FileText size={16} />, title: t.step1Title.replace(/^\d+\.\s*/, ''), desc: t.step1Desc },
    { idx: '02', icon: <QrCode size={16} />, title: t.step2Title.replace(/^\d+\.\s*/, ''), desc: t.step2Desc },
    { idx: '03', icon: <MapPin size={16} />, title: t.step3Title.replace(/^\d+\.\s*/, ''), desc: t.step3Desc },
  ];

  const activeMeta = STAGE_META[activeStep];

  return (
    <section
      aria-label={bm ? 'Realiti Jalan Raya Malaysia dan Protokol Triage' : 'Malaysia Road Reality and Triage Protocol'}
      className="rounded-3xl bg-[#07090F]/80 backdrop-blur-xl border border-white/[0.08] overflow-hidden relative"
      data-flashlight
      onMouseEnter={() => setIsPaused(true)}
      onMouseLeave={() => setIsPaused(false)}
      onFocus={() => setIsPaused(true)}
      onBlur={() => setIsPaused(false)}
    >
      <div
        className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-white/15 to-transparent z-10"
        aria-hidden="true"
      />

      {/* Top Architectural Telemetry Strip */}
      <div className="px-6 sm:px-8 py-3.5 border-b border-white/[0.07] flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-start sm:items-center gap-2 min-w-0">
          <span className="w-1.5 h-1.5 rounded-full bg-[#FF2A2A] animate-pulse shrink-0 mt-1.5 sm:mt-0" />
          <span className="text-[10.5px] font-mono font-semibold uppercase tracking-[0.18em] text-white/65 leading-snug">
            {bm ? '03 · REALITI JALAN RAYA & PROTOKOL TRIAGE MALAYSIA' : '03 · MALAYSIA ROAD REALITY & TRIAGE PROTOCOL'}
          </span>
        </div>
        <span className="text-[10px] font-mono uppercase tracking-[0.16em] text-white/40">
          {bm ? 'SUMBER: LAPORAN PDRM' : 'SOURCE: PDRM REPORTS'}
        </span>
      </div>

      {/* Compact 2-Column PDRM Metric Row */}
      <div className="grid grid-cols-1 md:grid-cols-2 divide-y md:divide-y-0 md:divide-x divide-white/[0.07] border-b border-white/[0.07]">
        <div className="px-6 sm:px-8 py-5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 sm:gap-5">
          <span className="text-3xl sm:text-4xl font-display font-bold text-[#FF2A2A] tabular-nums shrink-0 leading-none">
            <CountUp to={18} suffix={bm ? ' Nyawa' : ' Lives'} duration={1.1} />
          </span>
          <p className="text-xs text-white/65 leading-relaxed max-w-xs sm:text-right">
            {t.heroStatAccidentsDesc}
          </p>
        </div>

        <div className="px-6 sm:px-8 py-5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 sm:gap-5">
          <span className="text-3xl sm:text-4xl font-display font-bold text-white tabular-nums shrink-0 leading-none">
            <CountUp to={66} suffix="%" duration={1.15} />
          </span>
          <p className="text-xs text-white/65 leading-relaxed max-w-xs sm:text-right">
            {t.heroStatBikersDesc}
          </p>
        </div>
      </div>

      {/* Split 3D Holographic Malaysia Globe + Interactive Kinetic Protocol */}
      <div className="grid grid-cols-1 lg:grid-cols-12 divide-y lg:divide-y-0 lg:divide-x divide-white/[0.07]">
        <div
          ref={stageRef}
          aria-label={bm ? 'Glob isyarat 3D interaktif Malaysia JAGA' : 'Interactive 3D JAGA Malaysia signal globe'}
          className="lg:col-span-6 relative min-h-[360px] sm:min-h-[410px] bg-[#04060B]/80 flex items-center justify-center overflow-hidden cursor-grab active:cursor-grabbing touch-pan-y select-none"
        >
          <div
            className="pointer-events-none absolute inset-0"
            style={{
              background:
                activeStep === 0
                  ? 'radial-gradient(circle at 50% 50%, rgba(16,185,129,0.12) 0%, transparent 62%)'
                  : 'radial-gradient(circle at 50% 50%, rgba(255,42,42,0.15) 0%, transparent 62%)',
              transition: 'background 500ms ease',
            }}
          />

          {webglFailed && (
            <div className="relative z-10 text-center space-y-2 p-6">
              <div className="w-28 h-28 mx-auto rounded-full border border-white/15 bg-white/[0.03] flex items-center justify-center font-mono text-xs text-white/60">
                MY · 24/7
              </div>
              <p className="text-[11px] font-mono text-white/45 uppercase tracking-widest">
                {bm ? activeMeta.hudBm : activeMeta.hudEn}
              </p>
            </div>
          )}

          <div className="pointer-events-none absolute top-4 left-5 z-10">
            <AnimatePresence mode="wait">
              <motion.span
                key={activeMeta.id}
                initial={{ opacity: 0, y: 3 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -3 }}
                transition={{ duration: 0.14 }}
                className="inline-flex items-center gap-2 font-mono text-[10px] font-semibold uppercase tracking-[0.16em] text-white/85"
              >
                <span
                  className={`w-1.5 h-1.5 rounded-full ${
                    activeStep === 0 ? 'bg-emerald-400' : 'bg-[#FF2A2A]'
                  }`}
                />
                <span>{bm ? activeMeta.hudBm : activeMeta.hudEn}</span>
              </motion.span>
            </AnimatePresence>
          </div>

          <span className="pointer-events-none absolute top-4 right-5 z-10 font-mono text-[9.5px] uppercase tracking-[0.18em] text-white/40">
            {bm ? 'HAB MALAYSIA' : 'MY · 5 HUBS LIVE'}
          </span>

          <span className="pointer-events-none absolute bottom-4 left-5 z-10 font-mono text-[9.5px] uppercase tracking-[0.2em] text-white/35">
            {bm ? 'SERET GLOB · KLIK LANGKAH' : 'DRAG GLOBE · CLICK STEPS'}
          </span>
        </div>

        {/* Right: Interactive 3-Beat Kinetic Stepper */}
        <div className="lg:col-span-6 p-6 sm:p-8 lg:p-9 flex flex-col justify-between gap-6">
          <div className="space-y-1.5">
            <span className="text-[10.5px] font-mono uppercase tracking-[0.22em] text-white/40 block">
              04 · WORKFLOW
            </span>
            <h2 className="text-2xl sm:text-3xl font-display font-semibold text-white tracking-[-0.02em]">
              {t.howItWorks}
            </h2>
          </div>

          <div className="divide-y divide-white/[0.07] border-y border-white/[0.07]">
            {steps.map((s, idx) => {
              const active = activeStep === idx;
              return (
                <button
                  key={s.idx}
                  type="button"
                  onClick={() => setActiveStep(idx)}
                  aria-pressed={active}
                  className={`w-full text-left py-4 px-4 sm:px-5 relative transition-colors cursor-pointer flex items-start gap-4 overflow-hidden ${
                    active ? 'bg-white/[0.03]' : 'hover:bg-white/[0.015]'
                  }`}
                >
                  {active && (
                    <motion.div
                      layoutId="triage-step-bar"
                      transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                      className="absolute left-0 top-0 bottom-0 w-[2px] bg-[#FF2A2A]"
                      aria-hidden="true"
                    />
                  )}

                  <span
                    className={`font-mono text-[11px] font-bold pt-0.5 shrink-0 transition-colors ${
                      active ? 'text-[#FF2A2A]' : 'text-white/30'
                    }`}
                  >
                    {s.idx}
                  </span>

                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex items-center gap-2">
                      <span className={active ? 'text-white' : 'text-white/45'}>{s.icon}</span>
                      <h3
                        className={`text-sm sm:text-[15px] font-semibold transition-colors ${
                          active ? 'text-white' : 'text-white/70'
                        }`}
                      >
                        {s.title}
                      </h3>
                    </div>
                    <p
                      className={`text-xs leading-relaxed transition-colors ${
                        active ? 'text-white/65' : 'text-white/45'
                      }`}
                    >
                      {s.desc}
                    </p>
                  </div>

                  {active && !isPaused && !reducedMotion && (
                    <motion.span
                      key={`timer-${activeStep}`}
                      initial={{ scaleX: 0 }}
                      animate={{ scaleX: 1 }}
                      transition={{ duration: 4.6, ease: 'linear' }}
                      className="absolute inset-x-0 bottom-0 h-px bg-[#FF2A2A]/70 origin-left pointer-events-none"
                      aria-hidden="true"
                    />
                  )}
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </section>
  );
}
export default SentinelTriageStage3D;
