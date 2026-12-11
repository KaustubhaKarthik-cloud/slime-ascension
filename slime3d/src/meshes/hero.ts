import * as THREE from 'three';
import { glow } from '../render/materials';
import { clone as cloneSkinned } from 'three/examples/jsm/utils/SkeletonUtils.js';
import { Model, hasModel, sourceOf, type ModelKey } from '../render/models';
import { BAT, BAT_TIPS, type Air } from './humanoid';

const JELLY_BONES = /^(upperarm|lowerarm|hand|index|middle|ring|pinky|thumb)_.*l$/;
/** Body skin under the clothes: hidden so it never pokes through the outfit. */
const COVERED_BONES = /^(pelvis|spine_0[123]|clavicle_[lr]|thigh_[lr]|calf_[lr]|foot_[lr]|ball_[lr]|ball_leaf_[lr]|upperarm_r|lowerarm_r)$/;

/** Per-vertex sum of skin weights on the bones matching `re`. */
function boneMask(mesh: THREE.SkinnedMesh, name: string, re: RegExp): void {
  const g = mesh.geometry;
  if (g.getAttribute(name)) return;
  const idx = g.getAttribute('skinIndex');
  const w = g.getAttribute('skinWeight');
  const hit = new Set(mesh.skeleton.bones.map((b, i) => (re.test(b.name) ? i : -1)).filter((i) => i >= 0));
  const out = new Float32Array(idx.count);
  for (let v = 0; v < idx.count; v++) {
    let k = 0;
    for (let c = 0; c < 4; c++) if (hit.has(idx.getComponent(v, c))) k += w.getComponent(v, c);
    out[v] = k;
  }
  g.setAttribute(name, new THREE.BufferAttribute(out, 1));
}

/**
 * Jelly left arm: per-vertex weight of the left-arm bones becomes a mask that turns the skin
 * into glossy blue slime with an inner glow. The arm bends with the rig because it IS the rig.
 */
export function jellyArm(mesh: THREE.SkinnedMesh, mat: THREE.MeshStandardMaterial, hideCovered = false, jelly = true): void {
  boneMask(mesh, 'aJelly', jelly ? JELLY_BONES : /^$/);
  boneMask(mesh, 'aCover', hideCovered ? COVERED_BONES : /^$/);
  mat.onBeforeCompile = (sh) => {
    sh.vertexShader = 'attribute float aJelly;\nattribute float aCover;\nvarying float vJelly;\nvarying float vCover;\n'
      + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vJelly = aJelly;\n vCover = aCover;');
    sh.fragmentShader = 'varying float vJelly;\nvarying float vCover;\n' + sh.fragmentShader
      .replace('#include <clipping_planes_fragment>', '#include <clipping_planes_fragment>\n if (vCover > 0.5) discard;')
      .replace('#include <map_fragment>', `#include <map_fragment>
        float jk = smoothstep(0.35, 0.75, vJelly);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.18, 0.42, 0.78), jk);`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n roughnessFactor = mix(roughnessFactor, 0.12, jk);')
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        float jr = pow(max(0.0001, 1.0 - abs(dot(normalize(normal + vec3(1e-5)), normalize(vViewPosition + vec3(1e-5))))), 2.0);
        totalEmissiveRadiance += jk * (vec3(0.04, 0.16, 0.36) + vec3(0.45, 0.8, 1.0) * jr * 1.1);`);
  };
  mat.customProgramCacheKey = () => `jellyArm${hideCovered}${jelly}`;
}

/**
 * Skinned clothing / gear on the same (UAL) skeleton: clone it and rebind its bones to the
 * body's, by name, so it follows every animation. Optional palette swap for recolours.
 */
export function wearOn(model: Model, key: ModelKey, map?: THREE.Texture, only?: RegExp): THREE.SkinnedMesh[] {
  const out: THREE.SkinnedMesh[] = [];
  const src = sourceOf(key);
  if (!src) return out;
  let body: THREE.SkinnedMesh | null = null;
  model.obj.traverse((o) => { if (!body && (o as THREE.SkinnedMesh).isSkinnedMesh) body = o as THREE.SkinnedMesh; });
  if (!body) return out;
  const b = body as THREE.SkinnedMesh;
  const byName = new Map(b.skeleton.bones.map((x) => [x.name, x]));
  const copy = cloneSkinned(src.scene);
  copy.updateMatrixWorld(true);
  copy.traverse((o) => {
    const part = o as THREE.SkinnedMesh;
    if (!part.isSkinnedMesh || (only && !only.test(part.name))) return;
    const bones = part.skeleton.bones.map((x) => byName.get(x.name) ?? x);
    const mat = (part.material as THREE.MeshStandardMaterial).clone();
    if (map) mat.map = map;
    const mesh = new THREE.SkinnedMesh(part.geometry, mat);
    mesh.name = key; // source names are inconsistent (the hero's arms are 'Elf_Male_Body.004')
    mesh.position.copy(b.position);
    mesh.quaternion.copy(b.quaternion);
    mesh.scale.copy(b.scale);
    b.parent!.add(mesh);
    mesh.bind(new THREE.Skeleton(bones, part.skeleton.boneInverses), b.bindMatrix);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    mesh.frustumCulled = false;
    out.push(mesh);
  });
  return out;
}

/**
 * The Demon Lord from the team's design sheet, on a CC0 Quaternius base body (normal human
 * proportions) animated with the Universal Animation Library. Stage 3 is the awakened boy;
 * stage 4 adds the full coat, fur collar and great wings.
 */
export class AnimeHero {
  static hair: ModelKey[] = ['hairParted', 'hairLong'];
  readonly root = new THREE.Group();
  readonly inner = new THREE.Group();
  readonly height: number;
  punch = 0;
  punchSide = 1;
  cast = 0;
  form = 1;
  readonly model: Model;
  private lastPunch = 0;
  private lastCast = 0;
  private lean = 0;
  private flap = 0;
  private readonly core: THREE.Mesh;
  private readonly wings: THREE.Mesh[] = [];
  private readonly coatTails: THREE.Mesh[] = [];
  private readonly wingBase: THREE.Vector3[] = [];
  private readonly pos = new THREE.Vector3();
  private readonly lastPos = new THREE.Vector3();
  private hasPos = false;
  private speed = 0;
  private lastYaw = 0;
  private turn = 0;
  private bank = 0;
  private spread = 0;
  private air: Air = 'ground';
  /** Standing pose: a ready, powerful stance (overridable for previews). */
  /** After a fight he holds a ready stance for a few seconds, then relaxes into a calm, upright idle. */
  private combatMs = 0;

  constructor(stage: 3 | 4) {
    this.height = stage === 4 ? 70 : 62;
    this.model = new Model('heroBody', this.height, { roughness: 0.6, plainEyes: true });
    const m = this.model;
    this.root.add(m.obj);
    this.inner.position.y = this.height * 0.62;
    this.root.add(this.inner);
    for (const k of (globalThis as { heroHair?: ModelKey[] }).heroHair ?? AnimeHero.hair) this.addHair(k);
    const H = this.height;
    const big = stage === 4;
    const outfit: ModelKey[] = ['fitBody', 'fitArms', 'fitLegs', 'fitBoots', 'fitBelts', 'fitBracer'];
    if (big) outfit.push('fitPauldron');
    for (const k of outfit) this.wear(k);
    m.obj.traverse((o) => {
      const sk = o as THREE.SkinnedMesh;
      if (sk.isSkinnedMesh && /superhero|fitArms|fitBracer/i.test(sk.name)) jellyArm(sk, sk.material as THREE.MeshStandardMaterial, /superhero/i.test(sk.name));
    });
    // Cream scarf: a soft roll round the neck and one tail down the chest.
    const scarfMat = new THREE.MeshStandardMaterial({ color: 0xefe4c8, roughness: 0.9, emissive: 0x2a251c });
    scarfMat.side = THREE.DoubleSide;
    // Wrapped cowl: a flared, wrinkled band hugging the neck.
    const cowlG = new THREE.CylinderGeometry(H * 0.036, H * 0.058, H * 0.05, 28, 3, true);
    const cp = cowlG.attributes.position;
    for (let i = 0; i < cp.count; i++) {
      const a = Math.atan2(cp.getX(i), cp.getZ(i));
      const k = 1 + Math.sin(a * 7 + cp.getY(i) * 3) * 0.06 + Math.sin(a * 3) * 0.03;
      cp.setX(i, cp.getX(i) * k);
      cp.setZ(i, cp.getZ(i) * k + H * 0.004);
    }
    cowlG.computeVertexNormals();
    const cowl = new THREE.Mesh(cowlG, scarfMat);
    cowl.castShadow = true;
    m.attach('neck_01', cowl, new THREE.Vector3(0, H * 0.815, H * 0.002));
    // Two tails falling over the chest, the longer one torn.
    for (const [x, len, rz] of [[0.022, 0.2, 0.1], [0.045, 0.14, 0.22]] as const) {
      const g = new THREE.PlaneGeometry(H * 0.022, H * len, 1, 6).translate(0, -H * len / 2, 0);
      const gp = g.attributes.position;
      for (let i = 0; i < gp.count; i++) gp.setZ(i, Math.sin(gp.getY(i) / H * 20) * H * 0.004);
      g.computeVertexNormals();
      const t = new THREE.Mesh(g, scarfMat);
      t.rotation.set(-0.12, 0, rz);
      m.attach('spine_03', t, new THREE.Vector3(H * x, H * 0.8, H * 0.068));
    }
    // Long coat tails from the waist (the design's long black coat), gold hem.
    const coatMat = new THREE.MeshStandardMaterial({ color: 0x141419, roughness: 0.7, side: THREE.DoubleSide });
    const hemMat = new THREE.MeshStandardMaterial({ color: 0xd4a73a, roughness: 0.35, metalness: 0.6, side: THREE.DoubleSide });
    // Two tails, each carried by its own thigh: they part and swing with the stride.
    const len = H * (big ? 0.36 : 0.26);
    const span = Math.PI * 0.62;
    for (const side of [-1, 1]) {
      const mid = Math.PI + side * span * 0.5; // back-left / back-right
      const g = new THREE.CylinderGeometry(H * 0.085, H * 0.15, len, 12, 4, true, mid - span / 2, span).translate(0, -len / 2, 0);
      const tailMesh = new THREE.Mesh(g, coatMat);
      tailMesh.castShadow = true;
      tailMesh.add(new THREE.Mesh(new THREE.CylinderGeometry(H * 0.151, H * 0.153, H * 0.012, 12, 1, true, mid - span / 2, span).translate(0, -len + H * 0.006, 0), hemMat));
      const holder = new THREE.Group();
      holder.add(tailMesh);
      m.attach(side < 0 ? 'thigh_r' : 'thigh_l', holder, new THREE.Vector3(0, H * 0.56, -H * 0.004));
      this.coatTails.push(tailMesh);
    }
    // Black fur collar (stage 4): shaggy tufts over the shoulders and back.
    if (big) {
      const fur = new THREE.MeshStandardMaterial({ color: 0x16161b, roughness: 1, flatShading: true });
      const tuft = new THREE.IcosahedronGeometry(H * 0.034, 0);
      for (let i = 0; i < 15; i++) {
        const a = Math.PI * 0.38 + (i / 14) * Math.PI * 1.24;
        const t = new THREE.Mesh(tuft, fur);
        t.rotation.set(i * 1.3, i * 0.7, i * 2.1);
        t.scale.set(1.2, 0.8 + (i % 3) * 0.2, 1);
        t.castShadow = true;
        m.attach('spine_03', t, new THREE.Vector3(Math.sin(a) * H * 0.11, H * 0.805, Math.cos(a) * H * 0.075 - H * 0.012));
      }
    }
    // Blue core glowing in the chest.
    this.core = new THREE.Mesh(new THREE.IcosahedronGeometry(H * 0.022, 1), glow(0x5fd0ff, 3));
    this.core.add(new THREE.Mesh(new THREE.SphereGeometry(H * 0.045, 12, 10), glow(0x3aa0ff, 0.9, 0.35)));
    const coreHolder = new THREE.Group(); // attach() sets the holder's scale; the pulse scales the core
    coreHolder.add(this.core);
    m.attach('spine_03', coreHolder, new THREE.Vector3(-H * 0.02, H * 0.73, H * 0.07));
    // Black bat wings from between the shoulder blades.
    const membrane = new THREE.MeshStandardMaterial({ color: 0x141018, roughness: 0.55, side: THREE.DoubleSide, emissive: 0x1a0a22 });
    const boneMat = new THREE.MeshStandardMaterial({ color: 0x0a080c, roughness: 0.4 });
    const ws = H * (big ? 0.62 : 0.42);
    for (const side of [-1, 1]) {
      const w = new THREE.Mesh(BAT, membrane);
      w.scale.set(-side * ws, ws, ws);
      w.castShadow = true;
      const wrist = new THREE.Vector2(-0.9, 0.72);
      for (const [x, y] of [[0, 0.08] as [number, number], ...BAT_TIPS]) {
        const d = new THREE.Vector2(x, y).sub(wrist);
        const b = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.012, d.length(), 5), boneMat);
        b.position.set(wrist.x + d.x / 2, wrist.y + d.y / 2, 0.01);
        b.rotation.z = Math.atan2(d.y, d.x) - Math.PI / 2;
        w.add(b);
      }
      const holder = new THREE.Group();
      holder.add(w);
      m.attach('spine_03', holder, new THREE.Vector3(side * H * 0.02, H * 0.76, -H * 0.06));
      this.wings.push(w);
      this.wingBase.push(holder.scale.clone());
    }
  }

  private wear(key: ModelKey): void { wearOn(this.model, key); }


  /** Static hair mesh ("origin at 0" = body space), carried by the head bone. */
  private addHair(key: ModelKey): void {
    const src = sourceOf(key);
    const body = sourceOf('heroBody');
    if (!src || !body) return;
    const s = this.model.unit;
    src.scene.traverse((o) => {
      const mesh = o as THREE.Mesh;
      if (!mesh.isMesh) return;
      const hair = new THREE.Mesh(mesh.geometry, mesh.material);
      hair.castShadow = true;
      hair.scale.setScalar(s);
      this.model.attach('Head', hair, new THREE.Vector3(0, -body.minY * s, 0));
    });
  }

  update(dt: number, timeMs: number, speed01: number, air: Air): void {
    const m = this.model;
    const sec = Math.max(1e-3, dt / 1000);
    // Real ground speed and turn rate, measured from the world transform (the player owns movement).
    this.root.getWorldPosition(this.pos);
    const raw = this.hasPos ? Math.hypot(this.pos.x - this.lastPos.x, this.pos.z - this.lastPos.z) / sec : 0;
    this.lastPos.copy(this.pos);
    this.hasPos = true;
    this.speed += (Math.min(raw, 900) - this.speed) * Math.min(1, sec * 10);
    const yaw = this.root.parent ? this.root.parent.rotation.y : 0;
    let dy = yaw - this.lastYaw;
    dy = Math.atan2(Math.sin(dy), Math.cos(dy));
    this.lastYaw = yaw;
    this.turn += (dy / sec - this.turn) * Math.min(1, sec * 6);
    const upm = this.height / 1.81; // world units per metre of the 1.81 m base body
    const v = this.speed;
    // Locomotion: clips play at the rate that keeps the feet planted.
    if (air === 'fly') m.setLoop(speed01 > 0.1 ? 'fly' : 'hover', speed01 > 0.1 ? THREE.MathUtils.clamp(v / (2.6 * upm), 0.7, 1.6) : 1);
    else if (air === 'jump') {
      if (this.air === 'ground') m.play('jump', 2.2);
      m.setLoop('fall');
    } else {
      if (this.air === 'jump' && v < 60) m.play('land', 2.4);
      if (v > 290) m.setLoop('sprint', THREE.MathUtils.clamp(v / (8.25 * upm), 0.75, 1.4));
      else if (v > 95) m.setLoop('run', THREE.MathUtils.clamp(v / (5.36 * upm), 0.7, 1.4));
      else if (v > 14 && speed01 > 0.05) m.setLoop('formal', THREE.MathUtils.clamp(v / (0.97 * upm), 0.8, 2));
      else m.setLoop(this.combatMs > 0 ? 'stance' : 'idle');
    }
    this.air = air;
    this.combatMs = Math.max(0, this.combatMs - dt);
    if (this.punch > this.lastPunch + 0.3 || this.cast > this.lastCast + 0.3) this.combatMs = 4000;
    if (this.punch > this.lastPunch + 0.3) m.play(this.punchSide > 0 ? 'attack' : 'jab', 1.7);
    if (this.cast > this.lastCast + 0.3) m.play('cast', 1.5);
    this.lastPunch = this.punch;
    this.lastCast = this.cast;
    m.update(dt / 1000);
    // Body language: lean into speed, bank into turns, pitch into flight.
    const fwd = air === 'fly' ? 0.12 : air === 'ground' ? Math.min(0.1, Math.max(0, v - 200) / 1500) : 0;
    const bank = air === 'ground' ? THREE.MathUtils.clamp(-this.turn * v * 0.00006, -0.14, 0.14) : THREE.MathUtils.clamp(-this.turn * 0.12, -0.35, 0.35);
    const k = Math.min(1, sec * 7);
    this.lean += (fwd - this.lean) * k;
    this.bank += (bank - this.bank) * k;
    m.obj.rotation.set(this.lean, 0, this.bank);
    // Wings: folded back on the ground (never hiding the body), spread and beating in the air.
    const spreadT = air === 'ground' ? 0 : 1;
    this.spread += (spreadT - this.spread) * Math.min(1, sec * 4);
    this.flap += sec * (air === 'fly' ? 5 + v * 0.004 : air === 'jump' ? 9 : 1.6);
    const beat = Math.sin(this.flap) * (0.08 + this.spread * 0.55);
    const sweep = 1.05 - this.spread * 0.75;
    for (let i = 0; i < this.wings.length; i++) {
      const w = this.wings[i];
      w.rotation.y = (i === 0 ? -1 : 1) * (sweep + beat);
      w.rotation.x = 0.25 * (1 - this.spread);
      const sc = 0.78 + this.spread * 0.22;
      w.parent!.scale.copy(this.wingBase[i]).multiplyScalar(sc);
    }
    this.core.rotation.y = timeMs * 0.002;
    this.core.scale.setScalar(1 + 0.15 * Math.sin(timeMs * 0.006));
    // Coat tails trail behind with speed and sway with the stride.
    for (const t of this.coatTails) t.rotation.x = -Math.min(0.5, v * 0.001 + (air === 'fly' ? 0.4 : air === 'jump' ? 0.2 : 0)) + Math.sin(timeMs * 0.004) * 0.02;
    this.root.scale.set(1, this.form, 1);
  }

}

export const hasAnimeHero = (): boolean => hasModel('heroBody') && hasModel('heroAnims');
