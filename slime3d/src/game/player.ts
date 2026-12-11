import { PLAYER, SEED, JUICE } from '../config';
import { SlimeMesh, STAGE_RADII } from '../meshes/slime';
import type { Species } from '../data/enemies';
import type { RunState } from '../systems/state';
import type { ZoneDef } from '../data/zones';
import type { Collider } from '../render/world';
import type { Clock } from '../core/clock';
import type { Bus } from '../core/bus';
import type { Fx } from './fx';
import { sfx } from '../systems/audio';

/** The slime: movement with circle collisions, HP, invulnerability, popping. */
export class Player {
  readonly mesh = new SlimeMesh();
  x: number;
  y: number;
  /** Same object the mana orbs home into: {x, z} in world terms. */
  readonly pos = { x: 0, z: 0 };
  facing = 0;
  lockedMs = 0;
  frozen = false;
  dead = false;
  stretch = 0;
  private invulnMs = 0;
  private speed01 = 0;
  private stepMs = 0;
  /** Extra solid circles (dragon barrier posts etc). */
  walls: Collider[] = [];
  barrierX = Infinity;

  constructor(private s: RunState, private fx: Fx, private bus: Bus, private clock: Clock,
    private zone: ZoneDef, colliders: Collider[], x: number, y: number) {
    this.x = x;
    this.y = y;
    this.walls = colliders;
    this.mesh.setStage(s.stage);
    this.sync();
  }

  get radius(): number { return STAGE_RADII[this.s.stage]; }
  get canAct(): boolean { return !this.dead && !this.frozen && this.lockedMs <= 0; }

  setStage(stage: 1 | 2 | 3 | 4): void { this.mesh.setStage(stage); }

  private speed(): number {
    return PLAYER.speed * (this.s.stage >= 3 ? SEED.playerSpeedMult : 1);
  }

  update(dt: number, mx: number, my: number, timeMs: number): void {
    if (this.lockedMs > 0) this.lockedMs -= dt;
    if (this.invulnMs > 0) {
      this.invulnMs -= dt;
      this.mesh.root.visible = this.dead ? false : !(this.invulnMs > 0 && Math.floor(this.invulnMs / 80) % 2 === 0);
    }
    const moving = this.canAct && (mx !== 0 || my !== 0);
    if (moving) {
      const len = Math.hypot(mx, my);
      this.facing = Math.atan2(my, mx);
      const st = (this.speed() * dt) / 1000;
      this.move((mx / len) * st, (my / len) * st);
      this.stepMs -= dt;
      if (this.stepMs <= 0) { this.stepMs = 280; sfx.squish(); }
    }
    this.speed01 += ((moving ? 1 : 0) - this.speed01) * Math.min(1, dt * 0.012);
    // Turn smoothly toward facing (3D yaw: +z forward).
    const want = Math.atan2(Math.cos(this.facing), Math.sin(this.facing));
    let d = want - this.mesh.root.rotation.y;
    d = Math.atan2(Math.sin(d), Math.cos(d));
    this.mesh.root.rotation.y += d * Math.min(1, dt * 0.015);
    this.mesh.update(dt, timeMs, this.speed01, this.stretch);
    this.sync();
  }

  /** Move with push-out against circle colliders, the barrier and the zone bounds. */
  private move(dx: number, dy: number): void {
    const r = this.radius * 0.85;
    let x = this.x + dx;
    let y = this.y + dy;
    for (const c of this.walls) {
      const ox = x - c.x;
      const oy = y - c.y;
      const min = c.r + r;
      const d2 = ox * ox + oy * oy;
      if (d2 < min * min && d2 > 0.0001) {
        const d = Math.sqrt(d2);
        x = c.x + (ox / d) * min;
        y = c.y + (oy / d) * min;
      }
    }
    if (x + r > this.barrierX - 7) x = this.barrierX - 7 - r;
    const b = this.zone.bounds;
    this.x = Math.max(b.x + r, Math.min(b.x + b.w - r, x));
    this.y = Math.max(b.y + r, Math.min(b.y + b.h - r, y));
  }

  sync(): void {
    this.pos.x = this.x;
    this.pos.z = this.y;
    this.mesh.root.position.set(this.x, 0, this.y);
  }

  heal(n: number): void {
    this.s.hp = Math.min(PLAYER.maxHp, this.s.hp + n);
  }

  hurt(damage: number, by: Species): void {
    if (this.dead || this.invulnMs > 0 || this.frozen) return;
    this.s.hp -= damage;
    this.invulnMs = PLAYER.invulnerableMs;
    sfx.hurt();
    this.fx.shake(damage >= JUICE.bigHitTaken ? 0.55 : 0.3);
    this.fx.flash('#ff2a3a', 220, damage >= JUICE.bigHitTaken ? 0.3 : 0.18);
    this.fx.burst(this.x, this.y, 0x7ed6f2, 6, 160, 450, 2.5);
    this.stretch = 0.6;
    this.clock.tween<Player>(this, { to: { stretch: 0 }, ms: 260 });
    if (this.s.hp <= 0) this.pop(by);
  }

  /** Death: pop into droplets, reform at the respawn point. No game over. */
  private pop(by: Species): void {
    this.dead = true;
    this.s.hp = 0;
    sfx.pop();
    this.fx.burst(this.x, this.y, 0x7ed6f2, 26, 260, 900, 4, 16, 1.3, 0.6);
    this.fx.ring(this.x, this.y, 0x7ed6f2, 90, 700);
    this.fx.shake(0.7);
    this.mesh.root.visible = false;
    this.bus.emit('player-died', by);
  }

  respawn(x: number, y: number): void {
    this.s.mana -= Math.floor(this.s.mana * PLAYER.deathManaLossPct);
    this.s.hp = PLAYER.maxHp;
    this.dead = false;
    this.x = x;
    this.y = y;
    this.sync();
    this.mesh.root.visible = true;
    this.setStage(this.s.stage);
    this.invulnMs = PLAYER.invulnerableMs;
    // Droplets gather back in.
    for (let i = 0; i < 14; i++) {
      const a = (i / 14) * Math.PI * 2;
      this.fx.emit(x + Math.cos(a) * 70, 10, y + Math.sin(a) * 70, -Math.cos(a) * 140, 0, -Math.sin(a) * 140, 0x7ed6f2, 480, 3.5);
    }
    this.fx.flash('#7ed6f2', 300, 0.35);
  }

  /** Long stretch for gulps. */
  gulpStretch(ms: number): void {
    this.clock.kill(this);
    this.clock.tween<Player>(this, { to: { stretch: 1 }, ms: ms / 2, yoyo: true, ease: (t) => 0.5 - 0.5 * Math.cos(Math.PI * t) });
  }
}
