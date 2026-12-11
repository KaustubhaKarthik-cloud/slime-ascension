import { WAVES } from '../config';
import type { LineKey } from '../data/lines';
import type { Species } from '../data/enemies';
import type { Ctx } from './ctx';

const WAVE_LINES: Array<[LineKey, number]> = [['zone3_intro', 1], ['zone3_intro', 2], ['wave3', 0]];

/**
 * Zone 3 defence. Wave 1: 8 soldiers. Wave 2: 12 soldiers + captain. 30 souls -> The
 * Awakening (Evolution). Wave 3: 15 soldiers for Big Gulp. Clearing wave 3 ends the game.
 */
export class Waves {
  private pending = 0;

  constructor(private c: Ctx) {
    c.bus.on('enemy-killed', () => this.onKill());
    c.bus.on('evolution', (stage: number) => { if (stage === 4) this.start(2); });
  }

  begin(): void {
    this.c.scene.time.delayedCall(4000, () => this.start(0));
  }

  private start(w: number): void {
    const { s, bus, scene, enemies, zone } = this.c;
    s.wave = w;
    bus.emit('say', ...WAVE_LINES[w]);
    const pts = zone.waveSpawns!;
    const queue: Species[] = Array(WAVES.soldiers[w]).fill('soldier');
    if (w === WAVES.captainWave) queue.push('captain');
    this.pending = queue.length;
    queue.forEach((sp, i) => {
      scene.time.delayedCall(i * WAVES.spawnGapMs, () => {
        const p = pts[i % pts.length];
        enemies.spawn(sp, p.x + ((i * 37) % 60) - 30, p.y + ((i * 23) % 60) - 30, true);
        if (sp === 'captain') bus.emit('say', 'zone3_intro', 3);
        this.pending--;
      });
    });
  }

  private onKill(): void {
    const { s, bus, scene, enemies } = this.c;
    if (this.pending > 0 || enemies.aliveWave() > 0) return;
    bus.emit('wave-clear');
    if (s.wave === 0) {
      bus.emit('say', 'wave_clear');
      scene.time.delayedCall(WAVES.breakMs, () => this.start(1));
    } else if (s.wave === 2) {
      s.stats.wave3 = 1;
      bus.emit('stats');
    }
    // Wave 2 cleared means 30 souls: Evolution runs the Awakening, which starts wave 3.
  }
}
