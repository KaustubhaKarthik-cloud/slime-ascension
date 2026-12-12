import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { toon, glow, GEO, mesh, outline } from '../render/materials';
import { ENEMY_RADII, type Species } from '../data/enemies';
import { Model, hasModel, roomyBounds, type ModelKey, type Look } from '../render/models';
import { wearOn, jellyArm } from './hero';
import { caveFrog, flameWolf } from './beasts';

/** A procedural character: root = position, pivot = facing yaw (+z forward). */
export interface Rig {
  root: THREE.Group;
  pivot: THREE.Group;
  hulls: THREE.Mesh[];
  height: number;
  animate(timeMs: number, moving: boolean): void;
  /** Set when the rig is an animated CC0 model (render/models.ts). */
  model?: Model;
  /** Hand-built rigs: told when to play their strike. */
  act?(name: 'attack'): void;
}

export const WEAK_HULL = new THREE.MeshBasicMaterial({ color: 0xffffff, side: THREE.BackSide });

function part(parent: THREE.Object3D, geo: THREE.BufferGeometry, mat: THREE.Material,
  x: number, y: number, z: number, sx: number, sy: number, sz: number): THREE.Mesh {
  const m = mesh(geo, mat, x, y, z);
  m.scale.set(sx, sy, sz);
  parent.add(m);
  return m;
}

function rig(height: number): Rig {
  const root = new THREE.Group();
  const pivot = new THREE.Group();
  root.add(pivot);
  return { root, pivot, hulls: [], height, animate: () => undefined };
}

function spider(r: number): Rig {
  const R = rig(1.4 * r);
  const p = R.pivot;
  const body = part(p, GEO.sphere, toon(0x3a3f4a), 0, 0.6 * r, 0.25 * r, 0.6 * r, 0.5 * r, 0.6 * r);
  const abd = part(p, GEO.sphere, toon(0x2e323b), 0, 0.7 * r, -0.65 * r, 0.75 * r, 0.62 * r, 0.8 * r);
  part(abd, GEO.sphereLo, toon(0x565d6b), 0, 0.6, -0.2, 0.35, 0.3, 0.4);
  R.hulls.push(outline(body), outline(abd));
  for (const sx of [-1, 1]) {
    part(p, GEO.sphereLo, glow(0xd8e6f0, 1.4), sx * 0.22 * r, 0.8 * r, 0.75 * r, 0.1 * r, 0.1 * r, 0.1 * r);
    part(p, GEO.cone, toon(0xf0f0f0), sx * 0.12 * r, 0.35 * r, 0.8 * r, 0.05 * r, 0.25 * r, 0.05 * r).rotation.x = Math.PI;
  }
  const legs: THREE.Group[] = [];
  for (const sx of [-1, 1]) {
    for (let i = 0; i < 4; i++) {
      const hip = new THREE.Group();
      hip.position.set(sx * 0.35 * r, 0.6 * r, (0.45 - i * 0.3) * r);
      hip.rotation.y = sx * (0.5 + i * 0.35) + (sx > 0 ? 0 : Math.PI);
      const leg = part(hip, GEO.cyl, toon(0x1e2128), 0.6 * r, 0.1 * r, 0, 0.05 * r, 1.25 * r, 0.05 * r);
      leg.rotation.z = Math.PI / 2 + 0.6;
      p.add(hip);
      legs.push(hip);
    }
  }
  R.animate = (t, moving) => {
    const sp = moving ? 0.02 : 0.004;
    legs.forEach((l, i) => { l.rotation.x = Math.sin(t * sp + i * 1.3) * 0.25; });
  };
  return R;
}

function eagle(r: number): Rig {
  const R = rig(3.2 * r);
  const p = R.pivot;
  const lift = 2.2 * r; // flies above the ground
  const body = part(p, GEO.sphere, toon(0x7a8a99), 0, lift, 0, 0.55 * r, 0.5 * r, 0.8 * r);
  R.hulls.push(outline(body));
  const head = part(p, GEO.sphere, toon(0xf2f2f2), 0, lift + 0.25 * r, 0.75 * r, 0.38 * r, 0.36 * r, 0.4 * r);
  R.hulls.push(outline(head));
  part(p, GEO.cone, toon(0xffc93c), 0, lift + 0.2 * r, 1.15 * r, 0.12 * r, 0.3 * r, 0.12 * r).rotation.x = Math.PI / 2;
  for (const sx of [-1, 1]) part(p, GEO.sphereLo, glow(0xffe066, 1.8), sx * 0.17 * r, lift + 0.35 * r, 1.05 * r, 0.07 * r, 0.07 * r, 0.07 * r);
  part(p, GEO.cone4, toon(0x5a6a78), 0, lift - 0.05 * r, -0.95 * r, 0.35 * r, 0.6 * r, 0.1 * r).rotation.x = -Math.PI / 2;
  const wings: THREE.Group[] = [];
  for (const sx of [-1, 1]) {
    const w = new THREE.Group();
    w.position.set(sx * 0.4 * r, lift + 0.1 * r, 0);
    part(w, GEO.box, toon(0x5a6a78), sx * 0.85 * r, 0, -0.05 * r, 1.7 * r, 0.06 * r, 0.75 * r);
    part(w, GEO.box, toon(0x3e4a56), sx * 1.45 * r, -0.02 * r, -0.25 * r, 0.6 * r, 0.05 * r, 0.5 * r);
    p.add(w);
    wings.push(w);
  }
  const shadow = new THREE.Mesh(GEO.disc, new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.25, depthWrite: false }));
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 1;
  shadow.scale.setScalar(0.9 * r);
  R.root.add(shadow);
  R.animate = (t) => {
    const f = Math.sin(t * 0.012) * 0.55;
    wings[0].rotation.z = f;
    wings[1].rotation.z = -f;
    p.position.y = Math.sin(t * 0.004) * 0.25 * r;
  };
  return R;
}

function human(r: number, captain: boolean): Rig {
  const R = rig(2.6 * r);
  const p = R.pivot;
  const legs: THREE.Mesh[] = [];
  for (const sx of [-1, 1]) legs.push(part(p, GEO.cyl, toon(0x3a3a3f), sx * 0.22 * r, 0.3 * r, 0, 0.13 * r, 0.6 * r, 0.13 * r));
  const tunic = part(p, GEO.cyl, toon(captain ? 0x7b1e1e : 0xb03a2e), 0, 0.95 * r, 0, 0.5 * r, 0.9 * r, 0.42 * r);
  R.hulls.push(outline(tunic, 1.1));
  const helm = part(p, GEO.sphere, toon(0xc0c6cc), 0, 1.75 * r, 0, 0.36 * r, 0.34 * r, 0.36 * r);
  R.hulls.push(outline(helm));
  part(p, GEO.sphereLo, toon(0xe8b98a), 0, 1.62 * r, 0.24 * r, 0.22 * r, 0.16 * r, 0.12 * r);
  const sh = captain ? 0xffc93c : 0xc0c6cc;
  for (const sx of [-1, 1]) part(p, GEO.sphere, captain ? glow(sh, 1.1) : toon(sh), sx * 0.52 * r, 1.3 * r, 0, 0.22 * r, 0.18 * r, 0.22 * r);
  const shield = part(p, GEO.cyl, toon(0x7a5a2e), -0.62 * r, 1.0 * r, 0.25 * r, 0.32 * r, 0.06 * r, 0.42 * r);
  shield.rotation.z = Math.PI / 2;
  part(p, GEO.sphereLo, captain ? glow(0xffc93c, 1.2) : toon(0xc0c6cc), -0.68 * r, 1.0 * r, 0.28 * r, 0.08 * r, 0.08 * r, 0.08 * r);
  const arm = new THREE.Group();
  arm.position.set(0.62 * r, 1.1 * r, 0.2 * r);
  if (captain) {
    part(arm, GEO.box, glow(0xe8ecf0, 1.15), 0, 0.55 * r, 0.1 * r, 0.08 * r, 1.1 * r, 0.03 * r);
    part(arm, GEO.box, glow(0xffc93c, 1.2), 0, 0, 0.1 * r, 0.35 * r, 0.06 * r, 0.06 * r);
    const cape = part(p, GEO.plane, new THREE.MeshStandardMaterial({ color: 0x5e1414, side: THREE.DoubleSide, roughness: 0.9 }), 0, 0.95 * r, -0.45 * r, 1.0 * r, 1.4 * r, 1);
    cape.rotation.x = 0.15;
    part(p, GEO.sphere, toon(0xd62828), 0, 2.15 * r, -0.05 * r, 0.1 * r, 0.25 * r, 0.22 * r);
  } else {
    part(arm, GEO.cyl, toon(0x8b6f47), 0, 0.3 * r, 0.1 * r, 0.04 * r, 2.2 * r, 0.04 * r);
    part(arm, GEO.cone, glow(0xc0c6cc, 1.1), 0, 1.5 * r, 0.1 * r, 0.08 * r, 0.25 * r, 0.08 * r);
  }
  p.add(arm);
  R.animate = (t, moving) => {
    const s = moving ? Math.sin(t * 0.016) : 0;
    legs[0].rotation.x = s * 0.5;
    legs[1].rotation.x = -s * 0.5;
    arm.rotation.x = -0.2 + s * 0.15;
    p.position.y = moving ? Math.abs(s) * 0.06 * r : 0;
  };
  return R;
}

/** Dark-fantasy restyle of each species' CC0 model: [model, height in world units, look]. */
const MODEL_OF: Record<Species, [ModelKey, number, Look]> = {
  spider:     ['squidle', 40, { tint: 0x7a64a0, glow: 0xb050ff, glowI: 1.2 }],
  lizard:     ['frog',    36, { tint: 0x6a98a0, glow: 0x20e0ff, glowI: 1.0 }],
  flameWolf:  ['dino',    46, { tint: 0x8a4a38, glow: 0xff5010, glowI: 1.4 }],
  packLeader: ['dino',    66, { tint: 0x5a2a20, glow: 0xff7010, glowI: 2.0 }],
  stormEagle: ['hywirl',  46, { tint: 0x5a64a0, glow: 0x70b0ff, glowI: 1.4 }],
  soldier:    ['minion',  46, { tint: 0xb8ae9a, eye: 0xff2a10 }],
  captain:    ['warrior', 60, { tint: 0xa88a84, glow: 0xc01010, glowI: 0.9, eye: 0xff2a10 }],
};

/** Animated model rig: idle / run loops; damage, wind-up and death play one-shots. */
function modelRig(sp: Species): Rig {
  const [key, height, look] = MODEL_OF[sp];
  const model = new Model(key, height, look);
  const R = rig(height);
  R.pivot.add(model.obj);
  R.model = model;
  let last = -1;
  R.animate = (t, moving) => {
    const dt = last < 0 ? 0 : Math.min(0.1, (t - last) / 1000);
    last = t;
    model.setLoop(moving ? 'run' : 'idle');
    model.update(dt);
  };
  return R;
}

/** Palette textures for recolours (glTF UV convention), loaded once. */
const texCache = new Map<string, THREE.Texture>();
export function tex(path: string): THREE.Texture {
  let t = texCache.get(path);
  if (!t) {
    t = new THREE.TextureLoader().load(`${import.meta.env.BASE_URL}models/${path}`);
    t.flipY = false;
    t.colorSpace = THREE.SRGBColorSpace;
    texCache.set(path, t);
  }
  return t;
}

/**
 * Enemies on the Universal Animation Library rig (same skeleton as the Demon Lord): proper
 * proportions and real animations. Gear is rebound to the body's bones by name.
 */
interface UalSpec {
  body: ModelKey;
  height: number;
  look: Look;
  map?: string;
  /** [model, palette, only these meshes] */
  gear?: Array<[ModelKey, string?, RegExp?]>;
  hide?: RegExp;
  clothed?: boolean;
}
const UAL_OF: Partial<Record<Species, UalSpec>> = {
  spider: { body: 'imp', height: 46, map: 'beasts/imp_blue.jpg',
    look: { glow: 0x9a50ff, glowI: 0.25, roughness: 0.6, roles: { attack: 'Sword_Attack', idle: 'Sword_Idle' } } },
  soldier: { body: 'heroBody', height: 62, clothed: true,
    gear: [['fitBody', 'hero/outfit/soldier.jpg'], ['fitArms', 'hero/outfit/soldier.jpg'], ['fitLegs', 'hero/outfit/legs.jpg'],
      ['fitBoots', 'hero/outfit/soldier.jpg'], ['fitBelts', 'hero/outfit/soldier.jpg'], ['fitHood', 'hero/outfit/soldier.jpg'], ['imp', undefined, /Mace/]],
    look: { eye: 0xff2a10, roughness: 0.6, roles: { attack: 'Sword_Attack', idle: 'Sword_Idle' } } },
  captain: { body: 'heroBody', height: 74, clothed: true,
    gear: [['fitBody', 'hero/outfit/captain.jpg'], ['fitArms', 'hero/outfit/captain.jpg'], ['fitLegs', 'hero/outfit/legs.jpg'],
      ['fitBoots', 'hero/outfit/captain.jpg'], ['fitBelts', 'hero/outfit/captain.jpg'], ['fitBracer', 'hero/outfit/captain.jpg'],
      ['fitPauldron', 'hero/outfit/captain.jpg'], ['fitHood', 'hero/outfit/captain.jpg'], ['imp', undefined, /Mace/]],
    look: { eye: 0xff2a10, glow: 0xc01010, glowI: 0.5, roughness: 0.55, roles: { attack: 'Sword_Attack', idle: 'Sword_Idle' } } },
};

const mergedGear = new Map<string, THREE.BufferGeometry | null>();

/** Armour pieces with the same palette and skeleton become one mesh: one draw instead of six. */
function mergeGear(worn: THREE.SkinnedMesh[], key: string): void {
  const groups = new Map<string, THREE.SkinnedMesh[]>();
  for (const m of worn) {
    const mat = m.material as THREE.MeshStandardMaterial;
    const id = `${mat.map?.uuid}|${m.skeleton.uuid}|${mat.vertexColors}`;
    const list = groups.get(id);
    if (list) list.push(m); else groups.set(id, [m]);
  }
  for (const list of groups.values()) {
    if (list.length < 2) continue;
    const id = `${key}|${list.map((m) => m.geometry.uuid).join()}`;
    let geo = mergedGear.get(id);
    if (geo === undefined) {
      // Vertex-coloured pieces need their colours kept, or they render black.
      const names = ['position', 'normal', 'uv', 'skinIndex', 'skinWeight'];
      if ((list[0].material as THREE.MeshStandardMaterial).vertexColors) names.push('color');
      geo = mergeGeometries(list.map((m) => {
        const g = new THREE.BufferGeometry();
        for (const name of names) g.setAttribute(name, m.geometry.attributes[name]);
        g.setIndex(m.geometry.index);
        return g;
      }));
      mergedGear.set(id, geo);
    }
    if (!geo) continue; // attribute formats differ: leave the pieces as they are
    const [first] = list;
    const one = new THREE.SkinnedMesh(geo, first.material);
    one.name = 'gear';
    one.position.copy(first.position);
    one.quaternion.copy(first.quaternion);
    one.scale.copy(first.scale);
    first.parent!.add(one);
    one.bind(first.skeleton, first.bindMatrix);
    one.receiveShadow = true;
    one.castShadow = false;
    roomyBounds(one);
    for (const m of list) m.removeFromParent();
  }
}

function ualRig(spec: UalSpec): Rig {
  const look = { ...spec.look, map: spec.map ? tex(spec.map) : undefined };
  const model = new Model(spec.body, spec.height, look);
  if (spec.hide) model.obj.traverse((o) => { if (spec.hide!.test(o.name)) o.visible = false; });
  // The body already throws the silhouette's shadow: gear need not be drawn a second time for it.
  const worn: THREE.SkinnedMesh[] = [];
  for (const [key, pal, only] of spec.gear ?? []) for (const m of wearOn(model, key, pal ? tex(pal) : undefined, only)) {
    m.castShadow = false;
    worn.push(m);
  }
  mergeGear(worn, `${spec.body}|${spec.height}`);
  if (spec.clothed) model.obj.traverse((o) => {
    const sk = o as THREE.SkinnedMesh;
    if (sk.isSkinnedMesh && /superhero/i.test(sk.name)) jellyArm(sk, sk.material as THREE.MeshStandardMaterial, true, false);
  });
  const R = rig(spec.height);
  R.pivot.add(model.obj);
  R.model = model;
  let last = -1;
  R.animate = (t, moving) => {
    const dt = last < 0 ? 0 : Math.min(0.1, (t - last) / 1000);
    last = t;
    model.setLoop(moving ? 'run' : 'idle');
    model.update(dt);
  };
  return R;
}

export function buildEnemy(sp: Species): Rig {
  if (sp === 'lizard') return caveFrog(ENEMY_RADII[sp]);
  if (sp === 'flameWolf' || sp === 'packLeader') return flameWolf(ENEMY_RADII[sp], sp === 'packLeader');
  const ual = UAL_OF[sp];
  if (ual && hasModel(ual.body) && hasModel('heroAnims')) return ualRig(ual);
  if (hasModel(MODEL_OF[sp][0])) return modelRig(sp);
  const r = ENEMY_RADII[sp];
  switch (sp) {
    case 'spider': return spider(r);
    case 'stormEagle': return eagle(r);
    case 'soldier': return human(r, false);
    case 'captain': return human(r, true);
  }
}
