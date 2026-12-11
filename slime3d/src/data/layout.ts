/** Deterministic decor layouts, extracted from 2D src/art/zoneArt.ts (no Phaser). */
type Pt = { x: number; y: number };

export const HIGHLANDS_RECT = { x: 1050, y: 0, w: 550, h: 520 } as const;
const WORLD_W = 1600;
const WORLD_H = 1200;
/** North-east orange rocky corner of the forest map, in world units. */
const HIGHLANDS = HIGHLANDS_RECT;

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
