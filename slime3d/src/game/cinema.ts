import type * as THREE from 'three';
import { ground, caveRoof } from '../world/terrain';

/** A camera move around a (live) subject: angle, distance and height eased over ms. */
export interface Shot {
  at: () => { x: number; y: number; z: number };
  a0: number; a1: number;
  r0: number; r1: number;
  h0: number; h1: number;
  ms: number;
}

const ease = (t: number): number => (t < 0.5 ? 2 * t * t : 1 - ((-2 * t + 2) ** 2) / 2);

/** Place the camera t ms into a shot; never under the ground or through the cave roof. */
export function frame(cam: THREE.PerspectiveCamera, s: Shot, t: number): void {
  const k = ease(Math.min(1, Math.max(0, t / s.ms)));
  const p = s.at();
  const a = s.a0 + (s.a1 - s.a0) * k;
  const r = s.r0 + (s.r1 - s.r0) * k;
  const x = p.x + Math.cos(a) * r;
  const z = p.z + Math.sin(a) * r;
  let y = Math.max(p.y + s.h0 + (s.h1 - s.h0) * k, ground(x, z) + 8);
  const roof = caveRoof(x, z);
  if (roof !== Infinity && p.y < roof) y = Math.min(y, roof - 16);
  cam.position.set(x, y, z);
  cam.lookAt(p.x, p.y, p.z);
}
