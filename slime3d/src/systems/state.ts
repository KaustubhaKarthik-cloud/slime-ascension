import { PLAYER } from '../config';
import type { SkillId, Species } from '../data/enemies';
import type { StatKey } from '../data/zones';

export interface FollowerInfo { name: string; kind: 'goblin' | 'ogre' }

/** Everything that survives death and zone changes. One run = one object. */
export interface RunState {
  zone: 1 | 2 | 3;
  hp: number;
  mana: number;
  stage: 1 | 2 | 3 | 4;
  skills: SkillId[];
  selected: number; // slot index 0..3
  hasBigGulp: boolean;
  followers: FollowerInfo[];
  /** Neutral spawns already named, as "zone:index", so they are not rebuilt. */
  namedSpawns: string[];
  gulped: Species[];
  bossesDone: Species[];
  stats: Record<StatKey, number>;
  /** One-shot Voice/tutorial triggers already fired. */
  once: string[];
  firstSkill: string;
  firstName: string;
  wave: number; // zone 3: next wave index
}

export const NAMES = { goblin: ['Pip', 'Moss', 'Bramble', 'Nib', 'Tuck'], ogre: ['Boulder'] } as const;

export function newRun(): RunState {
  return {
    zone: 1,
    hp: PLAYER.maxHp,
    mana: 0,
    stage: 1,
    skills: [],
    selected: 0,
    hasBigGulp: false,
    followers: [],
    namedSpawns: [],
    gulped: [],
    bossesDone: [],
    stats: {
      items: 0, waterBlade: 0, named: 0, exited: 0,
      leader: 0, goblins: 0, eagle: 0, ogre: 0, lifetimeMana: 0, returned: 0,
      souls: 0, wave3: 0,
    },
    once: [],
    firstSkill: '',
    firstName: '',
    wave: 0,
  };
}

/** The live run. StartScene / R on the ending screen replace it. */
export const RUN: { s: RunState } = { s: newRun() };

/** True the first time a key is seen. */
export function firstTime(s: RunState, key: string): boolean {
  if (s.once.includes(key)) return false;
  s.once.push(key);
  return true;
}

export function addMana(s: RunState, amount: number): void {
  s.mana += amount;
  s.stats.lifetimeMana += amount;
}
