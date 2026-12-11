/**
 * skillArt.ts - SLIME TO DEMON LORD combat effects (Account 11).
 *
 * ROTATION APPROACH (used by every directional effect):
 *   Each directional function rotates INSIDE itself. It draws in local space
 *   pointing right (angle 0), wrapped in graphics.save() / rotateCanvas(angle) /
 *   graphics.restore(). The game only positions the Graphics object at the caster
 *   and calls graphics.clear() before each redraw. Angle 0 = right, positive =
 *   clockwise (Phaser, y down). Do NOT also rotate the Graphics object.
 *
 * All effects are centred at (0,0) except lightning (takes target coordinates).
 * No images, no emoji, no URLs. Seeded randomness only (mulberry32).
 *
 * Shape budget: most effects stay under ~20 shapes. Sticky Thread (9 strands plus
 * 27 blobs) and Big Gulp (24 orbs plus 24 cores) exceed it because the spec
 * requires those counts; both are single, short-lived effects.
 */
import Phaser from 'phaser';

type G = Phaser.GameObjects.Graphics;
type Pt = { x: number; y: number };

const TAU = Math.PI * 2;
const DEG = Math.PI / 180;

// ---------------------------------------------------------------------------
// Seeded RNG
// ---------------------------------------------------------------------------
export function mulberry32(seed: number): () => number {
  let a = seed | 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// ---------------------------------------------------------------------------
// Palette (exact hexes from the art brief)
// ---------------------------------------------------------------------------
export const SKILL_COLORS = {
  // Body bump
  bumpSwoosh: 0xbfe9ff,
  bumpImpact: 0xffffff,
  // Water Blade
  bladeCore: 0x9fe8ff,
  bladeEdge: 0x2e7fd9,
  bladeFoam: 0xffffff,
  bladeDroplet: 0x6fd3ff,
  // Sticky Thread
  threadStrand: 0xf2f2ea,
  threadBlob: 0xd8d8c8,
  threadWeb: 0xffffff,
  // Fire Breath
  fireOuter: 0xe85d1f,
  fireMid: 0xff7a29,
  fireInner: 0xffc93d,
  fireCore: 0xfff3b0,
  fireEmber: 0xffb84d,
  // Lightning
  lightCore: 0xffffff,
  lightMid: 0xffe94d,
  lightOuter: 0x6fd3ff,
  lightSpark: 0xfff3b0,
  // Big Gulp
  gulpRim: 0x2e7fd9,
  gulpBody: 0x3fa9f5,
  gulpCentre: 0x9fe8ff,
  gulpOrb: 0x6fd3ff,
  gulpOrbCore: 0xffffff,
  // Hit spark
  sparkCore: 0xffffff,
  // Per-skill hit spark tints (pass as the `color` argument of drawHitSpark)
  hitWater: 0x6fd3ff,
  hitFire: 0xff7a29,
  hitLightning: 0xffe94d,
  hitBump: 0xbfe9ff,
} as const;

// ---------------------------------------------------------------------------
// Specs the game reads (damage, ranges, timings, particle specs)
// ---------------------------------------------------------------------------
export const BIG_GULP_SPEC = {
  expandMs: 600,
  holdMs: 100,
  contractMs: 400,
  totalMs: 1100,
  maxRadius: 720,
  orbCount: 24,
  playerRadius: 26, // dome starts/ends here; adjust to the current slime stage if desired
  orbRadius: 6,
  cooldownMs: 20000,
} as const;

export const EFFECT_SPECS = {
  bodyBump: {
    damage: 10, range: 52, knockback: 140, cooldownMs: 400, lifeMs: 150,
    arcDeg: 100, centerDistance: 34, arcRadiusFrom: 26, arcRadiusTo: 44,
  },
  waterBlade: {
    damage: 15, speed: 520, range: 420, cooldownMs: 350, bladeRadius: 16,
    spinPeriodMs: 180,
    // Travel time = range / speed. Pass progress = travelledMs / travelTimeMs.
    travelTimeMs: (420 / 520) * 1000,
    // The game spawns one droplet every intervalMs at the blade position.
    trail: {
      intervalMs: 30, radiusStart: 5, radiusEnd: 0, lifeMs: 220,
      alphaStart: 0.6, alphaEnd: 0, offsetJitter: 4,
      color: SKILL_COLORS.bladeDroplet,
    },
  },
  stickyThread: {
    damage: 5, coneDeg: 70, range: 170, slowPct: 0.45, slowMs: 2500,
    cooldownMs: 4000, lifeMs: 350, strands: 9,
    webOverlay: { rings: 3, spokes: 6, alpha: 0.55, durationMs: 2500 },
  },
  fireBreath: {
    damage: 30, coneDeg: 60, range: 150, cooldownMs: 2500, lifeMs: 400,
    growUntil: 0.3, fadeFrom: 0.75,
    layers: [
      { coneDeg: 60, range: 150, tongues: 9, color: SKILL_COLORS.fireOuter },
      { coneDeg: 46, range: 128, tongues: 8, color: SKILL_COLORS.fireMid },
      { coneDeg: 34, range: 104, tongues: 8, color: SKILL_COLORS.fireInner },
      { coneDeg: 22, range: 72, tongues: 7, color: SKILL_COLORS.fireCore },
    ],
    // Game spawns `count` embers spread over lifeMs, travelling in the cone direction.
    embers: {
      count: 14, speedMin: 120, speedMax: 260, lifeMinMs: 300, lifeMaxMs: 500,
      radiusMin: 2, radiusMax: 4,
      colorStart: SKILL_COLORS.fireEmber, colorEnd: SKILL_COLORS.fireOuter,
    },
  },
  lightning: {
    damage: 45, range: 520, cooldownMs: 6000, lifeMs: 220,
    boltHeight: 340, segments: 9, jitter: 26,
    // Full brightness 0..fullUntil, then fades to 0 at progress 1.
    timing: { fullBrightUntil: 0.35, fadeEndsAt: 1 },
    widths: { glow: 9, mid: 5, core: 2 },
    alphas: { glow: 0.35, mid: 0.8, core: 1 },
    // Art re-rolls the bolt shape this many times over the life (crackle without strobing).
    crackleSteps: 4,
  },
  bigGulp: BIG_GULP_SPEC,
  BIG_GULP_SPEC,
  hitSpark: { lifeMs: 120, scaleFrom: 1.2, scaleTo: 0.6 },
} as const;

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------
const clamp01 = (v: number): number => (v < 0 ? 0 : v > 1 ? 1 : v);
const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;
const easeOut = (t: number): number => 1 - Math.pow(1 - t, 3);
const easeIn = (t: number): number => t * t;
const smoothstep = (a: number, b: number, x: number): number => {
  const t = clamp01((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};
/** Phaser's typings ask for Vector2[]; it only reads x and y at runtime. */
const V = (pts: Pt[]): Phaser.Math.Vector2[] => pts as unknown as Phaser.Math.Vector2[];
const polar = (r: number, a: number): Pt => ({ x: Math.cos(a) * r, y: Math.sin(a) * r });

/** Draw `fn` in a local space rotated by `angle` (see header comment). */
function withRotation(g: G, angle: number, fn: () => void): void {
  g.save();
  g.rotateCanvas(angle);
  fn();
  g.restore();
}

function starPoints(cx: number, cy: number, outer: number, inner: number, points: number, rot: number): Pt[] {
  const out: Pt[] = [];
  const n = points * 2;
  for (let i = 0; i < n; i++) {
    const r = i % 2 === 0 ? outer : inner;
    const a = rot + (i / n) * TAU;
    out.push({ x: cx + Math.cos(a) * r, y: cy + Math.sin(a) * r });
  }
  return out;
}

function sectorPoints(radius: number, half: number, steps: number): Pt[] {
  const pts: Pt[] = [{ x: 0, y: 0 }];
  for (let i = 0; i <= steps; i++) pts.push(polar(radius, -half + (i / steps) * half * 2));
  return pts;
}

// ---------------------------------------------------------------------------
// 1. Body bump
// ---------------------------------------------------------------------------
export function drawBodyBump(g: G, angle: number, progress: number): void {
  const p = clamp01(progress);
  const r = lerp(26, 44, p); // swoosh centre is ~34 from slime centre at mid-life
  const alpha = 0.8 * (1 - p) * clamp01(0.35 + p * 8);
  const thick = 3 + 7 * easeOut(Math.min(1, p * 3));
  const half = 50 * DEG; // 100 degree arc
  const N = 12;
  const outer: Pt[] = [];
  const inner: Pt[] = [];
  for (let i = 0; i <= N; i++) {
    const u = (i / N) * 2 - 1;
    const a = u * half;
    const th = thick * Math.cos((u * Math.PI) / 2) * 0.5; // tapers to points at the tips
    outer.push(polar(r + th, a));
    inner.push(polar(r - th, a));
  }
  const crescent = outer.concat(inner.reverse());

  withRotation(g, angle, () => {
    g.fillStyle(SKILL_COLORS.bumpSwoosh, alpha);
    g.fillPoints(V(crescent), true);

    if (p > 0.4) {
      const q = (p - 0.4) / 0.6;
      const la = Math.min(q * 6, 1) * (1 - q);
      const cx = r + 2;
      g.lineStyle(2, SKILL_COLORS.bumpImpact, la);
      for (const a of [-0.5, 0, 0.5]) {
        const d0 = 3 + 9 * q;
        const d1 = d0 + 9 * (1 - 0.5 * q);
        g.lineBetween(cx + Math.cos(a) * d0, Math.sin(a) * d0, cx + Math.cos(a) * d1, Math.sin(a) * d1);
      }
    }
  });
}

// ---------------------------------------------------------------------------
// 2. Water Blade (crescent = outer circle minus offset inner circle)
// ---------------------------------------------------------------------------
const BLADE = (() => {
  const R = 16;
  const r = 13;
  const d = 7;
  const ix = (R * R - r * r + d * d) / (2 * d);
  const iy = Math.sqrt(R * R - ix * ix);
  const alpha = Math.atan2(iy, ix);
  const beta = Math.atan2(iy, ix - d);
  const pts: Pt[] = [];
  const nO = 16;
  const nI = 12;
  for (let i = 0; i <= nO; i++) {
    const a = alpha + (TAU - 2 * alpha) * (i / nO);
    pts.push({ x: Math.cos(a) * R, y: Math.sin(a) * R });
  }
  for (let i = 0; i <= nI; i++) {
    const a = TAU - beta - (TAU - 2 * beta) * (i / nI);
    pts.push({ x: d + Math.cos(a) * r, y: Math.sin(a) * r });
  }
  return { pts, tip: { x: ix, y: -iy }, centroidX: -3.5 };
})();

const BLADE_TURNS = EFFECT_SPECS.waterBlade.travelTimeMs / EFFECT_SPECS.waterBlade.spinPeriodMs;

export function drawWaterBlade(g: G, angle: number, progress: number): void {
  const p = clamp01(progress);
  const envIn = easeOut(clamp01(p / 0.06));
  const envOut = clamp01((1 - p) / 0.06);
  const env = Math.min(envIn, envOut);
  const scale = 0.6 + 0.4 * env;
  const spin = angle + p * TAU * BLADE_TURNS;

  const edge = BLADE.pts.map((q) => ({ x: q.x * scale, y: q.y * scale }));
  const cx = BLADE.centroidX;
  const core = BLADE.pts.map((q) => ({ x: ((q.x - cx) * 0.55 + cx) * scale, y: q.y * 0.55 * scale }));

  withRotation(g, spin, () => {
    g.fillStyle(SKILL_COLORS.bladeDroplet, 0.18 * env);
    g.fillCircle(0, 0, 22 * scale);

    g.fillStyle(SKILL_COLORS.bladeEdge, env);
    g.fillPoints(V(edge), true);

    g.fillStyle(SKILL_COLORS.bladeCore, env);
    g.fillPoints(V(core), true);

    g.fillStyle(SKILL_COLORS.bladeFoam, env);
    g.fillCircle(BLADE.tip.x * scale, BLADE.tip.y * scale, 3.4 * scale);
  });
}

// ---------------------------------------------------------------------------
// 3. Sticky Thread
// ---------------------------------------------------------------------------
export function drawStickyCone(g: G, angle: number, progress: number, seed: number = 1): void {
  const p = clamp01(progress);
  const R = 170;
  const half = 35 * DEG;
  const grow = easeOut(Math.min(1, p / 0.7)); // ease-out growth, then hold, then fade
  const fade = p > 0.75 ? 1 - (p - 0.75) / 0.25 : 1;
  const blobScale = easeOut(Math.min(1, p / 0.3));
  const rng = mulberry32(seed);
  const COUNT = 9;

  withRotation(g, angle, () => {
    // Faint cone guide so the 70 degree angle and 170 range are readable.
    const reach = R * grow;
    if (reach > 1) {
      g.fillStyle(SKILL_COLORS.threadWeb, 0.07 * fade);
      g.fillPoints(V(sectorPoints(reach, half, 14)), true);
      g.lineStyle(1.5, SKILL_COLORS.threadWeb, 0.3 * fade);
      g.strokePoints(V(sectorPoints(reach, half, 14)), true);
    }

    for (let i = 0; i < COUNT; i++) {
      const edgeStrand = i === 0 || i === COUNT - 1;
      const a = -half + (i / (COUNT - 1)) * half * 2 + (edgeStrand ? 0 : (rng() - 0.5) * 5 * DEG);
      const len = R * (edgeStrand ? 1 : 0.88 + rng() * 0.12);
      const bow = (rng() - 0.5) * 16;
      const endBlob = 4 + rng() * 3;
      const blobA = 4 + rng() * 2;
      const blobB = 4 + rng() * 2;

      const ca = Math.cos(a);
      const sa = Math.sin(a);
      const at = (t: number): Pt => {
        const along = len * grow * t;
        const side = bow * Math.sin(Math.PI * t) * grow;
        return { x: along * ca - side * sa, y: along * sa + side * ca };
      };

      const pts: Pt[] = [];
      for (let k = 0; k <= 6; k++) pts.push(at(k / 6));
      g.lineStyle(2, SKILL_COLORS.threadStrand, 0.95 * fade);
      g.strokePoints(V(pts), false, false);

      g.fillStyle(SKILL_COLORS.threadBlob, 0.95 * fade);
      const b1 = at(0.4);
      const b2 = at(0.7);
      const b3 = at(1);
      g.fillCircle(b1.x, b1.y, blobA * blobScale);
      g.fillCircle(b2.x, b2.y, blobB * blobScale);
      g.fillCircle(b3.x, b3.y, endBlob * blobScale);
    }
  });
}

/** White web that sits on a slowed enemy. progress 0..1 over the 2.5s slow. */
export function drawWebOverlay(g: G, radius: number, progress: number): void {
  const p = clamp01(progress);
  const env = Math.min(smoothstep(0, 0.05, p), 1 - smoothstep(0.92, 1, p));
  const pulse = 0.88 + 0.12 * Math.sin(p * TAU * 6);
  const alpha = 0.55 * pulse * env;
  if (alpha <= 0.001) return;

  const ringRadii = [0.38, 0.68, 0.98];
  g.lineStyle(1.5, SKILL_COLORS.threadWeb, alpha);
  for (const f of ringRadii) {
    // Each ring sags inward between spokes, like a real web.
    const ring: Pt[] = [];
    for (let s = 0; s < 6; s++) {
      for (let k = 0; k < 6; k++) {
        const a = s * 60 * DEG + k * 10 * DEG;
        const rr = radius * f * (1 - 0.1 * Math.sin((Math.PI * k) / 6));
        ring.push(polar(rr, a));
      }
    }
    g.strokePoints(V(ring), true, true);
  }
  for (let s = 0; s < 6; s++) {
    const a = s * 60 * DEG;
    const o = polar(radius * 0.98, a);
    g.lineBetween(0, 0, o.x, o.y);
  }
}

// ---------------------------------------------------------------------------
// 4. Fire Breath
// ---------------------------------------------------------------------------
export function drawFireCone(g: G, angle: number, progress: number): void {
  const p = clamp01(progress);
  const grow = easeOut(Math.min(1, p / 0.3));
  const fade = p > 0.75 ? 1 - (p - 0.75) / 0.25 : 1;
  const layers = EFFECT_SPECS.fireBreath.layers;
  const alphas = [0.88, 0.95, 0.95, 1];

  withRotation(g, angle, () => {
    for (let li = 0; li < layers.length; li++) {
      const L = layers[li];
      const half = (L.coneDeg / 2) * DEG;
      const n = L.tongues;
      const step = (half * 2) / (n - 1);
      const freq = TAU * (3 + li * 0.6);
      const pts: Pt[] = [{ x: 0, y: 0 }];
      for (let k = 0; k < n; k++) {
        const flick = Math.sin(p * freq + k * 1.9 + li * 1.3);
        const tipR = L.range * grow * (0.86 + 0.14 * flick);
        const a = -half + k * step; // edge tongues sit exactly on the cone edges
        pts.push(polar(tipR, a));
        if (k < n - 1) {
          const flick2 = Math.sin(p * freq + (k + 0.5) * 1.9 + li * 1.3 + 1);
          const valleyR = L.range * grow * (0.6 + 0.08 * flick2);
          pts.push(polar(valleyR, a + step / 2));
        }
      }
      g.fillStyle(L.color, alphas[li] * fade);
      g.fillPoints(V(pts), true);
    }
  });
}

// ---------------------------------------------------------------------------
// 5. Lightning Strike
// ---------------------------------------------------------------------------
function lightningAlpha(p: number): number {
  const T = EFFECT_SPECS.lightning.timing;
  if (p <= T.fullBrightUntil) return p < 0.04 ? 0.4 + 0.6 * (p / 0.04) : 1;
  const u = clamp01((p - T.fullBrightUntil) / (T.fadeEndsAt - T.fullBrightUntil));
  return Math.pow(1 - u, 1.5);
}

export function drawLightningBolt(g: G, targetX: number, targetY: number, seed: number, progress: number): void {
  const p = clamp01(progress);
  const spec = EFFECT_SPECS.lightning;
  const a = lightningAlpha(p);
  if (a <= 0.001) return;

  // Reshape a few times over the life: crackles, never strobes at 60fps.
  const tick = Math.floor(p * spec.crackleSteps);
  const rng = mulberry32((seed | 0) * 7919 + tick * 104729 + 17);

  const topX = targetX + (rng() * 2 - 1) * 18;
  const topY = targetY - spec.boltHeight;
  const N = spec.segments;
  const main: Pt[] = [{ x: topX, y: topY }];
  for (let i = 1; i < N; i++) {
    const t = i / N;
    main.push({
      x: lerp(topX, targetX, t) + (rng() * 2 - 1) * spec.jitter,
      y: lerp(topY, targetY, t),
    });
  }
  main.push({ x: targetX, y: targetY });

  // Two half-length branches (about 4 of 9 segments) at random joints.
  const forkJoints = [2 + Math.floor(rng() * 2), 4 + Math.floor(rng() * 3)];
  const segLen = spec.boltHeight / N;
  const branches: Pt[][] = [];
  for (const j of forkJoints) {
    const side = rng() < 0.5 ? -1 : 1;
    const dir = Math.PI / 2 + side * (0.35 + rng() * 0.3);
    const dx = Math.cos(dir);
    const dy = Math.sin(dir);
    const start = main[j];
    const br: Pt[] = [start];
    for (let s = 1; s <= 4; s++) {
      const off = (rng() * 2 - 1) * 10;
      br.push({
        x: start.x + dx * segLen * s + -dy * off,
        y: start.y + dy * segLen * s + dx * off,
      });
    }
    branches.push(br);
  }

  const passes: Array<[number, number, number, number]> = [
    [spec.widths.glow, SKILL_COLORS.lightOuter, spec.alphas.glow, 0.6],
    [spec.widths.mid, SKILL_COLORS.lightMid, spec.alphas.mid, 0.6],
    [spec.widths.core, SKILL_COLORS.lightCore, spec.alphas.core, 0.55],
  ];
  for (const [w, color, alpha, branchScale] of passes) {
    g.lineStyle(w, color, alpha * a);
    g.strokePoints(V(main), false, false);
    g.lineStyle(Math.max(1, w * branchScale), color, alpha * a);
    for (const br of branches) g.strokePoints(V(br), false, false);
  }

  // Impact burst.
  const R = 30 * (1 - 0.35 * easeOut(p));
  g.fillStyle(SKILL_COLORS.lightOuter, 0.25 * a);
  g.fillCircle(targetX, targetY, R * 1.3);
  g.fillStyle(SKILL_COLORS.lightMid, 0.9 * a);
  g.fillPoints(V(starPoints(targetX, targetY, R, R * 0.25, 4, 0)), true);
  g.fillStyle(SKILL_COLORS.lightCore, a);
  g.fillPoints(V(starPoints(targetX, targetY, R * 0.6, R * 0.15, 4, 0)), true);

  const sparkGrow = lerp(0.5, 1, easeOut(Math.min(1, p * 3)));
  g.lineStyle(2, SKILL_COLORS.lightSpark, a);
  for (let i = 0; i < 6; i++) {
    const ang = (i / 6) * TAU + rng() * 0.5;
    const len = (18 + rng() * 16) * sparkGrow;
    const s = polar(6, ang);
    const e = polar(6 + len, ang);
    g.lineBetween(targetX + s.x, targetY + s.y, targetX + e.x, targetY + e.y);
  }
}

// ---------------------------------------------------------------------------
// 6. Big Gulp
// ---------------------------------------------------------------------------
export function drawBigGulpDome(g: G, progress: number): void {
  const p = clamp01(progress);
  const S = BIG_GULP_SPEC;
  const ms = p * S.totalMs;

  let R: number;
  let alpha = 1;
  let pulse = 1;
  let contractT = -1;
  let holdT = -1;

  if (ms < S.expandMs) {
    const t = ms / S.expandMs;
    R = lerp(S.playerRadius, S.maxRadius, easeOut(t));
    alpha = smoothstep(0, 0.12, t);
  } else if (ms < S.expandMs + S.holdMs) {
    holdT = (ms - S.expandMs) / S.holdMs;
    R = S.maxRadius;
    pulse = 1 + 0.3 * Math.sin(holdT * Math.PI); // one pulse
  } else {
    contractT = clamp01((ms - S.expandMs - S.holdMs) / S.contractMs);
    R = lerp(S.maxRadius, S.playerRadius, easeIn(contractT));
    alpha = 1 - smoothstep(0.75, 1, contractT);
  }

  const amp = 14 * Math.min(1, Math.max(0.1, R / 300));
  const phase = p * 20;
  const radAt = (th: number): number => R + amp * Math.sin(th * 7 + phase);

  const SEG = 72;
  const body: Pt[] = [];
  const innerRim: Pt[] = [];
  for (let i = 0; i < SEG; i++) {
    const th = (i / SEG) * TAU;
    const r = radAt(th);
    body.push(polar(r, th));
    innerRim.push(polar(r * 0.975 - 6, th));
  }

  const sizeF = Math.min(1, R / 200);
  const rimW = (4 + 6 * sizeF) * (1 + 0.2 * (pulse - 1) / 0.3 * (holdT >= 0 ? 1 : 0));

  if (alpha > 0.002) {
    g.fillStyle(SKILL_COLORS.gulpBody, 0.45 * alpha * pulse);
    g.fillPoints(V(body), true);

    g.fillStyle(SKILL_COLORS.gulpCentre, 0.18 * alpha);
    g.fillCircle(0, 0, R * 0.55);
    g.fillStyle(SKILL_COLORS.gulpCentre, 0.12 * alpha);
    g.fillCircle(0, 0, R * 0.3);

    g.lineStyle(rimW, SKILL_COLORS.gulpRim, 0.95 * alpha);
    g.strokePoints(V(body), true, true);
    g.lineStyle(3 + 1 * sizeF, SKILL_COLORS.gulpCentre, 0.35 * alpha);
    g.strokePoints(V(innerRim), true, true);

    // Top-left highlight arc, like the slime body (225 degrees = up and left).
    const hl: Pt[] = [];
    for (let i = 0; i <= 10; i++) {
      const th = (200 + (i / 10) * 50) * DEG;
      hl.push(polar(radAt(th) * 0.84, th));
    }
    g.lineStyle(3 + 6 * sizeF, SKILL_COLORS.sparkCore, 0.5 * alpha);
    g.strokePoints(V(hl), false, false);
  }

  // Mana orbs: fade in during hold, ride the rim inward during contract.
  let orbA = 0;
  if (holdT >= 0) orbA = smoothstep(0, 1, holdT);
  else if (contractT >= 0) orbA = 1 - smoothstep(0.85, 1, contractT);
  if (orbA > 0.002) {
    for (let i = 0; i < S.orbCount; i++) {
      const th = (i / S.orbCount) * TAU;
      const o = polar(radAt(th) * 0.97, th);
      g.fillStyle(SKILL_COLORS.gulpOrb, orbA);
      g.fillCircle(o.x, o.y, S.orbRadius);
      g.fillStyle(SKILL_COLORS.gulpOrbCore, orbA);
      g.fillCircle(o.x, o.y, S.orbRadius * 0.42);
    }
  }

  // Soft ring pulse at the player as the dome lands (radius 20 -> 60, fading).
  if (contractT >= 0.55) {
    const u = clamp01((contractT - 0.55) / 0.45);
    const rr = lerp(20, 60, easeOut(u));
    g.lineStyle(1 + 4 * (1 - u), SKILL_COLORS.gulpOrb, 0.7 * (1 - u));
    g.strokeCircle(0, 0, rr);
  }
}

// ---------------------------------------------------------------------------
// 7. Hit spark
// ---------------------------------------------------------------------------
export function drawHitSpark(g: G, size: number, color: number, progress: number): void {
  const p = clamp01(progress);
  const s = lerp(EFFECT_SPECS.hitSpark.scaleFrom, EFFECT_SPECS.hitSpark.scaleTo, p);
  const a = 1 - p;
  const R = size * s;
  g.fillStyle(color, 0.9 * a);
  g.fillPoints(V(starPoints(0, 0, R, R * 0.28, 4, 0)), true);
  g.fillStyle(SKILL_COLORS.sparkCore, a);
  g.fillPoints(V(starPoints(0, 0, R * 0.58, R * 0.17, 4, 0)), true);
  g.fillCircle(0, 0, R * 0.18);
}
