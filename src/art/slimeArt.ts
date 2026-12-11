import Phaser from 'phaser';
/**
 * SLIME TO DEMON LORD - Player slime art (Team T1, Game Jam Hyderabad 2026)
 * Theme: SMALL BEGINNINGS
 *
 * Four draw functions, one per evolution stage. Every function draws centred
 * at (0,0) and uses ONLY the `radius` parameter for sizing (all measurements
 * are fractions of r), so the game can scale the container for squash/stretch.
 *
 * Layer order in every function:
 *   wings / aura ring -> body -> belly highlight -> blush (stages 1-2)
 *   -> eyes -> accessories (leaf / horn / crown) -> particles (stage 4)
 *
 * Only Phaser Graphics primitives are used. No images, emoji or URLs.
 */

// ---------------------------------------------------------------------------
// Radii the game passes in
// ---------------------------------------------------------------------------
export const STAGE_RADII = { 1: 14, 2: 18, 3: 24, 4: 32 };

// ---------------------------------------------------------------------------
// Exact colours per stage
// ---------------------------------------------------------------------------
export const STAGE1_COLORS = {
  body: 0x7ed6f2,
  outline: 0x3d9bc4,
  belly: 0xbde9fa,
  eye: 0x0f3552,
  glint: 0xffffff,
  blush: 0xffa8b8,
};

export const STAGE2_COLORS = {
  body: 0x4fb3e8,
  outline: 0x2b7fb8,
  belly: 0xa8dcf5,
  eye: 0x0f3552,
  glint: 0xffffff,
  blush: 0xffa8b8,
  stem: 0x2e7d32,
  leaf: 0x4caf50,
};

export const STAGE3_COLORS = {
  body: 0x5b54c7,
  outline: 0x332e7a,
  belly: 0x8e88e0,
  eye: 0xffb627,
  glint: 0xffffff,
  horn: 0xe8e0f0,
  aura: 0x7b61ff,
};

export const STAGE4_COLORS = {
  body: 0x4a2b8a,
  outline: 0x2a1652,
  belly: 0x7b5cd6,
  eye: 0xffd166,
  glint: 0xffffff,
  wing: 0x2e1a5e,
  crown: 0xffc93c,
  crownOutline: 0xb8860b,
  particle: 0xffd166,
};

// ---------------------------------------------------------------------------
// Shared helpers (internal, not exported)
// ---------------------------------------------------------------------------

/** Body ellipse (2.0r x 1.8r) with outline (0.06r) and belly highlight. */
function drawBodyAndBelly(
  g: Phaser.GameObjects.Graphics,
  r: number,
  body: number,
  outline: number,
  belly: number
): void {
  // Body
  g.fillStyle(body, 1);
  g.fillEllipse(0, 0, 2.0 * r, 1.8 * r);
  g.lineStyle(0.06 * r, outline, 1);
  g.strokeEllipse(0, 0, 2.0 * r, 1.8 * r);

  // Belly highlight
  g.fillStyle(belly, 0.6);
  g.fillEllipse(0, 0.25 * r, 1.2 * r, 0.7 * r);
}

/** Two blush ellipses (stages 1-2 only). */
function drawBlush(g: Phaser.GameObjects.Graphics, r: number, color: number): void {
  g.fillStyle(color, 0.7);
  g.fillEllipse(-0.55 * r, 0.2 * r, 0.22 * r, 0.12 * r);
  g.fillEllipse(0.55 * r, 0.2 * r, 0.22 * r, 0.12 * r);
}

/** Two round eyes with a white glint dot each. */
function drawEyes(
  g: Phaser.GameObjects.Graphics,
  r: number,
  eyeColor: number,
  glintColor: number
): void {
  const eyeY = -0.15 * r;
  const eyeX = 0.35 * r;

  g.fillStyle(eyeColor, 1);
  g.fillCircle(-eyeX, eyeY, 0.12 * r);
  g.fillCircle(eyeX, eyeY, 0.12 * r);

  g.fillStyle(glintColor, 1);
  g.fillCircle(-eyeX + 0.04 * r, eyeY - 0.04 * r, 0.04 * r);
  g.fillCircle(eyeX + 0.04 * r, eyeY - 0.04 * r, 0.04 * r);
}

/**
 * One wing silhouette. `side` is -1 for the left wing, +1 for the right.
 * Spans from (-0.2r, -0.2r) out to (-1.6r, -0.9r) and back (mirrored for right).
 */
function drawWing(
  g: Phaser.GameObjects.Graphics,
  r: number,
  side: number,
  color: number
): void {
  // Points in units of r for the LEFT wing; x is mirrored by `side`.
  const unit: Array<[number, number]> = [
    [-0.2, -0.2], // root, top edge (on the body)
    [-0.7, -0.7],
    [-1.1, -0.95],
    [-1.6, -0.9], // wing tip
    [-1.4, -0.6], // scalloped trailing edge
    [-1.45, -0.35],
    [-1.15, -0.3],
    [-1.1, -0.05],
    [-0.75, -0.02],
    [-0.5, 0.15],
    [-0.2, 0.05], // root, bottom edge (on the body)
  ];

  // Left wing x values are negative already; flip the sign for the right wing.
  const flip = side === -1 ? 1 : -1;
  const pts = unit.map(
    ([x, y]) => new Phaser.Geom.Point(x * flip * r, y * r)
  );

  g.fillStyle(color, 1);
  g.fillPoints(pts, true);
}

// ---------------------------------------------------------------------------
// STAGE 1 - Slime (r = 14). Tiny, cute, harmless. Nothing else.
// ---------------------------------------------------------------------------
export function drawSlimeStage1(graphics: Phaser.GameObjects.Graphics, radius: number): void {
  const g = graphics;
  const r = radius;
  const c = STAGE1_COLORS;

  drawBodyAndBelly(g, r, c.body, c.outline, c.belly);
  drawBlush(g, r, c.blush);
  drawEyes(g, r, c.eye, c.glint);
}

// ---------------------------------------------------------------------------
// STAGE 2 - Named Slime (r = 18). Richer blue + leaf sprout.
// ---------------------------------------------------------------------------
export function drawSlimeStage2(graphics: Phaser.GameObjects.Graphics, radius: number): void {
  const g = graphics;
  const r = radius;
  const c = STAGE2_COLORS;

  drawBodyAndBelly(g, r, c.body, c.outline, c.belly);
  drawBlush(g, r, c.blush);
  drawEyes(g, r, c.eye, c.glint);

  // Leaf sprout (accessory, drawn on top)
  // Stem: (0, -0.85r) to (0, -1.15r), width 0.05r
  g.lineStyle(0.05 * r, c.stem, 1);
  g.lineBetween(0, -0.85 * r, 0, -1.15 * r);

  // Leaf: ellipse at (0, -1.22r), 0.5r x 0.28r, rotated -30 degrees.
  // Graphics ellipses cannot rotate, so the rotated ellipse is built as
  // a point ring (still an ellipse, just pre-rotated).
  const angle = (-30 * Math.PI) / 180;
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  const rx = 0.25 * r; // half of 0.5r
  const ry = 0.14 * r; // half of 0.28r
  const cx = 0;
  const cy = -1.22 * r;
  const steps = 20;
  const leafPts: Phaser.Geom.Point[] = [];
  for (let i = 0; i < steps; i++) {
    const t = (i / steps) * Math.PI * 2;
    const lx = Math.cos(t) * rx;
    const ly = Math.sin(t) * ry;
    leafPts.push(new Phaser.Geom.Point(cx + lx * cos - ly * sin, cy + lx * sin + ly * cos));
  }
  g.fillStyle(c.leaf, 1);
  g.fillPoints(leafPts, true);
}

// ---------------------------------------------------------------------------
// STAGE 3 - Demon Lord Seed (r = 24). Darker, glowing amber eyes, horn, aura.
// ---------------------------------------------------------------------------
export function drawSlimeStage3(graphics: Phaser.GameObjects.Graphics, radius: number): void {
  const g = graphics;
  const r = radius;
  const c = STAGE3_COLORS;

  // Aura ring first (behind). The game pulses the alpha; drawn here at 0.55.
  g.lineStyle(0.08 * r, c.aura, 0.55);
  g.strokeCircle(0, 0, 1.35 * r);

  drawBodyAndBelly(g, r, c.body, c.outline, c.belly);
  // No blush at this stage.
  // Amber eyes on a dark purple body read as glowing.
  drawEyes(g, r, c.eye, c.glint);

  // Horn: small ivory triangle on top
  g.fillStyle(c.horn, 1);
  g.fillTriangle(0, -1.15 * r, -0.18 * r, -0.82 * r, 0.18 * r, -0.82 * r);
}

// ---------------------------------------------------------------------------
// STAGE 4 - True Demon Lord (r = 32). Wings, crown, gold particles.
// ---------------------------------------------------------------------------
export function drawSlimeStage4(graphics: Phaser.GameObjects.Graphics, radius: number): void {
  const g = graphics;
  const r = radius;
  const c = STAGE4_COLORS;

  // Wings FIRST so the body sits on top of them
  drawWing(g, r, -1, c.wing);
  drawWing(g, r, 1, c.wing);

  drawBodyAndBelly(g, r, c.body, c.outline, c.belly);
  // No blush at this stage.
  drawEyes(g, r, c.eye, c.glint);

  // Crown: base at (0, -0.9r), three points, tallest centre at (0, -1.25r)
  const crownPts = [
    new Phaser.Geom.Point(-0.3 * r, -0.9 * r),
    new Phaser.Geom.Point(-0.3 * r, -1.12 * r),
    new Phaser.Geom.Point(-0.15 * r, -1.0 * r),
    new Phaser.Geom.Point(0, -1.25 * r),
    new Phaser.Geom.Point(0.15 * r, -1.0 * r),
    new Phaser.Geom.Point(0.3 * r, -1.12 * r),
    new Phaser.Geom.Point(0.3 * r, -0.9 * r),
  ];
  g.fillStyle(c.crown, 1);
  g.fillPoints(crownPts, true);
  g.lineStyle(0.04 * r, c.crownOutline, 1);
  g.strokePoints(crownPts, true);

  // Gold particles LAST: 8 dots at radius 1.5r, every 45 degrees
  g.fillStyle(c.particle, 1);
  for (let deg = 0; deg < 360; deg += 45) {
    const a = (deg * Math.PI) / 180;
    g.fillCircle(Math.cos(a) * 1.5 * r, Math.sin(a) * 1.5 * r, 0.05 * r);
  }
}
