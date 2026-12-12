import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { clone as cloneSkinned } from 'three/examples/jsm/utils/SkeletonUtils.js';

/** CC0 models shipped in public/models (credits in the menu and docs/BRIEF.md). */
const FILES = {
  squidle: 'monsters/Squidle.gltf',
  frog: 'monsters/Frog.gltf',
  dino: 'monsters/Dino.gltf',
  birb: 'monsters/Birb.gltf',
  hywirl: 'monsters/Hywirl.gltf',
  goblin: 'monsters/Orc_Blob.gltf',
  ogre: 'monsters/Orc_Skull.gltf',
  oldDragon: 'dragon/old_dragon.glb',
  minion: 'kaykit/Skeleton_Minion.glb',
  warrior: 'kaykit/Skeleton_Warrior.glb',
  rogue: 'kaykit/Rogue_Hooded.glb',
  hero: 'kaykit/Rogue.glb',
  heroBody: 'hero/body.gltf',
  heroAnims: 'hero/anims.glb',
  hairParted: 'hero/Hair_SimpleParted.gltf',
  hairLong: 'hero/Hair_Long.gltf',
  fitBody: 'hero/outfit/Body.gltf',
  fitArms: 'hero/outfit/Arms.gltf',
  fitLegs: 'hero/outfit/Legs.gltf',
  fitBoots: 'hero/outfit/Feet_Boots.gltf',
  fitBelts: 'hero/outfit/Body_Belts.gltf',
  fitBracer: 'hero/outfit/Arms_Bracer.gltf',
  fitPauldron: 'hero/outfit/Acc_Pauldron.gltf',
  fitHood: 'hero/outfit/Head_Hood.gltf',
  imp: 'beasts/Imp.glb',
  puglin: 'beasts/Puglin.glb',
  orc: 'beasts/Orc.glb',
  animGeneral: 'kaykit/Rig_Medium_General.glb',
  animMove: 'kaykit/Rig_Medium_MovementBasic.glb',
  maple1: 'nature/MapleTree_1.gltf',
  maple2: 'nature/MapleTree_2.gltf',
  birch1: 'nature/BirchTree_1.gltf',
  dead1: 'nature/DeadTree_1.gltf',
  dead2: 'nature/DeadTree_2.gltf',
  bush: 'nature/Bush.gltf',
  bushFlowers: 'nature/Bush_Flowers.gltf',
} as const;
export type ModelKey = keyof typeof FILES;
/** Bodies on the Universal Animation Library rig: they all share its clips. */
const UAL_BODIES: ModelKey[] = ['heroBody', 'imp', 'puglin', 'orc'];

interface Loaded { scene: THREE.Group; clips: THREE.AnimationClip[]; size: THREE.Vector3; minY: number }
const cache = new Map<ModelKey, Loaded>();

/** Load every model once; a missing file only disables that model (callers fall back). */
export async function preloadModels(onProgress: (k: number) => void): Promise<void> {
  const loader = new GLTFLoader();
  const keys = Object.keys(FILES) as ModelKey[];
  let done = 0;
  await Promise.all(keys.map(async (key) => {
    try {
      const g = await loader.loadAsync(`${import.meta.env.BASE_URL}models/${FILES[key]}`);
      g.scene.updateMatrixWorld(true);
      const box = new THREE.Box3().setFromObject(g.scene);
      cache.set(key, { scene: g.scene, clips: g.animations, size: box.getSize(new THREE.Vector3()), minY: box.min.y });
    } catch (err) {
      console.warn('model failed', key, err);
    }
    onProgress(++done / keys.length);
  }));
  // KayKit characters ship without clips: they share one skeleton with the animation rigs.
  const shared = [...(cache.get('animGeneral')?.clips ?? []), ...(cache.get('animMove')?.clips ?? [])];
  for (const k of ['minion', 'warrior', 'rogue', 'hero'] as const) {
    const m = cache.get(k);
    if (m && m.clips.length === 0) m.clips = shared;
  }
  // The anime hero uses the Universal Animation Library (same bone names as the base body).
  const ual = cache.get('heroAnims')?.clips ?? [];
  const pelvisY = (k: ModelKey): number => (cache.get(k)?.scene.getObjectByName('pelvis')?.position.length() ?? 0);
  const humanY = pelvisY('heroBody');
  for (const k of UAL_BODIES) {
    const m = cache.get(k);
    if (!m) continue;
    const ratio = humanY > 0 ? pelvisY(k) / humanY : 1;
    const fitted = k === 'heroBody' || Math.abs(ratio - 1) < 0.02 ? ual : ual.map((c) => retarget(c, ratio));
    // Smaller bodies lack some finger bones: drop those tracks rather than warn about each.
    const has = new Set<string>();
    m.scene.traverse((o) => has.add(o.name));
    m.clips = fitted.map((c) => new THREE.AnimationClip(c.name, c.duration, c.tracks.filter((t) => has.has(t.name.slice(0, t.name.lastIndexOf('.'))))));
  }
}

/**
 * Same skeleton, different proportions (a squat goblin, a hulking orc): keep only bone
 * rotations, plus the hips' travel scaled to this body, so limbs keep their own lengths
 * instead of being stretched to the human rig's.
 */
function retarget(clip: THREE.AnimationClip, ratio: number): THREE.AnimationClip {
  const tracks: THREE.KeyframeTrack[] = [];
  for (const t of clip.tracks) {
    if (t.name.endsWith('.quaternion')) tracks.push(t);
    else if (t.name === 'pelvis.position' || t.name === 'root.position') {
      const c = t.clone();
      for (let i = 0; i < c.values.length; i++) c.values[i] *= ratio;
      tracks.push(c);
    }
  }
  return new THREE.AnimationClip(clip.name, clip.duration, tracks);
}

/**
 * Meshes rigged the same way (same bones, same bind pose) share one skeleton, so its bone
 * matrices are computed and uploaded once per character instead of once per piece.
 */
export function shareSkeleton(pool: THREE.Skeleton[], sk: THREE.Skeleton): THREE.Skeleton {
  const hit = pool.find((o) => o.bones.length === sk.bones.length && o.bones.every((b, i) => b === sk.bones[i]
    && o.boneInverses[i].elements.every((v, k) => Math.abs(v - sk.boneInverses[i].elements[k]) < 1e-4)));
  if (hit) return hit;
  pool.push(sk);
  return sk;
}

/**
 * Skinned bounds don't follow the animation, so give a generous sphere: off-screen creatures
 * are skipped, without any limb popping out of view at the screen edge.
 */
export function roomyBounds(m: THREE.SkinnedMesh): void {
  if (!m.geometry.boundingSphere) m.geometry.computeBoundingSphere();
  const s = m.geometry.boundingSphere!.clone();
  s.radius *= 2.2;
  m.boundingSphere = s;
}

/** Fresnel rim glow: keeps the lit shading, outlines the silhouette in the creature's colour. */
function rim(m: THREE.MeshStandardMaterial, color: number, k: number): { value: THREE.Color } {
  const u = { value: new THREE.Color(color).multiplyScalar(k) };
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uRim = u;
    sh.fragmentShader = 'uniform vec3 uRim;\n' + sh.fragmentShader.replace('#include <emissivemap_fragment>',
      '#include <emissivemap_fragment>\n  totalEmissiveRadiance += uRim * pow(max(0.0001, 1.0 - abs(dot(normal, normalize(vViewPosition)))), 2.5);');
  };
  m.customProgramCacheKey = () => 'rim';
  return u;
}

/** Models animated by tickModels (props, followers, the dragon); enemies drive their own. */
const live = new Set<Model>();
const tmpV = new THREE.Vector3();

/** Advance auto models; walk / idle follows how fast each one moves. */
export function tickModels(dtSec: number): void {
  if (dtSec <= 0) return;
  for (const m of live) {
    let top: THREE.Object3D = m.obj;
    while (top.parent) top = top.parent;
    // Off the scene (eaten, replaced, or the run ended): drop it once it has been live.
    if (!(top as THREE.Scene).isScene) { if (m.wasLive) live.delete(m); continue; }
    m.wasLive = true;
    if (m.locomotion) {
      m.obj.getWorldPosition(tmpV);
      const sp = Math.hypot(tmpV.x - m.lastPos.x, tmpV.z - m.lastPos.z) / dtSec;
      m.lastPos.copy(tmpV);
      m.speed += (sp - m.speed) * Math.min(1, dtSec * 8);
      m.setLoop(m.speed > 90 ? 'run' : m.speed > 10 ? 'walk' : 'idle');
    }
    m.update(dtSec);
  }
}

/** Static meshes of a model as (geometry, material) pairs, normalised to height 1, feet at 0, for instancing. */
const partsCache = new Map<ModelKey, { geo: THREE.BufferGeometry; mat: THREE.Material }[]>();
export function modelParts(key: ModelKey): { geo: THREE.BufferGeometry; mat: THREE.Material }[] | null {
  const src = cache.get(key);
  if (!src) return null;
  let out = partsCache.get(key);
  if (out) return out;
  out = [];
  const k = 1 / Math.max(1e-3, src.size.y);
  const box = new THREE.Box3().setFromObject(src.scene);
  const cx = (box.min.x + box.max.x) / 2;
  const cz = (box.min.z + box.max.z) / 2;
  src.scene.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh || Array.isArray(m.material)) return;
    const geo = m.geometry.clone().applyMatrix4(m.matrixWorld).translate(-cx, -src.minY, -cz).scale(k, k, k);
    const mat = (m.material as THREE.MeshStandardMaterial).clone();
    if (mat.transparent) { mat.transparent = false; mat.alphaTest = 0.45; mat.side = THREE.DoubleSide; }
    mat.envMapIntensity = 0.5;
    out!.push({ geo, mat });
  });
  partsCache.set(key, out);
  return out;
}

export const hasModel = (k: ModelKey): boolean => cache.has(k);
/** The loaded source scene and its bounds (shared: clone before adding to a scene). */
export const sourceOf = (k: ModelKey): { scene: THREE.Group; size: THREE.Vector3; minY: number } | undefined => cache.get(k);

export interface Look {
  /** Multiplies the texture colour (dark-fantasy restyle). */
  tint?: number;
  /** Self-glow colour and strength. */
  glow?: number;
  glowI?: number;
  roughness?: number;
  /** Per-instance clip choice for a role, e.g. { attack: 'Sword_Attack' } for an armed enemy. */
  roles?: Record<string, string>;
  /** Painted (not glowing) eyes: skip the Glow/Eye emissive treatment. */
  plainEyes?: boolean;
  /** Replacement palette texture (KayKit atlas layout). */
  map?: THREE.Texture;
  /** Colour for parts named Glow/Eye (KayKit eyes). */
  eye?: number;
}

/** Clip roles the game asks for; each maps to the first name a model has. */
const ROLES: Record<string, string[]> = {
  idle: ['Idle', 'Flying_Idle', 'Idle_A', 'Idle_Loop'],
  run: ['Run', 'Fast_Flying', 'Running_A', 'Walk', 'Jog_Fwd_Loop'],
  sprint: ['Sprint_Loop'],
  fly: ['Swim_Fwd_Loop'],
  hover: ['Swim_Idle_Loop'],
  walk: ['Walk', 'Flying_Idle', 'Walking_A', 'Walk_Loop'],
  attack: ['Punch', 'Bite_Front', 'Headbutt', 'Throw', 'Weapon', 'Punch_Cross'],
  jab: ['Punch_Jab'],
  hit: ['HitReact', 'HitRecieve', 'Hit_A', 'Hit_Chest'],
  death: ['Death', 'Death_A', 'Death01'],
  jump: ['Jump', 'Jump_Full_Short', 'Jump_Start'],
  fall: ['Jump_Idle', 'Jump_Loop'],
  cast: ['Spell_Simple_Shoot', 'Weapon', 'Use_Item', 'Interact', 'Throw', 'Punch'],
  wave: ['Wave', 'Yes', 'Interact'],
  stance: ['Sword_Idle'],
  spellIdle: ['Spell_Simple_Idle_Loop'],
  formal: ['Walk_Formal_Loop'],
  land: ['Jump_Land'],
  hit2: ['Hit_Head'],
};

/**
 * A live, animated copy of a model scaled to `height` world units with its feet at y = 0,
 * facing +z, with its own materials (so tint flashes stay per instance).
 */
export class Model {
  readonly obj: THREE.Group;
  readonly mixer: THREE.AnimationMixer;
  readonly height: number;
  /** World units per model unit. */
  readonly unit: number;
  readonly skeletons: THREE.Skeleton[] = [];
  private readonly inner: THREE.Group;
  private readonly actions = new Map<string, THREE.AnimationAction>();
  private readonly mats: THREE.MeshStandardMaterial[] = [];
  private readonly baseEmissive: THREE.Color[] = [];
  private loop: THREE.AnimationAction | null = null;
  private loopName = '';
  private oneShot: THREE.AnimationAction | null = null;
  private rims: { u: { value: THREE.Color }; base: THREE.Color }[] = [];
  locomotion = true;
  wasLive = false;
  speed = 0;
  readonly lastPos = new THREE.Vector3();

  constructor(key: ModelKey, height: number, look: Look = {}) {
    const src = cache.get(key)!;
    this.obj = new THREE.Group();
    const inner = cloneSkinned(src.scene) as THREE.Group;
    const s = height / Math.max(1e-3, src.size.y);
    this.unit = s;
    this.inner = inner;
    inner.scale.setScalar(s);
    inner.position.y = -src.minY * s;
    this.obj.add(inner);
    this.height = height;
    inner.traverse((o) => {
      const m = o as THREE.Mesh;
      if (!m.isMesh) return;
      m.castShadow = true;
      m.receiveShadow = true;
      if ((m as THREE.SkinnedMesh).isSkinnedMesh) {
        const skinned = m as THREE.SkinnedMesh;
        skinned.skeleton = shareSkeleton(this.skeletons, skinned.skeleton);
        roomyBounds(skinned);
      }
      const list = Array.isArray(m.material) ? m.material : [m.material];
      const out = list.map((mat) => {
        const c = (mat as THREE.MeshStandardMaterial).clone();
        const glowPart = !look.plainEyes && /glow|eye/i.test(mat.name);
        if (look.tint !== undefined && !glowPart) c.color.multiply(new THREE.Color(look.tint));
        if (look.map) c.map = look.map;
        if (look.roughness !== undefined) c.roughness = look.roughness;
        c.metalness = Math.min(c.metalness, 0.2);
        c.envMapIntensity = 0.6;
        if (glowPart) { c.emissive.set(look.eye ?? c.color.getHex()); c.color.set(look.eye ?? c.color.getHex()); c.emissiveIntensity = 3; }
        else if (look.glow !== undefined) this.rims.push({ u: rim(c, look.glow, look.glowI ?? 0.6), base: new THREE.Color(look.glow).multiplyScalar(look.glowI ?? 0.6) });
        this.mats.push(c);
        this.baseEmissive.push(c.emissive.clone().multiplyScalar(c.emissiveIntensity));
        return c;
      });
      m.material = Array.isArray(m.material) ? out : out[0];
    });
    this.mixer = new THREE.AnimationMixer(inner);
    for (const [role, names] of Object.entries(ROLES)) {
      const want = look.roles?.[role];
      const clip = (want ? [want, ...names] : names).map((n) => src.clips.find((c) => c.name === n)).find(Boolean);
      if (clip) this.actions.set(role, this.mixer.clipAction(clip));
    }
    this.mixer.addEventListener('finished', (ev) => {
      if (!this.oneShot || ev.action !== this.oneShot || ev.action === this.actions.get('death')) return;
      this.oneShot.fadeOut(0.15);
      this.oneShot = null;
      this.loop?.reset().fadeIn(0.15).play();
    });
    this.setLoop('idle');
  }

  /** Box of a named part, in this model's space (world units, feet at 0, +z forward). */
  box(name: string): THREE.Box3 | null {
    const o = this.inner.getObjectByName(name);
    if (!o) return null;
    this.obj.updateMatrixWorld(true);
    const inv = this.obj.matrixWorld.clone().invert();
    return new THREE.Box3().setFromObject(o).applyMatrix4(inv);
  }

  hide(name: string): void { const o = this.inner.getObjectByName(name); if (o) o.visible = false; }

  /** Pin `o` to a bone at model-space point p, world-aligned in the rest pose; it then follows the bone. */
  attach(boneName: string, o: THREE.Object3D, p: THREE.Vector3): void {
    const bone = this.inner.getObjectByName(boneName);
    if (!bone) { o.position.copy(p); this.obj.add(o); return; }
    this.obj.updateMatrixWorld(true);
    const m = bone.matrixWorld.clone().invert().multiply(this.obj.matrixWorld)
      .multiply(new THREE.Matrix4().compose(p, o.quaternion, o.scale));
    m.decompose(o.position, o.quaternion, o.scale);
    bone.add(o);
  }

  /** Animate from tickModels; locomotion picks walk / idle from movement. */
  auto(locomotion = true): this { this.locomotion = locomotion; live.add(this); return this; }

  /** Scale the rim glow (1 = as styled). */
  glow(k: number): void { for (const r of this.rims) r.u.value.copy(r.base).multiplyScalar(k); }

  /** End a held one-shot (e.g. a death pose) and return to the loop. */
  release(): void {
    if (!this.oneShot) return;
    this.oneShot.fadeOut(0.6);
    this.oneShot = null;
    this.loop?.reset().fadeIn(0.6).play();
  }

  has(role: string): boolean { return this.actions.has(role); }

  /** Crossfade the looping base animation (idle / walk / run / fall). */
  setLoop(role: string, speed = 1): void {
    const a = this.actions.get(role) ?? this.actions.get('idle');
    if (!a) return;
    a.timeScale = speed;
    if (role === this.loopName) return;
    this.loopName = role;
    a.reset().setLoop(THREE.LoopRepeat, Infinity).play();
    if (this.loop && this.loop !== a) a.crossFadeFrom(this.loop, 0.2, false);
    this.loop = a;
  }

  /** Play a one-shot over the loop; death holds its last frame. Returns false if missing. */
  play(role: string, speed = 1): boolean {
    const a = this.actions.get(role);
    if (!a) return false;
    if (this.oneShot && this.oneShot !== a) this.oneShot.fadeOut(0.08);
    a.reset().setLoop(THREE.LoopOnce, 1);
    a.clampWhenFinished = role === 'death';
    a.timeScale = speed;
    a.fadeIn(0.08).play();
    this.loop?.fadeOut(0.08);
    this.oneShot = a;
    return true;
  }

  /** Flash the whole model a colour (null restores the restyle's own glow). */
  tint(color: THREE.Color | null, k = 1): void {
    for (let i = 0; i < this.mats.length; i++) {
      const m = this.mats[i];
      if (color) { m.emissive.copy(color).multiplyScalar(k); m.emissiveIntensity = 1; } else { m.emissive.copy(this.baseEmissive[i]); m.emissiveIntensity = 1; }
    }
  }

  update(dtSec: number): void { this.mixer.update(dtSec); }
}
