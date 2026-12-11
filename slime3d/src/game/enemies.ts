import * as THREE from 'three';
import { ENEMIES, ENEMY_AI, PLAYER, RESPAWN, AI_TUNING, JUICE, SKILLS } from '../config';
import { SPECIES, type Species, type SpeciesDef } from '../data/enemies';
import { addMana, type RunState } from '../systems/state';
import { buildEnemy, WEAK_HULL, type Rig } from '../meshes/enemies';
import { OUTLINE } from '../render/materials';
import type { ZoneDef } from '../data/zones';
import type { Clock } from '../core/clock';
import type { Bus } from '../core/bus';
import type { Player } from './player';
import type { Fx } from './fx';
import { sfx } from '../systems/audio';

const RED_HULL = new THREE.MeshBasicMaterial({ color: 0xff3b3b, side: THREE.BackSide });

export interface Enemy {
  species: Species;
  def: SpeciesDef;
  rig: Rig;
  hp: number;
  maxHp: number;
  spawnX: number;
  spawnY: number;
  active: boolean;
  captured: boolean;
  wave: boolean;
  weakened: boolean;
  wanderA: number;
  wanderT: number;
  windup: number;
  cooldown: number;
  slowMs: number;
  knockMs: number;
  hitMs: number;
  flashT: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  /** Visual-only: lift/scale while being swallowed. */
  lift: number;
  scale: number;
  hull: THREE.Material;
}

/** Enemy AI, HP, weakened state, contact attacks, respawn. Logic is the tested 2D port. */
export class Enemies {
  readonly list: Enemy[] = [];
  readonly group = new THREE.Group();

  constructor(private s: RunState, private zone: ZoneDef, private player: Player, private fx: Fx,
    private bus: Bus, private clock: Clock) {}

  spawn(species: Species, x: number, y: number, wave = false): Enemy {
    const def = SPECIES[species];
    const stats = ENEMIES[species];
    const rig = buildEnemy(species);
    rig.root.position.set(x, 0, y);
    this.group.add(rig.root);
    const e: Enemy = {
      species, def, rig, hp: stats.hp, maxHp: stats.hp, spawnX: x, spawnY: y,
      active: true, captured: false, wave, weakened: false,
      wanderA: this.fx.rand() * Math.PI * 2, wanderT: 0, windup: 0, cooldown: 0, slowMs: 0, knockMs: 0, hitMs: 0, flashT: 0,
      x, y, vx: 0, vy: 0, lift: 0, scale: 0.01, hull: OUTLINE,
    };
    // Pop in.
    this.clock.tween(e, { to: { scale: 1 }, ms: 380, ease: (t) => { const c = 1.70158; return 1 + (c + 1) * (t - 1) ** 3 + c * (t - 1) ** 2; } });
    if (wave) this.fx.burst(x, y, 0xb03a2e, 8, 120, 400, 3);
    this.list.push(e);
    return e;
  }

  nearest(x: number, y: number, range: number): Enemy | null {
    let best: Enemy | null = null;
    let bd = range;
    for (const e of this.list) {
      if (!e.active || e.captured) continue;
      const d = Math.hypot(e.x - x, e.y - y) - e.def.radius;
      if (d < bd) { bd = d; best = e; }
    }
    return best;
  }

  aliveWave(): number {
    let n = 0;
    for (const e of this.list) if (e.active && e.wave) n++;
    return n;
  }

  /** Gulpable enemies never drop below 1 HP: a skill is never lost to overkill. */
  damage(e: Enemy, amount: number, knockAngle?: number, knock = 0): void {
    if (!e.active || e.captured) return;
    e.hp -= amount;
    sfx.hit();
    const big = amount >= JUICE.bigHitDealt;
    this.fx.shake(big ? 0.45 : 0.15);
    if (big) this.fx.hitStop(70);
    if (knock > 0 && knockAngle !== undefined) {
      e.knockMs = AI_TUNING.knockbackMs;
      e.vx = Math.cos(knockAngle) * knock * 2;
      e.vy = Math.sin(knockAngle) * knock * 2;
    }
    e.hitMs = 90;
    e.rig.pivot.scale.set(1.25, 0.75, 1.25); // squash, springs back in update
    if (e.def.gulpable) {
      e.hp = Math.max(ENEMY_AI.gulpableMinHp, e.hp);
      if (!e.weakened && e.hp <= e.maxHp * PLAYER.weakenedThreshold) {
        e.weakened = true;
        this.fx.ring(e.x, e.y, 0xffffff, e.def.radius * 2.6, 500, 1.6);
      }
    } else if (e.hp <= 0) {
      this.kill(e);
    }
  }

  slow(e: Enemy, ms: number): void { e.slowMs = ms; }

  kill(e: Enemy): void {
    if (!e.active) return;
    const stats = ENEMIES[e.species];
    addMana(this.s, stats.mana);
    this.s.stats.souls += stats.souls;
    this.fx.burst(e.x, e.y, 0xffd166, 14, 220, 600, 3.5, 18);
    this.fx.burst(e.x, e.y, 0xb388ff, 6, 80, 900, 3, 24, 2, -0.08); // soul wisps rise
    this.fx.manaOrbs(e.x, e.y, this.player.pos, 4);
    sfx.kill();
    this.remove(e);
    this.bus.emit('enemy-killed', e.species);
  }

  capture(e: Enemy): void {
    e.captured = true;
    e.vx = 0;
    e.vy = 0;
    this.setHull(e, OUTLINE);
  }

  remove(e: Enemy): void {
    e.active = false;
    this.clock.kill(e);
    this.group.remove(e.rig.root);
    this.list.splice(this.list.indexOf(e), 1);
    if (e.def.boss) {
      if (!this.s.bossesDone.includes(e.species)) this.s.bossesDone.push(e.species);
    } else if (!e.wave) {
      this.clock.after(RESPAWN.ms, () => this.spawn(e.species, e.spawnX, e.spawnY));
    }
  }

  private setHull(e: Enemy, m: THREE.Material): void {
    if (e.hull === m) return;
    e.hull = m;
    for (const h of e.rig.hulls) h.material = m;
  }

  update(dt: number, timeMs: number): void {
    const p = this.player;
    const pr = p.radius;
    const s = dt / 1000;
    const b = this.zone.bounds;
    for (const e of this.list) {
      const root = e.rig.root;
      if (e.captured) {
        root.position.set(e.x, e.lift, e.y);
        root.scale.setScalar(Math.max(0.001, e.scale));
        root.rotation.y += dt * 0.02;
        continue;
      }
      const moving = Math.abs(e.vx) + Math.abs(e.vy) > 5;
      e.rig.animate(timeMs, moving);
      // Spring the hit squash back to rest.
      const pv = e.rig.pivot.scale;
      pv.x += (1 - pv.x) * Math.min(1, dt * 0.02);
      pv.y += (1 - pv.y) * Math.min(1, dt * 0.02);
      pv.z = pv.x;
      // Hull colour carries state: hit = white, wind-up = red, weakened = flashing white.
      if (e.hitMs > 0) e.hitMs -= dt;
      if (e.weakened) e.flashT += dt;
      const hull = e.hitMs > 0 ? WEAK_HULL : e.windup > 0 ? RED_HULL
        : e.weakened && Math.floor(e.flashT / 180) % 2 === 0 ? WEAK_HULL : OUTLINE;
      this.setHull(e, hull);

      this.step(e, dt, pr);
      e.x = Math.max(b.x + 10, Math.min(b.x + b.w - 10, e.x + e.vx * s));
      e.y = Math.max(b.y + 10, Math.min(b.y + b.h - 10, e.y + e.vy * s));
      root.position.set(e.x, 0, e.y);
      root.scale.setScalar(e.scale);
      if (moving) {
        const want = Math.atan2(e.vx, e.vy);
        let d = want - e.rig.pivot.rotation.y;
        d = Math.atan2(Math.sin(d), Math.cos(d));
        e.rig.pivot.rotation.y += d * Math.min(1, dt * 0.012);
      }
    }
  }

  private step(e: Enemy, dt: number, pr: number): void {
    const p = this.player;
    if (e.knockMs > 0) { e.knockMs -= dt; return; }
    if (e.slowMs > 0) e.slowMs -= dt;
    const stats = ENEMIES[e.species];
    let speed = stats.speed * (e.weakened ? ENEMY_AI.weakenedSpeedMult : 1);
    if (e.slowMs > 0) speed *= 1 - SKILLS.stickyThread.slowPct;
    const dx = p.x - e.x;
    const dy = p.y - e.y;
    const d = Math.hypot(dx, dy);
    const aggro = e.wave ? Infinity : ENEMY_AI.aggroRange;
    const contact = e.def.radius * 0.9 + pr + 6;

    if (e.cooldown > 0) e.cooldown -= dt;
    if (e.windup > 0) {
      e.windup -= dt;
      e.vx = 0;
      e.vy = 0;
      // Telegraph: rear back, then lunge on release.
      e.rig.pivot.position.z = -0.25 * e.def.radius * (1 - e.windup / ENEMY_AI.windupMs);
      if (e.windup <= 0) {
        e.rig.pivot.position.z = 0.35 * e.def.radius;
        if (!p.dead && d < contact + 14) p.hurt(stats.damage, e.species);
        e.cooldown = AI_TUNING.attackCooldownMs;
      }
      return;
    }
    e.rig.pivot.position.z *= 0.85;
    if (!p.dead && d < aggro) {
      if (d < contact && e.cooldown <= 0) {
        e.windup = ENEMY_AI.windupMs;
        sfx.windup();
        e.vx = 0;
        e.vy = 0;
        return;
      }
      const k = d > 1 ? speed / d : 0;
      e.vx = dx * k;
      e.vy = dy * k;
      if (d < contact) { e.vx = 0; e.vy = 0; e.rig.pivot.rotation.y = Math.atan2(dx, dy); }
    } else {
      e.wanderT -= dt;
      if (e.wanderT <= 0) {
        e.wanderT = AI_TUNING.wanderTurnMs * (0.6 + this.fx.rand() * 0.8);
        const home = Math.hypot(e.spawnX - e.x, e.spawnY - e.y);
        e.wanderA = home > AI_TUNING.leash
          ? Math.atan2(e.spawnY - e.y, e.spawnX - e.x)
          : this.fx.rand() * Math.PI * 2;
        const ws = speed * AI_TUNING.wanderSpeedMult;
        e.vx = Math.cos(e.wanderA) * ws;
        e.vy = Math.sin(e.wanderA) * ws;
      }
    }
  }
}
