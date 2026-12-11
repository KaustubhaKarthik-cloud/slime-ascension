import Phaser from 'phaser';
import { ENEMIES, ENEMY_AI, PLAYER, RESPAWN, AI_TUNING, JUICE, SKILLS } from '../config';
import { SPECIES, type Species, type SpeciesDef } from '../data/enemies';
import { addMana, type RunState } from './state';
import type { Player } from './player';
import type { Fx } from './fx';
import { sfx } from './audio';

export interface Enemy {
  species: Species;
  def: SpeciesDef;
  sprite: Phaser.Physics.Arcade.Image;
  barBg: Phaser.GameObjects.Rectangle;
  bar: Phaser.GameObjects.Rectangle;
  hp: number;
  maxHp: number;
  spawnX: number;
  spawnY: number;
  /** false once gulped/killed: effects that follow it stop. */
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
  flashT: number;
  x: number; // mirrors sprite position, so effects can follow it
  y: number;
}

/** Enemy AI, HP, weakened state, contact attacks, respawn. */
export class Enemies {
  readonly list: Enemy[] = [];

  constructor(private scene: Phaser.Scene, private s: RunState, private player: Player, private fx: Fx,
    private bus: Phaser.Events.EventEmitter) {}

  spawn(species: Species, x: number, y: number, wave = false): Enemy {
    const def = SPECIES[species];
    const stats = ENEMIES[species];
    const sprite = this.scene.physics.add.image(x, y, `enemy_${species}`).setDepth(400);
    const half = sprite.width / 2;
    const br = def.radius * 0.8;
    sprite.body!.setCircle(br, half - br, half - br);
    sprite.setCollideWorldBounds(true);
    const barBg = this.scene.add.rectangle(x, y, 32, 5, 0x1e2128).setDepth(950).setVisible(false);
    const bar = this.scene.add.rectangle(x, y, 30, 3, 0xff5a4f).setOrigin(0, 0.5).setDepth(951).setVisible(false);
    const e: Enemy = {
      species, def, sprite, barBg, bar, hp: stats.hp, maxHp: stats.hp, spawnX: x, spawnY: y,
      active: true, captured: false, wave, weakened: false,
      wanderA: Math.random() * Math.PI * 2, wanderT: 0, windup: 0, cooldown: 0, slowMs: 0, knockMs: 0, flashT: 0,
      x, y,
    };
    this.list.push(e);
    return e;
  }

  /** Nearest live enemy within range of (x, y), or null. */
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

  /** Apply damage. Gulpable enemies never drop below 1 HP: a skill is never lost to overkill. */
  damage(e: Enemy, amount: number, knockAngle?: number, knock = 0): void {
    if (!e.active || e.captured) return;
    e.hp -= amount;
    sfx.hit();
    if (amount >= JUICE.bigHitDealt) this.fx.shake();
    if (knock > 0 && knockAngle !== undefined) {
      e.knockMs = AI_TUNING.knockbackMs;
      e.sprite.setVelocity(Math.cos(knockAngle) * knock * 2, Math.sin(knockAngle) * knock * 2);
    }
    e.sprite.setTintFill(0xffffff);
    this.scene.time.delayedCall(70, () => { if (e.active) e.sprite.clearTint(); });
    if (e.def.gulpable) {
      e.hp = Math.max(ENEMY_AI.gulpableMinHp, e.hp);
      if (!e.weakened && e.hp <= e.maxHp * PLAYER.weakenedThreshold) e.weakened = true;
    } else if (e.hp <= 0) {
      this.kill(e);
      return;
    }
    e.barBg.setVisible(true);
    e.bar.setVisible(true).setFillStyle(e.weakened ? 0xffffff : 0xff5a4f);
    e.bar.width = 30 * (e.hp / e.maxHp);
  }

  slow(e: Enemy, ms: number): void {
    e.slowMs = ms;
  }

  /** Humans die normally: mana + souls, then gone (or respawn rules). */
  kill(e: Enemy): void {
    if (!e.active) return;
    const stats = ENEMIES[e.species];
    addMana(this.s, stats.mana);
    this.s.stats.souls += stats.souls;
    this.fx.burst(e.x, e.y, 0xffd166, 10, 200, 500);
    this.fx.manaOrbs(e.x, e.y, 480, 22, 4);
    this.remove(e);
    this.bus.emit('enemy-killed', e.species);
  }

  /** Stop AI for a gulp in progress. */
  capture(e: Enemy): void {
    e.captured = true;
    e.sprite.setVelocity(0, 0);
    (e.sprite.body as Phaser.Physics.Arcade.Body).setEnable(false);
    e.barBg.setVisible(false);
    e.bar.setVisible(false);
  }

  /** Take an enemy out of the world; non-boss, non-wave enemies come back in 20 s. */
  remove(e: Enemy): void {
    e.active = false;
    e.sprite.destroy();
    e.barBg.destroy();
    e.bar.destroy();
    this.list.splice(this.list.indexOf(e), 1);
    if (e.def.boss) {
      if (!this.s.bossesDone.includes(e.species)) this.s.bossesDone.push(e.species);
    } else if (!e.wave) {
      this.scene.time.delayedCall(RESPAWN.ms, () => this.spawn(e.species, e.spawnX, e.spawnY));
    }
  }

  update(dt: number): void {
    const p = this.player;
    const pr = p.radius;
    for (const e of this.list) {
      if (e.captured) continue;
      const sp = e.sprite;
      e.x = sp.x;
      e.y = sp.y;
      if (e.barBg.visible) {
        e.barBg.setPosition(e.x, e.y - e.def.radius - 12);
        e.bar.setPosition(e.x - 15, e.y - e.def.radius - 12);
      }
      // Weakened: flashing white outline + gulp prompt colour on the bar.
      if (e.weakened) {
        e.flashT += dt;
        const key = Math.floor(e.flashT / 180) % 2 === 0 ? `enemy_${e.species}_w` : `enemy_${e.species}`;
        if (sp.texture.key !== key) sp.setTexture(key);
      }
      if (e.knockMs > 0) { e.knockMs -= dt; continue; }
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
        sp.setVelocity(0, 0);
        if (e.windup <= 0) {
          sp.clearTint();
          if (!p.dead && d < contact + 14) p.hurt(stats.damage, e.species);
          e.cooldown = AI_TUNING.attackCooldownMs;
        }
        continue;
      }
      if (!p.dead && d < aggro) {
        if (d < contact && e.cooldown <= 0) {
          e.windup = ENEMY_AI.windupMs; // visible wind-up flash before the hit
          sp.setTint(0xff6b6b);
          sp.setVelocity(0, 0);
          continue;
        }
        const k = d > 1 ? speed / d : 0;
        sp.setVelocity(dx * k, dy * k);
        sp.setRotation(Math.atan2(dy, dx) + Math.PI / 2);
      } else {
        e.wanderT -= dt;
        if (e.wanderT <= 0) {
          e.wanderT = AI_TUNING.wanderTurnMs * (0.6 + Math.random() * 0.8);
          const home = Math.hypot(e.spawnX - e.x, e.spawnY - e.y);
          e.wanderA = home > AI_TUNING.leash
            ? Math.atan2(e.spawnY - e.y, e.spawnX - e.x)
            : Math.random() * Math.PI * 2;
          const ws = speed * AI_TUNING.wanderSpeedMult;
          sp.setVelocity(Math.cos(e.wanderA) * ws, Math.sin(e.wanderA) * ws);
          sp.setRotation(e.wanderA + Math.PI / 2);
        }
      }
    }
  }
}
