import type { Ctx } from '../game/ctx';
import { sfx } from './audio';

/**
 * Shows the first unfinished objective of the zone. Re-checks only when something
 * happens (gulp, named, evolution, kill, stats), never by polling.
 * Emits 'objective-complete' (index) and, when all are done, 'zone-complete'.
 */
export class Objectives {
  index = -1;
  text = '';
  private done = false;

  constructor(private c: Ctx) {
    for (const ev of ['gulp', 'named', 'evolution', 'enemy-killed', 'stats']) c.bus.on(ev, () => this.check());
    this.check();
  }

  /**
   * Stop tracking. A tracker reads whichever chapter is current, so one left running (chapter
   * select skips its chapter) would complete the next chapter a second time.
   */
  retire(): void {
    this.done = true;
    this.text = '';
  }

  check(): void {
    if (this.done) return;
    const { zone, s, bus } = this.c;
    const list = zone.objectives;
    let i = list.findIndex((o) => s.stats[o.stat] < o.target);
    if (i === -1) i = list.length;
    if (this.index >= 0 && i > this.index) {
      for (let k = this.index; k < i; k++) bus.emit('objective-complete', k);
      sfx.name();
    }
    this.index = i;
    if (i >= list.length) {
      this.done = true;
      this.text = '';
      bus.emit('zone-complete');
      return;
    }
    const o = list[i];
    this.text = o.target > 1 ? `${o.text}  ${Math.min(s.stats[o.stat], o.target)}/${o.target}` : o.text;
  }

  /** True when every objective before the last one is done (gates 'exited' / 'returned'). */
  onLast(): boolean {
    return this.index === this.c.zone.objectives.length - 1;
  }
}
