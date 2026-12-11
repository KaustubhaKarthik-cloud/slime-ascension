import type Phaser from 'phaser';
import type { RunState } from './state';
import type { ZoneDef } from '../data/zones';
import type { Fx } from './fx';
import type { Player } from './player';
import type { Enemies } from './enemies';

/**
 * What every system receives. Systems read shared queries (player position, enemies
 * in range) through these objects and announce state changes on `bus`:
 * 'say', 'gulp', 'named', 'evolution', 'objective-complete', 'player-died',
 * 'enemy-killed', 'dragon-named', 'awakening', 'wave-clear', 'zone-complete', 'stats'.
 */
export interface Ctx {
  scene: Phaser.Scene;
  bus: Phaser.Events.EventEmitter;
  s: RunState;
  zone: ZoneDef;
  fx: Fx;
  player: Player;
  enemies: Enemies;
}
