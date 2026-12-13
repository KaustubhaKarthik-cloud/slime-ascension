import * as THREE from 'three';
import type { Renderer } from '../render/renderer';
import { ground, caveRoof, roofTop } from '../world/terrain';

/** Inside the cave its roof is a ceiling the camera arm must stay under. (From above, the roof is
 * a floor: the camera is lifted over it below instead of pulled in.) */
function roofBlocks(x: number, y: number, z: number, targetFeet: number, tx: number, tz: number): boolean {
  const r = caveRoof(x, z);
  if (r === Infinity) return false;
  const outside = targetFeet >= Math.min(r, caveRoof(tx, tz)) - 4;
  return !outside && y > r - 14;
}

/**
 * Third-person spring-arm camera with mouse look, and a first-person mode (V).
 * Sim (x, y) is world (x, z). Arm length comes from the renderer rig (tweened per stage).
 */
export class CameraRig {
  yaw = Math.PI;   // looking north (-z) at the start
  pitch = 0.32;    // radians, positive = looking down
  fpp = false;
  sensitivity = 1;
  invertY = false;
  /** Mouse-wheel zoom: multiplies the arm length (< 1 closer, > 1 further). */
  zoom = 1;
  private pos = new THREE.Vector3();
  private look = new THREE.Vector3();
  private dist = 0;
  private fwd = new THREE.Vector3();

  constructor(private r: Renderer) {}

  /** Mouse delta in pixels. */
  turn(dx: number, dy: number): void {
    const k = 0.0022 * this.sensitivity;
    this.yaw -= dx * k;
    this.pitch += dy * k * (this.invertY ? -1 : 1);
    this.pitch = Math.max(this.fpp ? -1.35 : -0.55, Math.min(1.35, this.pitch));
  }

  /** Wheel delta in pixels: negative (scroll forward) zooms in. */
  wheel(dy: number): void {
    this.zoom = Math.max(0.45, Math.min(2.4, this.zoom * Math.exp(dy * 0.0012)));
  }

  /** Horizontal forward (sim x, y) of the camera: W moves this way. */
  forward2(): { x: number; y: number } {
    return { x: -Math.sin(this.yaw), y: -Math.cos(this.yaw) };
  }

  /** Full 3D aim direction (unit). */
  aim(out: THREE.Vector3): THREE.Vector3 {
    return this.r.camera.getWorldDirection(out);
  }

  /** px, py = sim position; pz = body world height; eye = eye height above pz. */
  update(px: number, py: number, pz: number, eye: number, realMs: number, snap = false): void {
    const c = this.r.camera;
    const { lift } = this.r.rig;
    const dist = this.r.rig.dist * this.zoom;
    const cp = Math.cos(this.pitch);
    this.fwd.set(-Math.sin(this.yaw) * cp, -Math.sin(this.pitch), -Math.cos(this.yaw) * cp);
    if (this.fpp) {
      this.pos.set(px, pz + eye, py);
      c.position.copy(this.pos);
      c.lookAt(this.look.copy(this.pos).add(this.fwd));
      this.r.shake(realMs);
      return;
    }
    const tx = px;
    const ty = pz + lift;
    const tz = py;
    // Spring arm: shorten when terrain is in the way (sampled along the arm).
    let want = dist;
    for (let i = 1; i <= 12; i++) {
      const d = (dist * i) / 12;
      const x = tx - this.fwd.x * d;
      const y = ty - this.fwd.y * d;
      const z = tz - this.fwd.z * d;
      if (y < ground(x, z) + 6 || roofBlocks(x, y, z, pz, tx, tz)) { want = Math.max(12, (dist * (i - 1)) / 12); break; }
    }
    const k = snap ? 1 : 1 - Math.exp(-realMs * (want < this.dist ? 0.03 : 0.006));
    this.dist += (want - this.dist) * k;
    this.pos.set(tx - this.fwd.x * this.dist, ty - this.fwd.y * this.dist, tz - this.fwd.z * this.dist);
    const gy = ground(this.pos.x, this.pos.z) + 5;
    if (this.pos.y < gy) this.pos.y = gy;
    const r = caveRoof(this.pos.x, this.pos.z);
    if (r !== Infinity) {
      if (pz >= Math.min(r, caveRoof(tx, tz)) - 4) this.pos.y = Math.max(this.pos.y, roofTop(this.pos.x, this.pos.z) + 6);
      else this.pos.y = Math.min(this.pos.y, r - 14);
    }
    c.position.copy(this.pos);
    c.lookAt(this.look.set(tx, ty, tz));
    this.r.shake(realMs);
  }

  /** Cinematic orbit (menus, transformation). */
  orbit(cx: number, cy: number, cz: number, radius: number, height: number, angle: number): void {
    const c = this.r.camera;
    c.position.set(cx + Math.sin(angle) * radius, cy + height, cz + Math.cos(angle) * radius);
    c.lookAt(cx, cy + height * 0.25, cz);
  }
}
