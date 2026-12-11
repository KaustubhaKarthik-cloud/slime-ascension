/** Game clock: scaled timers and tweens. timeScale < 1 = slow motion; paused stops both. */

type Ease = (t: number) => number;
export const EASE = {
  linear: (t: number) => t,
  out: (t: number) => 1 - (1 - t) * (1 - t),
  in: (t: number) => t * t,
  inOut: (t: number) => (t < 0.5 ? 2 * t * t : 1 - ((-2 * t + 2) ** 2) / 2),
  backOut: (t: number) => { const c = 1.70158; return 1 + (c + 1) * (t - 1) ** 3 + c * (t - 1) ** 2; },
  sine: (t: number) => 0.5 - 0.5 * Math.cos(Math.PI * t),
} satisfies Record<string, Ease>;

interface Timer { at: number; fn: () => void; dead: boolean }

export interface TweenOpts<T> {
  to: Partial<Record<keyof T, number>>;
  ms: number;
  ease?: Ease;
  delay?: number;
  yoyo?: boolean;
  repeat?: number; // -1 = forever
  onDone?: () => void;
}

interface Tween {
  target: Record<string, number>;
  from: Record<string, number>;
  to: Record<string, number>;
  ms: number; t: number; delay: number;
  ease: Ease; yoyo: boolean; repeat: number; dir: 1 | -1;
  onDone?: () => void;
  dead: boolean;
}

export class Clock {
  now = 0;
  timeScale = 1;
  paused = false;
  private timers: Timer[] = [];
  private tweens: Tween[] = [];

  after(ms: number, fn: () => void): Timer {
    const t = { at: this.now + ms, fn, dead: false };
    this.timers.push(t);
    return t;
  }

  every(ms: number, fn: () => void): void {
    const loop = (): void => { fn(); this.after(ms, loop); };
    this.after(ms, loop);
  }

  tween<T extends object>(target: T, o: TweenOpts<T>): void {
    const tg = target as unknown as Record<string, number>;
    const from: Record<string, number> = {};
    for (const k in o.to) from[k] = tg[k];
    this.tweens.push({
      target: tg, from, to: o.to as Record<string, number>, ms: Math.max(1, o.ms), t: 0, delay: o.delay ?? 0,
      ease: o.ease ?? EASE.out, yoyo: !!o.yoyo, repeat: o.repeat ?? 0, dir: 1, onDone: o.onDone, dead: false,
    });
  }

  kill(target: object): void {
    for (const t of this.tweens) if (t.target === target) t.dead = true;
  }

  /** realMs: unscaled frame time. Returns scaled dt actually simulated. */
  update(realMs: number): number {
    if (this.paused) return 0;
    const dt = realMs * this.timeScale;
    this.now += dt;
    for (let i = 0; i < this.timers.length; i++) {
      const t = this.timers[i];
      if (!t.dead && t.at <= this.now) { t.dead = true; t.fn(); }
    }
    if (this.timers.length > 64) this.timers = this.timers.filter((t) => !t.dead);
    for (const tw of this.tweens) {
      if (tw.dead) continue;
      if (tw.delay > 0) { tw.delay -= dt; continue; }
      tw.t += dt * tw.dir;
      const p = Math.min(1, Math.max(0, tw.t / tw.ms));
      const e = tw.ease(p);
      for (const k in tw.to) tw.target[k] = tw.from[k] + (tw.to[k] - tw.from[k]) * e;
      const end = tw.dir === 1 ? tw.t >= tw.ms : tw.t <= 0;
      if (!end) continue;
      if (tw.yoyo && tw.dir === 1) { tw.dir = -1; continue; }
      if (tw.repeat !== 0) {
        if (tw.repeat > 0) tw.repeat--;
        tw.dir = 1; tw.t = 0;
        continue;
      }
      tw.dead = true;
      tw.onDone?.();
    }
    if (this.tweens.length > 64) this.tweens = this.tweens.filter((t) => !t.dead);
    return dt;
  }

  clear(): void {
    this.timers = [];
    this.tweens = [];
    this.timeScale = 1;
    this.paused = false;
  }
}
