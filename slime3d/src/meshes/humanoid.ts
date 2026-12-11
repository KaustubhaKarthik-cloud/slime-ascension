import * as THREE from 'three';
import { glow, toon } from '../render/materials';
import { jelly, WING } from './slime';
import { Model, hasModel } from '../render/models';

/**
 * The evolved form: an original "jelly sovereign" humanoid. Its body is the same translucent
 * slime jelly, a gold core glows in the chest, and wings grow from the back. Stage 3 (Demon
 * Lord Seed) is lean with small wings; stage 4 (True Demon Lord) is taller, with a horn crown,
 * a cape and great wings. Fully procedural rig and animation.
 */
const CAP = (r: number, len: number): THREE.CapsuleGeometry => new THREE.CapsuleGeometry(r, len, 6, 12);

function limb(parent: THREE.Object3D, mat: THREE.Material, r: number, len: number, x: number, y: number, z: number): { pivot: THREE.Group; mesh: THREE.Mesh } {
  const pivot = new THREE.Group();
  pivot.position.set(x, y, z);
  const m = new THREE.Mesh(CAP(r, len), mat);
  m.position.y = -len / 2 - r * 0.3;
  m.castShadow = true;
  pivot.add(m);
  parent.add(pivot);
  return { pivot, mesh: m };
}

export type Air = 'ground' | 'jump' | 'fly';

export class Humanoid {
  readonly root = new THREE.Group();
  /** Prey dissolves inside the chest. */
  readonly inner = new THREE.Group();
  readonly height: number;
  private hips = new THREE.Group();
  private torso = new THREE.Group();
  private head = new THREE.Group();
  private armL; private armR; private foreL; private foreR;
  private legL; private legR; private shinL; private shinR;
  private wings: THREE.Mesh[] = [];
  private cape: THREE.Mesh | null = null;
  private core: THREE.Mesh;
  private phase = 0;
  private flap = 0;
  /** 0..1 punch animation, side = which arm. */
  punch = 0;
  punchSide = 1;
  cast = 0;
  /** Seconds-ish morph value for the transformation (0 = just a blob, 1 = fully formed). */
  form = 1;

  constructor(stage: 3 | 4) {
    const big = stage === 4;
    const k = big ? 1.25 : 1;
    this.height = 58 * k;
    const body = jelly(big ? 0x5a3cb0 : 0x4f7fd8, big ? 0xffd166 : 0x9fe8ff);
    const dark = jelly(big ? 0x3a2470 : 0x3a5fb0, big ? 0xffd166 : 0x9fe8ff);
    const legLen = 13 * k;
    this.root.add(this.hips);
    this.hips.position.y = legLen * 2 + 4 * k;
    // Torso
    this.hips.add(this.torso);
    const chest = new THREE.Mesh(CAP(8 * k, 12 * k), body);
    chest.position.y = 11 * k;
    chest.scale.set(1.15, 1, 0.8);
    chest.castShadow = true;
    const pelvis = new THREE.Mesh(new THREE.SphereGeometry(7.5 * k, 16, 12), dark);
    pelvis.scale.set(1.1, 0.7, 0.8);
    pelvis.castShadow = true;
    this.torso.add(chest, pelvis);
    this.core = new THREE.Mesh(new THREE.IcosahedronGeometry(3 * k, 1), glow(0xffc93c, 2.6));
    this.core.position.set(0, 13 * k, 3.5 * k);
    this.torso.add(this.core);
    this.inner.position.set(0, 12 * k, 0);
    this.torso.add(this.inner);
    // Head
    this.head.position.y = 25 * k;
    this.torso.add(this.head);
    const skull = new THREE.Mesh(new THREE.SphereGeometry(6.2 * k, 20, 16), body);
    skull.scale.set(0.95, 1.1, 1);
    skull.position.y = 5 * k;
    skull.castShadow = true;
    this.head.add(skull);
    for (const sx of [-1, 1]) {
      const eye = new THREE.Mesh(new THREE.SphereGeometry(1.1 * k, 10, 8), glow(big ? 0xffd166 : 0x9fe8ff, 2.8));
      eye.position.set(sx * 2.3 * k, 5.6 * k, 5.4 * k);
      eye.scale.set(1.3, 0.6, 0.6);
      this.head.add(eye);
    }
    // Hair-like jelly crest (stage 3) or horn crown (stage 4).
    if (big) {
      for (let i = 0; i < 5; i++) {
        const a = -0.9 + i * 0.45;
        const horn = new THREE.Mesh(new THREE.ConeGeometry(1.1 * k, (i === 2 ? 9 : 6) * k, 8), glow(0xffc93c, 1.6));
        horn.position.set(Math.sin(a) * 4.5 * k, 11 * k, Math.cos(a) * -1.5 * k);
        horn.rotation.z = -a * 0.5;
        this.head.add(horn);
      }
    } else {
      for (let i = 0; i < 3; i++) {
        const crest = new THREE.Mesh(new THREE.SphereGeometry(2.6 * k, 10, 8), dark);
        crest.position.set(0, 9.5 * k - i * 1.5 * k, -2 * k - i * 2.2 * k);
        crest.scale.set(1.2, 0.7, 1.3);
        this.head.add(crest);
      }
    }
    // Arms (shoulder pivots) and legs (hip pivots).
    this.armL = limb(this.torso, body, 2.6 * k, 9 * k, -10 * k, 17 * k, 0);
    this.armR = limb(this.torso, body, 2.6 * k, 9 * k, 10 * k, 17 * k, 0);
    this.foreL = limb(this.armL.pivot, dark, 2.3 * k, 8 * k, 0, -13 * k, 0);
    this.foreR = limb(this.armR.pivot, dark, 2.3 * k, 8 * k, 0, -13 * k, 0);
    for (const f of [this.foreL, this.foreR]) {
      const hand = new THREE.Mesh(new THREE.SphereGeometry(2.8 * k, 10, 8), body);
      hand.position.y = -12.5 * k;
      f.pivot.add(hand);
    }
    this.legL = limb(this.hips, dark, 3.4 * k, legLen - 3 * k, -4.6 * k, -2 * k, 0);
    this.legR = limb(this.hips, dark, 3.4 * k, legLen - 3 * k, 4.6 * k, -2 * k, 0);
    this.shinL = limb(this.legL.pivot, body, 3 * k, legLen - 3 * k, 0, -legLen, 0);
    this.shinR = limb(this.legR.pivot, body, 3 * k, legLen - 3 * k, 0, -legLen, 0);
    for (const s of [this.shinL, this.shinR]) {
      const foot = new THREE.Mesh(new THREE.SphereGeometry(3.2 * k, 10, 8), dark);
      foot.position.set(0, -legLen + 1, 1.8 * k);
      foot.scale.set(0.9, 0.5, 1.4);
      s.pivot.add(foot);
    }
    // Wings
    const wingMat = new THREE.MeshPhysicalMaterial({ color: big ? 0x2e1a5e : 0x2a4f9a, roughness: 0.3, clearcoat: 1,
      transparent: true, opacity: 0.85, side: THREE.DoubleSide, emissive: big ? 0x3a1a6e : 0x123a7a, emissiveIntensity: 0.4 });
    const ws = (big ? 30 : 18) * k;
    for (const side of [-1, 1]) {
      const w = new THREE.Mesh(WING, wingMat);
      w.scale.set(-side * ws, ws, ws);
      w.position.set(side * 3 * k, 18 * k, -5 * k);
      w.castShadow = true;
      this.torso.add(w);
      this.wings.push(w);
    }
    if (big) {
      const capeGeo = new THREE.PlaneGeometry(20 * k, 34 * k, 4, 8).translate(0, -17 * k, 0);
      this.cape = new THREE.Mesh(capeGeo, new THREE.MeshStandardMaterial({ color: 0x5e1430, side: THREE.DoubleSide, roughness: 0.7 }));
      this.cape.position.set(0, 20 * k, -6 * k);
      this.cape.castShadow = true;
      this.torso.add(this.cape);
      const collar = new THREE.Mesh(new THREE.TorusGeometry(7 * k, 1.2 * k, 6, 20), toon(0xffc93c, 0x7a5200, 0.6, 0.35));
      collar.rotation.x = Math.PI / 2;
      collar.position.y = 22 * k;
      this.torso.add(collar);
    }
  }

  /**
   * dt in ms. speed01: ground speed. air: ground/jump/fly. Procedural walk/run/fly cycles,
   * punch and cast poses, idle breathing.
   */
  update(dt: number, timeMs: number, speed01: number, air: Air): void {
    const sp = Math.min(1.4, speed01);
    this.phase += dt * (0.004 + sp * 0.011);
    const s = Math.sin(this.phase);
    const c = Math.cos(this.phase);
    const breathe = Math.sin(timeMs * 0.0025) * 0.02;
    this.torso.scale.set(1, 1 + breathe, 1);
    this.core.rotation.y = timeMs * 0.002;
    this.core.scale.setScalar(1 + 0.15 * Math.sin(timeMs * 0.006));
    let legSwing = s * 0.75 * sp;
    let armSwing = -s * 0.6 * sp;
    let kneeL = Math.max(0, -c) * 1.1 * sp;
    let kneeR = Math.max(0, c) * 1.1 * sp;
    let lean = 0.12 * sp;
    let armOut = 0.12;
    let wingFlap = Math.sin(timeMs * 0.003) * 0.12;
    this.hips.position.y = this.hips.userData.base ??= this.hips.position.y;
    this.hips.position.y = this.hips.userData.base + Math.abs(c) * 2.2 * sp;
    if (air === 'jump') {
      legSwing = 0.5; kneeL = 1.1; kneeR = 0.6; armSwing = -0.4; armOut = 0.6; lean = 0.15;
    } else if (air === 'fly') {
      this.flap += dt * 0.012;
      wingFlap = Math.sin(this.flap) * 0.7;
      legSwing = -0.35 + Math.sin(timeMs * 0.004) * 0.1; kneeL = 0.5; kneeR = 0.7;
      armSwing = 0.5; armOut = 0.35; lean = 0.55 + sp * 0.5;
    }
    this.hips.rotation.x = lean;
    this.legL.pivot.rotation.x = legSwing;
    this.legR.pivot.rotation.x = air === 'ground' ? -legSwing : legSwing * 0.8;
    this.shinL.pivot.rotation.x = kneeL;
    this.shinR.pivot.rotation.x = kneeR;
    this.armL.pivot.rotation.set(armSwing, 0, -armOut);
    this.armR.pivot.rotation.set(-armSwing, 0, armOut);
    this.foreL.pivot.rotation.x = -0.3 - sp * 0.4;
    this.foreR.pivot.rotation.x = -0.3 - sp * 0.4;
    // Punch: shoulder swings forward, elbow straightens.
    if (this.punch > 0) {
      const p = Math.sin(this.punch * Math.PI);
      const arm = this.punchSide > 0 ? this.armR : this.armL;
      const fore = this.punchSide > 0 ? this.foreR : this.foreL;
      arm.pivot.rotation.x = -1.55 * p;
      arm.pivot.rotation.z = this.punchSide * 0.15;
      fore.pivot.rotation.x = -0.6 * (1 - p);
      this.torso.rotation.y = -this.punchSide * 0.35 * p;
    } else this.torso.rotation.y = 0;
    if (this.cast > 0) {
      const p = Math.sin(this.cast * Math.PI);
      this.armR.pivot.rotation.x = -1.4 * p;
      this.armL.pivot.rotation.x = -1.4 * p;
      this.armR.pivot.rotation.z = 0.3;
      this.armL.pivot.rotation.z = -0.3;
    }
    for (let i = 0; i < this.wings.length; i++) {
      const side = i === 0 ? -1 : 1;
      this.wings[i].rotation.y = side * (0.35 + wingFlap);
    }
    if (this.cape) this.cape.rotation.x = 0.15 + sp * 0.5 + (air === 'fly' ? 0.8 : 0) + Math.sin(timeMs * 0.004) * 0.05;
    this.root.scale.set(1, this.form, 1);
  }
}

/**
 * The evolved form on a rigged CC0 body (KayKit Rogue, hooded and masked) restyled as dark
 * jelly with a rim glow, plus our own glowing eyes, gold core, wings and horns.
 * Same public surface as Humanoid, so the player and skills code doesn't change.
 */
export class ModelHumanoid {
  readonly root = new THREE.Group();
  readonly inner = new THREE.Group();
  readonly height: number;
  punch = 0;
  punchSide = 1;
  cast = 0;
  form = 1;
  private readonly model: Model;
  private readonly wings: THREE.Mesh[] = [];
  private readonly core: THREE.Mesh;
  private flap = 0;
  private lastPunch = 0;
  private lastCast = 0;
  private lean = 0;

  constructor(stage: 3 | 4) {
    const big = stage === 4;
    this.height = big ? 72 : 58;
    const eyeC = big ? 0xffc93c : 0x8ff0ff;
    this.model = new Model('rogue', this.height, big
      ? { tint: 0x4a3068, glow: 0xffb030, glowI: 0.8, roughness: 0.4 }
      : { tint: 0x5a78c0, glow: 0x7fd8ff, glowI: 0.8, roughness: 0.4 });
    this.root.add(this.model.obj);
    const m = this.model;
    const head = m.box('RogueHooded_Head') ?? new THREE.Box3(new THREE.Vector3(-8, this.height * 0.6, -8), new THREE.Vector3(8, this.height, 8));
    const body = m.box('RogueHooded_Body') ?? new THREE.Box3(new THREE.Vector3(-8, this.height * 0.2, -6), new THREE.Vector3(8, this.height * 0.6, 6));
    const chest = body.getCenter(new THREE.Vector3());
    const hc = head.getCenter(new THREE.Vector3());
    const hw = (head.max.x - head.min.x) * 0.5;
    this.inner.position.copy(chest);
    this.root.add(this.inner);
    // Gold core shining from the chest (on the model root: idle sway is small).
    this.core = new THREE.Mesh(new THREE.IcosahedronGeometry(this.height * 0.045, 1), glow(0xffc93c, 2.6));
    this.core.position.set(0, chest.y + this.height * 0.03, body.max.z - this.height * 0.01);
    m.obj.add(this.core);
    // Eyes burning in the shadow of the hood.
    for (const sx of [-1, 1]) {
      const eye = new THREE.Mesh(new THREE.SphereGeometry(hw * 0.11, 10, 8), glow(eyeC, 3.2));
      eye.scale.set(1.5, 0.55, 0.6);
      m.attach('head', eye, new THREE.Vector3(sx * hw * 0.3, hc.y + hw * 0.02, head.max.z - hw * 0.08));
    }
    // Horns through the hood: two jelly nubs (stage 3) or a gold crown (stage 4).
    const n = big ? 5 : 2;
    for (let i = 0; i < n; i++) {
      const a = big ? -0.9 + i * 0.45 : (i === 0 ? -0.55 : 0.55);
      const len = hw * (big ? (i === 2 ? 1.1 : 0.75) : 0.55);
      const horn = new THREE.Mesh(new THREE.ConeGeometry(hw * 0.13, len, 8), big ? glow(0xffc93c, 1.6) : glow(0x7fd8ff, 1.4));
      horn.rotation.z = -a * 0.7;
      m.attach('head', horn, new THREE.Vector3(Math.sin(a) * hw * 0.75, head.max.y - hw * 0.1 + len * 0.3, hc.z - Math.cos(a) * hw * 0.1));
    }
    // Wings from the upper back.
    const wingMat = new THREE.MeshPhysicalMaterial({ color: big ? 0x2e1a5e : 0x2a4f9a, roughness: 0.3, clearcoat: 1,
      transparent: true, opacity: 0.88, side: THREE.DoubleSide, emissive: big ? 0x3a1a6e : 0x123a7a, emissiveIntensity: 0.5 });
    const ws = this.height * (big ? 0.5 : 0.34);
    for (const side of [-1, 1]) {
      const w = new THREE.Mesh(WING, wingMat);
      w.scale.set(-side * ws, ws, ws);
      w.castShadow = true;
      const holder = new THREE.Group();
      holder.add(w);
      m.attach('chest', holder, new THREE.Vector3(side * this.height * 0.04, chest.y + this.height * 0.06, body.min.z));
      this.wings.push(w);
    }
  }

  update(dt: number, timeMs: number, speed01: number, air: Air): void {
    const m = this.model;
    const sp = Math.min(1.4, speed01);
    if (air === 'ground') {
      if (sp > 0.08) m.setLoop('run', 0.7 + sp * 0.6); else m.setLoop('idle');
    } else m.setLoop('fall', air === 'fly' ? 0.6 : 1);
    if (this.punch > this.lastPunch + 0.3) m.play('attack', 2.4);
    if (this.cast > this.lastCast + 0.3) m.play('cast', 1.8);
    this.lastPunch = this.punch;
    this.lastCast = this.cast;
    m.update(dt / 1000);
    // Lean into flight; wings beat harder in the air.
    const want = air === 'fly' ? 0.45 + sp * 0.4 : 0;
    this.lean += (want - this.lean) * Math.min(1, dt * 0.008);
    m.obj.rotation.x = this.lean;
    let wingFlap = Math.sin(timeMs * 0.003) * 0.12;
    if (air !== 'ground') { this.flap += dt * (air === 'fly' ? 0.012 : 0.02); wingFlap = Math.sin(this.flap) * 0.7; }
    for (let i = 0; i < this.wings.length; i++) this.wings[i].rotation.y = (i === 0 ? -1 : 1) * (0.35 + wingFlap);
    this.core.rotation.y = timeMs * 0.002;
    this.core.scale.setScalar(1 + 0.15 * Math.sin(timeMs * 0.006));
    this.root.scale.set(1, this.form, 1);
  }
}

export type Body = Humanoid | ModelHumanoid;
export const makeBody = (stage: 3 | 4): Body => (hasModel('rogue') ? new ModelHumanoid(stage) : new Humanoid(stage));
