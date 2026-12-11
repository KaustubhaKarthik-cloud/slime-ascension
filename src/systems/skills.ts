import Phaser from 'phaser';
import { SKILLS } from '../config';
import { SKILL_SLOTS, type SkillId } from '../data/enemies';
import {
  drawBodyBump, drawWaterBlade, drawStickyCone, drawWebOverlay, drawFireCone, drawLightningBolt,
  drawBigGulpDome, drawHitSpark, SKILL_COLORS, EFFECT_SPECS, BIG_GULP_SPEC,
} from './effects';
import type { Ctx } from './ctx';
import type { Enemy } from './enemies';
import { firstTime } from './state';
import { sfx } from './audio';

interface Projectile {
  active: boolean;
  x: number; y: number; vx: number; vy: number;
  left: number; damage: number;
  img: Phaser.GameObjects.Image | null; // follower pellets; Water Blade draws through fx
}

const TAU = Math.PI * 2;

function angleDiff(a: number, b: number): number {
  let d = (a - b) % TAU;
  if (d > Math.PI) d -= TAU;
  if (d < -Math.PI) d += TAU;
  return Math.abs(d);
}

/** Casting, cooldowns and projectiles. Emits 'say' for first-use tips. */
export class Skills {
  readonly cooldowns: Record<SkillId | 'bodyBump' | 'bigGulp', number> = {
    bodyBump: 0, waterBlade: 0, stickyThread: 0, fireBreath: 0, lightningStrike: 0, bigGulp: 0,
  };
  private shots: Projectile[] = [];
  private pellets: Phaser.GameObjects.Image[] = [];

  constructor(private c: Ctx) {}

  /** Space: Big Gulp when ready after the Awakening, else the selected skill, else body bump. */
  cast(): void {
    const { s, player } = this.c;
    if (!player.canAct) return;
    if (s.hasBigGulp && this.cooldowns.bigGulp <= 0) return this.bigGulp();
    const id = SKILL_SLOTS[s.selected];
    if (s.skills.includes(id) && this.cooldowns[id] <= 0) {
      this.cooldowns[id] = SKILLS[id].cooldownMs;
      sfx.cast();
      if (firstTime(s, `use_${id}`)) this.c.bus.emit('say', `skill_${id}`, 1);
      if (id === 'waterBlade') this.waterBlade();
      else if (id === 'stickyThread') this.sticky();
      else if (id === 'fireBreath') this.fire();
      else this.lightning();
      return;
    }
    if (this.cooldowns.bodyBump <= 0) this.bump();
  }

  private cone(range: number, coneDeg: number, hit: (e: Enemy, a: number) => void): void {
    const { player, enemies } = this.c;
    const half = (coneDeg / 2) * (Math.PI / 180);
    for (const e of [...enemies.list]) {
      if (!e.active || e.captured) continue;
      const a = Math.atan2(e.y - player.y, e.x - player.x);
      const d = Math.hypot(e.x - player.x, e.y - player.y) - e.def.radius - player.radius;
      if (d <= range && (d <= 0 || angleDiff(a, player.facing) <= half)) hit(e, a);
    }
  }

  private spark(e: Enemy, color: number): void {
    this.c.fx.play(e.x, e.y, EFFECT_SPECS.hitSpark.lifeMs, (g, p) => drawHitSpark(g, 14, color, p));
  }

  private bump(): void {
    const { player, fx, enemies } = this.c;
    const b = SKILLS.bodyBump;
    this.cooldowns.bodyBump = b.cooldownMs;
    const ang = player.facing;
    fx.play(0, 0, EFFECT_SPECS.bodyBump.lifeMs, (g, p) => drawBodyBump(g, ang, p), player.sprite);
    player.gulpStretch(160);
    this.cone(b.range, 120, (e, a) => {
      enemies.damage(e, b.damage, a, b.knockback);
      this.spark(e, SKILL_COLORS.hitBump);
    });
  }

  private waterBlade(): void {
    const { player, fx } = this.c;
    const w = SKILLS.waterBlade;
    const ang = player.facing;
    const shot: Projectile = {
      active: true, x: player.x, y: player.y, vx: Math.cos(ang) * w.speed, vy: Math.sin(ang) * w.speed,
      left: w.range, damage: w.damage, img: null,
    };
    this.shots.push(shot);
    const travelMs = (w.range / w.speed) * 1000;
    fx.play(0, 0, travelMs, (g, p) => drawWaterBlade(g, ang, p), shot);
  }

  private sticky(): void {
    const { player, fx, enemies } = this.c;
    const t = SKILLS.stickyThread;
    const ang = player.facing;
    const seed = Math.floor(Math.random() * 1000);
    fx.play(0, 0, EFFECT_SPECS.stickyThread.lifeMs, (g, p) => drawStickyCone(g, ang, p, seed), player.sprite);
    this.cone(t.range, t.coneDeg, (e) => {
      enemies.damage(e, t.damage);
      if (!e.active) return;
      enemies.slow(e, t.slowMs);
      const r = e.def.radius;
      fx.play(0, 0, t.slowMs, (g, p) => drawWebOverlay(g, r, p), e);
    });
  }

  private fire(): void {
    const { player, fx, enemies } = this.c;
    const f = SKILLS.fireBreath;
    const ang = player.facing;
    fx.play(0, 0, EFFECT_SPECS.fireBreath.lifeMs, (g, p) => drawFireCone(g, ang, p), player.sprite);
    this.cone(f.range, f.coneDeg, (e) => {
      this.spark(e, SKILL_COLORS.hitFire);
      enemies.damage(e, f.damage);
    });
  }

  private lightning(): void {
    const { player, fx, enemies, scene } = this.c;
    const l = SKILLS.lightningStrike;
    const e = enemies.nearest(player.x, player.y, l.range);
    if (!e) return; // nothing in range: the cooldown is still spent, like any miss
    const seed = Math.floor(Math.random() * 1000);
    const x = e.x;
    const y = e.y;
    fx.play(x, y, EFFECT_SPECS.lightning.lifeMs, (g, p) => drawLightningBolt(g, 0, 0, seed, p), null, 960);
    scene.cameras.main.flash(90, 60, 60, 40);
    enemies.damage(e, l.damage);
  }

  /** Finale ultimate: swallows everything on screen. */
  private bigGulp(): void {
    const { player, fx, enemies, scene, bus, s } = this.c;
    this.cooldowns.bigGulp = SKILLS.bigGulp.cooldownMs;
    sfx.gulp();
    if (firstTime(s, 'use_bigGulp')) bus.emit('say', 'finale', 1);
    fx.play(0, 0, BIG_GULP_SPEC.totalMs, (g, p) => drawBigGulpDome(g, p), player.sprite, 520);
    player.gulpStretch(BIG_GULP_SPEC.totalMs);
    scene.time.delayedCall(BIG_GULP_SPEC.expandMs, () => {
      const view = Phaser.Geom.Rectangle.Inflate(Phaser.Geom.Rectangle.Clone(scene.cameras.main.worldView), 240, 240);
      for (const e of [...enemies.list]) {
        if (!e.active || e.captured || !view.contains(e.x, e.y)) continue;
        enemies.capture(e);
        scene.tweens.add({
          targets: e.sprite, x: player.x, y: player.y, scale: 0, duration: 450, ease: 'Cubic.In',
          onComplete: () => (e.def.gulpable ? bus.emit('gulp-enemy', e) : enemies.kill(e)),
        });
      }
      fx.ring(player.x, player.y, 0xffc93c, 3);
      fx.shake();
    });
  }

  /** Follower shots: small pellets. */
  firePellet(x: number, y: number, target: Enemy, speed: number, range: number, damage: number, tint: number): void {
    const a = Math.atan2(target.y - y, target.x - x);
    let img = this.pellets.pop() ?? null;
    if (!img) img = this.c.scene.add.image(x, y, 'pellet').setDepth(450);
    img.setPosition(x, y).setTint(tint).setVisible(true);
    this.shots.push({ active: true, x, y, vx: Math.cos(a) * speed, vy: Math.sin(a) * speed, left: range, damage, img });
  }

  update(dt: number): void {
    for (const k in this.cooldowns) {
      const key = k as keyof Skills['cooldowns'];
      if (this.cooldowns[key] > 0) this.cooldowns[key] -= dt;
    }
    const s = dt / 1000;
    const { enemies } = this.c;
    for (let i = this.shots.length - 1; i >= 0; i--) {
      const p = this.shots[i];
      const step = Math.hypot(p.vx, p.vy) * s;
      p.x += p.vx * s;
      p.y += p.vy * s;
      p.left -= step;
      p.img?.setPosition(p.x, p.y);
      let hit: Enemy | null = null;
      for (const e of enemies.list) {
        if (e.active && !e.captured && Math.hypot(e.x - p.x, e.y - p.y) < e.def.radius + 10) { hit = e; break; }
      }
      if (hit) {
        enemies.damage(hit, p.damage);
        this.spark(hit, p.img ? 0xffffff : SKILL_COLORS.hitWater);
      }
      if (hit || p.left <= 0) {
        p.active = false;
        if (p.img) { p.img.setVisible(false); this.pellets.push(p.img); }
        this.shots.splice(i, 1);
      }
    }
  }
}
