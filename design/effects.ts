/**
 * SLIME TO DEMON LORD - Skill effects (Team T1, Game Jam Hyderabad 2026)
 * Theme: SMALL BEGINNINGS
 *
 * Save as src/systems/effects.ts.
 *
 * Every draw function takes (graphics, x, y, angle, progress):
 *   x, y     origin in world coordinates (see per-skill notes)
 *   angle    aim direction in radians (0 = right, -PI/2 = up)
 *   progress 0..1 over the effect's lifetime (EFFECT_TIMINGS)
 * The game clears/redraws the graphics each frame and calls with the new progress.
 *
 * Layer order: glow / ground ring -> main shape -> bright core -> particles.
 *
 * Conventions that the signature forces:
 *   - Water Blade, Sticky Thread, Fire Breath draw the CAST + TRAVEL from the slime.
 *   - Their HIT effects belong on the enemy, not the slime, so each has a small
 *     companion function (drawWaterBladeHit / drawStickyThreadHit /
 *     drawFireBreathHit) that the game calls at the ENEMY's position with its
 *     own 0..1 progress (lifetimes in EFFECT_HIT_TIMINGS). Each includes the
 *     100ms white flash disc; the game should also tint the enemy white.
 *   - Lightning Strike is instant, so x, y is the TARGET enemy's position (the
 *     bolt falls from the sky onto it) and the angle is ignored. It RETURNS the
 *     full-screen flash alpha (0.1 for the first 0.1s, otherwise 0) for the
 *     game to draw.
 *   - Big Gulp: x, y is the slime. Slime stretching and enemy shrinking are
 *     game-side; this draws the vortex, swirl, swallow bursts and gold ring.
 *
 * Only Phaser Graphics primitives. No images, emoji or URLs.
 */

// ---------------------------------------------------------------------------
// Timings, ranges, colours
// ---------------------------------------------------------------------------
export const EFFECT_TIMINGS = {
  waterBlade: 0.8,
  stickyThread: 0.5,
  fireBreath: 0.4,
  lightningStrike: 0.5,
  bigGulp: 1.5,
};

/** Lifetimes (seconds) of the on-enemy hit effects. */
export const EFFECT_HIT_TIMINGS = {
  waterBlade: 0.25,
  stickyThread: 2.5,
  fireBreath: 0.3,
};

export const EFFECT_RANGES = {
  waterBlade: 420,
  stickyThread: 170,
  fireBreath: 150,
  lightningStrike: 520,
  bigGulp: 500,
};

export const EFFECT_COLORS = {
  waterBlade: {
    blade: 0x4fc3f7,
    core: 0xffffff,
    droplet: 0x4fc3f7,
    flash: 0xffffff,
  },
  stickyThread: {
    thread: 0xffffff,
    splat: 0xffffff,
    web: 0xffffff,
    flash: 0xffffff,
  },
  fireBreath: {
    orange: 0xff7a29,
    gold: 0xffc93c,
    red: 0xff3b30,
    glow: 0xff7a29,
    ring: 0xff7a29,
    flash: 0xffffff,
  },
  lightningStrike: {
    bolt: 0xfff176,
    core: 0xffffff,
    ring: 0xffffff,
    spark: 0xffd54f,
    flash: 0xffffff,
  },
  bigGulp: {
    ring: 0x7b61ff,
    disc: 0x2a1652,
    swirl: 0xb388ff,
    burst: 0xb388ff,
    goldRing: 0xffc93c,
  },
};

// ---------------------------------------------------------------------------
// Helpers (internal)
// ---------------------------------------------------------------------------
type G = Phaser.GameObjects.Graphics;
type Pt = { x: number; y: number };

const SLIME_EDGE = 14; // effects start just outside the slime's edge

function clamp01(v: number): number {
  return Math.max(0, Math.min(1, v));
}

function easeOut(t: number): number {
  return 1 - (1 - t) * (1 - t);
}

function rad(deg: number): number {
  return (deg * Math.PI) / 180;
}

/** Deterministic pseudo-random 0..1 so particles never jump between frames. */
function hash(i: number): number {
  const s = Math.sin(i * 12.9898 + 78.233) * 43758.5453;
  return s - Math.floor(s);
}

/** Fan (cone) polygon centred on `angle`, origin at x,y. */
function fan(x: number, y: number, angle: number, half: number, range: number): Pt[] {
  const pts: Pt[] = [{ x, y }];
  const steps = 12;
  for (let i = 0; i <= steps; i++) {
    const a = angle - half + (2 * half * i) / steps;
    pts.push({ x: x + Math.cos(a) * range, y: y + Math.sin(a) * range });
  }
  return pts;
}

/**
 * Crescent in local space, convex towards +x, tips at y = +-len/2.
 * outer/inner are how far the two arcs bulge forward (width = outer - inner).
 */
function crescentLocal(len: number, outer: number, inner: number): Array<[number, number]> {
  const pts: Array<[number, number]> = [];
  const steps = 10;
  for (let i = 0; i <= steps; i++) {
    const t = -1 + (2 * i) / steps;
    pts.push([outer * (1 - t * t), (len / 2) * t]);
  }
  for (let i = steps; i >= 0; i--) {
    const t = -1 + (2 * i) / steps;
    pts.push([inner * (1 - t * t), (len / 2) * t]);
  }
  return pts;
}

/** Rotate local points by `ang` and translate to (ox, oy). */
function place(pts: Array<[number, number]>, ang: number, ox: number, oy: number): Pt[] {
  const c = Math.cos(ang);
  const s = Math.sin(ang);
  return pts.map(([px, py]) => ({ x: ox + px * c - py * s, y: oy + px * s + py * c }));
}

/** Teardrop 10 long, 6 wide, pointing along +x in local space (scaled by k). */
function teardropLocal(k: number): Array<[number, number]> {
  const pts: Array<[number, number]> = [[5 * k, 0]];
  // back half: circle of radius 3 centred at (-2, 0), from top round to bottom
  const steps = 8;
  for (let i = 0; i <= steps; i++) {
    const a = rad(90 + (180 * i) / steps);
    pts.push([(-2 + 3 * Math.cos(a)) * k, 3 * Math.sin(a) * k]);
  }
  return pts;
}

/** White flash disc on a struck enemy: lasts `flashFrac` of the hit effect. */
function hitFlash(g: G, x: number, y: number, progress: number, flashFrac: number): void {
  if (progress < flashFrac) {
    const a = 0.7 * (1 - progress / flashFrac);
    g.fillStyle(0xffffff, a);
    g.fillCircle(x, y, 16);
  }
}

// ---------------------------------------------------------------------------
// 1. WATER BLADE - cast + travel (lifetime 0.8s, speed 520, range 420)
// ---------------------------------------------------------------------------
export function drawWaterBlade(
  graphics: G,
  x: number,
  y: number,
  angle: number,
  progress: number
): void {
  const g = graphics;
  const c = EFFECT_COLORS.waterBlade;
  const p = clamp01(progress);

  const dx = Math.cos(angle);
  const dy = Math.sin(angle);

  // Blade centre travels from the slime's edge to full range, straight.
  const dist = SLIME_EDGE + (EFFECT_RANGES.waterBlade - SLIME_EDGE) * p;
  const bx = x + dx * dist;
  const by = y + dy * dist;

  // Blade vanishes quickly in the last 10% if it never hit anything.
  const fade = p > 0.9 ? 1 - (p - 0.9) / 0.1 : 1;

  // Spins slowly: one full turn over its life. Points along the aim at p = 0.
  const rot = angle + rad(p * 360);

  // Glow (behind)
  g.fillStyle(c.blade, 0.2 * fade);
  g.fillCircle(bx, by, 14);

  // Main crescent: 40 long, 14 wide
  g.fillStyle(c.blade, fade);
  g.fillPoints(place(crescentLocal(40, 14, 2), rot, bx, by), true);

  // Core crescent: 30 long, 6 wide, white, alpha 0.9
  g.fillStyle(c.core, 0.9 * fade);
  g.fillPoints(place(crescentLocal(30, 9, 3), rot, bx, by), true);

  // Particles: 6 fading droplets, spaced 12 apart behind the blade
  for (let i = 0; i < 6; i++) {
    const d = dist - 12 * (i + 1);
    if (d < SLIME_EDGE) continue;
    g.fillStyle(c.droplet, 0.6 * (1 - i / 6) * fade);
    g.fillCircle(x + dx * d, y + dy * d, 3);
  }
}

/** Water Blade hit, drawn AT THE ENEMY. progress 0..1 over EFFECT_HIT_TIMINGS.waterBlade. */
export function drawWaterBladeHit(graphics: G, x: number, y: number, progress: number): void {
  const g = graphics;
  const c = EFFECT_COLORS.waterBlade;
  const p = clamp01(progress);

  hitFlash(g, x, y, p, 0.4); // 100ms of 250ms

  // 8 droplets burst outward 30 px, fading to nothing
  const dist = 30 * easeOut(p);
  g.fillStyle(c.droplet, 1 - p);
  for (let i = 0; i < 8; i++) {
    const a = rad(i * 45);
    g.fillCircle(x + Math.cos(a) * dist, y + Math.sin(a) * dist, 3);
  }
}

// ---------------------------------------------------------------------------
// 2. STICKY THREAD - cast + travel (lifetime 0.5s, range 170, cone 70 deg)
// ---------------------------------------------------------------------------
export function drawStickyThread(
  graphics: G,
  x: number,
  y: number,
  angle: number,
  progress: number
): void {
  const g = graphics;
  const c = EFFECT_COLORS.stickyThread;
  const p = clamp01(progress);
  const range = EFFECT_RANGES.stickyThread;

  // Threads reach full range in the first 0.2s (progress 0..0.4),
  // then linger and fade over the remaining 0.3s.
  const grow = easeOut(clamp01(p / 0.4));
  const len = SLIME_EDGE + (range - SLIME_EDGE) * grow;
  const alpha = p < 0.4 ? 0.9 : 0.9 * (1 - (p - 0.4) / 0.6);

  // Ground glow: faint cone behind the threads
  g.fillStyle(c.thread, 0.1 * (alpha / 0.9));
  g.fillPoints(fan(x, y, angle, rad(35), len), true);

  // Main: 5 threads across the 70 degree cone, width 3
  g.lineStyle(3, c.thread, alpha);
  for (let i = 0; i < 5; i++) {
    const a = angle + rad(-35 + i * 17.5);
    g.lineBetween(
      x + Math.cos(a) * SLIME_EDGE,
      y + Math.sin(a) * SLIME_EDGE,
      x + Math.cos(a) * len,
      y + Math.sin(a) * len
    );
  }

  // Particles: a sticky bead at each thread tip while they extend
  if (p < 0.6) {
    g.fillStyle(c.thread, alpha);
    for (let i = 0; i < 5; i++) {
      const a = angle + rad(-35 + i * 17.5);
      g.fillCircle(x + Math.cos(a) * len, y + Math.sin(a) * len, 3);
    }
  }
}

/**
 * Sticky Thread hit, drawn AT THE ENEMY. progress 0..1 over
 * EFFECT_HIT_TIMINGS.stickyThread (the 2.5s slow). The splat shrinks as the
 * slow ends.
 */
export function drawStickyThreadHit(graphics: G, x: number, y: number, progress: number): void {
  const g = graphics;
  const c = EFFECT_COLORS.stickyThread;
  const p = clamp01(progress);

  hitFlash(g, x, y, p, 0.04); // 100ms of 2.5s

  // Splat shrinks over the final 20% of the slow
  const k = p < 0.8 ? 1 : 1 - (p - 0.8) / 0.2;

  // Goo blob: radius 10, alpha 0.7
  g.fillStyle(c.splat, 0.7);
  g.fillCircle(x, y, 10 * k);

  // Web: 3 crossed lines, width 2, alpha 0.5
  g.lineStyle(2, c.web, 0.5);
  for (let i = 0; i < 3; i++) {
    const a = rad(i * 60);
    const half = 14 * k;
    g.lineBetween(
      x - Math.cos(a) * half,
      y - Math.sin(a) * half,
      x + Math.cos(a) * half,
      y + Math.sin(a) * half
    );
  }
}

// ---------------------------------------------------------------------------
// 3. FIRE BREATH - cast + travel (lifetime 0.4s, range 150, cone 60 deg)
// ---------------------------------------------------------------------------
export function drawFireBreath(
  graphics: G,
  x: number,
  y: number,
  angle: number,
  progress: number
): void {
  const g = graphics;
  const c = EFFECT_COLORS.fireBreath;
  const p = clamp01(progress);
  const range = EFFECT_RANGES.fireBreath;

  // Whole effect fades over its last 25%
  const fade = p > 0.75 ? 1 - (p - 0.75) / 0.25 : 1;

  // Glow: faint orange cone, 60 degrees, full range from frame 0
  g.fillStyle(c.glow, 0.15 * fade);
  g.fillPoints(fan(x, y, angle, rad(30), range), true);

  // Core: narrow hot gold cone down the middle
  g.fillStyle(c.gold, 0.25 * fade);
  g.fillPoints(fan(x, y, angle, rad(12), range * 0.7), true);

  // Particles: 12 flickering teardrops bursting out to range 150
  const palette = [c.orange, c.gold, c.red];
  const cycle = Math.floor(p * 6);
  for (let i = 0; i < 12; i++) {
    const r1 = hash(i + 1);
    const r2 = hash(i + 50);
    // Spread across the cone, kept slightly inside the edges
    const off = (i / 11 - 0.5) * rad(60) * 0.85 + (r1 - 0.5) * rad(6);
    const a = angle + off;
    // Faster particles reach the full range sooner; none exceed it
    const reach = clamp01(p * (1.0 + 0.8 * r2));
    const dist = SLIME_EDGE + (range - SLIME_EDGE) * easeOut(reach);
    // Pulse scale 1.0 -> 0.6 -> 1.0 (twice over the life, staggered per particle)
    const k = 0.8 + 0.2 * Math.cos(p * Math.PI * 4 + i);
    const col = palette[(i + cycle) % 3];

    g.fillStyle(col, fade);
    g.fillPoints(place(teardropLocal(k), a, x + Math.cos(a) * dist, y + Math.sin(a) * dist), true);
  }
}

/** Fire Breath hit, drawn AT THE ENEMY. progress 0..1 over EFFECT_HIT_TIMINGS.fireBreath. */
export function drawFireBreathHit(graphics: G, x: number, y: number, progress: number): void {
  const g = graphics;
  const c = EFFECT_COLORS.fireBreath;
  const p = clamp01(progress);

  hitFlash(g, x, y, p, 0.334); // 100ms of 0.3s

  // Burn ring: radius 14, width 3, orange, fading over 0.3s
  g.lineStyle(3, c.ring, 1 - p);
  g.strokeCircle(x, y, 14);
}

// ---------------------------------------------------------------------------
// 4. LIGHTNING STRIKE - instant (lifetime 0.5s)
//    x, y = TARGET enemy position. angle is ignored.
//    Returns the full-screen flash alpha for the game to draw.
// ---------------------------------------------------------------------------
export function drawLightningStrike(
  graphics: G,
  x: number,
  y: number,
  _angle: number,
  progress: number
): number {
  const g = graphics;
  const c = EFFECT_COLORS.lightningStrike;
  const p = clamp01(progress);

  // Ground ring first: shockwave 5 -> 40 over 0.3s (progress 0..0.6)
  if (p < 0.6) {
    const t = p / 0.6;
    g.lineStyle(4, c.ring, 0.9 * (1 - t));
    g.strokeCircle(x, y, 5 + 35 * t);
  }

  // Enemy white flash, first 0.1s (progress 0..0.2)
  hitFlash(g, x, y, p, 0.2);

  // Bolt: 4 connected zigzag segments from the sky to the target.
  // Instant at progress 0, gone by 0.3.
  if (p < 0.3) {
    const alpha = p < 0.15 ? 1 : 1 - (p - 0.15) / 0.15;
    const sky = 400; // how far above the target the bolt starts
    const pts: Pt[] = [
      { x: x + 10, y: y - sky },
      { x: x - 18, y: y - sky * 0.75 },
      { x: x + 20, y: y - sky * 0.5 },
      { x: x - 14, y: y - sky * 0.25 },
      { x, y },
    ];

    // Main bolt: pale yellow, width 5
    g.lineStyle(5, c.bolt, alpha);
    g.beginPath();
    g.moveTo(pts[0].x, pts[0].y);
    for (let i = 1; i < pts.length; i++) g.lineTo(pts[i].x, pts[i].y);
    g.strokePath();

    // Core: white, width 2
    g.lineStyle(2, c.core, alpha);
    g.beginPath();
    g.moveTo(pts[0].x, pts[0].y);
    for (let i = 1; i < pts.length; i++) g.lineTo(pts[i].x, pts[i].y);
    g.strokePath();
  }

  // Sparks last: 6 yellow dots, 25 px outward over 0.25s (progress 0..0.5)
  if (p < 0.5) {
    const t = p / 0.5;
    const dist = 25 * easeOut(t);
    g.fillStyle(c.spark, 1 - t);
    for (let i = 0; i < 6; i++) {
      const a = rad(i * 60 + 30);
      g.fillCircle(x + Math.cos(a) * dist, y + Math.sin(a) * dist, 2);
    }
  }

  // Screen flash: white rectangle at alpha 0.1 for 0.1s (progress 0..0.2)
  return p < 0.2 ? 0.1 : 0;
}

// ---------------------------------------------------------------------------
// 5. BIG GULP - finale ultimate (lifetime 1.5s). x, y = the slime.
//    Timeline: vortex expands 0..0.667 (1s), swallow bursts 0.667..0.9,
//    gold ring flash 0.85..1.0.
// ---------------------------------------------------------------------------
export function drawBigGulp(
  graphics: G,
  x: number,
  y: number,
  _angle: number,
  progress: number
): void {
  const g = graphics;
  const c = EFFECT_COLORS.bigGulp;
  const p = clamp01(progress);

  const ringT = clamp01(p / (1 / 1.5)); // 1 second of the 1.5s life
  const radius = EFFECT_RANGES.bigGulp * easeOut(ringT);
  // Vortex fades out once it has reached the screen edge
  const ringFade = p < 0.667 ? 1 : clamp01(1 - (p - 0.667) / 0.2);

  if (radius > 1 && ringFade > 0) {
    // Dark inner disc (behind)
    g.fillStyle(c.disc, 0.3 * ringFade);
    g.fillCircle(x, y, radius);
    // Ring outline: width 8, alpha 0.8
    g.lineStyle(8, c.ring, 0.8 * ringFade);
    g.strokeCircle(x, y, radius);
  }

  // Particles: 20 swirl dots spiralling inward toward the slime, inside the ring
  const pp = clamp01(p / 0.8);
  const swirlFade = p < 0.8 ? 1 : 1 - (p - 0.8) / 0.2;
  for (let i = 0; i < 20; i++) {
    const startDist = 60 + 440 * (i / 20);
    const dist = startDist * (1 - pp);
    if (dist > radius) continue;
    const a = i * 2.39996 + pp * Math.PI * 3; // golden-angle spread + spiral turn
    g.fillStyle(c.swirl, 0.7 * swirlFade);
    g.fillCircle(x + Math.cos(a) * dist, y + Math.sin(a) * dist, 4);
  }

  // Swallow bursts at the slime: 6 small purple particles
  if (p >= 0.667 && p < 0.9) {
    const u = (p - 0.667) / 0.233;
    const d = 4 + 24 * easeOut(u);
    g.fillStyle(c.burst, 1 - u);
    for (let i = 0; i < 6; i++) {
      const a = rad(i * 60);
      g.fillCircle(x + Math.cos(a) * d, y + Math.sin(a) * d, 3);
    }
  }

  // Gold ring flashes once around the settled slime: radius 40, width 4
  if (p >= 0.85) {
    const u = (p - 0.85) / 0.15;
    g.lineStyle(4, c.goldRing, 1 - u);
    g.strokeCircle(x, y, 40);
  }
}
