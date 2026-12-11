/**
 * zoneArt.ts: ground + decor for SLIME TO DEMON LORD (Team T1, Game Jam Hyderabad 2026).
 * Account 9 deliverable. Phaser 3 + TypeScript. Everything is drawn in code, no assets.
 *
 * QUICK USE (inside a Scene)
 *   // Ground: draw once, then bake to a texture so it costs nothing per frame.
 *   const g = this.add.graphics();
 *   drawForestFloor(g, 1600, 1200, 1234, villageCentre, 320);
 *   g.generateTexture('forestFloor', 1600, 1200); g.destroy();
 *   this.add.image(0, 0, 'forestFloor').setOrigin(0).setDepth(0);
 *
 *   // Decor: loop the layout, one Graphics per item, depth-sorted by y.
 *   for (const it of buildForestLayout(1234, villageCentre, 320)) {
 *     const dg = this.add.graphics({ x: it.x, y: it.y });
 *     DRAW[it.kind](dg, it.size);                       // see kind -> drawer table below
 *     dg.setDepth(it.y + (it.kind === 'tree' ? it.size * 0.85 : 0));
 *     if (it.collisionRadius > 0) { ...add a static circle body, see COLLISION NOTE... }
 *   }
 *
 *   kind        drawer                              size means
 *   ----------  ----------------------------------  ----------------------------
 *   crystal     drawCrystalCluster(g, size)         cluster radius
 *   stalagmite  drawStalagmite(g, size)             half width (height is ~1.5x)
 *   pool        drawPool(g, size)                   horizontal radius (vertical is ~0.6x)
 *   pebble      drawRock(g, size, 'cave')           pebble group radius, no collision
 *   tree        drawTree(g, size)                   canopy radius (46 normal, 64 big)
 *   burntTree   drawBurntTree(g, size)              half height of the tree
 *   bush        drawBush(g, size)                   radius (26)
 *   flower      drawFlowerCluster(g, size)          cluster radius
 *   tuft        drawGrassTuft(g, size)              tuft height
 *   rock        drawRock(g, size)                   radius
 *   boulder     drawBoulder(g, size)                radius
 *
 * COLLISION NOTE: for 'tree' the canopy is drawn centred on (x, y), so the trunk base sits
 * at (x, y + size * 0.85). Put the collision circle there, not at (x, y), so players can
 * walk under the canopy edge. Every other kind uses (x, y) as the circle centre.
 *
 * Dusk (Zone 3): draw the forest floor + layout as normal, then one Graphics above the
 * world and below the HUD with drawDuskOverlay(g, 960, 640, villageCentreOnScreen).
 */
import Phaser from 'phaser';

type Gfx = Phaser.GameObjects.Graphics;
type Pt = { x: number; y: number };
type Poly = ReadonlyArray<readonly [number, number]>;

// ---------------------------------------------------------------------------------------
// Palette + constants
// ---------------------------------------------------------------------------------------

export const ZONE_COLORS = {
  cave: {
    floorBase: 0x2b3242,
    floorDark: 0x232936,
    floorLight: 0x353e52,
    rockWall: 0x1c212e,
    rockEdge: 0x46536e,
    crystalBlue: 0x6fd3ff,
    crystalDeep: 0x2e7fd9,
    poolWater: 0x1f4d5c,
    poolShine: 0x7fd4e8,
    stalagmite: 0x3a4358,
  },
  forest: {
    grassBase: 0x3e7d3a,
    grassDark: 0x356b32,
    grassLight: 0x4c9146,
    dirt: 0x8a6a48,
    treeTrunk: 0x6b4a2b,
    canopyDark: 0x2c5c2e,
    canopyMid: 0x38763c,
    canopyLight: 0x4c9a4e,
    bush: 0x2f6b34,
    flowerGold: 0xf2c14e,
    flowerPink: 0xe87aa1,
    flowerWhite: 0xffffff,
    rockGrey: 0x8b9096,
  },
  highlands: {
    groundBase: 0xb5763f,
    groundDark: 0x9c6234,
    groundLight: 0xc98a52,
    burntTrunk: 0x3a2e28,
    ashPatch: 0x6e6259,
    boulder: 0x9a7a5c,
    boulderShade: 0x7d6249,
    emberCrack: 0xff7a29,
  },
  dusk: {
    purple: 0x3b2a5e,
    gold: 0xf2a541,
  },
} as const;

/** Alpha of the black soft shadow ellipse under trees, boulders, stalagmites, rocks. */
export const SHADOW_ALPHA = 0.22;

/**
 * Dusk overlay spec (Zone 3 = forest map + this + banners).
 * purple: one full-screen rectangle. gold: radial glow near the village centre, built from
 * `rings` stacked circles of alpha gold.alpha / rings each, so the centre ends at ~0.10.
 */
export const DUSK_OVERLAY = {
  purple: { color: 0x3b2a5e, alpha: 0.32 },
  gold: { color: 0xf2a541, alpha: 0.1, radius: 460, rings: 10 },
} as const;

const C = ZONE_COLORS.cave;
const F = ZONE_COLORS.forest;
const H = ZONE_COLORS.highlands;

const WORLD_W = 1600;
const WORLD_H = 1200;
/** North-east orange rocky corner of the forest map, in world units. */
const HIGHLANDS = { x: 1050, y: 0, w: 550, h: 520 } as const;

// Cave geometry the layout respects. Edit these if the level designer moves things.
const CAVE_SPAWN: Pt = { x: 800, y: 600 };
const CAVE_SPAWN_CLEAR = 140;
const CAVE_DRAGON_END: Pt = { x: 1440, y: 600 };
const CAVE_ENTRANCES: Pt[] = [CAVE_DRAGON_END];
const CAVE_WALL = 135; // wall silhouette never goes deeper than ~128 units

// Forest zone entrance (arrival from the cave side). Pass your own to buildForestLayout.
const FOREST_ENTRANCES: Pt[] = [{ x: 0, y: 600 }];

const ENTRANCE_CLEAR = 70;
const TREE_SPACING = 90;

// ---------------------------------------------------------------------------------------
// Seeded random
// ---------------------------------------------------------------------------------------

/** Small fast seeded PRNG. Returns a function giving floats in [0, 1). */
export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// ---------------------------------------------------------------------------------------
// Small drawing helpers (no new hues: only brightness variants of palette colours)
// ---------------------------------------------------------------------------------------

function mix(a: number, b: number, t: number): number {
  const ar = (a >> 16) & 255, ag = (a >> 8) & 255, ab = a & 255;
  const br = (b >> 16) & 255, bg = (b >> 8) & 255, bb = b & 255;
  return (
    (Math.round(ar + (br - ar) * t) << 16) |
    (Math.round(ag + (bg - ag) * t) << 8) |
    Math.round(ab + (bb - ab) * t)
  );
}
const darken = (c: number, t: number): number => mix(c, 0x000000, t);
const lighten = (c: number, t: number): number => mix(c, 0xffffff, t);

/** Fill a polygon given in unit coordinates, scaled by s and offset by (ox, oy). */
function fillPoly(g: Gfx, pts: Poly, s = 1, ox = 0, oy = 0): void {
  let first = true;
  g.beginPath();
  for (const p of pts) {
    if (first) {
      g.moveTo(ox + p[0] * s, oy + p[1] * s);
      first = false;
    } else {
      g.lineTo(ox + p[0] * s, oy + p[1] * s);
    }
  }
  g.closePath();
  g.fillPath();
}

function shadow(g: Gfx, cx: number, cy: number, w: number, h: number): void {
  g.fillStyle(0x000000, SHADOW_ALPHA);
  g.fillEllipse(cx, cy, w, h);
}

// ---------------------------------------------------------------------------------------
// GROUND: cave floor
// ---------------------------------------------------------------------------------------

/**
 * Cave floor, drawn from (0,0) to (width,height). Dark cold base, soft patches, pebbles,
 * cracks, and walls that fade to near-black rock with a thin lit edge.
 * The playable floor is inside ~135 units of every edge. Pools come from buildCaveLayout.
 */
export function drawCaveFloor(g: Gfx, width: number, height: number, seed: number): void {
  const rng = mulberry32(seed ^ 0x51ed270b);
  const r = (a: number, b: number): number => a + (b - a) * rng();

  g.fillStyle(C.floorBase, 1);
  g.fillRect(0, 0, width, height);

  // Large soft patches (alpha <= 0.35)
  for (let i = 0; i < 30; i++) {
    g.fillStyle(C.floorDark, r(0.2, 0.34));
    g.fillEllipse(r(0, width), r(0, height), r(180, 440), r(100, 270));
  }
  for (let i = 0; i < 24; i++) {
    g.fillStyle(C.floorLight, r(0.14, 0.3));
    g.fillEllipse(r(0, width), r(0, height), r(160, 380), r(90, 230));
  }

  // Thin dark cracks
  for (let i = 0; i < 26; i++) {
    let x = r(160, width - 160);
    let y = r(160, height - 160);
    let a = r(0, Math.PI * 2);
    g.lineStyle(1, C.rockWall, r(0.35, 0.55));
    g.beginPath();
    g.moveTo(x, y);
    const segs = 3 + Math.floor(rng() * 3);
    for (let k = 0; k < segs; k++) {
      a += r(-0.7, 0.7);
      const len = r(14, 34);
      x += Math.cos(a) * len;
      y += Math.sin(a) * len;
      g.lineTo(x, y);
    }
    g.strokePath();
  }

  // Tiny pebbles and flecks
  for (let i = 0; i < 150; i++) {
    const x = r(150, width - 150);
    const y = r(150, height - 150);
    const pr = r(1.4, 3.6);
    g.fillStyle(rng() < 0.5 ? C.stalagmite : C.rockWall, 0.7);
    g.fillCircle(x, y, pr);
    if (rng() < 0.4) {
      g.fillStyle(C.rockEdge, 0.3);
      g.fillCircle(x - pr * 0.3, y - pr * 0.4, pr * 0.45);
    }
  }

  // Wall: stepped fade first, then bumpy blobs with a lit inner edge.
  for (let i = 0; i < 7; i++) {
    const t = 210 - i * 28;
    g.fillStyle(C.rockWall, 0.1);
    g.fillRect(0, 0, width, t);
    g.fillRect(0, height - t, width, t);
    g.fillRect(0, 0, t, height);
    g.fillRect(width - t, 0, t, height);
  }

  const blobs: Array<{ x: number; y: number; r: number; nx: number; ny: number }> = [];
  const step = 36;
  for (let x = -40; x <= width + 40; x += step) {
    blobs.push({ x: x + r(-8, 8), y: r(8, 22), r: r(62, 92), nx: 0, ny: 1 });
    blobs.push({ x: x + r(-8, 8), y: height - r(8, 22), r: r(62, 92), nx: 0, ny: -1 });
  }
  for (let y = -40; y <= height + 40; y += step) {
    blobs.push({ x: r(8, 22), y: y + r(-8, 8), r: r(62, 92), nx: 1, ny: 0 });
    blobs.push({ x: width - r(8, 22), y: y + r(-8, 8), r: r(62, 92), nx: -1, ny: 0 });
  }
  // Lit edge: highlight circles shifted inward, then covered by the wall circles.
  g.fillStyle(C.rockEdge, 0.55);
  for (const b of blobs) g.fillCircle(b.x + b.nx * 3.5, b.y + b.ny * 3.5, b.r);
  g.fillStyle(C.rockWall, 1);
  for (const b of blobs) g.fillCircle(b.x, b.y, b.r);

  // Rock texture on the wall mass
  for (let i = 0; i < 44; i++) {
    const b = blobs[Math.floor(rng() * blobs.length)];
    if (!b) continue;
    const ox = b.x - b.nx * r(-30, 40) + r(-20, 20) * Math.abs(b.ny);
    const oy = b.y - b.ny * r(-30, 40) + r(-20, 20) * Math.abs(b.nx);
    g.fillStyle(rng() < 0.6 ? C.floorDark : C.rockEdge, rng() < 0.6 ? 0.7 : 0.14);
    g.fillEllipse(ox, oy, r(24, 60), r(14, 34));
  }
}

// ---------------------------------------------------------------------------------------
// GROUND: forest floor (+ highlands corner)
// ---------------------------------------------------------------------------------------

/**
 * Forest floor from (0,0) to (width,height). Grass, soft patches, orange highlands in the
 * north-east corner (blended with overlapping circles, no hard line), fallen leaves toward
 * the highlands, and the dirt village clearing with a worn ring.
 */
export function drawForestFloor(
  g: Gfx,
  width: number,
  height: number,
  seed: number,
  villageCentre: Pt,
  villageRadius: number,
): void {
  const rng = mulberry32(seed ^ 0x2f6b34a1);
  const r = (a: number, b: number): number => a + (b - a) * rng();
  const sx = width / WORLD_W;
  const sy = height / WORLD_H;
  const hx = HIGHLANDS.x * sx;
  const hb = (HIGHLANDS.y + HIGHLANDS.h) * sy; // bottom edge of highlands

  const inClearing = (x: number, y: number, pad = 0): boolean =>
    Math.hypot(x - villageCentre.x, y - villageCentre.y) < villageRadius + pad;

  // 1. Grass base + soft patches
  g.fillStyle(F.grassBase, 1);
  g.fillRect(0, 0, width, height);
  for (let i = 0; i < 36; i++) {
    g.fillStyle(F.grassDark, r(0.2, 0.35));
    g.fillEllipse(r(0, width), r(0, height), r(160, 420), r(90, 260));
  }
  for (let i = 0; i < 32; i++) {
    g.fillStyle(F.grassLight, r(0.15, 0.3));
    g.fillEllipse(r(0, width), r(0, height), r(150, 380), r(80, 230));
  }
  // grass speckle
  for (let i = 0; i < 140; i++) {
    g.fillStyle(rng() < 0.5 ? F.grassDark : F.grassLight, 0.35);
    g.fillCircle(r(0, width), r(0, height), r(1.3, 3));
  }

  // 2. Highlands: soft layered edge of overlapping circles, then solid core.
  const layers = [
    { off: 90, a: 0.08 },
    { off: 60, a: 0.12 },
    { off: 32, a: 0.18 },
    { off: 8, a: 0.28 },
    { off: -18, a: 0.45 },
    { off: -45, a: 0.75 },
  ];
  g.fillStyle(H.groundBase, 1);
  for (const L of layers) {
    g.fillStyle(H.groundBase, L.a);
    for (let y = -40; y <= hb + 20; y += 38 * sy) {
      g.fillCircle(hx - L.off + r(-14, 14), y + r(-12, 12), r(55, 95));
    }
    for (let x = hx - 20; x <= width + 40; x += 38 * sx) {
      g.fillCircle(x + r(-12, 12), hb + L.off + r(-14, 14), r(55, 95));
    }
    // a few extra around the corner so it rounds off
    for (let k = 0; k < 4; k++) {
      g.fillCircle(hx - L.off * 0.7 + r(-30, 30), hb + L.off * 0.7 + r(-30, 30), r(55, 90));
    }
  }
  g.fillStyle(H.groundBase, 1);
  g.fillRect(hx + 60, 0, width - hx - 60, hb - 60);
  g.fillRect(hx + 30, 0, width - hx - 30, hb - 90);

  // highlands texture: dark/light ground, ash patches
  const hl = (): Pt => ({ x: r(hx + 50, width - 30), y: r(20, hb - 50) });
  for (let i = 0; i < 9; i++) {
    const p = hl();
    g.fillStyle(H.groundDark, r(0.22, 0.34));
    g.fillEllipse(p.x, p.y, r(90, 210), r(50, 120));
  }
  for (let i = 0; i < 9; i++) {
    const p = hl();
    g.fillStyle(H.groundLight, r(0.2, 0.32));
    g.fillEllipse(p.x, p.y, r(90, 200), r(50, 110));
  }
  for (let i = 0; i < 8; i++) {
    const p = hl();
    g.fillStyle(H.ashPatch, r(0.26, 0.35));
    g.fillEllipse(p.x, p.y, r(50, 120), r(26, 64));
  }
  // ember cracks: faint glow under, thin hot line on top
  for (let i = 0; i < 3; i++) {
    const pts: Pt[] = [];
    let x = r(hx + 130, width - 130);
    let y = r(80, hb - 130);
    let a = r(0, Math.PI * 2);
    pts.push({ x, y });
    const segs = 5 + Math.floor(rng() * 2);
    for (let k = 0; k < segs; k++) {
      a += r(-0.8, 0.8);
      const len = r(24, 46);
      x += Math.cos(a) * len;
      y += Math.sin(a) * len;
      pts.push({ x, y });
    }
    const trace = (): void => {
      let first = true;
      g.beginPath();
      for (const p of pts) {
        if (first) {
          g.moveTo(p.x, p.y);
          first = false;
        } else g.lineTo(p.x, p.y);
      }
      g.strokePath();
    };
    g.lineStyle(8, H.emberCrack, 0.1);
    trace();
    g.lineStyle(2, H.emberCrack, 0.5);
    trace();
  }

  // 3. Fallen leaves, denser toward the highlands
  let leaves = 0;
  for (let tries = 0; tries < 6000 && leaves < 56; tries++) {
    const x = r(0, width);
    const y = r(0, hb + 200 * sy);
    if (inClearing(x, y, 8)) continue;
    const d = Math.hypot(x - hx, y - hb * 0.45);
    if (rng() > Math.max(0, 1 - d / 650)) continue;
    const pick = rng();
    g.fillStyle(pick < 0.4 ? F.dirt : pick < 0.8 ? H.groundLight : F.flowerGold, 0.6);
    g.fillEllipse(x, y, r(4, 6.5), r(2.4, 3.6));
    leaves++;
  }

  // 4. Village clearing: feathered edge, dirt, worn ring, light/dark worn patches
  const { x: cx, y: cy } = villageCentre;
  const R = villageRadius;
  g.fillStyle(F.dirt, 0.12);
  g.fillCircle(cx, cy, R + 34);
  g.fillStyle(F.dirt, 0.22);
  g.fillCircle(cx, cy, R + 20);
  g.fillStyle(F.dirt, 0.45);
  g.fillCircle(cx, cy, R + 8);
  g.fillStyle(F.dirt, 1);
  g.fillCircle(cx, cy, R);
  g.lineStyle(16, darken(F.dirt, 0.2), 0.35);
  g.strokeCircle(cx, cy, R - 12);
  for (let i = 0; i < 8; i++) {
    const a = r(0, Math.PI * 2);
    const d = r(0, R * 0.75);
    g.fillStyle(lighten(F.dirt, 0.12), r(0.16, 0.26));
    g.fillEllipse(cx + Math.cos(a) * d, cy + Math.sin(a) * d, r(70, 150), r(40, 90));
  }
  for (let i = 0; i < 26; i++) {
    const a = r(0, Math.PI * 2);
    const d = Math.sqrt(rng()) * R * 0.95;
    g.fillStyle(darken(F.dirt, 0.28), 0.5);
    g.fillCircle(cx + Math.cos(a) * d, cy + Math.sin(a) * d, r(1.6, 3.6));
  }
}

// ---------------------------------------------------------------------------------------
// DECOR: cave
// ---------------------------------------------------------------------------------------

const SHARDS = [
  { dx: -0.38, ang: -0.42, len: 0.85, wid: 0.28 },
  { dx: 0.4, ang: 0.38, len: 0.9, wid: 0.3 },
  { dx: 0, ang: 0, len: 1.15, wid: 0.34 },
  { dx: -0.75, ang: -0.8, len: 0.55, wid: 0.22 },
  { dx: 0.72, ang: 0.75, len: 0.58, wid: 0.22 },
] as const;

/** Cluster of 3-5 angled crystal shards rooted in rock, soft glow behind. size = radius. */
export function drawCrystalCluster(g: Gfx, size: number): void {
  const s = size;
  const n = s < 36 ? 3 : s < 48 ? 4 : 5;
  const baseY = 0.45 * s;

  shadow(g, 0.1 * s, 0.62 * s, 1.9 * s, 0.55 * s);
  // glow: two stacked circles (0.07 + 0.08 = 0.15 at the core) so it fades instead of reading as a disc
  g.fillStyle(C.crystalBlue, 0.07);
  g.fillCircle(0, -0.05 * s, 1.18 * s);
  g.fillStyle(C.crystalBlue, 0.08);
  g.fillCircle(0, -0.05 * s, 0.8 * s);

  // rock mound the crystals grow from
  g.fillStyle(C.rockWall, 1);
  g.fillEllipse(0, baseY + 0.08 * s, 1.7 * s, 0.6 * s);
  g.fillStyle(C.stalagmite, 1);
  g.fillEllipse(-0.05 * s, baseY + 0.02 * s, 1.35 * s, 0.42 * s);

  // order: side shards first, tall centre shard last (index 2), then small ones behind
  const order = [3, 4, 0, 1, 2].filter((i) => i < 2 + n || i === 2);
  let drawn = 0;
  for (const idx of order) {
    const sh = SHARDS[idx];
    if (!sh || drawn >= n) continue;
    drawn++;
    const bx = sh.dx * s;
    const len = sh.len * s;
    const hw = (sh.wid * s) / 2;
    const dx = Math.sin(sh.ang);
    const dy = -Math.cos(sh.ang);
    const px = Math.cos(sh.ang);
    const py = Math.sin(sh.ang);
    const tipX = bx + dx * len;
    const tipY = baseY + dy * len;
    const shX = bx + dx * len * 0.66;
    const shY = baseY + dy * len * 0.66;
    const sw = hw * 0.85;
    g.fillStyle(C.crystalDeep, 1);
    g.beginPath();
    g.moveTo(bx - px * hw, baseY - py * hw);
    g.lineTo(bx + px * hw, baseY + py * hw);
    g.lineTo(shX + px * sw, shY + py * sw);
    g.lineTo(tipX, tipY);
    g.lineTo(shX - px * sw, shY - py * sw);
    g.closePath();
    g.fillPath();
    g.fillStyle(C.crystalBlue, 1);
    g.fillTriangle(shX - px * sw, shY - py * sw, shX + px * sw, shY + py * sw, tipX, tipY);
  }
}

const STAL_BODY: Poly = [[-0.5, 0.6], [-0.14, -0.72], [0.02, -0.95], [0.16, -0.68], [0.5, 0.6]];
const STAL_SIDE: Poly = [[0.02, -0.95], [0.16, -0.68], [0.5, 0.6], [0.0, 0.6]];

/** Pointed cave stalagmite with a lit left edge and soft shadow. size = half width. */
export function drawStalagmite(g: Gfx, size: number): void {
  const s = size;
  shadow(g, 0.14 * s, 0.64 * s, 1.5 * s, 0.5 * s);
  g.fillStyle(C.rockWall, 0.6);
  g.fillEllipse(0, 0.6 * s, 1.35 * s, 0.4 * s);
  // small side spike
  g.fillStyle(C.stalagmite, 1);
  g.fillTriangle(0.4 * s, 0.6 * s, 0.62 * s, -0.1 * s, 0.9 * s, 0.6 * s);
  g.fillStyle(C.rockWall, 1);
  g.fillTriangle(0.62 * s, -0.1 * s, 0.78 * s, 0.6 * s, 0.9 * s, 0.6 * s);
  // main spike
  g.fillStyle(C.stalagmite, 1);
  fillPoly(g, STAL_BODY, s);
  g.fillStyle(C.rockWall, 1);
  fillPoly(g, STAL_SIDE, s);
  g.lineStyle(Math.max(1.5, 0.06 * s), C.rockEdge, 0.8);
  g.lineBetween(-0.46 * s, 0.56 * s, -0.13 * s, -0.66 * s);
}

/** Shallow cave pool with shine streaks. size = horizontal radius, vertical is ~0.6x. */
export function drawPool(g: Gfx, size: number): void {
  const s = size;
  g.fillStyle(C.rockWall, 0.5);
  g.fillEllipse(0, 0.04 * s, 2.4 * s, 1.55 * s);
  g.fillStyle(C.stalagmite, 0.55);
  g.fillEllipse(0, 0, 2.18 * s, 1.38 * s);
  g.fillStyle(C.poolWater, 1);
  g.fillEllipse(0, 0.02 * s, 1.95 * s, 1.18 * s);
  g.fillStyle(darken(C.poolWater, 0.35), 0.6);
  g.fillEllipse(0.05 * s, 0.08 * s, 1.2 * s, 0.62 * s);
  const lw = Math.max(1.5, 0.05 * s);
  g.lineStyle(lw, C.poolShine, 0.6);
  g.lineBetween(-0.6 * s, -0.25 * s, -0.15 * s, -0.36 * s);
  g.lineStyle(lw, C.poolShine, 0.45);
  g.lineBetween(0.1 * s, -0.1 * s, 0.55 * s, -0.22 * s);
  g.lineStyle(lw, C.poolShine, 0.35);
  g.lineBetween(-0.3 * s, 0.17 * s, 0.1 * s, 0.1 * s);
  g.fillStyle(C.stalagmite, 1);
  g.fillCircle(-1.05 * s, 0.38 * s, 0.09 * s);
  g.fillCircle(0.95 * s, 0.42 * s, 0.11 * s);
  g.fillCircle(1.12 * s, -0.05 * s, 0.07 * s);
}

// ---------------------------------------------------------------------------------------
// DECOR: forest + highlands
// ---------------------------------------------------------------------------------------

/**
 * Round tree: 5 overlapping canopy circles (dark base, mid, light top-left), short trunk
 * below, soft shadow. size = canopy radius (46 normal, 64 big). Trunk base is at y = 0.85*size.
 */
export function drawTree(g: Gfx, size: number): void {
  const s = size;
  shadow(g, 0.12 * s, 0.98 * s, 1.75 * s, 0.55 * s);
  g.fillStyle(F.treeTrunk, 1);
  g.fillRect(-0.13 * s, 0.5 * s, 0.26 * s, 0.55 * s);
  g.fillStyle(darken(F.treeTrunk, 0.28), 1);
  g.fillRect(0.02 * s, 0.5 * s, 0.11 * s, 0.55 * s);

  g.fillStyle(F.canopyDark, 1);
  g.fillCircle(-0.3 * s, 0.2 * s, 0.62 * s);
  g.fillCircle(0.32 * s, 0.22 * s, 0.6 * s);
  g.fillStyle(F.canopyMid, 1);
  g.fillCircle(0, -0.05 * s, 0.66 * s);
  g.fillCircle(0.3 * s, -0.12 * s, 0.4 * s);
  g.fillStyle(F.canopyLight, 1);
  g.fillCircle(-0.22 * s, -0.28 * s, 0.38 * s);
  // tiny leafy highlights
  g.fillStyle(lighten(F.canopyLight, 0.12), 0.5);
  g.fillCircle(-0.34 * s, -0.38 * s, 0.13 * s);
  g.fillStyle(F.canopyDark, 0.5);
  g.fillCircle(0.1 * s, 0.5 * s, 0.14 * s);
}

/** Dead black tree with bare branches, ash at the base. size = half height. */
export function drawBurntTree(g: Gfx, size: number): void {
  const s = size;
  shadow(g, 0.15 * s, 0.92 * s, 1.1 * s, 0.34 * s);
  g.fillStyle(H.ashPatch, 0.5);
  g.fillEllipse(0, 0.9 * s, 0.9 * s, 0.26 * s);

  // trunk (tapered)
  g.fillStyle(H.burntTrunk, 1);
  fillPoly(g, [[-0.13, 0.95], [-0.06, -0.35], [0.06, -0.35], [0.14, 0.95]], s);
  g.lineStyle(Math.max(1, 0.03 * s), H.ashPatch, 0.35);
  g.lineBetween(-0.05 * s, 0.85 * s, -0.02 * s, -0.2 * s);

  const w = Math.max(2, 0.075 * s);
  g.lineStyle(w, H.burntTrunk, 1);
  g.lineBetween(-0.04 * s, -0.1 * s, -0.55 * s, -0.55 * s); // left main
  g.lineBetween(0.04 * s, -0.25 * s, 0.5 * s, -0.7 * s); // right main
  g.lineBetween(0, -0.35 * s, 0.05 * s, -1.0 * s); // crown
  g.lineStyle(Math.max(1.5, w * 0.6), H.burntTrunk, 1);
  g.lineBetween(-0.4 * s, -0.4 * s, -0.4 * s, -0.8 * s); // left twig
  g.lineBetween(0.32 * s, -0.5 * s, 0.7 * s, -0.55 * s); // right twig
  g.lineBetween(0.04 * s, -0.7 * s, -0.25 * s, -0.9 * s); // crown twig

  g.lineStyle(Math.max(1, 0.03 * s), H.emberCrack, 0.35);
  g.lineBetween(0.03 * s, 0.75 * s, 0.06 * s, 0.5 * s);
}

/** Round berry bush: 3 overlapping dark green circles, tiny berries. size = radius (26). */
export function drawBush(g: Gfx, size: number): void {
  const s = size;
  shadow(g, 0.1 * s, 0.72 * s, 2.0 * s, 0.6 * s);
  g.fillStyle(darken(F.bush, 0.2), 1);
  g.fillCircle(-0.42 * s, 0.1 * s, 0.58 * s);
  g.fillCircle(0.42 * s, 0.12 * s, 0.56 * s);
  g.fillStyle(F.bush, 1);
  g.fillCircle(0, -0.2 * s, 0.62 * s);
  g.fillStyle(lighten(F.bush, 0.12), 0.7);
  g.fillCircle(-0.15 * s, -0.36 * s, 0.32 * s);
  const br = Math.max(1.4, 0.07 * s);
  g.fillStyle(F.flowerPink, 1);
  g.fillCircle(-0.5 * s, 0.12 * s, br);
  g.fillCircle(0.28 * s, -0.1 * s, br);
  g.fillCircle(0.55 * s, 0.25 * s, br);
  g.fillStyle(F.flowerGold, 1);
  g.fillCircle(-0.1 * s, 0.1 * s, br);
}

const ROCK_BODY: Poly = [
  [-1, 0.3], [-0.9, -0.2], [-0.55, -0.62], [-0.05, -0.8], [0.5, -0.65],
  [0.9, -0.25], [1, 0.25], [0.75, 0.6], [0.1, 0.72], [-0.55, 0.62],
];
const ROCK_SIDE: Poly = [
  [1, 0.25], [0.75, 0.6], [0.1, 0.72], [-0.55, 0.62], [-0.2, 0.3], [0.45, 0.3], [0.8, 0.05],
];
const ROCK_TOP: Poly = [
  [-0.85, -0.15], [-0.55, -0.58], [-0.05, -0.74], [0.45, -0.6], [0.7, -0.28], [0.2, -0.12], [-0.4, -0.05],
];

/**
 * Rounded rock: lighter top face, darker shade side, pebbles at the base.
 * size = radius. variant 'cave' recolours it from the cave palette (use it for pebble
 * groups in the cave so they stay quiet). Collision radius for big rocks is 0.7 * size.
 */
export function drawRock(g: Gfx, size: number, variant: 'grey' | 'cave' = 'grey'): void {
  const s = size;
  const cave = variant === 'cave';
  const body = cave ? C.stalagmite : F.rockGrey;
  const top = cave ? C.rockEdge : lighten(F.rockGrey, 0.22);
  const side = cave ? C.rockWall : darken(F.rockGrey, 0.32);
  shadow(g, 0.1 * s, 0.58 * s, 2.2 * s, 0.75 * s);
  g.fillStyle(body, 1);
  fillPoly(g, ROCK_BODY, s);
  g.fillStyle(side, 1);
  fillPoly(g, ROCK_SIDE, s);
  g.fillStyle(top, 1);
  fillPoly(g, ROCK_TOP, s);
  g.fillStyle(body, 1);
  g.fillCircle(-1.12 * s, 0.62 * s, 0.14 * s);
  g.fillCircle(1.1 * s, 0.66 * s, 0.11 * s);
  g.fillStyle(side, 1);
  g.fillCircle(0.85 * s, 0.82 * s, 0.09 * s);
}

const BOULDER_BODY: Poly = [
  [-1, 0.35], [-1.05, -0.15], [-0.75, -0.65], [-0.2, -0.95], [0.45, -0.9],
  [0.9, -0.5], [1.05, 0.1], [0.9, 0.55], [0.4, 0.8], [-0.3, 0.82], [-0.8, 0.7],
];
const BOULDER_SIDE: Poly = [
  [1.05, 0.1], [0.9, 0.55], [0.4, 0.8], [-0.3, 0.82], [-0.1, 0.4], [0.5, 0.3], [0.85, -0.15],
];
const BOULDER_TOP: Poly = [
  [-0.9, -0.1], [-0.7, -0.6], [-0.2, -0.88], [0.4, -0.84], [0.78, -0.5], [0.3, -0.3], [-0.3, -0.2],
];

/** Big brown highlands boulder with lit top, shade side, cracks. size = radius. */
export function drawBoulder(g: Gfx, size: number): void {
  const s = size;
  shadow(g, 0.12 * s, 0.82 * s, 2.3 * s, 0.7 * s);
  g.fillStyle(H.boulder, 1);
  fillPoly(g, BOULDER_BODY, s);
  g.fillStyle(H.boulderShade, 1);
  fillPoly(g, BOULDER_SIDE, s);
  g.fillStyle(lighten(H.boulder, 0.16), 1);
  fillPoly(g, BOULDER_TOP, s);
  g.lineStyle(Math.max(1.2, 0.04 * s), H.boulderShade, 0.8);
  g.beginPath();
  g.moveTo(-0.25 * s, -0.55 * s);
  g.lineTo(0 * s, -0.12 * s);
  g.lineTo(-0.15 * s, 0.3 * s);
  g.strokePath();
  g.fillStyle(H.boulder, 1);
  g.fillCircle(-1.15 * s, 0.7 * s, 0.13 * s);
  g.fillCircle(1.05 * s, 0.78 * s, 0.1 * s);
  g.fillStyle(H.boulderShade, 1);
  g.fillCircle(0.7 * s, 0.98 * s, 0.09 * s);
}

/** Three-blade grass fan. size = height. Origin is the centre of the tuft. */
export function drawGrassTuft(g: Gfx, size: number): void {
  const s = size;
  const by = 0.4 * s;
  const blade = (bx: number, lean: number, len: number, wid: number, color: number): void => {
    g.fillStyle(color, 1);
    g.fillTriangle(bx - wid, by, bx + wid, by, bx + lean, by - len);
  };
  blade(-0.12 * s, -0.5 * s, 0.85 * s, 0.1 * s, F.grassDark);
  blade(0.12 * s, 0.5 * s, 0.85 * s, 0.1 * s, F.grassDark);
  blade(0, 0.02 * s, 1.0 * s, 0.11 * s, F.grassLight);
}

/** Small cluster of tiny flower dots (gold, pink, white). size = cluster radius. */
export function drawFlowerCluster(g: Gfx, size: number): void {
  const s = size;
  const dots: ReadonlyArray<readonly [number, number, number]> = [
    [-0.5, 0.2, F.flowerGold],
    [0.1, -0.4, F.flowerPink],
    [0.55, 0.15, F.flowerWhite],
    [-0.1, 0.45, F.flowerPink],
    [0.3, 0.55, F.flowerGold],
    [-0.6, -0.3, F.flowerWhite],
  ];
  const dr = Math.max(1.5, 0.14 * s);
  for (const d of dots) {
    g.fillStyle(d[2], 1);
    g.fillCircle(d[0] * s, d[1] * s, dr);
  }
  g.fillStyle(F.flowerGold, 1);
  g.fillCircle(0.55 * s, 0.15 * s, dr * 0.4);
}

// ---------------------------------------------------------------------------------------
// Dusk overlay
// ---------------------------------------------------------------------------------------

/**
 * Zone 3 dusk: one full-screen purple rectangle (0x3b2a5e @ 0.32) plus a warm gold radial
 * glow (0xf2a541, ~0.10 at its centre). Draw it above the world and below the HUD.
 * glowCentre defaults to the middle of the screen (the village is centred in the forest);
 * pass screen-space coordinates if the village is elsewhere on screen.
 */
export function drawDuskOverlay(g: Gfx, width: number, height: number, glowCentre?: Pt): void {
  g.fillStyle(DUSK_OVERLAY.purple.color, DUSK_OVERLAY.purple.alpha);
  g.fillRect(0, 0, width, height);

  const c = glowCentre ?? { x: width / 2, y: height / 2 };
  const { color, alpha, radius, rings } = DUSK_OVERLAY.gold;
  g.fillStyle(color, alpha / rings);
  for (let i = 0; i < rings; i++) {
    g.fillCircle(c.x, c.y, radius * (1 - i / rings));
  }
}

// ---------------------------------------------------------------------------------------
// Layouts
// ---------------------------------------------------------------------------------------

export type LayoutKind =
  | 'crystal' | 'stalagmite' | 'pool' | 'pebble'
  | 'tree' | 'burntTree' | 'bush' | 'flower' | 'tuft' | 'rock' | 'boulder';

export interface LayoutItem {
  kind: LayoutKind;
  x: number;
  y: number;
  size: number;
  /** Radius of the collision circle. 0 = pure decoration. */
  collisionRadius: number;
}

const GAPS = [44, 30, 18] as const; // walkable gap between collidables, relaxed if a zone is crowded
const TRIES = 700;

function item(kind: LayoutKind, x: number, y: number, size: number, cr: number): LayoutItem {
  return { kind, x: Math.round(x), y: Math.round(y), size: Math.round(size * 10) / 10, collisionRadius: Math.round(cr * 10) / 10 };
}

const isTreeKind = (k: LayoutKind): boolean => k === 'tree' || k === 'burntTree';

function spacingOK(items: LayoutItem[], c: LayoutItem, gap: number): boolean {
  for (const o of items) {
    const d = Math.hypot(c.x - o.x, c.y - o.y);
    if (d < (c.size + o.size) * 0.4) return false; // never stack decor on top of each other
    if (isTreeKind(c.kind) && isTreeKind(o.kind) && d < TREE_SPACING) return false;
    if (c.collisionRadius > 0 && o.collisionRadius > 0 && d < c.collisionRadius + o.collisionRadius + gap) return false;
  }
  return true;
}

function fillLayout(
  items: LayoutItem[],
  count: number,
  make: (placed: number, attempt: number) => LayoutItem,
  ok: (c: LayoutItem) => boolean,
): void {
  let placed = 0;
  for (const gap of GAPS) {
    for (let attempt = 0; attempt < TRIES && placed < count; attempt++) {
      const c = make(placed, attempt);
      if (!ok(c) || !spacingOK(items, c, gap)) continue;
      items.push(c);
      placed++;
    }
    if (placed >= count) return;
  }
}

function segDist(p: Pt, a: Pt, b: Pt): number {
  const abx = b.x - a.x, aby = b.y - a.y;
  const len2 = abx * abx + aby * aby;
  let t = len2 === 0 ? 0 : ((p.x - a.x) * abx + (p.y - a.y) * aby) / len2;
  t = Math.max(0, Math.min(1, t));
  return Math.hypot(p.x - (a.x + abx * t), p.y - (a.y + aby * t));
}

/** Point on a rectangle inset from the world edge; u in [0,1) walks the whole perimeter. */
function perimPoint(u: number, inset: number, w: number, h: number): Pt {
  const pw = w - 2 * inset;
  const ph = h - 2 * inset;
  let s = (((u % 1) + 1) % 1) * 2 * (pw + ph);
  if (s < pw) return { x: inset + s, y: inset };
  s -= pw;
  if (s < ph) return { x: w - inset, y: inset + s };
  s -= ph;
  if (s < pw) return { x: w - inset - s, y: h - inset };
  s -= pw;
  return { x: inset, y: h - inset - s };
}

/**
 * Cave decor, 1600x1200 world. About 26 crystal clusters, 18 stalagmites along the walls,
 * 40 pebble groups, 4 pools. Spawn (800,600) radius 140 is clear, and a corridor from spawn
 * to the dragon end (1440,600) is kept free of crystals, stalagmites and pools.
 * Sorted by y so you can create objects in draw order.
 */
export function buildCaveLayout(seed: number, entrances: Pt[] = CAVE_ENTRANCES): LayoutItem[] {
  const rng = mulberry32(seed);
  const r = (a: number, b: number): number => a + (b - a) * rng();
  const items: LayoutItem[] = [];

  const ok = (c: LayoutItem): boolean => {
    const m = CAVE_WALL + c.size * 0.3;
    if (c.x < m || c.x > WORLD_W - m || c.y < m || c.y > WORLD_H - m) return false;
    if (Math.hypot(c.x - CAVE_SPAWN.x, c.y - CAVE_SPAWN.y) < CAVE_SPAWN_CLEAR + c.size) return false;
    for (const e of entrances) {
      if (Math.hypot(c.x - e.x, c.y - e.y) < ENTRANCE_CLEAR + c.size) return false;
    }
    if (c.kind !== 'pebble') {
      if (segDist(c, CAVE_SPAWN, CAVE_DRAGON_END) < 95 + c.size * 0.8) return false;
      if (Math.hypot(c.x - CAVE_DRAGON_END.x, c.y - CAVE_DRAGON_END.y) < 130 + c.size) return false;
    }
    return true;
  };

  // Stalagmite ring first so the wall line is reliably complete.
  fillLayout(items, 18, (i, attempt) => {
    const u = attempt < 6 ? (i + 0.5 + r(-0.35, 0.35)) / 18 : rng();
    const p = perimPoint(u, r(150, 182), WORLD_W, WORLD_H);
    const size = r(24, 42);
    return item('stalagmite', p.x, p.y, size, size * 0.55);
  }, ok);

  // Crystals: most rooted near the walls, the rest scattered inside.
  fillLayout(items, 26, (i) => {
    const size = r(28, 56);
    if (i < 16) {
      const p = perimPoint(rng(), r(160, 260), WORLD_W, WORLD_H);
      return item('crystal', p.x, p.y, size, size * 0.45);
    }
    return item('crystal', r(240, WORLD_W - 240), r(240, WORLD_H - 240), size, size * 0.45);
  }, ok);

  fillLayout(items, 4, () => {
    const size = r(46, 78);
    return item('pool', r(260, WORLD_W - 260), r(260, WORLD_H - 260), size, 0);
  }, ok);

  fillLayout(items, 40, () => {
    const size = r(8, 15);
    return item('pebble', r(CAVE_WALL, WORLD_W - CAVE_WALL), r(CAVE_WALL, WORLD_H - CAVE_WALL), size, 0);
  }, ok);

  return items.sort((a, b) => a.y - b.y);
}

/**
 * Forest decor, 1600x1200 world (also used by Zone 3). About 46 green trees, 30 bushes,
 * 60 flower clusters, 50 grass tufts, 12 grey rocks, plus in the highlands corner
 * (x 1050..1600, y 0..520) about 10 burnt trees and 14 boulders instead of green decor.
 * Nothing sits inside the village clearing, trees keep 90 units apart, nothing within 70
 * units of an entrance, and collidable decor keeps an 80-unit-wide lane from each entrance
 * to the village. Sorted by y.
 */
export function buildForestLayout(
  seed: number,
  villageCentre: Pt,
  villageRadius: number,
  entrances: Pt[] = FOREST_ENTRANCES,
): LayoutItem[] {
  const rng = mulberry32(seed);
  const r = (a: number, b: number): number => a + (b - a) * rng();
  const items: LayoutItem[] = [];

  const HL = HIGHLANDS;
  const inHighlands = (x: number, y: number, m: number): boolean =>
    x >= HL.x - m && y <= HL.y + HL.h + m;

  const ok = (c: LayoutItem): boolean => {
    const wild = c.kind === 'burntTree' || c.kind === 'boulder';
    if (wild) {
      // must be well inside the orange corner
      if (c.x < HL.x + 40 || c.x > WORLD_W - 40 || c.y < 40 || c.y > HL.y + HL.h - 30) return false;
    } else {
      const m = 30 + c.size * 0.6;
      if (c.x < m || c.x > WORLD_W - m || c.y < m || c.y > WORLD_H - m) return false;
      if (inHighlands(c.x, c.y, 30)) return false; // green decor stays out of the highlands
    }
    if (Math.hypot(c.x - villageCentre.x, c.y - villageCentre.y) < villageRadius + c.size) return false;
    for (const e of entrances) {
      if (Math.hypot(c.x - e.x, c.y - e.y) < ENTRANCE_CLEAR + c.size) return false;
      if (c.collisionRadius > 0 && segDist(c, e, villageCentre) < 80 + c.size * 0.6) return false;
    }
    return true;
  };

  // Highlands first: tightest space.
  fillLayout(items, 14, () => {
    const size = r(26, 44);
    return item('boulder', r(HL.x, WORLD_W), r(0, HL.y + HL.h), size, size * 0.7);
  }, ok);
  fillLayout(items, 10, () => {
    const size = r(38, 56);
    return item('burntTree', r(HL.x, WORLD_W), r(0, HL.y + HL.h), size, 12);
  }, ok);

  fillLayout(items, 46, () => {
    const size = rng() < 0.22 ? 64 : 46;
    return item('tree', r(0, WORLD_W), r(0, WORLD_H), size, 16);
  }, ok);

  fillLayout(items, 12, () => {
    const size = r(18, 34);
    return item('rock', r(0, WORLD_W), r(0, WORLD_H), size, size * 0.7);
  }, ok);

  fillLayout(items, 30, () => item('bush', r(0, WORLD_W), r(0, WORLD_H), 26, 0), ok);
  fillLayout(items, 50, () => item('tuft', r(0, WORLD_W), r(0, WORLD_H), r(11, 18), 0), ok);
  fillLayout(items, 60, () => item('flower', r(0, WORLD_W), r(0, WORLD_H), r(10, 16), 0), ok);

  return items.sort((a, b) => a.y - b.y);
}
