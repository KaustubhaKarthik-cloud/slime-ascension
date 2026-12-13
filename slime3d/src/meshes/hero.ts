import * as THREE from 'three';
import { Poser, mixDirs, HOVER, SOAR, LANDING } from './pose';
import { clone as cloneSkinned } from 'three/examples/jsm/utils/SkeletonUtils.js';
import { Model, hasModel, sourceOf, roomyBounds, shareSkeleton, type ModelKey } from '../render/models';
import { type Air } from './humanoid';
import { clothTail, coatTail, furCollar, hairLocks, sash, scarf, wing } from './heroGear';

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
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.07, 0.22, 0.42), jk);`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n roughnessFactor = mix(roughnessFactor, 0.08, jk);')
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        float jr = pow(max(0.0001, 1.0 - abs(dot(normalize(normal + vec3(1e-5)), normalize(vViewPosition + vec3(1e-5))))), 2.0);
        totalEmissiveRadiance += jk * (vec3(0.01, 0.06, 0.14) + vec3(0.45, 0.8, 1.0) * jr * 0.85);`);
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
    mesh.bind(shareSkeleton(model.skeletons, new THREE.Skeleton(bones, part.skeleton.boneInverses)), b.bindMatrix);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    roomyBounds(mesh);
    out.push(mesh);
  });
  return out;
}

const LAND_MS = 800;

/** Add a blue fresnel edge to every material of the hero, on top of whatever shader it has. */
function rimLight(root: THREE.Object3D): void {
  const done = new Set<THREE.Material>();
  root.traverse((o) => {
    const mesh = o as THREE.Mesh;
    if (!mesh.isMesh || /^Eye/.test(mesh.name)) return;
    const m = mesh.material as THREE.MeshStandardMaterial;
    if (!m.isMeshStandardMaterial || done.has(m)) return;
    done.add(m);
    const before = m.onBeforeCompile;
    const key = m.customProgramCacheKey();
    m.onBeforeCompile = (sh, renderer) => {
      before.call(m, sh, renderer);
      sh.fragmentShader = sh.fragmentShader.replace('#include <lights_fragment_begin>',
        'totalEmissiveRadiance += vec3(0.12, 0.27, 0.72) * pow(max(0.0001, 1.0 - abs(dot(normal, normalize(vViewPosition + vec3(1e-5))))), 2.6);\n#include <lights_fragment_begin>');
    };
    m.customProgramCacheKey = () => key + 'heroRim';
  });
}

/**
 * The Demon Lord from the team's design sheet, on a CC0 Quaternius base body (normal human
 * proportions) animated with the Universal Animation Library. Stage 3 is the awakened boy;
 * stage 4 adds the full coat, fur collar and great wings.
 */
export class AnimeHero {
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
  private readonly wings: THREE.Mesh[] = [];
  private readonly coatTails: THREE.Mesh[] = [];
  private readonly scarfTails: THREE.Mesh[] = [];
  private head: THREE.Object3D | undefined;
  private readonly wingBase: THREE.Vector3[] = [];
  private wingSpan = 1;
  private readonly pos = new THREE.Vector3();
  private readonly lastPos = new THREE.Vector3();
  private readonly pos2 = new THREE.Vector3();
  private readonly tmp = new THREE.Vector3();
  private hasPos = false;
  private speed = 0;
  private lastYaw = 0;
  private turn = 0;
  private bank = 0;
  private spread = 0;
  private air: Air = 'ground';
  private readonly poser: Poser;
  private flyW = 0;
  private soar = 0;
  private lastY = 0;
  private vy = 0;
  private airMs = 0;
  private fall = 0;
  private flew = false;
  /** Ms since touchdown; -1 when not landing. */
  private landMs = -1;
  /** Standing pose: a ready, powerful stance (overridable for previews). */
  /** After a fight he holds a ready stance for a few seconds, then relaxes into a calm, upright idle. */
  private combatMs = 0;

  constructor(stage: 3 | 4) {
    this.height = stage === 4 ? 70 : 62;
    this.model = new Model('heroBody', this.height, { roughness: 0.6, plainEyes: true });
    const m = this.model;
    this.root.add(m.obj);
    this.poser = new Poser(m.obj);
    m.obj.traverse((o) => {
      const face = o as THREE.SkinnedMesh;
      if (!face.isSkinnedMesh) return;
      const mat = face.material as THREE.MeshStandardMaterial;
      if (face.name === 'Eyebrows') { mat.map = null; mat.normalMap = null; mat.color.set(0x646a80); } // white brows read as an old man
      if (/superhero/i.test(face.name)) { mat.normalScale.set(0.2, 0.2); mat.roughness = 0.75; mat.emissive.set(0x2c2220); mat.emissiveMap = mat.map; } // flatter, drawn-looking shading
    });
    this.inner.position.y = this.height * 0.62;
    this.root.add(this.inner);
    this.addHair(stage === 4 ? 0.056 : 0.046);
    const H = this.height;
    const big = stage === 4;
    for (const k of ['fitBody', 'fitArms', 'fitLegs', 'fitBoots', 'fitBelts', 'fitBracer'] as const) this.wear(k);
    m.obj.traverse((o) => {
      const sk = o as THREE.SkinnedMesh;
      if (sk.isSkinnedMesh && /superhero|fitArms|fitBracer/i.test(sk.name)) jellyArm(sk, sk.material as THREE.MeshStandardMaterial, /superhero/i.test(sk.name));
    });
    // Knotted cream scarf, one torn tail thrown across the chest; sash and tails on the hip.
    m.attach('neck_01', scarf(H), new THREE.Vector3(0, H * 0.832, -H * 0.002));
    m.attach('pelvis', sash(H), new THREE.Vector3(0, H * 0.572, H * 0.002));
    const tail = (bone: string, at: THREE.Vector3, len: number, top: number, bottom: number, rz: number, seed: number): void => {
      const t = clothTail(H * len, H * top, H * bottom, seed);
      const hang = new THREE.Group(); // attach() poses the holder; the sway turns the cloth
      hang.add(t);
      hang.rotation.set(-0.12, 0, rz);
      m.attach(bone, hang, at);
      this.scarfTails.push(t);
    };
    tail('spine_03', new THREE.Vector3(H * 0.022, H * 0.803, H * 0.072), 0.21, 0.032, 0.052, 0.12, 3);
    tail('spine_03', new THREE.Vector3(H * 0.036, H * 0.803, H * 0.064), 0.14, 0.026, 0.04, 0.42, 5);
    tail('pelvis', new THREE.Vector3(H * 0.052, H * 0.558, H * 0.072), 0.17, 0.02, 0.036, 0.2, 8);
    tail('pelvis', new THREE.Vector3(H * 0.062, H * 0.558, H * 0.062), 0.12, 0.018, 0.03, 0.5, 13);
    // Long coat tails from the waist, gold-edged, each carried by its own thigh so they part
    // and swing with the stride.
    const len = H * (big ? 0.4 : 0.34);
    const span = Math.PI * 0.68;
    for (const side of [-1, 1]) {
      const tailMesh = coatTail(H, len, Math.PI + side * (span * 0.5 + 0.02), span);
      const holder = new THREE.Group();
      holder.add(tailMesh);
      m.attach(side < 0 ? 'thigh_r' : 'thigh_l', holder, new THREE.Vector3(0, H * 0.555, -H * 0.004));
      this.coatTails.push(tailMesh);
    }
    if (big) m.attach('spine_03', furCollar(H), new THREE.Vector3(0, H * 0.8, 0));
    // Great ribbed wings from between the shoulder blades.
    this.wingSpan = H * (big ? 0.6 : 0.43);
    for (const side of [-1, 1]) {
      const w = wing();
      w.scale.set(-side * this.wingSpan, this.wingSpan, this.wingSpan);
      const holder = new THREE.Group();
      holder.add(w);
      m.attach('spine_03', holder, new THREE.Vector3(side * H * 0.05, H * 0.755, -H * 0.075));
      this.wings.push(w);
      this.wingBase.push(holder.scale.clone());
    }
    rimLight(this.root);
  }

  private wear(key: ModelKey): void { wearOn(this.model, key); }


  /** The CC0 parted cap (mesh origin = body space) with fluffy locks grown out of it. */
  private addHair(length: number): void {
    const src = sourceOf('hairParted');
    const body = sourceOf('heroBody');
    if (!src || !body) return;
    const s = this.model.unit;
    const at = new THREE.Vector3(0, -body.minY * s, 0);
    let brow = 0;
    body.scene.traverse((o) => {
      const mesh = o as THREE.Mesh;
      if (!mesh.isMesh || o.name !== 'Eyes') return;
      mesh.geometry.computeBoundingBox();
      brow = mesh.geometry.boundingBox!.max.y + 0.012;
    });
    src.scene.traverse((o) => {
      const mesh = o as THREE.Mesh;
      if (!mesh.isMesh) return;
      const cap = new THREE.Mesh(mesh.geometry, (mesh.material as THREE.MeshStandardMaterial).clone());
      cap.castShadow = true;
      for (const part of [cap, hairLocks(mesh.geometry, brow, length)]) {
        part.scale.setScalar(s);
        this.model.attach('Head', part, at.clone());
      }
    });
  }

  /** Slam into the hero-landing crouch, hold it, rise. Walking off cuts it short. */
  private land(dt: number, v: number): void {
    if (this.landMs < 0) return;
    this.landMs += dt * (v > 80 && this.landMs > 160 ? 3.5 : 1);
    const t = this.landMs;
    if (t >= LAND_MS) { this.landMs = -1; return; }
    const w = t < 70 ? t / 70 : t < 420 ? 1 : 1 - THREE.MathUtils.smoothstep(t, 420, LAND_MS);
    this.poser.apply(LANDING, w);
    // Bent legs lift the feet: lower the body until the lowest of foot, knee and fist touches.
    const m = this.model.obj;
    const base = this.root.getWorldPosition(this.pos2).y;
    let low = Infinity;
    for (const [name, pad] of [['foot_l', 0.045], ['foot_r', 0.06], ['calf_r', 0.05], ['hand_r', 0.035]] as const) {
      const bone = this.poser.bone(name);
      if (bone) low = Math.min(low, bone.getWorldPosition(this.tmp).y - base - pad * this.height);
    }
    if (low !== Infinity) m.position.y -= low * w;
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
    this.vy = THREE.MathUtils.clamp((this.pos.y - this.lastY) / sec, -2500, 2500);
    this.lastY = this.pos.y;
    const yaw = this.root.parent ? this.root.parent.rotation.y : 0;
    let dy = yaw - this.lastYaw;
    dy = Math.atan2(Math.sin(dy), Math.cos(dy));
    this.lastYaw = yaw;
    this.turn += (dy / sec - this.turn) * Math.min(1, sec * 6);
    const upm = this.height / 1.81; // world units per metre of the 1.81 m base body
    const v = this.speed;
    // Locomotion: clips play at the rate that keeps the feet planted.
    // Touchdown after a flight or a real fall: the hero landing.
    if (air !== 'ground') {
      this.airMs += dt;
      this.fall = Math.min(this.fall, this.vy);
      this.flew ||= air === 'fly';
    } else {
      if (this.air !== 'ground' && this.airMs > 300 && (this.flew || this.fall < -420)) this.landMs = 0;
      this.airMs = 0;
      this.fall = 0;
      this.flew = false;
    }
    if (air === 'fly') m.setLoop('idle'); // the flight pose is layered on below
    else if (air === 'jump') {
      if (this.air === 'ground') m.play('jump', 2.2);
      m.setLoop('fall');
    } else {
      if (this.air === 'jump' && v < 60 && this.landMs < 0) m.play('land', 2.4);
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
    this.poser.restore();
    m.update(dt / 1000);
    this.flyW += ((air === 'fly' ? 1 : 0) - this.flyW) * Math.min(1, sec * 8);
    this.soar += (THREE.MathUtils.clamp((v - 70) / 190, 0, 1) - this.soar) * Math.min(1, sec * 4);
    const soar = this.soar * this.flyW;
    // Body language: lean into speed, bank into turns, pitch into flight.
    const fwd = air === 'fly' ? 0.08 + this.soar * 1.12 : air === 'ground' ? Math.min(0.1, Math.max(0, v - 200) / 1500) : 0;
    const bank = air === 'ground' ? THREE.MathUtils.clamp(-this.turn * v * 0.00006, -0.14, 0.14) : THREE.MathUtils.clamp(-this.turn * 0.12, -0.35, 0.35);
    const k = Math.min(1, sec * 7);
    this.lean += (fwd - this.lean) * k;
    this.bank += (bank - this.bank) * k;
    m.obj.rotation.set(this.lean, 0, this.bank);
    // Pitch about the hips, not the feet, so flying flat does not throw the body forward.
    const hip = this.height * 0.53 * this.flyW;
    m.obj.position.set(0, hip * (1 - Math.cos(this.lean)) + Math.sin(this.flap * 0.5) * 1.2 * this.flyW * (1 - this.soar), -hip * Math.sin(this.lean));
    this.poser.apply(mixDirs(HOVER, SOAR, this.soar), this.flyW);
    this.land(dt, v);
    // Wings: folded back on the ground (never hiding the body), spread and beating in the air.
    const spreadT = air === 'ground' ? 0 : 1;
    this.spread += (spreadT - this.spread) * Math.min(1, sec * 4);
    this.flap += sec * (air === 'fly' ? 5 + v * 0.004 : air === 'jump' ? 9 : 1.6);
    const beat = Math.sin(this.flap) * (0.08 + this.spread * 0.55);
    const sweep = 0.72 - this.spread * 0.44;
    const fold = this.wingSpan * (0.55 + this.spread * 0.45); // folded wings draw in
    for (let i = 0; i < this.wings.length; i++) {
      const w = this.wings[i];
      w.rotation.y = (i === 0 ? -1 : 1) * (sweep + beat);
      w.rotation.x = 0.12 * (1 - this.spread);
      w.rotation.z = (i === 0 ? -1 : 1) * 0.36 * (1 - this.spread);
      w.scale.x = (i === 0 ? 1 : -1) * fold;
      const sc = 0.78 + this.spread * 0.22;
      w.parent!.scale.copy(this.wingBase[i]).multiplyScalar(sc);
    }
    // Coat tails trail behind with speed and sway with the stride.
    for (const t of this.coatTails) t.rotation.x = -Math.min(0.5, v * 0.001 + (air === 'fly' ? 0.4 : air === 'jump' ? 0.2 : 0)) * (1 - soar * 0.75) + Math.sin(timeMs * 0.004) * 0.02;
    this.scarfTails.forEach((t, i) => {
      t.rotation.x = -Math.min(0.7, v * 0.0022 * (1 - soar)) - Math.sin(timeMs * 0.005 + i * 1.7) * (0.04 + Math.min(0.14, v * 0.0004));
    });
    // A larger head reads as young and drawn, not photographed.
    this.head ??= m.obj.getObjectByName('Head');
    this.head?.scale.setScalar(1.15);
    this.root.scale.set(1, this.form, 1);
  }

}

export const hasAnimeHero = (): boolean => hasModel('heroBody') && hasModel('heroAnims');
