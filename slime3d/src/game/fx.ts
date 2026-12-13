import * as THREE from 'three';
import { JUICE } from '../config';
import { GEO } from '../render/materials';
import { GLOW_TEX } from '../render/glow';
import type { Clock } from '../core/clock';
import type { Renderer } from '../render/renderer';
import type { Ui } from '../ui/ui';
import { mulberry32 } from '../data/layout';
import { sfx } from '../systems/audio';
import { ground } from '../world/terrain';

/** Live player position, so effects at the player follow it into the air. */
export const PLAYER_AT = { x: NaN, y: NaN, h: 0 };

interface Particle {
  active: boolean;
  x: number; y: number; z: number;
  vx: number; vy: number; vz: number;
  life: number; max: number; size: number;
  gravity: number;
  homing: { x: number; z: number; y?: number } | null;
}

interface Ring { mesh: THREE.Mesh; mat: THREE.MeshBasicMaterial; t: number; ms: number; r: number; active: boolean }

/** A running effect: return false when finished. dt is scaled game ms. */
export type Effect = (dt: number) => boolean;

const MAX_RINGS = 10;

/**
 * Pooled, allocation-free juice: instanced particles (capped at JUICE.maxParticles), ground
 * ripple rings, slow motion, hit-stop, shake, flashes. Particles use a seeded RNG so
 * captures stay reproducible.
 */
export class Fx {
  readonly group = new THREE.Group();
  private parts: Particle[] = [];
  private inst: THREE.InstancedMesh;
  private rings: Ring[] = [];
  private effects: Effect[] = [];
  private m = new THREE.Matrix4();
  private c = new THREE.Color();
  private right = new THREE.Vector3();
  private up = new THREE.Vector3();
  private at = new THREE.Vector3();
  private size = new THREE.Vector3();
  private q = new THREE.Quaternion();
  private roll = new THREE.Quaternion();
  private colors: THREE.Color[] = [];
  private rng = mulberry32(7);
  /** Real-time hit-stop owner id: only the newest call restores time (game-feel gotcha). */
  private stopId = 0;
  private slowUntil = 0;
  private realNow = 0;
  private stopUntil = 0;

  constructor(private clock: Clock, private r: Renderer, private ui: Ui) {
    this.inst = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({
      map: GLOW_TEX, color: 0xffffff, toneMapped: false, transparent: true, depthWrite: false,
      blending: THREE.AdditiveBlending, fog: false,
    }), JUICE.maxParticles);
    this.inst.frustumCulled = false;
    this.inst.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    for (let i = 0; i < JUICE.maxParticles; i++) {
      this.parts.push({ active: false, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, life: 0, max: 1, size: 1, gravity: 0, homing: null });
      this.colors.push(new THREE.Color());
      this.inst.setMatrixAt(i, this.m.makeScale(0, 0, 0));
      this.inst.setColorAt(i, this.c.setRGB(1, 1, 1));
    }
    this.group.add(this.inst);
    for (let i = 0; i < MAX_RINGS; i++) {
      const mat = new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false, transparent: true, depthWrite: false, side: THREE.DoubleSide });
      const mesh = new THREE.Mesh(GEO.ring, mat);
      mesh.rotation.x = -Math.PI / 2;
      mesh.visible = false;
      this.group.add(mesh);
      this.rings.push({ mesh, mat, t: 0, ms: 1, r: 1, active: false });
    }
  }

  rand(): number { return this.rng(); }

  /** World height that effect y-offsets are relative to: the player's feet, else the ground. */
  base(x: number, z: number): number {
    return x === PLAYER_AT.x && z === PLAYER_AT.y ? PLAYER_AT.h : ground(x, z);
  }

  private take(): number {
    for (let i = 0; i < this.parts.length; i++) if (!this.parts[i].active) return i;
    return -1; // cap reached: skip, never allocate
  }

  /** Spherical burst at a ground point. hot > 1 blooms. */
  burst(x: number, z: number, color: number, count: number, speed: number, lifeMs: number, size = 3, y = 12, hot = 1.6, gravity = 0.35): void {
    y += this.base(x, z);
    for (let n = 0; n < count; n++) {
      const i = this.take();
      if (i < 0) return;
      const a = (n / count) * Math.PI * 2 + this.rng() * 0.5;
      const up = 0.2 + this.rng() * 0.8;
      const s = speed * (0.55 + this.rng() * 0.45);
      const p = this.parts[i];
      Object.assign(p, { active: true, x, y, z, vx: Math.cos(a) * s, vy: up * s, vz: Math.sin(a) * s,
        life: lifeMs, max: lifeMs, size: size * (0.6 + this.rng() * 0.6), gravity, homing: null });
      this.colors[i].setHex(color).multiplyScalar(hot);
    }
  }

  /** One particle with explicit velocity (trails, embers, sparks). */
  emit(x: number, y: number, z: number, vx: number, vy: number, vz: number, color: number, lifeMs: number, size: number, hot = 1.6, gravity = 0): void {
    y += this.base(x, z);
    const i = this.take();
    if (i < 0) return;
    Object.assign(this.parts[i], { active: true, x, y, z, vx, vy, vz, life: lifeMs, max: lifeMs, size, gravity, homing: null });
    this.colors[i].setHex(color).multiplyScalar(hot);
  }

  /** Mana orbs: pop out, then home into the slime (target object is read live). */
  manaOrbs(x: number, z: number, target: { x: number; z: number }, n: number): void {
    for (let k = 0; k < n; k++) {
      const i = this.take();
      if (i < 0) return;
      const a = this.rng() * Math.PI * 2;
      Object.assign(this.parts[i], { active: true, x, y: this.base(x, z) + 14, z, vx: Math.cos(a) * 90, vy: 120 + this.rng() * 60, vz: Math.sin(a) * 90,
        life: 1100, max: 1100, size: 3.2, gravity: 0, homing: target });
      this.colors[i].setHex(0x6fd3ff).multiplyScalar(2.2);
    }
  }

  /** Ripple of beginnings: a glowing ring that runs across the ground. */
  ring(x: number, z: number, color: number, radius: number, ms = 900, hot = 2): void {
    const r = this.rings.find((q) => !q.active) ?? this.rings[0];
    r.active = true;
    r.t = 0;
    r.ms = ms;
    r.r = radius;
    r.mat.color.setHex(color).multiplyScalar(hot);
    r.mesh.position.set(x, this.base(x, z) + 2.5, z);
    r.mesh.visible = true;
  }

  add(e: Effect): void { this.effects.push(e); }

  shake(trauma = 0.4): void { this.r.addTrauma(trauma); }

  flash(color: string, ms = 250, alpha = 0.55): void { this.ui.flash(color, ms, alpha); }

  /** Slow motion for a stretch of real time. */
  slowMo(realMs: number = JUICE.slowMoMs, scale: number = JUICE.slowMoScale): void {
    this.slowUntil = Math.max(this.slowUntil, this.realNow + realMs);
    this.clock.timeScale = Math.min(this.clock.timeScale, scale);
    this.slowScale = scale;
  }
  private slowScale = 1;

  /** Hit-stop: near-freeze for a few real ms. Only the newest stop restores time. */
  hitStop(realMs = 60): void {
    if (this.realNow < this.stopUntil) return; // skip hits that land during an active stop
    this.stopId++;
    this.stopUntil = this.realNow + realMs;
  }

  /** realMs drives time scale restores; dt (scaled) drives the simulation of effects. */
  update(realMs: number, dt: number): void {
    this.realNow += realMs;
    const slowing = this.realNow < this.slowUntil;
    const stopping = this.realNow < this.stopUntil;
    this.clock.timeScale = stopping ? 0.04 : slowing ? this.slowScale : 1;

    const s = dt / 1000;
    const cam = this.r.camera;
    this.right.setFromMatrixColumn(cam.matrixWorld, 0);
    this.up.setFromMatrixColumn(cam.matrixWorld, 1);
    for (let i = 0; i < this.parts.length; i++) {
      const p = this.parts[i];
      if (!p.active) continue;
      p.life -= dt;
      if (p.life <= 0) {
        p.active = false;
        this.inst.setMatrixAt(i, this.m.makeScale(0, 0, 0));
        continue;
      }
      if (p.homing && p.life < p.max - 250) {
        const k = Math.min(1, s * 7);
        p.vx += ((p.homing.x - p.x) * 8 - p.vx) * k;
        p.vy += (((p.homing.y ?? 22) - p.y) * 8 - p.vy) * k;
        p.vz += ((p.homing.z - p.z) * 8 - p.vz) * k;
        if (Math.abs(p.homing.x - p.x) + Math.abs(p.homing.z - p.z) < 10) { p.life = 0; sfx.orb(); }
      }
      p.vy -= p.gravity * 1000 * s;
      p.x += p.vx * s;
      p.y += p.vy * s;
      p.z += p.vz * s;
      const k = p.homing ? 1 : Math.min(1, (p.life / p.max) * 1.6);
      // A quad turned to the camera and pulled out along its on-screen velocity: fast ones streak.
      const sx = p.vx * this.right.x + p.vy * this.right.y + p.vz * this.right.z;
      const sy = p.vx * this.up.x + p.vy * this.up.y + p.vz * this.up.z;
      const stretch = 1 + Math.min(2.6, Math.hypot(sx, sy) * 0.0065);
      const d = p.size * k * 4.2;
      this.q.copy(cam.quaternion).multiply(this.roll.setFromAxisAngle(this.at.set(0, 0, 1), Math.atan2(sy, sx)));
      this.m.compose(this.at.set(p.x, p.y, p.z), this.q, this.size.set(d * stretch, d / Math.sqrt(stretch), 1));
      this.inst.setMatrixAt(i, this.m);
      this.inst.setColorAt(i, this.c.copy(this.colors[i]).multiplyScalar(0.8));
    }
    this.inst.instanceMatrix.needsUpdate = true;
    if (this.inst.instanceColor) this.inst.instanceColor.needsUpdate = true;

    for (const r of this.rings) {
      if (!r.active) continue;
      r.t += dt;
      const p = Math.min(1, r.t / r.ms);
      const e = 1 - (1 - p) * (1 - p) * (1 - p);
      r.mesh.scale.setScalar(Math.max(0.01, r.r * e));
      r.mat.opacity = 1 - p;
      if (p >= 1) { r.active = false; r.mesh.visible = false; }
    }

    for (let i = this.effects.length - 1; i >= 0; i--) {
      if (!this.effects[i](dt)) this.effects.splice(i, 1);
    }
  }

  dispose(): void {
    this.effects.length = 0;
    this.inst.geometry.dispose();
    this.inst.dispose();
  }
}
