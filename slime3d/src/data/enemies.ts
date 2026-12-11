import { ENEMIES } from '../config';
import type { LineKey } from './lines';

export type Species = keyof typeof ENEMIES;

/** Body radii (from the 2D art file enemyArt.ts). */
export const ENEMY_RADII: Record<Species, number> = {
  spider: 16, lizard: 18, flameWolf: 20, packLeader: 26, stormEagle: 20, soldier: 18, captain: 24,
};
export type SkillId = 'waterBlade' | 'stickyThread' | 'fireBreath' | 'lightningStrike';

export interface SpeciesDef {
  radius: number;
  /** null = dies normally (humans). */
  skill: SkillId | null;
  gulpable: boolean;
  boss: boolean; // bosses never respawn
  deathLine: LineKey;
}

/** Content table: add an enemy here, never as a code branch. Stats live in config ENEMIES. */
export const SPECIES: Record<Species, SpeciesDef> = {
  spider:     { radius: ENEMY_RADII.spider,     skill: 'stickyThread',    gulpable: true,  boss: false, deathLine: 'death_spider' },
  lizard:     { radius: ENEMY_RADII.lizard,     skill: 'waterBlade',      gulpable: true,  boss: false, deathLine: 'death_lizard' },
  flameWolf:  { radius: ENEMY_RADII.flameWolf,  skill: 'fireBreath',      gulpable: true,  boss: false, deathLine: 'death_wolf' },
  packLeader: { radius: ENEMY_RADII.packLeader, skill: 'fireBreath',      gulpable: true,  boss: true,  deathLine: 'death_leader' },
  stormEagle: { radius: ENEMY_RADII.stormEagle, skill: 'lightningStrike', gulpable: true,  boss: true,  deathLine: 'death_eagle' },
  soldier:    { radius: ENEMY_RADII.soldier,    skill: null,              gulpable: false, boss: false, deathLine: 'death_soldier' },
  captain:    { radius: ENEMY_RADII.captain,    skill: null,              gulpable: false, boss: true,  deathLine: 'death_captain' },
};

/** Skill slots 1-4, fixed. */
export const SKILL_SLOTS: SkillId[] = ['waterBlade', 'stickyThread', 'fireBreath', 'lightningStrike'];

export const SKILL_NAMES: Record<SkillId | 'bigGulp', string> = {
  waterBlade: 'Water Blade',
  stickyThread: 'Sticky Thread',
  fireBreath: 'Fire Breath',
  lightningStrike: 'Lightning Strike',
  bigGulp: 'Big Gulp',
};
