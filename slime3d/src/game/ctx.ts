import type * as THREE from 'three';
import type { Bus } from '../core/bus';
import type { Clock } from '../core/clock';
import type { CameraRig } from '../core/camera';
import type { RunState } from '../systems/state';
import type { ZoneDef } from '../data/zones';
import type { Renderer } from '../render/renderer';
import type { OpenWorld } from '../world/openworld';
import type { Ui } from '../ui/ui';
import type { Fx } from './fx';
import type { Player } from './player';
import type { Enemies } from './enemies';

/**
 * What every system receives. Events on `bus`: 'gulp', 'gulp-enemy', 'named', 'evolution',
 * 'objective-complete', 'player-died', 'enemy-killed', 'dragon-named', 'awakening',
 * 'wave-clear', 'zone-complete', 'stats', 'cinematic'.
 */
export interface Ctx {
  bus: Bus;
  clock: Clock;
  s: RunState;
  /** The current chapter's definition (objectives, respawn point); the world never reloads. */
  zone: ZoneDef;
  r: Renderer;
  cam: CameraRig;
  /** Everything of this run lives under root; removed when the run ends. */
  root: THREE.Group;
  world: OpenWorld;
  ui: Ui;
  fx: Fx;
  player: Player;
  enemies: Enemies;
}
