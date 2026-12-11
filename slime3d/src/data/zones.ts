/**
 * Zone layouts (brief §6). The input file was missing, so this is written from the brief
 * plus the world geometry zoneArt.ts already assumes (1600x1200 worlds, cave spawn
 * (800,600), dragon end (1440,600), forest entrance (0,600), highlands NE x>=1050 y<=520).
 *
 * Respawn rule (brief §2 fix): every enemy and item respawns 20 s after it is gulped or
 * killed, at its own spawn point, so mana can never softlock. Bosses (pack leader, storm
 * eagle, captain) are one-time: see SPECIES[...].boss.
 */
import type { Species } from './enemies';
import type { LineKey } from './lines';

export type StatKey =
  | 'items' | 'waterBlade' | 'named' | 'exited'
  | 'leader' | 'goblins' | 'eagle' | 'ogre' | 'lifetimeMana' | 'returned'
  | 'souls' | 'wave3';

export interface Objective { text: string; stat: StatKey; target: number }
export interface Pt { x: number; y: number }

export interface ZoneDef {
  id: 1 | 2 | 3;
  name: string;
  floor: 'cave' | 'forest';
  dusk: boolean;
  width: number;
  height: number;
  /** Walkable rectangle (physics world bounds). */
  bounds: { x: number; y: number; w: number; h: number };
  seed: number;
  spawn: Pt;
  /** Where the slime reforms after popping. */
  respawn: Pt;
  intro: LineKey;
  items: Array<{ kind: 'herb' | 'crystal' } & Pt>;
  enemies: Array<{ species: Species } & Pt>;
  neutrals: Array<{ kind: 'goblin' | 'ogre' } & Pt>;
  objectives: Objective[];
  dragon?: Pt & { barrierX: number };
  exit?: Pt;
  highlands?: { x: number; y: number; w: number; h: number };
  /** Soldiers enter from these points (zone 3). */
  waveSpawns?: Pt[];
}

export const VILLAGE = { x: 800, y: 700, clearRadius: 320 };
export const WORLD = { w: 1600, h: 1200 };

export const ZONES: Record<1 | 2 | 3, ZoneDef> = {
  1: {
    id: 1,
    name: 'The Sealed Cave',
    floor: 'cave',
    dusk: false,
    width: WORLD.w,
    height: WORLD.h,
    bounds: { x: 140, y: 140, w: 1320, h: 920 },
    seed: 1234,
    spawn: { x: 800, y: 600 },
    respawn: { x: 800, y: 600 },
    intro: 'zone1_intro',
    items: [
      { kind: 'herb', x: 880, y: 600 }, // the first gulp: "A small beginning."
      { kind: 'herb', x: 720, y: 470 },
      { kind: 'crystal', x: 700, y: 740 },
      { kind: 'crystal', x: 960, y: 450 },
      { kind: 'herb', x: 960, y: 770 },
    ],
    enemies: [
      { species: 'lizard', x: 1120, y: 470 },
      { species: 'lizard', x: 1120, y: 760 },
      { species: 'spider', x: 430, y: 380 },
      { species: 'spider', x: 430, y: 840 },
    ],
    neutrals: [],
    objectives: [
      { text: 'Gulp 3 items (E)', stat: 'items', target: 3 },
      { text: 'Weaken and gulp a cave lizard', stat: 'waterBlade', target: 1 },
      { text: 'Reach the Old Dragon, press E at the barrier', stat: 'named', target: 1 },
      { text: 'The gate has opened: leave the crater (north)', stat: 'exited', target: 1 },
    ],
    dragon: { x: 1540, y: 600, barrierX: 1300 }, // head (1.3r west of x) stays behind the barrier
    exit: { x: 1190, y: 300 },
  },
  2: {
    id: 2,
    name: 'The Goblin Forest',
    floor: 'forest',
    dusk: false,
    width: WORLD.w,
    height: WORLD.h,
    bounds: { x: 20, y: 20, w: 1560, h: 1160 },
    seed: 4321,
    spawn: { x: 90, y: 600 },
    respawn: { x: VILLAGE.x, y: VILLAGE.y + 60 },
    intro: 'zone2_intro',
    items: [
      { kind: 'herb', x: 260, y: 640 },
      { kind: 'herb', x: 600, y: 300 },
      { kind: 'herb', x: 940, y: 260 },
      { kind: 'herb', x: 1300, y: 900 },
      { kind: 'herb', x: 700, y: 1110 },
      { kind: 'herb', x: 1480, y: 640 },
    ],
    enemies: [
      { species: 'flameWolf', x: 430, y: 220 },
      { species: 'flameWolf', x: 720, y: 170 },
      { species: 'flameWolf', x: 280, y: 1060 },
      { species: 'flameWolf', x: 1040, y: 1100 },
      { species: 'packLeader', x: 200, y: 170 },
      { species: 'stormEagle', x: 1400, y: 220 },
    ],
    neutrals: [
      { kind: 'goblin', x: 400, y: 440 },
      { kind: 'goblin', x: 420, y: 960 },
      { kind: 'goblin', x: 1200, y: 860 },
      { kind: 'goblin', x: 1260, y: 1080 },
      { kind: 'goblin', x: 560, y: 1080 },
      { kind: 'ogre', x: 1160, y: 440 },
    ],
    objectives: [
      { text: 'Beat and gulp the wolf pack leader (NW)', stat: 'leader', target: 1 },
      { text: 'Name 3 goblins to found the village (Q)', stat: 'goblins', target: 3 },
      { text: 'Gulp the storm eagle in the highlands (NE)', stat: 'eagle', target: 1 },
      { text: 'Name the ogre (Q, 200 mana)', stat: 'ogre', target: 1 },
      { text: 'Reach 800 lifetime mana', stat: 'lifetimeMana', target: 800 },
      { text: 'Return to Dewdrop, the village', stat: 'returned', target: 1 },
    ],
    highlands: { x: 1050, y: 0, w: 550, h: 520 },
  },
  3: {
    id: 3,
    name: 'The Defence of Dewdrop',
    floor: 'forest',
    dusk: true,
    width: WORLD.w,
    height: WORLD.h,
    bounds: { x: 20, y: 20, w: 1560, h: 1160 },
    seed: 4321,
    spawn: { x: VILLAGE.x, y: VILLAGE.y + 60 },
    respawn: { x: VILLAGE.x, y: VILLAGE.y + 60 },
    intro: 'zone3_intro',
    items: [],
    enemies: [],
    neutrals: [],
    objectives: [
      { text: 'Defend Dewdrop: gather souls', stat: 'souls', target: 30 },
      { text: 'Big Gulp the last wave (R)', stat: 'wave3', target: 1 },
    ],
    waveSpawns: [
      { x: 800, y: 70 },
      { x: 70, y: 600 },
      { x: 1530, y: 700 },
      { x: 800, y: 1130 },
    ],
  },
};
