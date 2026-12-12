/**
 * Hand-authored poses layered over the mixer: each entry says which way a limb should point,
 * in the character's own space (+x = their left, +y = up, +z = forward). Axis-independent, so
 * it works on any skeleton with these bone names.
 */
import * as THREE from 'three';

export type Dirs = Record<string, [number, number, number]>;

/** bone -> the bone whose position defines its direction. */
const CHILD: Record<string, string> = {
  spine_01: 'spine_02', spine_02: 'spine_03', neck_01: 'Head',
  upperarm_l: 'lowerarm_l', lowerarm_l: 'hand_l', upperarm_r: 'lowerarm_r', lowerarm_r: 'hand_r',
  thigh_l: 'calf_l', calf_l: 'foot_l', foot_l: 'ball_l', thigh_r: 'calf_r', calf_r: 'foot_r', foot_r: 'ball_r',
};

const a = new THREE.Vector3();
const b = new THREE.Vector3();
const cur = new THREE.Vector3();
const want = new THREE.Vector3();
const dq = new THREE.Quaternion();
const qw = new THREE.Quaternion();
const qp = new THREE.Quaternion();
const qo = new THREE.Quaternion();

export class Poser {
  private readonly bones = new Map<string, THREE.Object3D>();
  private readonly clean = new Map<THREE.Object3D, THREE.Quaternion>();

  constructor(private readonly obj: THREE.Object3D) {
    for (const name of new Set([...Object.keys(CHILD), ...Object.values(CHILD)])) {
      const o = obj.getObjectByName(name);
      if (o) this.bones.set(name, o);
    }
  }

  bone(name: string): THREE.Object3D | undefined { return this.bones.get(name); }

  /** Call BEFORE the mixer: undo last frame's pose (the mixer skips values that did not change). */
  restore(): void {
    for (const [o, q] of this.clean) o.quaternion.copy(q);
    this.clean.clear();
  }

  /** Blend the listed limbs toward their directions. Parents must come before children. */
  apply(dirs: Dirs, w: number): void {
    if (w <= 0.001) return;
    this.obj.updateWorldMatrix(true, true);
    this.obj.getWorldQuaternion(qo);
    for (const name in dirs) {
      const bone = this.bones.get(name);
      const child = this.bones.get(CHILD[name]);
      if (!bone || !child || !bone.parent) continue;
      if (!this.clean.has(bone)) this.clean.set(bone, bone.quaternion.clone());
      bone.getWorldPosition(a);
      child.getWorldPosition(b);
      cur.subVectors(b, a).normalize();
      want.fromArray(dirs[name]).normalize().applyQuaternion(qo);
      dq.setFromUnitVectors(cur, want);
      bone.getWorldQuaternion(qw).premultiply(dq);
      bone.parent.getWorldQuaternion(qp).invert();
      qw.premultiply(qp);
      bone.quaternion.slerp(qw, Math.min(1, w));
      bone.updateWorldMatrix(false, true);
    }
  }
}

export function mixDirs(from: Dirs, to: Dirs, t: number): Dirs {
  const out: Dirs = {};
  for (const k in from) {
    const p = from[k];
    const q = to[k] ?? p;
    out[k] = [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t, p[2] + (q[2] - p[2]) * t];
  }
  return out;
}

/** Hovering: upright, arms a little out, one knee drawn up, toes pointed. */
export const HOVER: Dirs = {
  spine_02: [0, 1, 0.04], neck_01: [0, 1, 0.05],
  upperarm_l: [0.55, -0.82, -0.05], lowerarm_l: [0.3, -0.88, 0.36],
  upperarm_r: [-0.55, -0.82, -0.05], lowerarm_r: [-0.3, -0.88, 0.36],
  thigh_l: [0.07, -1, 0.04], calf_l: [0.03, -1, -0.14], foot_l: [0, -0.75, 0.55],
  thigh_r: [-0.09, -0.86, 0.5], calf_r: [-0.03, -0.72, -0.7], foot_r: [0, -0.9, 0.3],
};

/** Fast flight (the body is also pitched forward): arms swept back, legs trailing together. */
export const SOAR: Dirs = {
  spine_02: [0, 1, -0.14], neck_01: [0, 0.82, -0.58],
  upperarm_l: [0.34, -0.9, -0.3], lowerarm_l: [0.17, -0.97, -0.17],
  upperarm_r: [-0.34, -0.9, -0.3], lowerarm_r: [-0.17, -0.97, -0.17],
  thigh_l: [0.05, -1, -0.08], calf_l: [0.02, -1, -0.16], foot_l: [0, -0.95, -0.25],
  thigh_r: [-0.05, -1, 0.1], calf_r: [-0.03, -0.85, -0.52], foot_r: [0, -0.9, -0.4],
};

/** Hero landing: front foot planted, rear knee down, a fist on the ground, the other arm thrown back. */
export const LANDING: Dirs = {
  spine_01: [0, 0.82, 0.57], spine_02: [0, 0.8, 0.6], neck_01: [0, 1, -0.05],
  upperarm_r: [-0.3, -0.82, 0.48], lowerarm_r: [-0.04, -0.98, 0.18],
  upperarm_l: [0.72, -0.05, -0.69], lowerarm_l: [0.78, 0.22, -0.59],
  thigh_l: [0.22, -0.2, 0.95], calf_l: [0.03, -1, -0.12], foot_l: [0, -0.35, 0.94],
  thigh_r: [-0.14, -0.96, 0.22], calf_r: [-0.08, -0.22, -0.97], foot_r: [0, -0.7, -0.7],
};
