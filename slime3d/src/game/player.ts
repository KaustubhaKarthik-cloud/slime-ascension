import * as THREE from 'three';
import { PLAYER, SEED, JUICE, MOVE } from '../config';
import { SlimeMesh, STAGE_RADII } from '../meshes/slime';
import { makeBody, type Body, type Air } from '../meshes/humanoid';
import type { Species } from '../data/enemies';
import type { RunState } from '../systems/state';
import type { ZoneDef } from '../data/zones';
import type { Collider } from '../world/openworld';
import { ground, caveRoof, roofTop, aboveCave, inCrater } from '../world/terrain';
import type { Clock } from '../core/clock';
import type { Bus } from '../core/bus';
import { PLAYER_AT, type Fx } from './fx';
import { sfx } from '../systems/audio';

/** Collision radius of the humanoid forms (the slime uses its body radius). */
const HUMAN_R = { 3: 16, 4: 20 } as const;

/**
 * The player in full 3D. Sim plane (x, y) = world (x, z); h = world height of the feet.
 * Walks on the terrain with gravity and jumps; from Demon Lord Seed on, it can fly.
 */
export class Player {
  readonly slime = new SlimeMesh();
  /** Holds whichever body is active; position = feet. */
  readonly root = new THREE.Group();
  private human: Body | null = null;
  x: number;
  y: number;
  h = 0;
  vh = 0;
  onGround = true;
  flying = false;
  /** On top of the Sealed Cave's roof (flew onto it), not inside the cave. */
  private overRoof = false;
  /** Same object the mana orbs home into: {x, z, y} in world terms. */
  readonly pos = { x: 0, z: 0, y: 0 };
  facing = 0;
  /** While an attack plays, walking does not turn the body away from what it is hitting. */
  aimMs = 0;
  lockedMs = 0;
  frozen = false;
  dead = false;
  stretch = 0;
  hidden = false;
  private invulnMs = 0;
  private speed01 = 0;
  private stepMs = 0;
  private jumps = 0;
  walls: Collider[] = [];
  barrierX = Infinity;

  constructor(private s: RunState, private fx: Fx, private bus: Bus, private clock: Clock,
    private zone: ZoneDef, colliders: Collider[], x: number, y: number) {
    this.x = x;
    this.y = y;
    this.h = ground(x, y);
    this.walls = colliders;
    this.root.add(this.slime.root);
    this.setStage(s.stage);
    this.sync();
  }

  get radius(): number { return this.s.stage >= 3 ? HUMAN_R[this.s.stage as 3 | 4] : STAGE_RADII[this.s.stage]; }
  /** Body height, for aim, camera and effects. */
  get height(): number { return this.human ? this.human.height : this.radius * 1.8; }
  get canAct(): boolean { return !this.dead && !this.frozen && this.lockedMs <= 0; }
  get canFly(): boolean { return this.s.stage >= 3; }
  /** Where prey dissolves: inside the slime, or the humanoid's chest. */
  get inner(): THREE.Group { return this.human ? this.human.inner : this.slime.inner; }
  get body(): Body | null { return this.human; }

  setStage(stage: 1 | 2 | 3 | 4): void {
    this.slime.setStage(stage);
    if (stage >= 3) {
      if (this.human) this.root.remove(this.human.root);
      this.human = makeBody(stage as 3 | 4);
      this.root.add(this.human.root);
      this.slime.root.visible = false;
    } else {
      this.slime.root.visible = true;
    }
  }

  setZone(z: ZoneDef): void { this.zone = z; }

  private speed(): number {
    if (this.flying) return this.s.stage === 4 ? MOVE.flyLord : MOVE.fly;
    return PLAYER.speed * (this.s.stage >= 3 ? SEED.playerSpeedMult : 1);
  }

  jump(): void {
    if (!this.canAct || this.flying) return;
    if (this.onGround) {
      this.vh = MOVE.jump * (this.s.stage >= 3 ? 1.1 : 1);
      this.onGround = false;
      this.jumps = 1;
      sfx.squish();
      this.fx.burst(this.x, this.y, 0xd8e8ff, 6, 90, 300, 2.2, 2, 1.1, 0.2);
    } else if (this.jumps === 1 && this.s.stage >= 2) {
      // Named slime and up get a double jump.
      this.vh = MOVE.jump * 0.85;
      this.jumps = 2;
      sfx.squish();
    }
  }

  toggleFly(): void {
    if (!this.canFly || this.dead || this.frozen) return;
    this.flying = !this.flying;
    this.vh = this.flying ? 260 : 0;
    this.onGround = false;
    sfx.flap();
    this.fx.ring(this.x, this.y, 0xb388ff, 80, 500);
  }

  /**
   * mx = strafe, my = forward (camera relative), yaw = camera yaw.
   * up/down: Space/Ctrl while flying. sprint: Shift.
   */
  update(dt: number, mx: number, my: number, yaw: number, up: boolean, down: boolean, sprint: boolean, timeMs: number): void {
    if (this.lockedMs > 0) this.lockedMs -= dt;
    if (this.aimMs > 0) this.aimMs -= dt;
    const vis = !this.dead && !this.hidden;
    if (this.invulnMs > 0) {
      this.invulnMs -= dt;
      this.root.visible = vis && !(this.invulnMs > 0 && Math.floor(this.invulnMs / 80) % 2 === 0);
    } else this.root.visible = vis;
    const s = dt / 1000;
    const moving = this.canAct && (mx !== 0 || my !== 0);
    let run = 0;
    if (moving) {
      // Camera-relative: forward = (-sin yaw, -cos yaw), right = (cos yaw, -sin yaw).
      let dx = -Math.sin(yaw) * my + Math.cos(yaw) * mx;
      let dy = -Math.cos(yaw) * my - Math.sin(yaw) * mx;
      const len = Math.hypot(dx, dy);
      dx /= len;
      dy /= len;
      if (this.aimMs <= 0) this.facing = Math.atan2(dy, dx);
      run = sprint ? MOVE.sprint : 1;
      const st = this.speed() * run * s;
      this.move(dx * st, dy * st);
      if (this.onGround) {
        this.stepMs -= dt * run;
        if (this.stepMs <= 0) { this.stepMs = this.s.stage >= 3 ? 340 : 280; sfx.squish(); }
      }
    }
    // Vertical: flight or gravity. Over the crater, the mountain is solid ground from above
    // (you flew onto it) and the cave roof under it is a ceiling from below (you are inside).
    const roofY = caveRoof(this.x, this.y);
    // Decided when you arrive over the roof, then kept (a bump in the rock never drops you
    // through); a teleport down to the cave floor resets it.
    const onRoof = this.overRoof = roofY !== Infinity && (this.overRoof ? this.h >= roofY - 60 : aboveCave(this.x, this.y, this.h));
    const g = onRoof ? Math.max(ground(this.x, this.y), roofTop(this.x, this.y)) : ground(this.x, this.y);
    if (this.flying && !this.dead) {
      const target = this.canAct ? (up ? MOVE.flyVertical : 0) - (down ? MOVE.flyVertical : 0) : 0;
      this.vh += (target - this.vh) * Math.min(1, dt * 0.008);
      this.h = Math.min(g + 1600, this.h + this.vh * s);
      if (this.h <= g + 1 && down) {
        this.flying = false;
        this.onGround = true;
        this.vh = 0;
        this.fx.burst(this.x, this.y, 0xd8e8ff, 16, 170, 450, 3, 2, 1.1, 0.2);
        this.fx.ring(this.x, this.y, 0xcfe0ff, 80, 420, 1.8);
        this.fx.shake(0.25);
      }
      if (this.h < g) this.h = g;
    } else {
      this.flying = false;
      this.vh -= MOVE.gravity * s;
      this.h += this.vh * s;
      if (this.h <= g) {
        if (!this.onGround && this.vh < -520) {
          this.fx.burst(this.x, this.y, 0xd8e8ff, 8, 120, 380, 2.4, 2, 1.1, 0.2);
          this.fx.shake(0.12);
          if (!this.human) {
            this.stretch = -0.55; // squash on landing (design sheet)
            this.clock.tween<Player>(this, { to: { stretch: 0 }, ms: 220 });
          }
        }
        this.h = g;
        this.vh = 0;
        this.onGround = true;
        this.jumps = 0;
      } else if (this.h > g + 4) this.onGround = false;
    }
    // Inside, the cave roof caps flight and jumps.
    if (!onRoof) {
      const roof = roofY - this.height - 8;
      if (this.h > roof) { this.h = Math.max(g, roof); if (this.vh > 0) this.vh = 0; }
    }
    // Facing / body.
    const speedK = moving ? Math.min(1.4, run) : 0;
    this.speed01 += (speedK - this.speed01) * Math.min(1, dt * 0.012);
    const want = Math.atan2(Math.cos(this.facing), Math.sin(this.facing));
    let d = want - this.root.rotation.y;
    d = Math.atan2(Math.sin(d), Math.cos(d));
    this.root.rotation.y += d * Math.min(1, dt * 0.015);
    const air: Air = this.flying ? 'fly' : this.onGround ? 'ground' : 'jump';
    if (this.human) {
      this.human.update(dt, timeMs, this.speed01, air);
      if (this.human.punch > 0) this.human.punch = Math.max(0, this.human.punch - dt / 260);
      if (this.human.cast > 0) this.human.cast = Math.max(0, this.human.cast - dt / 420);
    } else {
      this.slime.update(dt, timeMs, this.speed01, this.stretch + (air === 'jump' ? Math.min(0.4, Math.abs(this.vh) / 1400) : 0));
    }
    this.sync();
  }

  /** Move with push-out against colliders, steep terrain, the dragon barrier and world bounds. */
  private move(dx: number, dy: number): void {
    const r = this.radius * 0.85;
    let x = this.x + dx;
    let y = this.y + dy;
    // Terrain: you cannot walk up a cliff (you can fly over it).
    if (!this.flying) {
      const step = Math.max(14, Math.hypot(dx, dy) * MOVE.maxStepSlope);
      const floor = Math.max(this.h, ground(this.x, this.y));
      if (ground(x, this.y) - floor > step) x = this.x;
      if (ground(this.x, y) - floor > step) y = this.y;
      if (ground(x, y) - floor > step) { x = this.x; y = this.y; }
    }
    for (const c of this.walls) {
      if (c.top !== undefined && this.h > c.top) continue;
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
    // The dragon's barrier: a wall across the inside of the crater. It only stops you crossing it
    // from the cave side (never the lake or mountains in the same latitude, nor the roof above).
    const wall = this.barrierX - 7 - r;
    if (x > wall && this.x <= wall + 0.5 && inCrater(this.x, this.y) && !aboveCave(this.x, this.y, this.h)) x = wall;
    const b = this.zone.bounds;
    this.x = Math.max(b.x + r, Math.min(b.x + b.w - r, x));
    this.y = Math.max(b.y + r, Math.min(b.y + b.h - r, y));
  }

  sync(): void {
    this.pos.x = this.x;
    this.pos.z = this.y;
    this.pos.y = this.h + this.height * 0.55;
    PLAYER_AT.x = this.x;
    PLAYER_AT.y = this.y;
    PLAYER_AT.h = this.h;
    this.root.position.set(this.x, this.h, this.y);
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
    if (!this.human) {
      this.stretch = 0.6;
      this.clock.tween<Player>(this, { to: { stretch: 0 }, ms: 260 });
    }
    if (this.s.hp <= 0) this.pop(by);
  }

  /** Death: pop into droplets, reform at the respawn point. No game over. */
  private pop(by: Species): void {
    this.dead = true;
    this.flying = false;
    this.s.hp = 0;
    sfx.pop();
    this.fx.burst(this.x, this.y, 0x7ed6f2, 26, 260, 900, 4, 16, 1.3, 0.6);
    this.fx.ring(this.x, this.y, 0x7ed6f2, 90, 700);
    this.fx.shake(0.7);
    this.root.visible = false;
    this.bus.emit('player-died', by);
  }

  respawn(x: number, y: number): void {
    this.s.mana -= Math.floor(this.s.mana * PLAYER.deathManaLossPct);
    this.s.hp = PLAYER.maxHp;
    this.dead = false;
    this.x = x;
    this.y = y;
    this.h = ground(x, y);
    this.vh = 0;
    this.sync();
    this.root.visible = true;
    this.invulnMs = PLAYER.invulnerableMs;
    for (let i = 0; i < 14; i++) {
      const a = (i / 14) * Math.PI * 2;
      this.fx.emit(x + Math.cos(a) * 70, 10, y + Math.sin(a) * 70, -Math.cos(a) * 140, 0, -Math.sin(a) * 140, 0x7ed6f2, 480, 3.5);
    }
    this.fx.flash('#7ed6f2', 300, 0.35);
  }

  /** Long stretch for gulps (the humanoid does a cast pose instead). */
  gulpStretch(ms: number): void {
    if (this.human) { this.human.cast = 1; return; }
    this.clock.kill(this);
    this.clock.tween<Player>(this, { to: { stretch: 1 }, ms: ms / 2, yoyo: true, ease: (t) => 0.5 - 0.5 * Math.cos(Math.PI * t) });
  }
}
