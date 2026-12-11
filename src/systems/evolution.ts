import { EVOLUTION, JUICE } from '../config';
import type { Ctx } from './ctx';
import { firstTime } from './state';
import { sfx } from './audio';

const STAGE_TITLE = ['', 'Slime', 'Named Slime', 'Demon Lord Seed', 'True Demon Lord'];
export const stageTitle = (stage: number): string => STAGE_TITLE[stage];

/**
 * Stages: Slime -> Named Slime (Old Dragon) -> Demon Lord Seed (800 lifetime mana)
 * -> True Demon Lord (30 souls). Every evolution: banner, Voice line, slow motion.
 */
export class Evolution {
  constructor(private c: Ctx) {
    c.bus.on('dragon-named', () => this.evolve(2));
    c.bus.on('gulp', () => this.check());
    c.bus.on('enemy-killed', () => this.check());
  }

  private check(): void {
    const { s } = this.c;
    if (s.stage === 2 && s.stats.lifetimeMana >= EVOLUTION.seedLifetimeMana) this.evolve(3);
    if (s.stage === 3 && s.stats.souls >= EVOLUTION.awakeningSouls) this.awaken();
  }

  private evolve(stage: 2 | 3 | 4): void {
    const { s, player, fx, bus } = this.c;
    if (s.stage >= stage) return;
    s.stage = stage;
    player.setStage(stage);
    sfx.evolve();
    fx.slowMo();
    fx.burst(player.x, player.y, stage === 4 ? 0xffd166 : 0x7b61ff, 24, 300, 900, 1.3);
    fx.ring(player.x, player.y, stage === 4 ? 0xffd166 : 0xb388ff, 3);
    fx.showBanner(STAGE_TITLE[stage].toUpperCase(), `Evolution ${stage} of 4`);
    bus.emit('say', stage === 2 ? 'evolution_named' : stage === 3 ? 'evolution_seed' : 'evolution_lord');
    if (stage === 3 && firstTime(s, 'threat')) {
      bus.emit('say', 'threat', 0);
      bus.emit('say', 'threat', 1);
    }
    bus.emit('evolution', stage);
  }

  /** The Awakening: slow motion, gold light, followers face the player, then Big Gulp. */
  private awaken(): void {
    const { s, player, fx, bus, scene } = this.c;
    if (!firstTime(s, 'awakening')) return;
    player.frozen = true;
    fx.slowMo(JUICE.slowMoMs * 2);
    scene.cameras.main.flash(600, 255, 209, 102);
    bus.emit('awakening');
    bus.emit('say', 'finale', 0);
    scene.time.delayedCall(JUICE.awakeningHoldMs, () => {
      player.frozen = false;
      s.hasBigGulp = true;
      this.evolve(4);
      bus.emit('say', 'skill_bigGulp', 0);
      bus.emit('say', 'skill_bigGulp', 1);
    });
  }
}
