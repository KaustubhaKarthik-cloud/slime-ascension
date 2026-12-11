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
function jellyArm(mesh: THREE.SkinnedMesh, mat: THREE.MeshStandardMaterial, hideCovered = false): void {
  boneMask(mesh, 'aJelly', JELLY_BONES);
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
  mat.customProgramCacheKey = () => `jellyArm${hideCovered}`;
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
  private coat: THREE.Mesh | null = null;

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
      const g = new THREE.PlaneGeometry(H * 0.03, H * len, 1, 6).translate(0, -H * len / 2, 0);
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
    const span = Math.PI * 1.25;
    const len = H * (big ? 0.36 : 0.26);
    const coatG = new THREE.CylinderGeometry(H * 0.085, H * 0.15, len, 24, 4, true, Math.PI - span / 2, span).translate(0, -len / 2, 0);
    const coat = new THREE.Mesh(coatG, coatMat);
    coat.castShadow = true;
    const hem = new THREE.Mesh(new THREE.CylinderGeometry(H * 0.151, H * 0.153, H * 0.012, 24, 1, true, Math.PI - span / 2, span).translate(0, -len + H * 0.006, 0), hemMat);
    coat.add(hem);
    m.attach('pelvis', coat, new THREE.Vector3(0, H * 0.56, -H * 0.004));
    this.coat = coat;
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
    }
  }

  /** Skinned clothing on the same skeleton: rebind its bones to the body's, by name. */
  private wear(key: ModelKey): void {
    const src = sourceOf(key);
    if (!src) return;
    let body: THREE.SkinnedMesh | null = null;
    this.model.obj.traverse((o) => { if (!body && (o as THREE.SkinnedMesh).isSkinnedMesh) body = o as THREE.SkinnedMesh; });
    if (!body) return;
    const b = body as THREE.SkinnedMesh;
    const byName = new Map(b.skeleton.bones.map((x) => [x.name, x]));
    const copy = cloneSkinned(src.scene);
    copy.updateMatrixWorld(true);
    copy.traverse((o) => {
      const part = o as THREE.SkinnedMesh;
      if (!part.isSkinnedMesh) return;
      const bones = part.skeleton.bones.map((x) => byName.get(x.name) ?? x);
      const mesh = new THREE.SkinnedMesh(part.geometry, (part.material as THREE.MeshStandardMaterial).clone());
      mesh.name = key; // source names are inconsistent (the arms are 'Elf_Male_Body.004')
      mesh.position.copy(b.position);
      mesh.quaternion.copy(b.quaternion);
      mesh.scale.copy(b.scale);
      b.parent!.add(mesh);
      mesh.bind(new THREE.Skeleton(bones, part.skeleton.boneInverses), b.bindMatrix);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      mesh.frustumCulled = false;
    });
  }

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
    const sp = Math.min(1.4, speed01);
    if (air === 'fly') m.setLoop(sp > 0.1 ? 'fly' : 'hover', 0.8 + sp * 0.4);
    else if (air === 'jump') m.setLoop('fall');
    else if (sp > 0.85) m.setLoop('sprint', 0.8 + (sp - 0.85) * 0.6);
    else if (sp > 0.08) m.setLoop('run', 0.7 + sp * 0.5);
    else m.setLoop('idle');
    if (this.punch > this.lastPunch + 0.3) m.play(this.punchSide > 0 ? 'attack' : 'jab', 1.8);
    if (this.cast > this.lastCast + 0.3) m.play('cast', 1.6);
    this.lastPunch = this.punch;
    this.lastCast = this.cast;
    m.update(dt / 1000);
    const want = air === 'fly' ? 0.15 : 0;
    this.lean += (want - this.lean) * Math.min(1, dt * 0.008);
    m.obj.rotation.x = this.lean;
    let wingFlap = Math.sin(timeMs * 0.003) * 0.12;
    if (air !== 'ground') { this.flap += dt * (air === 'fly' ? 0.012 : 0.02); wingFlap = Math.sin(this.flap) * 0.7; }
    for (let i = 0; i < this.wings.length; i++) this.wings[i].rotation.y = (i === 0 ? -1 : 1) * (0.35 + wingFlap);
    this.core.rotation.y = timeMs * 0.002;
    // Coat tails trail behind with speed.
    if (this.coat) this.coat.rotation.x = -Math.min(0.55, sp * 0.4 + (air === 'fly' ? 0.35 : 0)) + Math.sin(timeMs * 0.004) * 0.02;
    this.core.scale.setScalar(1 + 0.15 * Math.sin(timeMs * 0.006));
    this.root.scale.set(1, this.form, 1);
  }
}

export const hasAnimeHero = (): boolean => hasModel('heroBody') && hasModel('heroAnims');
