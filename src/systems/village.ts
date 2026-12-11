import Phaser from 'phaser';
/**
 * SLIME TO DEMON LORD - Village art, 3 growth tiers (Team T1, Game Jam Hyderabad 2026)
 * Theme: SMALL BEGINNINGS
 *
 * Save as src/systems/village.ts.
 *
 * Tier 1 CAMP    (1 named follower):  campfire, 2 tents, 1 banner, dirt patch.
 * Tier 2 VILLAGE (3 named followers): campfire + tents stay; adds 3 huts, a well,
 *                                     a fence ring, 4 banners, 4 torches.
 * Tier 3 TOWN    (Demon Lord Seed OR all 6 named): the village grows: 5 huts
 *                                     (scale 1.2), a great hall, a market stall,
 *                                     a stone path, 6 gold-trimmed banners,
 *                                     6 torches.
 *
 * Every building function draws centred on (x, y) and uses `scale` for every
 * size. Exceptions that follow the spec: banners and torches are anchored at
 * the BASE of their pole, drawFenceRing takes a radius, and drawStonePath
 * takes two end points.
 *
 * Layer order in every function: soft ground shadow (alpha 0.3) -> base ->
 * roof -> details -> glow last.
 *
 * Composite layout (offsets from the village centre, scale 1):
 *   campfire (0,0)  tents (-70,-25) (70,-25)  well (95,40)
 *   huts, tier 2: (-250,100) (250,100) (0,-220)
 *   huts, tier 3 adds: (-200,-150) (200,-150)
 *   great hall (0,150)  market stall (-140,160)
 *   fence ring radius 250 with gates N, E, W, S
 * In the finale zone the centre is (800, 600), so these line up with the
 * five hut obstacles in the zone layouts file.
 *
 * Only Phaser Graphics primitives. No images, emoji or URLs.
 */

// ---------------------------------------------------------------------------
// Growth rules
// ---------------------------------------------------------------------------
export const VILLAGE_TIERS = {
  camp: { followers: 1 },
  village: { followers: 3 },
  town: { followers: 6, orSeed: true },
};

// ---------------------------------------------------------------------------
// Exact colours per tier
// ---------------------------------------------------------------------------
export const VILLAGE_COLORS = {
  camp: {
    shadow: 0x000000,
    dirt: 0x6b4a2f,
    stone: 0x8a8a92,
    log: 0x6b4a2f,
    flame: 0xff7a29,
    flameCore: 0xffc93c,
    glow: 0xff9f1c,
    tent: 0x8b6f47,
    tentOutline: 0x5e3410,
    tentDoor: 0x3a2a1a,
    bedroll: 0x4fb3e8,
    pole: 0x6b4a2f,
    flag: 0x4fb3e8,
  },
  village: {
    shadow: 0x000000,
    hutBase: 0xc9a86a,
    hutOutline: 0x6b4a2f,
    roof: 0x8b6f47,
    roofOutline: 0x5e3410,
    door: 0x3a2a1a,
    windowLight: 0xffc93c,
    chimney: 0x8a8a92,
    smoke: 0xe8e8e8,
    wellStone: 0x8a8a92,
    wellOutline: 0x5e5e66,
    water: 0x4fb3e8,
    wood: 0x6b4a2f,
    wellRoof: 0x8b6f47,
    fence: 0x6b4a2f,
    bannerGold: 0xffc93c,
    bannerRed: 0xb03a2e,
    torchFlame: 0xff9f1c,
    torchCore: 0xffc93c,
    torchGlow: 0xff9f1c,
  },
  town: {
    shadow: 0x000000,
    gold: 0xffc93c,
    hallStone: 0x8a8a92,
    hallOutline: 0x5e5e66,
    hallRoof: 0x8b6f47,
    hallRoofOutline: 0x5e3410,
    hallDoor: 0x3a2a1a,
    windowLight: 0xffc93c,
    stallCounter: 0x6b4a2f,
    awningGold: 0xffc93c,
    awningRed: 0xb03a2e,
    crate: 0x8b6f47,
    fruitRed: 0xff3b30,
    fruitGold: 0xffc93c,
    fruitGreen: 0x4caf50,
    path: 0x5e5480,
    burst: 0xffc93c,
  },
};

const CAMP = VILLAGE_COLORS.camp;
const VIL = VILLAGE_COLORS.village;
const TOWN = VILLAGE_COLORS.town;

// ---------------------------------------------------------------------------
// Drawing helper (internal): every coordinate and size is multiplied by `s`
// and offset by (x, y), so all measurements below are pixels at scale 1.
// ---------------------------------------------------------------------------
type G = Phaser.GameObjects.Graphics;
type Pt = [number, number];

function brush(g: G, x: number, y: number, s: number) {
  const pts = (list: Pt[]) => list.map(([px, py]) => ({ x: x + px * s, y: y + py * s }));
  return {
    fill: (color: number, alpha: number = 1) => g.fillStyle(color, alpha),
    stroke: (width: number, color: number, alpha: number = 1) =>
      g.lineStyle(width * s, color, alpha),
    ell: (cx: number, cy: number, w: number, h: number) =>
      g.fillEllipse(x + cx * s, y + cy * s, w * s, h * s),
    circ: (cx: number, cy: number, r: number) => g.fillCircle(x + cx * s, y + cy * s, r * s),
    sCirc: (cx: number, cy: number, r: number) => g.strokeCircle(x + cx * s, y + cy * s, r * s),
    rect: (cx: number, cy: number, w: number, h: number) =>
      g.fillRect(x + (cx - w / 2) * s, y + (cy - h / 2) * s, w * s, h * s),
    sRect: (cx: number, cy: number, w: number, h: number) =>
      g.strokeRect(x + (cx - w / 2) * s, y + (cy - h / 2) * s, w * s, h * s),
    tri: (ax: number, ay: number, bx: number, by: number, cx: number, cy: number) =>
      g.fillTriangle(x + ax * s, y + ay * s, x + bx * s, y + by * s, x + cx * s, y + cy * s),
    sTri: (ax: number, ay: number, bx: number, by: number, cx: number, cy: number) =>
      g.strokeTriangle(x + ax * s, y + ay * s, x + bx * s, y + by * s, x + cx * s, y + cy * s),
    line: (x1: number, y1: number, x2: number, y2: number) =>
      g.lineBetween(x + x1 * s, y + y1 * s, x + x2 * s, y + y2 * s),
    poly: (list: Pt[]) => g.fillPoints(pts(list), true),
    sPoly: (list: Pt[]) => g.strokePoints(pts(list), true),
    /** Rectangle rotated by `ang` radians around its centre. */
    rotRect: (cx: number, cy: number, w: number, h: number, ang: number) => {
      const c = Math.cos(ang);
      const sn = Math.sin(ang);
      const corners: Pt[] = [
        [-w / 2, -h / 2],
        [w / 2, -h / 2],
        [w / 2, h / 2],
        [-w / 2, h / 2],
      ];
      g.fillPoints(
        corners.map(([px, py]) => ({
          x: x + (cx + px * c - py * sn) * s,
          y: y + (cy + px * sn + py * c) * s,
        })),
        true
      );
    },
    /** Upright teardrop: round bottom sitting on baseY, point `h` above it, `w` wide. */
    teardrop: (cx: number, baseY: number, w: number, h: number) => {
      const r = w / 2;
      const centreY = baseY - r;
      const list: Pt[] = [[cx, baseY - h]];
      for (let a = -30; a <= 210; a += 20) {
        const rad = (a * Math.PI) / 180;
        list.push([cx + r * Math.cos(rad), centreY + r * Math.sin(rad)]);
      }
      g.fillPoints(pts(list), true);
    },
  };
}

type Brush = ReturnType<typeof brush>;

/** Soft dark ellipse under a building, alpha 0.3. */
function shadow(b: Brush, cx: number, cy: number, w: number, h: number): void {
  b.fill(CAMP.shadow, 0.3);
  b.ell(cx, cy, w, h);
}

// ---------------------------------------------------------------------------
// CAMPFIRE
// ---------------------------------------------------------------------------
export function drawCampfire(graphics: G, x: number, y: number, scale: number): void {
  const b = brush(graphics, x, y, scale);

  shadow(b, 0, 6, 50, 22);

  // Ring of 8 grey stones, radius 4, laid out on a circle of radius 12
  b.fill(CAMP.stone, 1);
  for (let i = 0; i < 8; i++) {
    const a = (i * Math.PI * 2) / 8;
    b.circ(Math.cos(a) * 12, Math.sin(a) * 12, 4);
  }

  // 3 crossed logs, each 16 long and 3 wide
  b.fill(CAMP.log, 1);
  for (let i = 0; i < 3; i++) {
    b.rotRect(0, 0, 16, 3, (i * Math.PI) / 3);
  }

  // Flame: teardrop 14 tall, 10 wide, with a gold core 8 tall, 6 wide
  b.fill(CAMP.flame, 1);
  b.teardrop(0, -1, 10, 14);
  b.fill(CAMP.flameCore, 1);
  b.teardrop(0, -1, 6, 8);

  // Warm glow last: radius 40, alpha 0.12
  b.fill(CAMP.glow, 0.12);
  b.circ(0, -4, 40);
}

// ---------------------------------------------------------------------------
// TENT (with its bedroll)
// ---------------------------------------------------------------------------
export function drawTent(graphics: G, x: number, y: number, scale: number): void {
  const b = brush(graphics, x, y, scale);

  shadow(b, 6, 14, 54, 16);

  // Cloth triangle: base 36 wide, height 30
  b.fill(CAMP.tent, 1);
  b.tri(0, -15, -18, 15, 18, 15);
  b.stroke(2, CAMP.tentOutline);
  b.sTri(0, -15, -18, 15, 18, 15);

  // Dark door triangle: 10 wide, 12 tall, at the base
  b.fill(CAMP.tentDoor, 1);
  b.tri(0, 3, -5, 15, 5, 15);

  // Bedroll beside the tent: 16 long, 6 wide, alpha 0.8
  b.fill(CAMP.bedroll, 0.8);
  b.rect(30, 11, 16, 6);
}

// ---------------------------------------------------------------------------
// BANNER (Tier 2 and Tier 3). x, y = base of the pole.
// ---------------------------------------------------------------------------
function bannerImpl(g: G, x: number, y: number, s: number, color: number, trim: boolean): void {
  const b = brush(g, x, y, s);
  const isGold = color === VIL.bannerGold;

  shadow(b, 0, 2, 16, 6);

  // Pole: (0,0) to (0,-70), width 3
  b.stroke(3, VIL.wood);
  b.line(0, 0, 0, -70);

  // Cloth: 24 wide, 36 tall, hanging from the top of the pole
  b.fill(color, 1);
  b.rect(0, -52, 24, 36);

  // Gold trim border (town banners)
  if (trim) {
    b.stroke(2, TOWN.gold);
    b.sRect(0, -52, 24, 36);
  }

  // Emblem dot: gold on red, red on gold
  b.fill(isGold ? VIL.bannerRed : VIL.bannerGold, 1);
  b.circ(0, -52, 3);
}

export function drawBanner(
  graphics: G,
  x: number,
  y: number,
  scale: number,
  color: number
): void {
  bannerImpl(graphics, x, y, scale, color, false);
}

/** Tier 1 camp banner: 60 tall pole with a small blue flag. */
function campBanner(g: G, x: number, y: number, s: number): void {
  const b = brush(g, x, y, s);
  shadow(b, 0, 2, 16, 6);
  b.stroke(3, CAMP.pole);
  b.line(0, 0, 0, -60);
  b.fill(CAMP.flag, 1);
  b.tri(0, -60, 20, -54, 0, -48); // 20 wide, 12 tall
}

// ---------------------------------------------------------------------------
// HUT (Tier 2 and Tier 3)
// ---------------------------------------------------------------------------
function hutImpl(g: G, x: number, y: number, s: number, goldTrim: boolean): void {
  const b = brush(g, x, y, s);

  shadow(b, 4, 12, 86, 66);

  // Base: circle radius 30
  b.fill(VIL.hutBase, 1);
  b.circ(0, 0, 30);
  b.stroke(2, VIL.hutOutline);
  b.sCirc(0, 0, 30);

  // Thatched roof: circle radius 34, with thatch lines running to the edge
  b.fill(VIL.roof, 1);
  b.circ(0, 0, 34);
  b.stroke(2, VIL.roofOutline);
  b.sCirc(0, 0, 34);
  b.stroke(1, VIL.roofOutline);
  for (let i = 0; i < 8; i++) {
    const a = (i * Math.PI * 2) / 8;
    b.line(Math.cos(a) * 8, Math.sin(a) * 8, Math.cos(a) * 32, Math.sin(a) * 32);
  }

  // Gold trim ring around the roof edge (some town huts)
  if (goldTrim) {
    b.stroke(2, TOWN.gold);
    b.sCirc(0, 0, 33);
  }

  // Door: 12 wide, 16 tall, at the bottom of the hut
  b.fill(VIL.door, 1);
  b.rect(0, 26, 12, 16);

  // Chimney: 6 wide, 10 tall, on the roof edge, with 3 smoke dots
  b.fill(VIL.chimney, 1);
  b.rect(18, -24, 6, 10);
  b.fill(VIL.smoke, 0.6);
  b.circ(18, -34, 2);
  b.circ(21, -40, 2);
  b.circ(17, -46, 2);

  // Window: warm light, radius 4
  b.fill(VIL.windowLight, 1);
  b.circ(-20, -4, 4);

  // Window glow last: radius 10, alpha 0.2
  b.fill(VIL.windowLight, 0.2);
  b.circ(-20, -4, 10);
}

export function drawHut(graphics: G, x: number, y: number, scale: number): void {
  hutImpl(graphics, x, y, scale, false);
}

// ---------------------------------------------------------------------------
// WELL
// ---------------------------------------------------------------------------
export function drawWell(graphics: G, x: number, y: number, scale: number): void {
  const b = brush(graphics, x, y, scale);

  shadow(b, 3, 8, 50, 30);

  // Stone ring radius 20, water radius 12, alpha 0.8
  b.fill(VIL.wellStone, 1);
  b.circ(0, 0, 20);
  b.stroke(2, VIL.wellOutline);
  b.sCirc(0, 0, 20);
  b.fill(VIL.water, 0.8);
  b.circ(0, 0, 12);

  // Two wooden posts and a small triangle roof above the well
  b.fill(VIL.wood, 1);
  b.rect(-17, -17, 4, 14);
  b.rect(17, -17, 4, 14);
  b.fill(VIL.wellRoof, 1);
  b.tri(-22, -24, 22, -24, 0, -40);
  b.stroke(1, VIL.wood);
  b.sTri(-22, -24, 22, -24, 0, -40);

  // Bucket on a rope: 6 wide, 5 tall
  b.stroke(1, VIL.wood);
  b.line(0, -24, 0, -19);
  b.fill(VIL.wood, 1);
  b.rect(0, -16.5, 6, 5);
}

// ---------------------------------------------------------------------------
// FENCE RING: posts every 40 px, 2 rails, gaps at N, E, W, S
// ---------------------------------------------------------------------------
export function drawFenceRing(graphics: G, x: number, y: number, radius: number): void {
  const g = graphics;
  const b = brush(g, x, y, 1);

  const count = Math.max(8, Math.round((2 * Math.PI * radius) / 40));
  const gapHalfWidth = 50; // gates are 100 px wide
  const gapHalfAngle = Math.asin(Math.min(1, gapHalfWidth / radius));

  // Is an angle inside one of the four gates (N, E, W, S)?
  const inGate = (a: number): boolean => {
    for (let k = 0; k < 4; k++) {
      let d = Math.abs(a - (k * Math.PI) / 2) % (Math.PI * 2);
      if (d > Math.PI) d = Math.PI * 2 - d;
      if (d < gapHalfAngle) return true;
    }
    return false;
  };

  const posts: Array<{ a: number; px: number; py: number; ok: boolean }> = [];
  for (let i = 0; i < count; i++) {
    const a = (i * Math.PI * 2) / count;
    posts.push({
      a,
      px: Math.cos(a) * radius,
      py: Math.sin(a) * radius,
      ok: !inGate(a),
    });
  }

  // Two rails between neighbouring posts (skipped across gates)
  b.stroke(1.5, VIL.fence);
  for (let i = 0; i < count; i++) {
    const p = posts[i];
    const q = posts[(i + 1) % count];
    if (!p.ok || !q.ok) continue;
    for (const off of [-2.5, 2.5]) {
      const kp = (radius + off) / radius;
      b.line(p.px * kp, p.py * kp, q.px * kp, q.py * kp);
    }
  }

  // Posts: 4 wide, 10 tall, turned to follow the ring
  b.fill(VIL.fence, 1);
  for (const p of posts) {
    if (!p.ok) continue;
    b.rotRect(p.px, p.py, 4, 10, p.a);
  }
}

// ---------------------------------------------------------------------------
// TORCH. x, y = base of the pole.
// ---------------------------------------------------------------------------
export function drawTorch(graphics: G, x: number, y: number, scale: number): void {
  const b = brush(graphics, x, y, scale);

  shadow(b, 0, 2, 12, 5);

  // Pole: (0,0) to (0,-40), width 3
  b.stroke(3, VIL.wood);
  b.line(0, 0, 0, -40);

  // Flame: teardrop 10 tall, 7 wide, gold core 6 tall, 4 wide
  b.fill(VIL.torchFlame, 1);
  b.teardrop(0, -40, 7, 10);
  b.fill(VIL.torchCore, 1);
  b.teardrop(0, -40, 4, 6);

  // Warm glow last: radius 50, alpha 0.12
  b.fill(VIL.torchGlow, 0.12);
  b.circ(0, -45, 50);
}

// ---------------------------------------------------------------------------
// GREAT HALL (Tier 3) - the biggest building in the game
// ---------------------------------------------------------------------------
export function drawGreatHall(graphics: G, x: number, y: number, scale: number): void {
  const b = brush(graphics, x, y, scale);

  shadow(b, 8, 42, 150, 34);

  // Base: stone rectangle 120 x 80
  b.fill(TOWN.hallStone, 1);
  b.rect(0, 0, 120, 80);
  b.stroke(3, TOWN.hallOutline);
  b.sRect(0, 0, 120, 80);

  // Roof: triangle, base 130 wide, 50 tall, sitting on the upper wall
  b.fill(TOWN.hallRoof, 1);
  b.tri(0, -70, -65, -20, 65, -20);
  b.stroke(2, TOWN.hallRoofOutline);
  b.sTri(0, -70, -65, -20, 65, -20);

  // Gold trim along the roof edge
  b.stroke(2, TOWN.gold);
  b.line(0, -70, -65, -20);
  b.line(0, -70, 65, -20);
  b.line(-65, -20, 65, -20);

  // Big door: 20 wide, 28 tall, centre of the base, with a gold handle dot
  b.fill(TOWN.hallDoor, 1);
  b.rect(0, 26, 20, 28);
  b.fill(TOWN.gold, 1);
  b.circ(6, 26, 1.5);

  // Two windows, radius 5, either side of the door
  b.fill(TOWN.windowLight, 1);
  b.circ(-28, 14, 5);
  b.circ(28, 14, 5);

  // Flag: pole 30 tall on the roof peak, gold triangle 24 wide, 14 tall
  b.stroke(2, VIL.wood);
  b.line(0, -70, 0, -100);
  b.fill(TOWN.gold, 1);
  b.tri(0, -100, 24, -93, 0, -86);

  // Window glow last: radius 12, alpha 0.2
  b.fill(TOWN.windowLight, 0.2);
  b.circ(-28, 14, 12);
  b.circ(28, 14, 12);
}

// ---------------------------------------------------------------------------
// MARKET STALL (Tier 3)
// ---------------------------------------------------------------------------
export function drawMarketStall(graphics: G, x: number, y: number, scale: number): void {
  const b = brush(graphics, x, y, scale);

  shadow(b, 6, 14, 72, 22);

  // Counter: 40 x 16
  b.fill(TOWN.stallCounter, 1);
  b.rect(0, 6, 40, 16);

  // Two crates beside the stall: 10 x 10
  b.fill(TOWN.crate, 1);
  b.rect(30, 9, 10, 10);
  b.rect(30, -2, 10, 10);

  // Striped awning above: 44 x 12, 4 stripes, alternating gold and red
  for (let i = 0; i < 4; i++) {
    b.fill(i % 2 === 0 ? TOWN.awningGold : TOWN.awningRed, 1);
    b.rect(-16.5 + i * 11, -8, 11, 12);
  }

  // Three fruit dots on the counter, radius 2
  b.fill(TOWN.fruitRed, 1);
  b.circ(-8, 6, 2);
  b.fill(TOWN.fruitGold, 1);
  b.circ(0, 6, 2);
  b.fill(TOWN.fruitGreen, 1);
  b.circ(8, 6, 2);
}

// ---------------------------------------------------------------------------
// STONE PATH: one segment between two points, rounded ends, alpha 0.8
// ---------------------------------------------------------------------------
export function drawStonePath(
  graphics: G,
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  width: number
): void {
  const g = graphics;
  const half = width / 2;
  const theta = Math.atan2(y2 - y1, x2 - x1);

  // One convex "stadium" polygon, so the alpha never doubles up where
  // the ends overlap the body.
  const points: Array<{ x: number; y: number }> = [];
  for (let i = 0; i <= 10; i++) {
    const a = theta - Math.PI / 2 + (Math.PI * i) / 10;
    points.push({ x: x2 + Math.cos(a) * half, y: y2 + Math.sin(a) * half });
  }
  for (let i = 0; i <= 10; i++) {
    const a = theta + Math.PI / 2 + (Math.PI * i) / 10;
    points.push({ x: x1 + Math.cos(a) * half, y: y1 + Math.sin(a) * half });
  }

  g.fillStyle(TOWN.path, 0.8);
  g.fillPoints(points, true);
}

// ---------------------------------------------------------------------------
// Composite pieces (internal)
// ---------------------------------------------------------------------------
interface Piece {
  y: number; // draw order: smaller y is drawn first (further back)
  draw: () => void;
}

function drawSorted(pieces: Piece[]): void {
  pieces.sort((a, b) => a.y - b.y);
  for (const p of pieces) p.draw();
}

// ---------------------------------------------------------------------------
// TIER 1 - CAMP: campfire, 2 tents, 1 banner, dirt patch
// ---------------------------------------------------------------------------
export function drawCamp(graphics: G, x: number, y: number): void {
  const g = graphics;

  // Dirt patch under the camp: ellipse radius 60, alpha 0.4
  g.fillStyle(CAMP.dirt, 0.4);
  g.fillEllipse(x, y + 6, 120, 84);

  drawSorted([
    { y: -38, draw: () => campBanner(g, x, y - 38, 1) },
    { y: -12, draw: () => drawTent(g, x - 48, y - 12, 1) },
    { y: -12.1, draw: () => drawTent(g, x + 48, y - 12, 1) },
    { y: 0, draw: () => drawCampfire(g, x, y, 1) },
  ]);
}

// ---------------------------------------------------------------------------
// TIER 2 - VILLAGE: campfire and tents stay; 3 huts, well, fence ring,
// 4 banners, 4 torches grow around them.
// ---------------------------------------------------------------------------
const BANNER_COLORS = [VIL.bannerGold, VIL.bannerRed, VIL.bannerGold, VIL.bannerRed];

export function drawVillage(graphics: G, x: number, y: number): void {
  const g = graphics;

  // Ground first: dirt patch and the fence ring
  g.fillStyle(CAMP.dirt, 0.4);
  g.fillEllipse(x, y + 10, 190, 130);
  drawFenceRing(g, x, y, 250);

  const pieces: Piece[] = [];
  pieces.push({ y: 0, draw: () => drawCampfire(g, x, y, 1) });
  pieces.push({ y: -25, draw: () => drawTent(g, x - 70, y - 25, 1) });
  pieces.push({ y: -25.1, draw: () => drawTent(g, x + 70, y - 25, 1) });
  pieces.push({ y: 40, draw: () => drawWell(g, x + 95, y + 40, 1) });

  // 3 huts
  for (const [hx, hy] of [
    [-250, 100],
    [250, 100],
    [0, -220],
  ] as Pt[]) {
    pieces.push({ y: hy, draw: () => drawHut(g, x + hx, y + hy, 1) });
  }

  // 4 banners, alternating gold and red
  const banners: Pt[] = [
    [-130, -100],
    [130, -100],
    [-140, 100],
    [140, 100],
  ];
  banners.forEach(([bx, by], i) => {
    pieces.push({ y: by, draw: () => drawBanner(g, x + bx, y + by, 1, BANNER_COLORS[i]) });
  });

  // 4 torches inside the fence, one at each gate
  for (const [tx, ty] of [
    [0, -235],
    [235, 0],
    [-235, 0],
    [0, 235],
  ] as Pt[]) {
    pieces.push({ y: ty, draw: () => drawTorch(g, x + tx, y + ty, 1) });
  }

  drawSorted(pieces);
}

// ---------------------------------------------------------------------------
// TIER 3 - TOWN: the village, grown. 5 huts (scale 1.2, two with gold trim),
// great hall, market stall, stone path, 6 gold-trimmed banners, 6 torches.
// The well, fence ring, campfire and tents all stay.
// ---------------------------------------------------------------------------
export function drawTown(graphics: G, x: number, y: number): void {
  const g = graphics;

  // Ground first: dirt patch, stone path (north gate to the village centre), fence
  g.fillStyle(CAMP.dirt, 0.4);
  g.fillEllipse(x, y + 10, 190, 130);
  drawStonePath(g, x, y - 300, x, y, 80);
  drawFenceRing(g, x, y, 250);

  const pieces: Piece[] = [];
  pieces.push({ y: 0, draw: () => drawCampfire(g, x, y, 1) });
  pieces.push({ y: -25, draw: () => drawTent(g, x - 70, y - 25, 1) });
  pieces.push({ y: -25.1, draw: () => drawTent(g, x + 70, y - 25, 1) });
  pieces.push({ y: 40, draw: () => drawWell(g, x + 95, y + 40, 1) });

  // 5 huts at scale 1.2. The first 3 are the village's huts, grown. Two get gold trim.
  const huts: Array<[number, number, boolean]> = [
    [-250, 100, false],
    [250, 100, false],
    [0, -220, true],
    [-200, -150, false],
    [200, -150, true],
  ];
  for (const [hx, hy, trim] of huts) {
    pieces.push({ y: hy, draw: () => hutImpl(g, x + hx, y + hy, 1.2, trim) });
  }

  // Great hall and market stall
  pieces.push({ y: 150, draw: () => drawGreatHall(g, x, y + 150, 1) });
  pieces.push({ y: 160, draw: () => drawMarketStall(g, x - 140, y + 160, 1) });

  // 6 banners with gold trim, alternating gold and red
  const banners: Pt[] = [
    [-130, -100],
    [130, -100],
    [-140, 100],
    [140, 100],
    [-200, -20],
    [200, -20],
  ];
  banners.forEach(([bx, by], i) => {
    pieces.push({
      y: by,
      draw: () =>
        bannerImpl(g, x + bx, y + by, 1, i % 2 === 0 ? VIL.bannerGold : VIL.bannerRed, true),
    });
  });

  // 6 torches: 4 at the gates, 2 more at the great hall entrance
  for (const [tx, ty] of [
    [0, -235],
    [235, 0],
    [-235, 0],
    [0, 235],
    [-45, 200],
    [45, 200],
  ] as Pt[]) {
    pieces.push({ y: ty, draw: () => drawTorch(g, x + tx, y + ty, 1) });
  }

  drawSorted(pieces);
}

// ---------------------------------------------------------------------------
// TIER TRANSITION BURST. progress 0..1 over 0.5 seconds. x, y = village centre.
// ---------------------------------------------------------------------------
export function drawUpgradeBurst(
  graphics: G,
  x: number,
  y: number,
  progress: number
): void {
  const g = graphics;
  const p = Math.max(0, Math.min(1, progress));

  // Ground ring first: radius 10 -> 100, width 4, alpha 0.9 -> 0
  g.lineStyle(4, TOWN.burst, 0.9 * (1 - p));
  g.strokeCircle(x, y, 10 + 90 * p);

  // 12 gold particles, radius 3, bursting from 0 to 80 and fading out
  g.fillStyle(TOWN.burst, 1 - p);
  const dist = 80 * p;
  for (let i = 0; i < 12; i++) {
    const a = (i * Math.PI * 2) / 12;
    g.fillCircle(x + Math.cos(a) * dist, y + Math.sin(a) * dist, 3);
  }
}
