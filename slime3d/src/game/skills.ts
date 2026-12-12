import type * as THREE from 'three';
import { SKILLS } from '../config';
import { SKILL_SLOTS, type SkillId } from '../data/enemies';
import type { Ctx } from './ctx';
import type { Enemy } from './enemies';
import { Vfx } from './vfx';
import { firstTime } from '../systems/state';
import { sfx } from '../systems/audio';
import { ground } from '../world/terrain';

interface Projectile {
  x: number; y: number; h: number; vx: number; vy: number; vh: number;
  left: number; damage: number;
  mesh: THREE.Mesh;
  pellet: boolean;
  /** Hugs the terrain (shot from the ground); aimed in 3D when shot from the air. */
  follow: boolean;
  trail: number;
}

const TAU = Math.PI * 2;
/** Soft lock: how far off the crosshair an enemy may be, and how near one counts from any side. */
const AIM_CONE = 0.75;
const MELEE_SNAP = 70;
function angleDiff(a: number, b: number): number {
  let d = (a - b) % TAU;
  if (d > Math.PI) d -= TAU;
  if (d < -Math.PI) d += TAU;
  return Math.abs(d);
}

/** Casting, cooldowns and projectiles: the 2D logic, with 3D effects from Vfx. */
export class Skills {
  readonly cooldowns: Record<SkillId | 'bodyBump' | 'bigGulp', number> = {
    bodyBump: 0, waterBlade: 0, stickyThread: 0, fireBreath: 0, lightningStrike: 0, bigGulp: 0,
  };
  readonly vfx: Vfx;
  private shots: Projectile[] = [];
  private combo = 2;
  private aimed: Enemy | null = null;

  constructor(private c: Ctx) {
    this.vfx = new Vfx(c.fx);
    c.root.add(this.vfx.group);
  }

  /**
   * Turn to the enemy being attacked: the one closest to the crosshair direction, or one right
   * beside you; with nobody around, straight ahead where the camera looks.
   */
  private faceAim(range: number): void {
    const { player, cam, enemies } = this.c;
    const fwd = Math.atan2(-Math.cos(cam.yaw), -Math.sin(cam.yaw));
    let best: Enemy | null = null;
    let bs = Infinity;
    for (const e of enemies.list) {
      if (!e.active || e.captured || e.dying > 0) continue;
      const d = Math.hypot(e.x - player.x, e.y - player.y) - e.def.radius - player.radius;
      if (d > range || Math.abs(e.h - player.h) > 90 + e.rig.height) continue;
      const off = angleDiff(Math.atan2(e.y - player.y, e.x - player.x), fwd);
      const close = d < MELEE_SNAP; // beside or even behind you: still the one you mean
      if (!close && off > AIM_CONE) continue;
      const score = off * (close ? 0.35 : 1) + Math.max(0, d) / Math.max(1, range);
      if (score < bs) { bs = score; best = e; }
    }
    player.facing = best ? Math.atan2(best.y - player.y, best.x - player.x) : fwd;
    this.aimed = best;
    player.aimMs = 380;
    player.root.rotation.y = Math.atan2(Math.cos(player.facing), Math.sin(player.facing));
  }

  /** R: the finale ultimate, once unlocked. */
  ultimate(): void {
    const { s, player } = this.c;
    if (player.canAct && s.hasBigGulp && this.cooldowns.bigGulp <= 0) this.bigGulp();
  }

  /** How far the selected skill can lock on. */
  private reach(id: SkillId): number {
    switch (id) {
      case 'waterBlade': return SKILLS.waterBlade.range * 1.4;
      case 'stickyThread': return SKILLS.stickyThread.range;
      case 'fireBreath': return SKILLS.fireBreath.range;
      default: return SKILLS.lightningStrike.range * 1.3;
    }
  }

  cast(): void {
    const { s, player, ui } = this.c;
    if (!player.canAct) return;
    const id = SKILL_SLOTS[s.selected];
    const ready = s.skills.includes(id) && this.cooldowns[id] <= 0;
    this.faceAim(ready ? this.reach(id) : SKILLS.bodyBump.range + 60);
    if (ready) {
      if (id === 'fireBreath') player.aimMs = 560; // the flames keep pouring: keep facing them
      this.cooldowns[id] = SKILLS[id].cooldownMs;
      if (firstTime(s, `use_${id}`)) ui.say(`skill_${id}`, 1);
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
      if (Math.abs(e.h - player.h) > 70 + e.rig.height) continue;
      if (d <= range && (d <= 0 || angleDiff(a, player.facing) <= half)) hit(e, a);
    }
  }

  private spark(e: Enemy, color: number): void {
    this.c.fx.burst(e.x, e.y, color, 7, 180, 300, 2.2, e.def.radius, 2.2);
  }

  private bump(): void {
    const { player, enemies } = this.c;
    const b = SKILLS.bodyBump;
    this.cooldowns.bodyBump = b.cooldownMs;
    sfx.bump();
    this.vfx.bump(player.x, player.y, player.facing, player.radius + 8);
    const body = player.body;
    // Humanoid: a punch combo (left, right, heavy) instead of the slime's body bump.
    const combo = body ? (this.combo = (this.combo + 1) % 3) : 0;
    if (body) { body.punch = 1; body.punchSide = combo % 2 ? -1 : 1; } else player.gulpStretch(160);
    const dmg = body ? (combo === 2 ? b.damage * 2.4 : b.damage * 1.5) : b.damage;
    const heavy = combo === 2;
    let landed = false;
    this.cone(b.range + (body ? 14 : 0), 120, (e, a) => {
      enemies.damage(e, dmg, a, b.knockback * (heavy ? 2.4 : 1.3));
      this.spark(e, 0xbfefff);
      this.c.fx.ring(e.x, e.y, heavy ? 0xffd166 : 0xcfeaff, e.def.radius * (heavy ? 4 : 2.4), heavy ? 320 : 200, 2);
      landed = true;
    });
    // Impact: a short freeze and a jolt, once per swing however many it catches.
    if (landed) {
      this.c.fx.hitStop(heavy ? 90 : 45);
      this.c.fx.shake(heavy ? 0.45 : 0.22);
    }
  }

  private waterBlade(): void {
    const { player } = this.c;
    const w = SKILLS.waterBlade;
    const ang = player.facing;
    sfx.water();
    if (player.body) player.body.cast = 1;
    const mesh = this.vfx.blade(ang);
    // On the ground the blade skims the terrain; in the air it follows the camera pitch.
    const follow = player.onGround;
    // In the air, aim straight at the locked enemy; otherwise along the camera.
    const t = this.aimed;
    const pitch = follow ? 0 : t
      ? Math.atan2(player.h + player.height * 0.55 - (t.h + t.rig.height * 0.5), Math.max(1, Math.hypot(t.x - player.x, t.y - player.y)))
      : this.c.cam.pitch - 0.12;
    const cp = Math.cos(pitch);
    this.shots.push({ x: player.x, y: player.y, h: player.h + player.height * 0.55,
      vx: Math.cos(ang) * w.speed * cp, vy: Math.sin(ang) * w.speed * cp, vh: -Math.sin(pitch) * w.speed,
      left: w.range * 1.4, damage: w.damage, mesh, pellet: false, follow, trail: 0 });
  }

  private sticky(): void {
    const { player, enemies, fx } = this.c;
    const t = SKILLS.stickyThread;
    sfx.thread();
    this.vfx.threads(player.x, player.y, player.facing, t.range + player.radius, t.coneDeg, player.radius * 0.9);
    this.cone(t.range, t.coneDeg, (e) => {
      enemies.damage(e, t.damage);
      if (!e.active) return;
      enemies.slow(e, t.slowMs);
      this.vfx.web(e, e.def.radius, t.slowMs);
      fx.burst(e.x, e.y, 0xc8d2e0, 5, 90, 300, 2, e.def.radius);
    });
  }

  private fire(): void {
    const { player, enemies } = this.c;
    const f = SKILLS.fireBreath;
    sfx.fire();
    this.vfx.fire(() => player.x + Math.cos(player.facing) * player.radius * 0.6,
      () => player.y + Math.sin(player.facing) * player.radius * 0.6,
      player.facing, f.range + player.radius, f.coneDeg, player.radius * 0.8, 520);
    this.c.fx.shake(0.2);
    this.cone(f.range, f.coneDeg, (e) => {
      this.spark(e, 0xff7a29);
      enemies.damage(e, f.damage);
    });
  }

  private lightning(): void {
    const { player, enemies, fx } = this.c;
    const l = SKILLS.lightningStrike;
    const e = this.aimed ?? enemies.nearest(player.x, player.y, l.range);
    if (!e) return void sfx.cast();
    if (player.body) player.body.cast = 1; // the cooldown is still spent, like any miss
    sfx.lightning();
    this.vfx.lightning(e.x, e.y);
    fx.flash('#fff6c0', 120, 0.35);
    fx.shake(0.45);
    fx.hitStop(60);
    enemies.damage(e, l.damage);
  }

  /** Finale ultimate: swallows everything near the screen. */
  private bigGulp(): void {
    const { player, enemies, bus, s, ui, fx, clock } = this.c;
    this.cooldowns.bigGulp = SKILLS.bigGulp.cooldownMs;
    sfx.bigGulpCharge();
    if (firstTime(s, 'use_bigGulp')) ui.say('finale', 1);
    player.lockedMs = 1000;
    player.gulpStretch(1600);
    const reach = 720;
    this.vfx.bigGulp(() => player.x, () => player.y, reach, () => {
      sfx.bigGulpBoom();
      fx.hitStop(110);
      fx.flash('#ffd166', 420, 0.5);
      fx.shake(0.9);
      fx.ring(player.x, player.y, 0xffc93c, reach * 1.1, 1100, 2.4);
      fx.ring(player.x, player.y, 0xffffff, reach * 0.6, 700, 2);
      for (const e of [...enemies.list]) {
        if (!e.active || e.captured || Math.hypot(e.x - player.x, e.y - player.y) > reach + 200) continue;
        enemies.capture(e);
        // Payload: each soldier is lifted and spirals into the slime.
        const sx = e.x;
        const sy = e.y;
        const a0 = Math.atan2(sy - player.y, sx - player.x);
        const d0 = Math.hypot(sx - player.x, sy - player.y);
        const k = { t: 0 };
        clock.tween(k, {
          to: { t: 1 }, ms: 650 + fx.rand() * 250, ease: (t) => t * t,
          onDone: () => (e.def.gulpable ? bus.emit('gulp-enemy', e) : enemies.kill(e)),
        });
        fx.add(() => {
          if (!e.active) return false;
          const a = a0 + k.t * 4;
          const d = d0 * (1 - k.t);
          e.x = player.x + Math.cos(a) * d;
          e.y = player.y + Math.sin(a) * d;
          e.lift = Math.sin(k.t * Math.PI) * 90 + k.t * player.radius;
          e.scale = 1 - 0.85 * k.t;
          return k.t < 1;
        });
      }
    });
  }

  /** Follower shots: small glowing pellets. */
  firePellet(x: number, y: number, target: Enemy, speed: number, range: number, damage: number, tint: number): void {
    const a = Math.atan2(target.y - y, target.x - x);
    const mesh = this.vfx.pellet(tint);
    const h = ground(x, y) + 14;
    const t = Math.max(0.05, Math.hypot(target.x - x, target.y - y) / speed);
    mesh.position.set(x, h, y);
    this.shots.push({ x, y, h, vx: Math.cos(a) * speed, vy: Math.sin(a) * speed,
      vh: (target.h + target.rig.height * 0.5 - h) / t, left: range, damage, mesh, pellet: true, follow: false, trail: 0 });
  }

  update(dt: number): void {
    for (const k in this.cooldowns) {
      const key = k as keyof Skills['cooldowns'];
      if (this.cooldowns[key] > 0) this.cooldowns[key] -= dt;
    }
    const s = dt / 1000;
    const { enemies, fx } = this.c;
    for (let i = this.shots.length - 1; i >= 0; i--) {
      const p = this.shots[i];
      const step = Math.hypot(p.vx, p.vy, p.vh) * s;
      p.x += p.vx * s;
      p.y += p.vy * s;
      p.h += p.vh * s;
      p.left -= step;
      const gy = ground(p.x, p.y);
      if (p.follow) p.h = gy + 12;
      p.mesh.position.set(p.x, p.h, p.y);
      if (!p.pellet) {
        p.trail += dt;
        while (p.trail > 18) {
          p.trail -= 18;
          fx.emit(p.x + (fx.rand() - 0.5) * 14, p.h - gy + (fx.rand() - 0.5) * 8, p.y + (fx.rand() - 0.5) * 14, 0, 30, 0, 0x4fc3f7, 280, 2.2, 1.8, 0.2);
        }
      }
      let hit: Enemy | null = null;
      for (const e of enemies.list) {
        if (e.active && !e.captured && e.dying === 0 && Math.hypot(e.x - p.x, e.y - p.y) < e.def.radius + 10
          && Math.abs(p.h - (e.h + e.rig.height * 0.5)) < e.rig.height * 0.7 + 14) { hit = e; break; }
      }
      if (hit) {
        enemies.damage(hit, p.damage);
        this.spark(hit, p.pellet ? 0xffffff : 0x4fc3f7);
      }
      if (hit || p.left <= 0 || p.h < gy - 2) {
        if (p.pellet) this.vfx.endPellet(p.mesh);
        else this.vfx.endBlade(p.mesh);
        this.shots.splice(i, 1);
      }
    }
  }
}
