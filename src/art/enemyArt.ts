import Phaser from 'phaser';
/**
 * SLIME TO DEMON LORD - Enemy art (Team T1, Game Jam Hyderabad 2026)
 * Theme: SMALL BEGINNINGS
 *
 * Seven draw functions, one per enemy. Every function:
 *   - draws centred at (0,0), forward = up (negative Y)
 *   - uses ONLY the `radius` parameter for sizing (everything is a fraction of r)
 *   - takes (graphics, radius, weakened)
 *   - draws in layer order: back features -> body -> belly/chest details
 *     -> eyes -> front features
 *   - when `weakened` is true, draws a white circle outline (radius 1.25r,
 *     line width 0.1r) LAST so it sits on top. The game flashes it on and off.
 *     Soldier and captain accept the flag but ignore it (they die normally).
 *
 * Only Phaser Graphics primitives. No images, emoji or URLs.
 */

// ---------------------------------------------------------------------------
// Radii the game passes in
// ---------------------------------------------------------------------------
export const ENEMY_RADII = {
  spider: 16,
  lizard: 18,
  flameWolf: 20,
  packLeader: 26,
  stormEagle: 20,
  soldier: 18,
  captain: 24,
};

// ---------------------------------------------------------------------------
// Exact colours per enemy
// ---------------------------------------------------------------------------
export const CAVE_SPIDER_COLORS = {
  body: 0x3a3f4a,
  outline: 0x1e2128,
  leg: 0x1e2128,
  eye: 0xd8e6f0,
  pupil: 0x1e2128,
  fang: 0xf0f0f0,
  marking: 0x565d6b,
  weakened: 0xffffff,
};

export const CAVE_LIZARD_COLORS = {
  body: 0x3e9b7a,
  outline: 0x1f5c46,
  tail: 0x2e7d5e,
  leg: 0x2e7d5e,
  crest: 0x7ed6a8,
  belly: 0x7ed6a8,
  eye: 0xffe066,
  pupil: 0x1f5c46,
  weakened: 0xffffff,
};

export const FLAME_WOLF_COLORS = {
  body: 0x6b6b70,
  outline: 0x3a3a3f,
  chest: 0x9a9aa0,
  dark: 0x3a3a3f, // legs and snout
  flame: 0xff7a29, // ear tips and tail tip
  eye: 0xff9f1c,
  pupil: 0x3a3a3f,
  weakened: 0xffffff,
};

export const WOLF_LEADER_COLORS = {
  body: 0x4a4a52,
  outline: 0x232327,
  chest: 0x6e6e78, // lighter fur patch (the spec only says "darker fur colours")
  dark: 0x232327, // legs
  flame: 0xd62828, // ear tips and tail tip are red on the boss
  eye: 0xff3b30,
  pupil: 0x232327,
  crest: 0xd62828,
  scar: 0xe8e8e8,
  weakened: 0xffffff,
};

export const STORM_EAGLE_COLORS = {
  wing: 0x5a6a78,
  wingOutline: 0x3e4a56,
  feather: 0x3e4a56,
  body: 0x7a8a99,
  bodyOutline: 0x3e4a56,
  head: 0xf2f2f2,
  beak: 0xffc93c,
  beakOutline: 0xb8860b,
  eye: 0xffe066,
  glint: 0xffffff,
  tail: 0x5a6a78,
  talon: 0xffc93c,
  weakened: 0xffffff,
};

export const SOLDIER_COLORS = {
  tunic: 0xb03a2e,
  tunicOutline: 0x6e1f16,
  helmet: 0xc0c6cc,
  helmetOutline: 0x6e7680,
  noseGuard: 0x6e7680,
  face: 0xe8b98a,
  shoulder: 0xc0c6cc,
  spearShaft: 0x8b6f47,
  spearTip: 0xc0c6cc,
  shield: 0x7a5a2e,
  shieldOutline: 0x4a3517,
  shieldBoss: 0xc0c6cc,
  leg: 0x3a3a3f,
};

export const CAPTAIN_COLORS = {
  tunic: 0x7b1e1e,
  tunicOutline: 0xffc93c,
  cape: 0x5e1414,
  helmet: 0xc0c6cc,
  helmetOutline: 0x6e7680,
  noseGuard: 0x6e7680,
  plume: 0xd62828,
  face: 0xe8b98a,
  pauldron: 0xffc93c,
  pauldronOutline: 0xb8860b,
  blade: 0xe8ecf0,
  guard: 0xffc93c,
  handle: 0x8b6f47,
  shield: 0x7a5a2e,
  shieldOutline: 0xffc93c,
  shieldBoss: 0xffc93c,
  leg: 0x3a3a3f,
};

// ---------------------------------------------------------------------------
// Tiny helpers (internal). All inputs are in units of r.
// ---------------------------------------------------------------------------
type G = Phaser.GameObjects.Graphics;
type Pt = [number, number];

function ell(g: G, r: number, x: number, y: number, w: number, h: number): void {
  g.fillEllipse(x * r, y * r, w * r, h * r);
}

function circ(g: G, r: number, x: number, y: number, rad: number): void {
  g.fillCircle(x * r, y * r, rad * r);
}

function tri(g: G, r: number, a: Pt, b: Pt, c: Pt): void {
  g.fillTriangle(a[0] * r, a[1] * r, b[0] * r, b[1] * r, c[0] * r, c[1] * r);
}

function rect(g: G, r: number, x: number, y: number, w: number, h: number): void {
  g.fillRect(x * r, y * r, w * r, h * r);
}

function seg(g: G, r: number, a: Pt, b: Pt): void {
  g.lineBetween(a[0] * r, a[1] * r, b[0] * r, b[1] * r);
}

/** Convert unit points to real points. `flip` = -1 mirrors left/right. */
function scaled(r: number, pts: Pt[], flip: number = 1): { x: number; y: number }[] {
  return pts.map(([x, y]) => ({ x: x * flip * r, y: y * r }));
}

/** White weakened outline: circle radius 1.25r, line width 0.1r. */
function weakenedRing(g: G, r: number, color: number): void {
  g.lineStyle(0.1 * r, color, 1);
  g.strokeCircle(0, 0, 1.25 * r);
}

// ---------------------------------------------------------------------------
// 1. CAVE SPIDER (r = 16)
// ---------------------------------------------------------------------------
export function drawCaveSpider(graphics: G, radius: number, weakened: boolean): void {
  const g = graphics;
  const r = radius;
  const c = CAVE_SPIDER_COLORS;

  // Legs FIRST: 8 lines, 4 per side, from the body edge (0.8r) outward 0.9r.
  // Angles are measured from forward (up).
  g.lineStyle(0.06 * r, c.leg, 1);
  for (const side of [-1, 1]) {
    for (const deg of [30, 70, 110, 150]) {
      const a = (deg * Math.PI) / 180 * side;
      const dx = Math.sin(a);
      const dy = -Math.cos(a);
      g.lineBetween(dx * 0.8 * r, dy * 0.8 * r, dx * 1.7 * r, dy * 1.7 * r);
    }
  }

  // Body
  g.fillStyle(c.body, 1);
  g.fillCircle(0, 0, 0.8 * r);
  g.lineStyle(0.06 * r, c.outline, 1);
  g.strokeCircle(0, 0, 0.8 * r);

  // Back marking
  g.fillStyle(c.marking, 0.8);
  circ(g, r, 0, 0.35, 0.2);

  // Eyes + pupils
  g.fillStyle(c.eye, 1);
  circ(g, r, -0.25, -0.3, 0.12);
  circ(g, r, 0.25, -0.3, 0.12);
  g.fillStyle(c.pupil, 1);
  circ(g, r, -0.25, -0.3, 0.05);
  circ(g, r, 0.25, -0.3, 0.05);

  // Fangs: two white triangles at the front. Bases sit at +-0.15r on y=-0.75r,
  // tips lean in towards the centre line and reach y=-0.95r.
  g.fillStyle(c.fang, 1);
  tri(g, r, [-0.2, -0.75], [-0.1, -0.75], [-0.05, -0.95]);
  tri(g, r, [0.1, -0.75], [0.2, -0.75], [0.05, -0.95]);

  if (weakened) weakenedRing(g, r, c.weakened);
}

// ---------------------------------------------------------------------------
// 2. CAVE LIZARD (r = 18)
// ---------------------------------------------------------------------------
export function drawCaveLizard(graphics: G, radius: number, weakened: boolean): void {
  const g = graphics;
  const r = radius;
  const c = CAVE_LIZARD_COLORS;

  // Tail FIRST: tapered, (0,+0.9r) narrowing to a point at (0,+1.5r)
  g.fillStyle(c.tail, 1);
  tri(g, r, [-0.35, 0.9], [0.35, 0.9], [0, 1.5]);

  // Legs (back features)
  g.fillStyle(c.leg, 1);
  ell(g, r, -0.7, -0.3, 0.25, 0.15);
  ell(g, r, 0.7, -0.3, 0.25, 0.15);
  ell(g, r, -0.7, 0.3, 0.25, 0.15);
  ell(g, r, 0.7, 0.3, 0.25, 0.15);

  // Body
  g.fillStyle(c.body, 1);
  ell(g, r, 0, 0, 1.4, 2.0);
  g.lineStyle(0.06 * r, c.outline, 1);
  g.strokeEllipse(0, 0, 1.4 * r, 2.0 * r);

  // Head
  g.fillStyle(c.body, 1);
  circ(g, r, 0, -0.75, 0.45);

  // Belly
  g.fillStyle(c.belly, 0.5);
  ell(g, r, 0, 0.3, 0.8, 1.0);

  // Eyes + pupils
  g.fillStyle(c.eye, 1);
  circ(g, r, -0.2, -0.85, 0.1);
  circ(g, r, 0.2, -0.85, 0.1);
  g.fillStyle(c.pupil, 1);
  circ(g, r, -0.2, -0.85, 0.04);
  circ(g, r, 0.2, -0.85, 0.04);

  // Crest: 3 triangles along the back (base 0.25r, height 0.2r)
  g.fillStyle(c.crest, 1);
  for (const y of [-0.4, 0.0, 0.4]) {
    tri(g, r, [-0.125, y + 0.1], [0.125, y + 0.1], [0, y - 0.1]);
  }

  if (weakened) weakenedRing(g, r, c.weakened);
}

// ---------------------------------------------------------------------------
// Shared wolf construction (flame wolf and pack leader)
// ---------------------------------------------------------------------------
interface WolfPalette {
  body: number;
  outline: number;
  chest: number;
  dark: number;
  flame: number;
  eye: number;
  pupil: number;
  weakened: number;
}

function drawWolf(g: G, r: number, p: WolfPalette, leader: boolean, crest: number, scar: number): void {
  // Back features FIRST: legs, then tail
  g.fillStyle(p.dark, 1);
  ell(g, r, -0.65, -0.3, 0.22, 0.35);
  ell(g, r, 0.65, -0.3, 0.22, 0.35);
  ell(g, r, -0.65, 0.4, 0.22, 0.35);
  ell(g, r, 0.65, 0.4, 0.22, 0.35);

  // Tail: tapered, (0,+0.9r) to a point at (0,+1.45r); last 0.4r is the tip colour
  g.fillStyle(p.body, 1);
  tri(g, r, [-0.25, 0.9], [0.25, 0.9], [0, 1.45]);
  g.fillStyle(p.flame, 1);
  tri(g, r, [-0.182, 1.05], [0.182, 1.05], [0, 1.45]);

  // Body
  g.fillStyle(p.body, 1);
  ell(g, r, 0, 0, 1.5, 1.9);
  g.lineStyle(0.06 * r, p.outline, 1);
  g.strokeEllipse(0, 0, 1.5 * r, 1.9 * r);

  // Head
  g.fillStyle(p.body, 1);
  circ(g, r, 0, -0.7, 0.5);

  // Chest patch
  g.fillStyle(p.chest, 0.7);
  ell(g, r, 0, 0.2, 0.7, 0.9);

  // Snout (flame wolf only; the boss has crest and scar instead)
  if (!leader) {
    g.fillStyle(p.dark, 0.8);
    ell(g, r, 0, -0.45, 0.35, 0.25);
  }

  // Eyes + pupils
  g.fillStyle(p.eye, 1);
  circ(g, r, -0.2, -0.75, 0.11);
  circ(g, r, 0.2, -0.75, 0.11);
  g.fillStyle(p.pupil, 1);
  circ(g, r, -0.2, -0.75, 0.04);
  circ(g, r, 0.2, -0.75, 0.04);

  // Ears: base 0.3r wide, 0.35r tall. Listed point = centre of the base,
  // tip rises to y-0.35r. Small flame triangle on each tip.
  for (const x of [-0.3, 0.3]) {
    g.fillStyle(p.body, 1);
    tri(g, r, [x - 0.15, -1.05], [x + 0.15, -1.05], [x, -1.4]);
    g.fillStyle(p.flame, 1);
    tri(g, r, [x - 0.07, -1.25], [x + 0.07, -1.25], [x, -1.5]);
  }

  if (leader) {
    // Red mohawk: 5 triangles along the back, base 0.25r, height 0.25r
    g.fillStyle(crest, 1);
    for (const y of [-0.6, -0.3, 0.0, 0.3, 0.6]) {
      tri(g, r, [-0.125, y + 0.125], [0.125, y + 0.125], [0, y - 0.125]);
    }
    // Scar over the left eye
    g.lineStyle(0.05 * r, scar, 1);
    seg(g, r, [-0.35, -0.95], [-0.15, -0.65]);
  }
}

// ---------------------------------------------------------------------------
// 3. FLAME WOLF (r = 20)
// ---------------------------------------------------------------------------
export function drawFlameWolf(graphics: G, radius: number, weakened: boolean): void {
  const c = FLAME_WOLF_COLORS;
  drawWolf(graphics, radius, c, false, 0, 0);
  if (weakened) weakenedRing(graphics, radius, c.weakened);
}

// ---------------------------------------------------------------------------
// 4. WOLF PACK LEADER (r = 26)
// ---------------------------------------------------------------------------
export function drawWolfPackLeader(graphics: G, radius: number, weakened: boolean): void {
  const c = WOLF_LEADER_COLORS;
  drawWolf(graphics, radius, c, true, c.crest, c.scar);
  if (weakened) weakenedRing(graphics, radius, c.weakened);
}

// ---------------------------------------------------------------------------
// 5. STORM EAGLE (r = 20)
// ---------------------------------------------------------------------------
export function drawStormEagle(graphics: G, radius: number, weakened: boolean): void {
  const g = graphics;
  const r = radius;
  const c = STORM_EAGLE_COLORS;

  // Wing outline in units of r for the LEFT wing; mirrored for the right.
  // Spans out to +-1.7r, swept slightly back, scalloped trailing edge.
  const wing: Pt[] = [
    [-0.4, -0.4],
    [-1.1, -0.35],
    [-1.7, -0.05],
    [-1.55, 0.35],
    [-1.25, 0.3],
    [-1.2, 0.65],
    [-0.85, 0.5],
    [-0.7, 0.8],
    [-0.4, 0.5],
  ];
  // Three feather lines per wing
  const feathers: Array<[Pt, Pt]> = [
    [[-0.6, -0.15], [-1.55, 0.05]],
    [[-0.6, 0.1], [-1.4, 0.25]],
    [[-0.6, 0.3], [-1.1, 0.5]],
  ];

  // Back features FIRST: wings, tail feathers
  for (const flip of [1, -1]) {
    const pts = scaled(r, wing, flip);
    g.fillStyle(c.wing, 1);
    g.fillPoints(pts, true);
    g.lineStyle(0.05 * r, c.wingOutline, 1);
    g.strokePoints(pts, true);

    g.lineStyle(0.04 * r, c.feather, 1);
    for (const [a, b] of feathers) {
      g.lineBetween(a[0] * flip * r, a[1] * r, b[0] * flip * r, b[1] * r);
    }
  }

  // Tail feathers: 3 triangles, base 0.2r, height 0.35r, pointing down.
  // Listed positions are the feather centres; bases tuck behind the body.
  g.fillStyle(c.tail, 1);
  for (const [x, y] of [[-0.25, 0.95], [0, 1.05], [0.25, 0.95]] as Pt[]) {
    tri(g, r, [x - 0.1, y - 0.25], [x + 0.1, y - 0.25], [x, y + 0.1]);
  }

  // Body
  g.fillStyle(c.body, 1);
  ell(g, r, 0, 0, 1.2, 1.6);
  g.lineStyle(0.06 * r, c.bodyOutline, 1);
  g.strokeEllipse(0, 0, 1.2 * r, 1.6 * r);

  // Head
  g.fillStyle(c.head, 1);
  circ(g, r, 0, -0.7, 0.4);

  // Eyes + glints
  g.fillStyle(c.eye, 1);
  circ(g, r, -0.18, -0.75, 0.09);
  circ(g, r, 0.18, -0.75, 0.09);
  g.fillStyle(c.glint, 1);
  circ(g, r, -0.18 + 0.025, -0.75 - 0.025, 0.03);
  circ(g, r, 0.18 + 0.025, -0.75 - 0.025, 0.03);

  // Beak: yellow triangle pointing up, base 0.3r wide, 0.3r tall
  g.fillStyle(c.beak, 1);
  tri(g, r, [-0.15, -1.05], [0.15, -1.05], [0, -1.35]);
  g.lineStyle(0.04 * r, c.beakOutline, 1);
  g.strokeTriangle(-0.15 * r, -1.05 * r, 0.15 * r, -1.05 * r, 0, -1.35 * r);

  // Talons: two small yellow claws under the body
  g.fillStyle(c.talon, 1);
  for (const x of [-0.25, 0.25]) {
    tri(g, r, [x - 0.07, 0.76], [x + 0.07, 0.76], [x, 0.98]);
  }

  // Note: the weakened ring is 1.25r per spec, so it sits inside the wingtips.
  if (weakened) weakenedRing(g, r, c.weakened);
}

// ---------------------------------------------------------------------------
// Shared human head: helmet, face and nose guard (soldier + captain)
// ---------------------------------------------------------------------------
function drawHumanHead(
  g: G,
  r: number,
  helmetRadius: number,
  helmet: number,
  helmetOutline: number,
  face: number,
  noseGuard: number
): void {
  // Helmet
  g.fillStyle(helmet, 1);
  g.fillCircle(0, -0.6 * r, helmetRadius * r);
  g.lineStyle(0.05 * r, helmetOutline, 1);
  g.strokeCircle(0, -0.6 * r, helmetRadius * r);

  // Face: small skin ellipse under the helmet, drawn on top so it shows
  g.fillStyle(face, 1);
  ell(g, r, 0, -0.3, 0.4, 0.25);

  // Nose guard
  g.lineStyle(0.05 * r, noseGuard, 1);
  seg(g, r, [0, -0.6], [0, -0.25]);
}

// ---------------------------------------------------------------------------
// 6. HUMAN SOLDIER (r = 18). Dies normally: the weakened flag is ignored.
// ---------------------------------------------------------------------------
export function drawHumanSoldier(graphics: G, radius: number, _weakened: boolean): void {
  const g = graphics;
  const r = radius;
  const c = SOLDIER_COLORS;

  // Legs (back features)
  g.fillStyle(c.leg, 1);
  ell(g, r, -0.25, 0.85, 0.2, 0.3);
  ell(g, r, 0.25, 0.85, 0.2, 0.3);

  // Tunic
  g.fillStyle(c.tunic, 1);
  ell(g, r, 0, 0, 1.1, 1.5);
  g.lineStyle(0.06 * r, c.tunicOutline, 1);
  g.strokeEllipse(0, 0, 1.1 * r, 1.5 * r);

  // Shoulders
  g.fillStyle(c.shoulder, 1);
  circ(g, r, -0.55, -0.2, 0.25);
  circ(g, r, 0.55, -0.2, 0.25);

  // Helmet, face, nose guard
  drawHumanHead(g, r, 0.45, c.helmet, c.helmetOutline, c.face, c.noseGuard);

  // Spear (right side): wooden shaft + steel tip
  g.lineStyle(0.06 * r, c.spearShaft, 1);
  seg(g, r, [0.7, -1.2], [0.7, 1.2]);
  g.fillStyle(c.spearTip, 1);
  tri(g, r, [0.63, -1.2], [0.77, -1.2], [0.7, -1.45]);

  // Shield (left side) + centre boss
  g.fillStyle(c.shield, 1);
  ell(g, r, -0.65, 0.2, 0.5, 0.8);
  g.lineStyle(0.04 * r, c.shieldOutline, 1);
  g.strokeEllipse(-0.65 * r, 0.2 * r, 0.5 * r, 0.8 * r);
  g.fillStyle(c.shieldBoss, 1);
  circ(g, r, -0.65, 0.2, 0.08);
}

// ---------------------------------------------------------------------------
// 7. HUMAN CAPTAIN (r = 24). Dies normally: the weakened flag is ignored.
// ---------------------------------------------------------------------------
export function drawHumanCaptain(graphics: G, radius: number, _weakened: boolean): void {
  const g = graphics;
  const r = radius;
  const c = CAPTAIN_COLORS;

  // Cape FIRST: from the shoulders (+-0.7r, -0.3r) widening to (+-0.9r, +1.3r)
  g.fillStyle(c.cape, 1);
  g.fillPoints(
    scaled(r, [
      [-0.7, -0.3],
      [0.7, -0.3],
      [0.9, 1.3],
      [-0.9, 1.3],
    ]),
    true
  );

  // Legs
  g.fillStyle(c.leg, 1);
  ell(g, r, -0.25, 0.85, 0.2, 0.3);
  ell(g, r, 0.25, 0.85, 0.2, 0.3);

  // Tunic with gold outline
  g.fillStyle(c.tunic, 1);
  ell(g, r, 0, 0, 1.1, 1.5);
  g.lineStyle(0.08 * r, c.tunicOutline, 1);
  g.strokeEllipse(0, 0, 1.1 * r, 1.5 * r);

  // Gold pauldrons
  g.fillStyle(c.pauldron, 1);
  circ(g, r, -0.6, -0.2, 0.3);
  circ(g, r, 0.6, -0.2, 0.3);
  g.lineStyle(0.04 * r, c.pauldronOutline, 1);
  g.strokeCircle(-0.6 * r, -0.2 * r, 0.3 * r);
  g.strokeCircle(0.6 * r, -0.2 * r, 0.3 * r);

  // Helmet (radius 0.5r), face, nose guard
  drawHumanHead(g, r, 0.5, c.helmet, c.helmetOutline, c.face, c.noseGuard);

  // Red plume: feather shape rising from (0,-1.0r) to (0,-1.5r), 0.25r wide
  g.fillStyle(c.plume, 1);
  ell(g, r, 0, -1.25, 0.25, 0.5);

  // Sword (right side). The blade ends at the guard; the handle runs below it.
  g.fillStyle(c.blade, 1);
  rect(g, r, 0.75 - 0.06, -1.1, 0.12, 1.7); // blade, y -1.1r to +0.6r
  tri(g, r, [0.69, -1.1], [0.81, -1.1], [0.75, -1.3]); // blade point
  g.fillStyle(c.guard, 1);
  rect(g, r, 0.75 - 0.25, 0.6, 0.5, 0.08); // gold guard, 0.5r x 0.08r
  g.fillStyle(c.handle, 1);
  rect(g, r, 0.75 - 0.04, 0.68, 0.08, 0.3); // handle
  g.fillStyle(c.guard, 1);
  circ(g, r, 0.75, 1.0, 0.07); // pommel

  // Shield (left side, bigger) with gold rim and boss
  g.fillStyle(c.shield, 1);
  ell(g, r, -0.7, 0.2, 0.6, 0.9);
  g.lineStyle(0.05 * r, c.shieldOutline, 1);
  g.strokeEllipse(-0.7 * r, 0.2 * r, 0.6 * r, 0.9 * r);
  g.fillStyle(c.shieldBoss, 1);
  circ(g, r, -0.7, 0.2, 0.1);
}
