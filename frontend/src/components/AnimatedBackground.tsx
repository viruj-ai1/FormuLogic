import React, { useEffect, useRef } from 'react';

// --- Performance & adaptive quality constants ---
export const DEBUG = false;
export const TARGET_FPS = 60;
export const FAR_LAYER_UPDATE_EVERY = 2;
export const MAX_DPR = 1.5;
export const QUALITY_STEP_DOWN_MS = 18;
export const GLOW_SPRITE_SIZES = [32, 48, 64] as const;

// --- Wave tunable constants (2576x1449 reference space) ---
export const WAVE_AMPLITUDE = 24;
export const WAVE_SPEED = 0.75;
export const LINE_COUNT = 50;
export const MOBILE_LINE_COUNT = 20;
export const CURSOR_STRENGTH = 18;

// --- Molecule network tunable constants (2576x1449 reference space) ---
export type ClusterSize = 'large' | 'medium' | 'small';

export interface ClusterAnchor {
  id: string;
  x: number;
  y: number;
  size: ClusterSize;
  depth: number; // 0.5 (far) to 1.0 (near)
  rotationDeg: number;
  mirrorX?: boolean;
  mobileKeep?: boolean;
}

export const CLUSTER_ANCHORS: ClusterAnchor[] = [
  { id: 'right-mid', x: 2200, y: 450, size: 'large', depth: 0.95, rotationDeg: 18, mirrorX: false, mobileKeep: true },
  { id: 'left-upper', x: 250, y: 350, size: 'large', depth: 0.9, rotationDeg: -24, mirrorX: true, mobileKeep: true },
  { id: 'center-top', x: 1500, y: 250, size: 'medium', depth: 0.68, rotationDeg: 42, mirrorX: false, mobileKeep: true },
  { id: 'left-top', x: 800, y: 200, size: 'medium', depth: 0.72, rotationDeg: -55, mirrorX: true, mobileKeep: false },
  { id: 'right-lower', x: 1900, y: 900, size: 'medium', depth: 0.88, rotationDeg: 12, mirrorX: false, mobileKeep: false },
  { id: 'center-mid', x: 1100, y: 600, size: 'small', depth: 0.55, rotationDeg: 75, mirrorX: false, mobileKeep: false },
  { id: 'left-lower', x: 400, y: 850, size: 'small', depth: 0.82, rotationDeg: -38, mirrorX: true, mobileKeep: true },
  { id: 'right-edge', x: 2450, y: 1000, size: 'small', depth: 0.78, rotationDeg: 110, mirrorX: false, mobileKeep: false },
  { id: 'right-top', x: 1700, y: 120, size: 'small', depth: 0.6, rotationDeg: -15, mirrorX: true, mobileKeep: false },
];

export const MOLECULE_SCALE = 1.0;
export const DEPTH_OPACITY = { min: 0.28, max: 0.78 } as const;
export const CENTER_FADE = 0.4;
export const LONG_BOND_OPACITY = 0.16;
export const MAX_ATOMS = 200;
export const REACTION_INTERVAL = 8.0;

export const MOLECULE_DRIFT = 5.5;
export const ROTATION_SPEED = (Math.PI * 2) / 75;
export const GLOW_STRENGTH = 0.75;

const REF_W = 2576;
const REF_H = 1449;

const WAVE_CONTROL_POINTS: Array<[number, number]> = [
  [0, 1250],
  [310, 1165],
  [740, 1292],
  [1400, 1042],
  [1900, 1246],
  [2576, 1380],
];

function catmullRom(p0: number, p1: number, p2: number, p3: number, t: number): number {
  const t2 = t * t;
  const t3 = t2 * t;
  return (
    0.5 *
    (2 * p1 +
      (-p0 + p2) * t +
      (2 * p0 - 5 * p1 + 4 * p2 - p3) * t2 +
      (-p0 + 3 * p1 - 3 * p2 + p3) * t3)
  );
}

function sampleWaveBaseY(x: number): number {
  const pts = WAVE_CONTROL_POINTS;
  if (x <= pts[0][0]) return pts[0][1];
  if (x >= pts[pts.length - 1][0]) return pts[pts.length - 1][1];
  let idx = 0;
  while (idx < pts.length - 1 && x > pts[idx + 1][0]) idx++;
  const p0 = pts[Math.max(0, idx - 1)];
  const p1 = pts[idx];
  const p2 = pts[idx + 1];
  const p3 = pts[Math.min(pts.length - 1, idx + 2)];
  const t = (x - p1[0]) / Math.max(1, p2[0] - p1[0]);
  return catmullRom(p0[1], p1[1], p2[1], p3[1], t);
}

// Precompute wave base Y lookup table for fast O(1) sampling
const WAVE_LUT_STEP = 14;
const WAVE_LUT_LEN = Math.ceil(REF_W / WAVE_LUT_STEP) + 2;
const WAVE_BASE_Y_LUT = new Float32Array(WAVE_LUT_LEN);
for (let i = 0; i < WAVE_LUT_LEN; i++) {
  WAVE_BASE_Y_LUT[i] = sampleWaveBaseY(Math.min(REF_W, i * WAVE_LUT_STEP));
}

function sampleWaveBaseYFast(rx: number): number {
  const fIdx = rx / WAVE_LUT_STEP;
  const i0 = fIdx <= 0 ? 0 : fIdx >= WAVE_LUT_LEN - 2 ? WAVE_LUT_LEN - 2 : fIdx | 0;
  const frac = fIdx - i0;
  return WAVE_BASE_Y_LUT[i0] + (WAVE_BASE_Y_LUT[i0 + 1] - WAVE_BASE_Y_LUT[i0]) * frac;
}

interface MoleculeTemplate {
  atoms: Array<[number, number, number]>;
  bonds: Array<[number, number]>;
  reactingAtom: number;
  oldNeighbor: number;
  newNeighbor: number;
  electronChain: number[];
}

const TEMPLATES: Record<ClusterSize, MoleculeTemplate> = {
  large: {
    atoms: [
      [-60, -145, 5.5], [15, -180, 5.0], [85, -135, 5.8], [80, -55, 5.4], [5, -15, 5.6], [-65, -60, 5.0],
      [0, 68, 5.8], [-72, 110, 5.2], [-145, 65, 5.0], [-140, -18, 5.2],
      [-140, -172, 4.6], [-210, -210, 4.2], [-215, -135, 4.4],
      [158, -172, 5.0], [230, -135, 4.6],
    ],
    bonds: [
      [0, 1], [1, 2], [2, 3], [3, 4], [4, 5], [5, 0],
      [4, 6], [6, 7], [7, 8], [8, 9], [9, 5],
      [0, 10], [10, 11], [10, 12],
      [2, 13], [13, 14],
    ],
    reactingAtom: 14,
    oldNeighbor: 13,
    newNeighbor: 3,
    electronChain: [11, 10, 0, 5, 4, 6, 7],
  },
  medium: {
    atoms: [
      [-45, -75, 5.2], [45, -75, 5.0], [90, 0, 5.4], [45, 75, 5.2], [-45, 75, 4.8], [-90, 0, 5.0],
      [-165, -35, 4.6], [-195, 35, 4.4], [165, -38, 4.6], [190, 42, 4.5],
    ],
    bonds: [
      [0, 1], [1, 2], [2, 3], [3, 4], [4, 5], [5, 0],
      [5, 6], [6, 7], [2, 8], [8, 9],
    ],
    reactingAtom: 9,
    oldNeighbor: 8,
    newNeighbor: 3,
    electronChain: [7, 6, 5, 0, 1, 2],
  },
  small: {
    atoms: [
      [-95, 25, 4.6], [-32, -22, 5.0], [35, 18, 5.2], [102, -24, 4.8], [32, 82, 4.5], [-40, -86, 4.4],
    ],
    bonds: [
      [0, 1], [1, 2], [2, 3], [2, 4], [1, 5],
    ],
    reactingAtom: 3,
    oldNeighbor: 2,
    newNeighbor: 4,
    electronChain: [0, 1, 2, 4],
  },
};

interface BuiltCluster {
  id: string;
  anchorX: number;
  anchorY: number;
  depth: number;
  isFar: boolean;
  mobileKeep: boolean;
  atomOffset: number;
  atomCount: number;
  bonds: Array<[number, number]>;
  reactingAtom: number;
  oldNeighbor: number;
  newNeighbor: number;
  electronChain: number[];
  staggerOffset: number;
  rotSpeed: number;
  driftAmp: number;
  driftSpeed: number;
  depthOpacity: number;
  bondLineWidthBase: number;
}

// Preallocated flat typed arrays for zero-allocation frame updates
const TOTAL_ATOM_SLOTS = MAX_ATOMS;
const atomBaseDx = new Float32Array(TOTAL_ATOM_SLOTS);
const atomBaseDy = new Float32Array(TOTAL_ATOM_SLOTS);
const atomBaseR = new Float32Array(TOTAL_ATOM_SLOTS);
const atomPhase = new Float32Array(TOTAL_ATOM_SLOTS);
const atomScreenX = new Float32Array(TOTAL_ATOM_SLOTS);
const atomScreenY = new Float32Array(TOTAL_ATOM_SLOTS);
const atomScreenR = new Float32Array(TOTAL_ATOM_SLOTS);
const atomGlowFlag = new Uint8Array(TOTAL_ATOM_SLOTS);

function buildStaticClusters(): { clusters: BuiltCluster[]; totalAtoms: number } {
  const clusters: BuiltCluster[] = [];
  let offset = 0;

  for (let idx = 0; idx < CLUSTER_ANCHORS.length; idx++) {
    const anchor = CLUSTER_ANCHORS[idx];
    const tpl = TEMPLATES[anchor.size];
    if (offset + tpl.atoms.length > MAX_ATOMS) break;

    const rad = (anchor.rotationDeg * Math.PI) / 180;
    const cosR = Math.cos(rad);
    const sinR = Math.sin(rad);
    const mirror = anchor.mirrorX ? -1 : 1;
    const depthScale = 0.72 + anchor.depth * 0.28;

    for (let aIdx = 0; aIdx < tpl.atoms.length; aIdx++) {
      const [dx, dy, baseR] = tpl.atoms[aIdx];
      const mx = dx * mirror * depthScale;
      const my = dy * depthScale;
      const slot = offset + aIdx;
      atomBaseDx[slot] = mx * cosR - my * sinR;
      atomBaseDy[slot] = mx * sinR + my * cosR;
      atomBaseR[slot] = Math.max(3, Math.min(8, baseR * (0.65 + anchor.depth * 0.45)));
      atomPhase[slot] = (idx * 1.37 + aIdx * 0.83) % (Math.PI * 2);
    }

    const depthNorm = (anchor.depth - 0.5) / 0.5;
    clusters.push({
      id: anchor.id,
      anchorX: anchor.x,
      anchorY: anchor.y,
      depth: anchor.depth,
      isFar: anchor.depth < 0.7,
      mobileKeep: Boolean(anchor.mobileKeep),
      atomOffset: offset,
      atomCount: tpl.atoms.length,
      bonds: tpl.bonds,
      reactingAtom: tpl.reactingAtom,
      oldNeighbor: tpl.oldNeighbor,
      newNeighbor: tpl.newNeighbor,
      electronChain: tpl.electronChain,
      staggerOffset: idx * (REACTION_INTERVAL / 2.2),
      rotSpeed: ROTATION_SPEED * (idx % 2 === 0 ? 1 : -1) * (0.6 + anchor.depth * 0.4),
      driftAmp: MOLECULE_DRIFT * (0.55 + anchor.depth * 0.45),
      driftSpeed: 0.45 + anchor.depth * 0.25,
      depthOpacity: DEPTH_OPACITY.min + depthNorm * (DEPTH_OPACITY.max - DEPTH_OPACITY.min),
      bondLineWidthBase: 1.0 + depthNorm * 0.5,
    });

    offset += tpl.atoms.length;
  }

  return { clusters, totalAtoms: offset };
}

const { clusters: ALL_CLUSTERS } = buildStaticClusters();

interface LongBondLink {
  cA: number;
  slotA: number;
  cB: number;
  slotB: number;
  transferPhase: number;
}

const NEIGHBOR_PAIRS: Array<[number, number]> = [
  [0, 4], [0, 8], [8, 2], [2, 3], [3, 1],
  [1, 6], [6, 5], [5, 2], [5, 4], [4, 7],
];

function buildLongBonds(clusters: BuiltCluster[]): LongBondLink[] {
  const links: LongBondLink[] = [];
  for (let p = 0; p < NEIGHBOR_PAIRS.length; p++) {
    const [cA, cB] = NEIGHBOR_PAIRS[p];
    const clA = clusters[cA];
    const clB = clusters[cB];
    if (!clA || !clB) continue;

    let bestDist = Infinity;
    let bestA = clA.atomOffset;
    let bestB = clB.atomOffset;
    for (let i = 0; i < clA.atomCount; i++) {
      const sA = clA.atomOffset + i;
      const ax = clA.anchorX + atomBaseDx[sA];
      const ay = clA.anchorY + atomBaseDy[sA];
      for (let j = 0; j < clB.atomCount; j++) {
        const sB = clB.atomOffset + j;
        const bx = clB.anchorX + atomBaseDx[sB];
        const by = clB.anchorY + atomBaseDy[sB];
        const d = Math.hypot(ax - bx, ay - by);
        if (d < bestDist) {
          bestDist = d;
          bestA = sA;
          bestB = sB;
        }
      }
    }
    links.push({ cA, slotA: bestA, cB, slotB: bestB, transferPhase: p * 1.7 });
  }
  return links;
}

const LONG_BONDS = buildLongBonds(ALL_CLUSTERS);

// Precomputed opacity band styles (avoid per-frame string allocations)
const BOND_BAND_STYLES = [
  'rgba(70, 130, 190, 0.16)',
  'rgba(70, 130, 190, 0.28)',
  'rgba(70, 130, 190, 0.42)',
] as const;

const RIBBON_LINE_COUNT_MAX = LINE_COUNT;
const RIBBON_STYLES: string[] = [];
const RIBBON_WIDTHS = new Float32Array(RIBBON_LINE_COUNT_MAX);
for (let i = 0; i < RIBBON_LINE_COUNT_MAX; i++) {
  const norm = i / Math.max(1, RIBBON_LINE_COUNT_MAX - 1);
  const centered = norm - 0.5;
  const isCyan = i >= Math.floor(RIBBON_LINE_COUNT_MAX * 0.38) && i <= Math.floor(RIBBON_LINE_COUNT_MAX * 0.58) && i % 2 === 0;
  const alpha = Math.max(0.14, Math.min(0.55, 0.15 + (1 - Math.abs(centered) * 1.6) * 0.35));
  RIBBON_STYLES.push(
    isCyan
      ? `rgba(160, 225, 240, ${alpha.toFixed(3)})`
      : `rgba(255, 255, 255, ${alpha.toFixed(3)})`
  );
  RIBBON_WIDTHS[i] = 0.6 + (1 - Math.abs(centered) * 1.5) * 0.4;
}

interface SpriteAtlas {
  glowBySize: Map<number, HTMLCanvasElement>;
  coreNormal: HTMLCanvasElement;
  coreReacting: HTMLCanvasElement;
}

function createSpriteAtlas(): SpriteAtlas {
  const glowBySize = new Map<number, HTMLCanvasElement>();
  for (const size of GLOW_SPRITE_SIZES) {
    const c = document.createElement('canvas');
    c.width = size;
    c.height = size;
    const sctx = c.getContext('2d');
    if (sctx) {
      const half = size * 0.5;
      const g = sctx.createRadialGradient(half, half, 0, half, half, half);
      g.addColorStop(0, 'rgba(130, 195, 240, 0.55)');
      g.addColorStop(0.5, 'rgba(130, 195, 240, 0.18)');
      g.addColorStop(1, 'rgba(130, 195, 240, 0)');
      sctx.fillStyle = g;
      sctx.fillRect(0, 0, size, size);
    }
    glowBySize.set(size, c);
  }

  const makeCore = (fill: string) => {
    const c = document.createElement('canvas');
    c.width = 24;
    c.height = 24;
    const sctx = c.getContext('2d');
    if (sctx) {
      sctx.fillStyle = fill;
      sctx.beginPath();
      sctx.arc(12, 12, 10, 0, Math.PI * 2);
      sctx.fill();
    }
    return c;
  };

  return {
    glowBySize,
    coreNormal: makeCore('rgba(105, 162, 215, 0.85)'),
    coreReacting: makeCore('rgba(165, 222, 248, 0.95)'),
  };
}

function pickGlowSprite(atlas: SpriteAtlas, diameterPx: number): HTMLCanvasElement {
  for (let i = 0; i < GLOW_SPRITE_SIZES.length; i++) {
    if (diameterPx <= GLOW_SPRITE_SIZES[i]) {
      return atlas.glowBySize.get(GLOW_SPRITE_SIZES[i])!;
    }
  }
  return atlas.glowBySize.get(GLOW_SPRITE_SIZES[GLOW_SPRITE_SIZES.length - 1])!;
}

interface CoverTransform {
  scale: number;
  offsetX: number;
  offsetY: number;
  viewW: number;
  viewH: number;
  isMobile: boolean;
}

function computeCoverTransform(viewW: number, viewH: number): CoverTransform {
  const isMobile = viewW < 768;
  const refAspect = REF_W / REF_H;
  const viewAspect = viewW / Math.max(1, viewH);

  let scale: number;
  let offsetX = 0;
  let offsetY = 0;

  if (viewAspect > refAspect) {
    scale = viewW / REF_W;
    offsetY = viewH - REF_H * scale;
  } else {
    scale = viewH / REF_H;
    const alignX = isMobile ? 0.3 : 0.5;
    offsetX = alignX * (viewW - REF_W * scale);
  }

  return { scale, offsetX, offsetY, viewW, viewH, isMobile };
}

export const AnimatedBackground: React.FC = () => {
  const farCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const nearCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const debugRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const farCanvas = farCanvasRef.current;
    const nearCanvas = nearCanvasRef.current;
    if (!farCanvas || !nearCanvas) return;

    const farCtx = farCanvas.getContext('2d', { alpha: true, desynchronized: true });
    const nearCtx = nearCanvas.getContext('2d', { alpha: true, desynchronized: true });
    if (!farCtx || !nearCtx) return;

    const atlas = createSpriteAtlas();
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    let reducedMotion = mq.matches;
    let disposed = false;
    let rafId = 0;
    let isTabHidden = document.hidden;
    let isInViewport = true;
    let frameCounter = 0;

    let transform = computeCoverTransform(window.innerWidth, window.innerHeight);

    // Adaptive quality state: 0 = full, 1 = DPR 1.0, 2 = half glow, 3 = far every 4 frames
    let qualityLevel = 0;
    let activeDpr = Math.min(window.devicePixelRatio || 1, transform.isMobile ? 1.0 : MAX_DPR);
    let stableGoodFrames = 0;

    // Rolling 120-frame profiler buffer
    const frameTimes = new Float32Array(120);
    let ftIdx = 0;
    let ftCount = 0;
    let lastDebugUpdate = 0;

    const applyCanvasSize = () => {
      const w = Math.max(1, window.innerWidth);
      const h = Math.max(1, window.innerHeight);
      transform = computeCoverTransform(w, h);
      const baseCap = transform.isMobile || qualityLevel >= 1 ? 1.0 : MAX_DPR;
      activeDpr = Math.min(window.devicePixelRatio || 1, baseCap);

      const pw = Math.round(w * activeDpr);
      const ph = Math.round(h * activeDpr);
      if (farCanvas.width !== pw || farCanvas.height !== ph) {
        farCanvas.width = pw;
        farCanvas.height = ph;
      }
      if (nearCanvas.width !== pw || nearCanvas.height !== ph) {
        nearCanvas.width = pw;
        nearCanvas.height = ph;
      }
      farCtx.setTransform(activeDpr, 0, 0, activeDpr, 0, 0);
      nearCtx.setTransform(activeDpr, 0, 0, activeDpr, 0, 0);
    };

    applyCanvasSize();

    let resizeTimer = 0;
    const resizeObserver = new ResizeObserver(() => {
      if (resizeTimer) window.clearTimeout(resizeTimer);
      resizeTimer = window.setTimeout(() => {
        if (!disposed) applyCanvasSize();
      }, 150);
    });
    resizeObserver.observe(document.documentElement);

    const pointer = { rx: REF_W * 0.5, ry: REF_H * 0.75, active: 0 };
    const smoothPointer = { rx: REF_W * 0.5, ry: REF_H * 0.75, active: 0 };

    const onMouseMove = (e: MouseEvent) => {
      if (transform.isMobile || CURSOR_STRENGTH <= 0 || reducedMotion) return;
      pointer.rx = (e.clientX - transform.offsetX) / transform.scale;
      pointer.ry = (e.clientY - transform.offsetY) / transform.scale;
      pointer.active = 1;
    };

    const onMouseLeave = () => {
      pointer.active = 0;
    };

    const getCenterFade = (screenX: number) => {
      const normX = screenX / Math.max(1, transform.viewW);
      const distFromCenter = Math.abs(normX - 0.5) / 0.3;
      const t = distFromCenter >= 1 ? 1 : distFromCenter <= 0 ? 0 : distFromCenter;
      const smooth = t * t * (3 - 2 * t);
      return 1 - CENTER_FADE * (1 - smooth);
    };

    const drawRibbon = (ctx: CanvasRenderingContext2D, tSec: number): number => {
      let draws = 0;
      const { scale, offsetX, offsetY, isMobile } = transform;
      const count = isMobile ? MOBILE_LINE_COUNT : LINE_COUNT;
      const stepPx = isMobile ? 28 : 18;

      smoothPointer.rx += (pointer.rx - smoothPointer.rx) * 0.08;
      smoothPointer.ry += (pointer.ry - smoothPointer.ry) * 0.08;
      smoothPointer.active += (pointer.active - smoothPointer.active) * 0.05;
      pointer.active *= 0.96;

      const widthScale = Math.max(0.75, Math.min(1.15, scale));
      const hasCursor = !isMobile && CURSOR_STRENGTH > 0 && smoothPointer.active > 0.01;

      for (let i = 0; i < count; i++) {
        const norm = count > 1 ? i / (count - 1) : 0.5;
        const centered = norm - 0.5;
        const linePhase = i * 0.14;
        const spreadY = centered * 64;

        ctx.beginPath();
        ctx.lineWidth = RIBBON_WIDTHS[i] * widthScale;
        ctx.strokeStyle = RIBBON_STYLES[i];

        for (let rx = 0; rx <= REF_W; rx += stepPx) {
          const u = rx / REF_W;
          const edgePin = Math.pow(Math.sin(Math.PI * u), 0.55);

          const w1 = Math.sin(u * Math.PI * 3.0 + tSec * WAVE_SPEED + linePhase);
          const w2 = Math.sin(u * Math.PI * 5.2 - tSec * (WAVE_SPEED * 0.72) + linePhase * 1.4) * 0.5;
          const w3 = Math.cos(u * Math.PI * 2.1 + tSec * (WAVE_SPEED * 0.48) - linePhase * 0.7) * 0.4;
          const waveDisp = (w1 + w2 + w3) * 0.5 * WAVE_AMPLITUDE * edgePin;

          let ry = sampleWaveBaseYFast(rx) + spreadY * (0.55 + 0.45 * Math.sin(u * Math.PI + linePhase * 0.5)) + waveDisp;

          if (hasCursor) {
            const dx = rx - smoothPointer.rx;
            const dy = ry - smoothPointer.ry;
            const distSq = dx * dx + dy * dy;
            if (distSq < 129600) {
              const dist = Math.sqrt(distSq);
              const pull = (1 - dist / 360) ** 2 * CURSOR_STRENGTH * smoothPointer.active * edgePin;
              ry += (smoothPointer.ry < ry ? -1 : 0.4) * pull;
            }
          }

          const sx = offsetX + rx * scale;
          const sy = offsetY + ry * scale;
          if (rx === 0) ctx.moveTo(sx, sy);
          else ctx.lineTo(sx, sy);
        }
        ctx.stroke();
        draws++;
      }

      const crestCenter = 1400 + Math.sin(tSec * 0.35) * 260;
      const hx = (offsetX + crestCenter * scale) | 0;
      const hy = (offsetY + sampleWaveBaseYFast(crestCenter) * scale) | 0;
      const hr = Math.round(140 * scale);
      const glowSprite = pickGlowSprite(atlas, hr * 2);
      ctx.globalAlpha = 0.25 * GLOW_STRENGTH;
      ctx.drawImage(glowSprite, hx - hr, hy - hr, hr * 2, hr * 2);
      ctx.globalAlpha = 1;
      draws++;

      return draws;
    };

    const updateClusterPositions = (
      cluster: BuiltCluster,
      tSec: number,
      molScale: number
    ): { cyclePos: number; clusterOpacity: number } => {
      const { scale, offsetX, offsetY, viewW, viewH } = transform;
      const cx = cluster.anchorX;
      const cy = cluster.anchorY;
      const anchorScreenX = offsetX + cx * scale;
      const clusterOpacity = cluster.depthOpacity * getCenterFade(anchorScreenX);

      if (clusterOpacity < 0.03) {
        return { cyclePos: 0, clusterOpacity: 0 };
      }

      const angle = tSec * cluster.rotSpeed;
      const cosA = Math.cos(angle);
      const sinA = Math.sin(angle);

      const cyclePos = ((tSec + cluster.staggerOffset) % REACTION_INTERVAL) / REACTION_INTERVAL;
      const isReacting = cyclePos > 0.02 && cyclePos < 0.98;
      const rScale = molScale * Math.max(0.75, scale);

      let trx = 0;
      let try_ = 0;
      let approach = 0;
      if (isReacting) {
        const tSlot = cluster.atomOffset + cluster.newNeighbor;
        const tdx = atomBaseDx[tSlot] * molScale;
        const tdy = atomBaseDy[tSlot] * molScale;
        trx = cx + tdx * cosA - tdy * sinA;
        try_ = cy + tdx * sinA + tdy * cosA;
        approach =
          cyclePos < 0.45
            ? Math.sin((cyclePos / 0.45) * (Math.PI * 0.5))
            : cyclePos < 0.78
            ? 1
            : Math.max(0, 1 - (cyclePos - 0.78) / 0.22);
      }

      for (let i = 0; i < cluster.atomCount; i++) {
        const slot = cluster.atomOffset + i;
        const dx = atomBaseDx[slot] * molScale;
        const dy = atomBaseDy[slot] * molScale;
        let rx = cx + dx * cosA - dy * sinA;
        let ry = cy + dx * sinA + dy * cosA;

        const ph = atomPhase[slot];
        rx += Math.cos(tSec * cluster.driftSpeed + ph) * cluster.driftAmp;
        ry += Math.sin(tSec * (cluster.driftSpeed * 0.82) + ph * 1.3) * cluster.driftAmp;

        if (isReacting && i === cluster.reactingAtom) {
          rx += (trx - rx) * 0.38 * approach;
          ry += (try_ - ry) * 0.38 * approach;
        }

        const sx = offsetX + rx * scale;
        const sy = offsetY + ry * scale;
        atomScreenX[slot] = sx;
        atomScreenY[slot] = sy;
        atomScreenR[slot] = atomBaseR[slot] * rScale;
        atomGlowFlag[slot] =
          isReacting && (i === cluster.reactingAtom || i === cluster.newNeighbor) ? 1 : 0;

        // Rough viewport cull margin
        if (sx < -40 || sx > viewW + 40 || sy < -40 || sy > viewH + 40) {
          // Still keep coordinates for long-bond endpoints
        }
      }

      return { cyclePos, clusterOpacity };
    };

    const drawClusterSubset = (
      ctx: CanvasRenderingContext2D,
      tSec: number,
      drawFar: boolean,
      drawNear: boolean
    ): { draws: number; atomsDrawn: number; bondsDrawn: number } => {
      let draws = 0;
      let atomsDrawn = 0;
      let bondsDrawn = 0;
      const { scale, viewW, viewH, isMobile } = transform;
      const molScale = isMobile ? MOLECULE_SCALE * 0.6 : MOLECULE_SCALE;
      const skipExtraGlow = qualityLevel >= 2;

      // Update positions for active clusters and batch bonds into 3 opacity bands
      const cyclePosList = new Float32Array(ALL_CLUSTERS.length);
      const opacityList = new Float32Array(ALL_CLUSTERS.length);

      for (let c = 0; c < ALL_CLUSTERS.length; c++) {
        const cl = ALL_CLUSTERS[c];
        if (isMobile && !cl.mobileKeep) continue;
        if (cl.isFar && !drawFar) continue;
        if (!cl.isFar && !drawNear) continue;

        const { cyclePos, clusterOpacity } = updateClusterPositions(cl, tSec, molScale);
        cyclePosList[c] = cyclePos;
        opacityList[c] = clusterOpacity;
      }

      // 1. Batched bonds per opacity band (3 bands -> at most 3 stroke() calls)
      ctx.lineWidth = Math.max(0.9, 1.2 * scale);
      for (let band = 0; band < 3; band++) {
        let hasPath = false;
        ctx.beginPath();
        for (let c = 0; c < ALL_CLUSTERS.length; c++) {
          const op = opacityList[c];
          if (op < 0.03) continue;
          const cl = ALL_CLUSTERS[c];
          const clBand = op < 0.3 ? 0 : op < 0.5 ? 1 : 2;
          if (clBand !== band) continue;

          const cyclePos = cyclePosList[c];
          for (let b = 0; b < cl.bonds.length; b++) {
            const [aIdx, bIdx] = cl.bonds[b];
            const isBreaking =
              cyclePos >= 0.58 &&
              cyclePos <= 0.8 &&
              ((aIdx === cl.reactingAtom && bIdx === cl.oldNeighbor) ||
                (bIdx === cl.reactingAtom && aIdx === cl.oldNeighbor));
            if (isBreaking) continue;

            const s1 = cl.atomOffset + aIdx;
            const s2 = cl.atomOffset + bIdx;
            ctx.moveTo(Math.round(atomScreenX[s1]), Math.round(atomScreenY[s1]));
            ctx.lineTo(Math.round(atomScreenX[s2]), Math.round(atomScreenY[s2]));
            hasPath = true;
            bondsDrawn++;
          }
        }
        if (hasPath) {
          ctx.strokeStyle = BOND_BAND_STYLES[band];
          ctx.stroke();
          draws++;
        }
      }

      // 2. Reaction flashes, ripple rings, electron pulses, and atoms
      for (let c = 0; c < ALL_CLUSTERS.length; c++) {
        const op = opacityList[c];
        if (op < 0.03) continue;
        const cl = ALL_CLUSTERS[c];
        const cyclePos = cyclePosList[c];

        // Forming bond flash + ripple ring
        if (cyclePos >= 0.56 && cyclePos <= 0.82) {
          const formT = (cyclePos - 0.56) / 0.26;
          const flashAlpha = Math.sin(formT * Math.PI) * 0.7 * GLOW_STRENGTH * op;
          const sFrom = cl.atomOffset + cl.reactingAtom;
          const sTo = cl.atomOffset + cl.newNeighbor;
          const fx = atomScreenX[sFrom];
          const fy = atomScreenY[sFrom];
          const tx = atomScreenX[sTo];
          const ty = atomScreenY[sTo];

          ctx.strokeStyle = `rgba(140, 215, 245, ${flashAlpha.toFixed(2)})`;
          ctx.lineWidth = Math.max(1.2, 1.7 * scale);
          ctx.beginPath();
          ctx.moveTo(fx, fy);
          ctx.lineTo(tx, ty);
          ctx.stroke();
          draws++;

          const mx = (fx + tx) * 0.5;
          const my = (fy + ty) * 0.5;
          const ringR = (8 + formT * 24) * Math.max(0.75, scale);
          ctx.strokeStyle = `rgba(160, 225, 245, ${(flashAlpha * 0.7).toFixed(2)})`;
          ctx.lineWidth = 1.1;
          ctx.beginPath();
          ctx.arc(mx, my, ringR, 0, Math.PI * 2);
          ctx.stroke();
          draws++;
        }

        // Electron-flow pulse
        const chain = cl.electronChain;
        if (!skipExtraGlow && chain.length >= 2) {
          const flowPos = ((tSec * 0.42 + cl.staggerOffset * 0.2) % 1) * (chain.length - 1);
          const segIdx = Math.min(chain.length - 2, flowPos | 0);
          const segT = flowPos - segIdx;
          const sA = cl.atomOffset + chain[segIdx];
          const sB = cl.atomOffset + chain[segIdx + 1];
          const ex = (atomScreenX[sA] + (atomScreenX[sB] - atomScreenX[sA]) * segT) | 0;
          const ey = (atomScreenY[sA] + (atomScreenY[sB] - atomScreenY[sA]) * segT) | 0;
          const er = Math.round(9 * Math.max(0.75, scale));
          const sprite = pickGlowSprite(atlas, er * 2);
          ctx.globalAlpha = 0.75 * GLOW_STRENGTH * op;
          ctx.drawImage(sprite, ex - er, ey - er, er * 2, er * 2);
          draws++;
        }

        // Atoms (batched by sprite)
        const reactionGlow =
          cyclePos >= 0.2 && cyclePos <= 0.76
            ? Math.sin(((cyclePos - 0.2) / 0.56) * Math.PI) * GLOW_STRENGTH
            : 0;

        for (let i = 0; i < cl.atomCount; i++) {
          const slot = cl.atomOffset + i;
          const sx = atomScreenX[slot] | 0;
          const sy = atomScreenY[slot] | 0;
          const r = atomScreenR[slot];
          if (sx < -30 || sx > viewW + 30 || sy < -30 || sy > viewH + 30) continue;

          const extraGlow = atomGlowFlag[slot] ? reactionGlow : 0;
          if (!skipExtraGlow) {
            const glowR = Math.round(r * (2.4 + extraGlow * 1.4));
            const glowSprite = pickGlowSprite(atlas, glowR * 2);
            ctx.globalAlpha = Math.min(1, (0.65 * GLOW_STRENGTH + extraGlow * 0.35) * op);
            ctx.drawImage(glowSprite, sx - glowR, sy - glowR, glowR * 2, glowR * 2);
            draws++;
          }

          const coreR = Math.max(2, Math.round(r));
          ctx.globalAlpha = Math.min(0.9, (extraGlow > 0.1 ? 0.92 : 0.78) * op);
          ctx.drawImage(
            extraGlow > 0.1 ? atlas.coreReacting : atlas.coreNormal,
            sx - coreR,
            sy - coreR,
            coreR * 2,
            coreR * 2
          );
          draws++;
          atomsDrawn++;
        }
      }

      // 3. Long bonds (batched on near layer when both endpoints exist)
      if (drawNear && !isMobile) {
        ctx.save();
        ctx.setLineDash([4, 6]);
        ctx.lineWidth = Math.max(0.8, 1.0 * scale);
        ctx.strokeStyle = `rgba(70, 130, 190, ${LONG_BOND_OPACITY})`;
        ctx.beginPath();
        for (let l = 0; l < LONG_BONDS.length; l++) {
          const link = LONG_BONDS[l];
          ctx.moveTo(Math.round(atomScreenX[link.slotA]), Math.round(atomScreenY[link.slotA]));
          ctx.lineTo(Math.round(atomScreenX[link.slotB]), Math.round(atomScreenY[link.slotB]));
          bondsDrawn++;
        }
        ctx.stroke();
        draws++;
        ctx.restore();

        if (!skipExtraGlow) {
          for (let l = 0; l < LONG_BONDS.length; l++) {
            const link = LONG_BONDS[l];
            const pulseCycle = (tSec * 0.22 + link.transferPhase) % 4.0;
            if (pulseCycle < 1.0) {
              const px = (atomScreenX[link.slotA] + (atomScreenX[link.slotB] - atomScreenX[link.slotA]) * pulseCycle) | 0;
              const py = (atomScreenY[link.slotA] + (atomScreenY[link.slotB] - atomScreenY[link.slotA]) * pulseCycle) | 0;
              const pr = Math.round(9 * Math.max(0.75, scale));
              ctx.globalAlpha = Math.sin(pulseCycle * Math.PI) * 0.5;
              ctx.drawImage(pickGlowSprite(atlas, pr * 2), px - pr, py - pr, pr * 2, pr * 2);
              draws++;
            }
          }
        }
      }

      ctx.globalAlpha = 1;
      return { draws, atomsDrawn, bondsDrawn };
    };

    let simTime = 0;
    let lastTimestamp = performance.now();

    const renderStep = (now: number, forceFarUpdate: boolean) => {
      const dt = Math.min(0.05, Math.max(0, (now - lastTimestamp) * 0.001));
      lastTimestamp = now;
      simTime += dt;

      const tStart = performance.now();
      const farStride = qualityLevel >= 3 ? FAR_LAYER_UPDATE_EVERY * 2 : FAR_LAYER_UPDATE_EVERY;
      const updateFar = forceFarUpdate || frameCounter % farStride === 0;

      let totalDraws = 0;
      let totalAtoms = 0;
      let totalBonds = 0;

      if (updateFar) {
        farCtx.clearRect(0, 0, transform.viewW, transform.viewH);
        const farStats = drawClusterSubset(farCtx, simTime, true, false);
        totalDraws += farStats.draws;
        totalAtoms += farStats.atomsDrawn;
        totalBonds += farStats.bondsDrawn;
      }

      nearCtx.clearRect(0, 0, transform.viewW, transform.viewH);
      totalDraws += drawRibbon(nearCtx, simTime);
      const nearStats = drawClusterSubset(nearCtx, simTime, false, true);
      totalDraws += nearStats.draws;
      totalAtoms += nearStats.atomsDrawn;
      totalBonds += nearStats.bondsDrawn;

      const frameMs = performance.now() - tStart;
      frameCounter++;

      // Rolling 120-frame profiler + adaptive quality hysteresis
      frameTimes[ftIdx] = frameMs;
      ftIdx = (ftIdx + 1) % 120;
      if (ftCount < 120) ftCount++;

      if (frameCounter % 60 === 0 && ftCount >= 60) {
        let sum = 0;
        let worst = 0;
        for (let i = 0; i < ftCount; i++) {
          const v = frameTimes[i];
          sum += v;
          if (v > worst) worst = v;
        }
        const avg = sum / ftCount;
        if (avg > QUALITY_STEP_DOWN_MS && qualityLevel < 3) {
          qualityLevel++;
          stableGoodFrames = 0;
          if (qualityLevel === 1) applyCanvasSize();
        } else if (avg < 10 && qualityLevel > 0) {
          stableGoodFrames += 60;
          if (stableGoodFrames >= 300) {
            qualityLevel--;
            stableGoodFrames = 0;
            if (qualityLevel === 0) applyCanvasSize();
          }
        } else {
          stableGoodFrames = 0;
        }

        if (DEBUG && debugRef.current && now - lastDebugUpdate > 400) {
          lastDebugUpdate = now;
          const fps = avg > 0 ? Math.min(TARGET_FPS, Math.round(1000 / Math.max(avg, 1000 / TARGET_FPS))) : TARGET_FPS;
          debugRef.current.textContent =
            `FPS: ~${fps} | Frame: ${avg.toFixed(2)}ms avg / ${worst.toFixed(2)}ms worst\n` +
            `Draws: ${totalDraws} | Atoms: ${totalAtoms} | Bonds: ${totalBonds}\n` +
            `Canvas: ${nearCanvas.width}x${nearCanvas.height}px (DPR ${activeDpr.toFixed(2)}, Q${qualityLevel})`;
        }
      }
    };

    const tick = (now: number) => {
      if (disposed || isTabHidden || !isInViewport || reducedMotion) {
        rafId = 0;
        return;
      }
      renderStep(now, false);
      rafId = requestAnimationFrame(tick);
    };

    const startLoop = () => {
      lastTimestamp = performance.now();
      if (reducedMotion) {
        renderStep(lastTimestamp, true);
        return;
      }
      if (!disposed && !isTabHidden && isInViewport && !rafId) {
        renderStep(lastTimestamp, true);
        rafId = requestAnimationFrame(tick);
      }
    };

    const stopLoop = () => {
      if (rafId) {
        cancelAnimationFrame(rafId);
        rafId = 0;
      }
    };

    const observer = new IntersectionObserver(
      (entries) => {
        const entry = entries[0];
        isInViewport = entry ? entry.isIntersecting : true;
        if (isInViewport) startLoop();
        else stopLoop();
      },
      { threshold: 0.01 }
    );
    observer.observe(nearCanvas);

    const onVisibilityChange = () => {
      isTabHidden = document.hidden;
      if (isTabHidden) stopLoop();
      else startLoop();
    };

    const onMotionChange = (e: MediaQueryListEvent) => {
      reducedMotion = e.matches;
      stopLoop();
      startLoop();
    };

    window.addEventListener('mousemove', onMouseMove, { passive: true });
    window.addEventListener('mouseleave', onMouseLeave);
    document.addEventListener('visibilitychange', onVisibilityChange);
    mq.addEventListener('change', onMotionChange);

    startLoop();

    return () => {
      disposed = true;
      stopLoop();
      if (resizeTimer) window.clearTimeout(resizeTimer);
      resizeObserver.disconnect();
      observer.disconnect();
      window.removeEventListener('mousemove', onMouseMove);
      window.removeEventListener('mouseleave', onMouseLeave);
      document.removeEventListener('visibilitychange', onVisibilityChange);
      mq.removeEventListener('change', onMotionChange);
    };
  }, []);

  const sharedStyle: React.CSSProperties = {
    position: 'fixed',
    inset: 0,
    width: '100vw',
    height: '100vh',
    zIndex: 0,
    pointerEvents: 'none',
    willChange: 'transform',
    transform: 'translateZ(0)',
  };

  return (
    <>
      <canvas ref={farCanvasRef} aria-hidden="true" className="no-print" style={sharedStyle} />
      <canvas ref={nearCanvasRef} aria-hidden="true" className="no-print" style={sharedStyle} />
      {DEBUG && (
        <div
          ref={debugRef}
          className="no-print"
          style={{
            position: 'fixed',
            bottom: 12,
            right: 12,
            zIndex: 9999,
            padding: '6px 10px',
            borderRadius: 8,
            background: 'rgba(15, 23, 42, 0.85)',
            color: '#e2e8f0',
            fontSize: 11,
            lineHeight: 1.45,
            fontFamily: 'monospace',
            whiteSpace: 'pre',
            pointerEvents: 'none',
          }}
        />
      )}
    </>
  );
};
