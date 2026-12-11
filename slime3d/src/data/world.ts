import { ZONES, type ZoneDef, type Pt } from './zones';
import type { Species } from './enemies';
import { CRATER, GATE, VILLAGE_C, WORLD_SIZE } from '../world/terrain';

/**
 * One seamless world: each tested zone becomes a region by translating its data. Chapters
 * reuse the zone objectives unchanged; no loading between them.
 */
const CAVE_OFF = { x: 600, y: 4300 };
const FOREST_OFF = { x: 1000, y: 2600 };

const t = <T extends Pt>(p: T, o: Pt): T => ({ ...p, x: p.x + o.x, y: p.y + o.y });

function move(z: ZoneDef, o: Pt): ZoneDef {
  return {
    ...z,
    width: WORLD_SIZE,
    height: WORLD_SIZE,
    bounds: { x: 60, y: 60, w: WORLD_SIZE - 120, h: WORLD_SIZE - 120 },
    spawn: t(z.spawn, o),
    respawn: t(z.respawn, o),
    items: z.items.map((i) => t(i, o)),
    enemies: z.enemies.map((e) => t(e, o)),
    neutrals: z.neutrals.map((n) => t(n, o)),
    dragon: z.dragon ? { ...t(z.dragon, o), barrierX: z.dragon.barrierX + o.x } : undefined,
    exit: z.exit ? t(z.exit, o) : undefined,
    highlands: z.highlands ? { ...z.highlands, x: z.highlands.x + o.x, y: z.highlands.y + o.y } : undefined,
    waveSpawns: z.waveSpawns?.map((p) => t(p, o)),
  };
}

export const CHAPTERS: Record<1 | 2 | 3, ZoneDef> = {
  1: { ...move(ZONES[1], CAVE_OFF), exit: { x: GATE.x - 40, y: GATE.y - 260 } },
  2: { ...move(ZONES[2], FOREST_OFF), respawn: { x: VILLAGE_C.x, y: VILLAGE_C.y + 60 } },
  3: { ...move(ZONES[3], FOREST_OFF), spawn: { x: VILLAGE_C.x, y: VILLAGE_C.y + 60 }, respawn: { x: VILLAGE_C.x, y: VILLAGE_C.y + 60 } },
};

export const CRATER_RECT = CRATER;

/** Roaming packs across the wider world, so the open world is never empty. They respawn. */
export const FILLER: Array<{ species: Species } & Pt> = [
  // Lake shore
  { species: 'lizard', x: 3500, y: 4000 }, { species: 'lizard', x: 4300, y: 4650 }, { species: 'lizard', x: 4350, y: 3950 },
  { species: 'spider', x: 3600, y: 4700 }, { species: 'spider', x: 4200, y: 3800 },
  // Eastern plains
  { species: 'flameWolf', x: 3600, y: 2700 }, { species: 'flameWolf', x: 3700, y: 2800 }, { species: 'flameWolf', x: 3550, y: 2850 },
  { species: 'spider', x: 4600, y: 2400 }, { species: 'lizard', x: 4800, y: 3200 },
  // Northern hills
  { species: 'flameWolf', x: 2100, y: 1500 }, { species: 'flameWolf', x: 2250, y: 1600 }, { species: 'flameWolf', x: 2000, y: 1650 },
  { species: 'spider', x: 1300, y: 1700 }, { species: 'lizard', x: 3000, y: 1500 },
  // South-east
  { species: 'spider', x: 3000, y: 5000 }, { species: 'lizard', x: 2900, y: 4800 }, { species: 'flameWolf', x: 4800, y: 5000 },
];

/** Everything placed in the one world at once (chapters only switch objectives). */
export const ALL_ITEMS = [...CHAPTERS[1].items, ...CHAPTERS[2].items];
export const ALL_ENEMIES = [...CHAPTERS[1].enemies, ...CHAPTERS[2].enemies, ...FILLER];
export const ALL_NEUTRALS = CHAPTERS[2].neutrals;
