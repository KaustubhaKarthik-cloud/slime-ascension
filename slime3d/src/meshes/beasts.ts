/**
 * Hand-built creatures: the cave frog and the flame wolves. Smooth sculpted bodies with painted
 * skin, jointed legs and their own gaits. They plug into the enemy Rig like the models do.
 */
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { GEO, outline } from '../render/materials';
import type { Rig } from './enemies';

type V3 = [number, number, number];
type Paint = (x: number, y: number, z: number, out: THREE.Color) => number; // returns ember glow 0..1

const Y = new THREE.Vector3(0, 1, 0);

function noise(x: number, y: number, z: number): number {
  const h = (i: number, j: number, k: number): number => {
    const n = Math.sin(i * 127.1 + j * 311.7 + k * 74.7) * 43758.5453;
    return n - Math.floor(n);
  };
  const ix = Math.floor(x), iy = Math.floor(y), iz = Math.floor(z);
  const f = (t: number): number => t * t * (3 - 2 * t);
  const fx = f(x - ix), fy = f(y - iy), fz = f(z - iz);
  const l = (a: number, b: number, t: number): number => a + (b - a) * t;
  return l(
    l(l(h(ix, iy, iz), h(ix + 1, iy, iz), fx), l(h(ix, iy + 1, iz), h(ix + 1, iy + 1, iz), fx), fy),
    l(l(h(ix, iy, iz + 1), h(ix + 1, iy, iz + 1), fx), l(h(ix, iy + 1, iz + 1), h(ix + 1, iy + 1, iz + 1), fx), fy),
    fz);
}

/** Vertex-painted skin with a coloured rim light; aEmber adds molten glow. */
function skin(roughness: number, rimColor: number, rimK: number): THREE.MeshStandardMaterial {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness, metalness: 0.02 });
  const rim = { value: new THREE.Color(rimColor).multiplyScalar(rimK) };
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uRim = rim;
    sh.vertexShader = 'attribute float aEmber;\nvarying float vEmber;\n' +
      sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n  vEmber = aEmber;');
    sh.fragmentShader = 'uniform vec3 uRim;\nvarying float vEmber;\n' + sh.fragmentShader.replace('#include <emissivemap_fragment>',
      '#include <emissivemap_fragment>\n  totalEmissiveRadiance += uRim * pow(max(0.0001, 1.0 - abs(dot(normal, normalize(vViewPosition)))), 2.5) + vec3(2.4, 0.7, 0.08) * vEmber;');
  };
  m.customProgramCacheKey = () => 'beastSkin';
  return m;
}

function paint(geo: THREE.BufferGeometry, fn: Paint): THREE.BufferGeometry {
  const p = geo.attributes.position;
  const col = new Float32Array(p.count * 3);
  const ember = new Float32Array(p.count);
  const c = new THREE.Color();
  for (let i = 0; i < p.count; i++) {
    ember[i] = fn(p.getX(i), p.getY(i), p.getZ(i), c);
    col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b;
  }
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  geo.setAttribute('aEmber', new THREE.BufferAttribute(ember, 1));
  return geo;
}

/** A smooth tube along +z through elliptical cross sections [z, y, rx, ry], closed at both ends. */
function loft(sections: Array<[number, number, number, number]>, k: number): THREE.BufferGeometry {
  const curve = new THREE.CatmullRomCurve3(sections.map(([z, y]) => new THREE.Vector3(0, y * k, z * k)));
  const radii = new THREE.CatmullRomCurve3(sections.map(([, , rx, ry], i) => new THREE.Vector3(rx * k, ry * k, i)));
  const NS = sections.length * 10, NA = 40;
  const pos: number[] = [], idx: number[] = [];
  const c = new THREE.Vector3(), r = new THREE.Vector3();
  for (let i = 0; i <= NS; i++) {
    const t = i / NS;
    curve.getPoint(t, c);
    radii.getPoint(t, r);
    // Round the two ends off.
    const cap = Math.min(1, Math.sqrt(Math.max(0, Math.min(t, 1 - t) * 14)));
    for (let j = 0; j <= NA; j++) {
      const a = (j / NA) * Math.PI * 2;
      pos.push(Math.sin(a) * r.x * cap, c.y + Math.cos(a) * r.y * cap, c.z);
    }
  }
  for (let i = 0; i < NS; i++) {
    for (let j = 0; j < NA; j++) {
      const a = i * (NA + 1) + j, b = a + NA + 1;
      idx.push(a, b, a + 1, b, b + 1, a + 1); // wound so the faces point outward
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

function add(parent: THREE.Object3D, geo: THREE.BufferGeometry, mat: THREE.Material, at: V3 = [0, 0, 0], scale: V3 | number = 1): THREE.Mesh {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(...at);
  if (typeof scale === 'number') m.scale.setScalar(scale);
  else m.scale.set(...scale);
  m.castShadow = true;
  parent.add(m);
  return m;
}

function group(parent: THREE.Object3D, at: V3 = [0, 0, 0]): THREE.Group {
  const g = new THREE.Group();
  g.position.set(...at);
  parent.add(g);
  return g;
}

/** A tapered limb from the parent's origin to `to`, muscled in the middle, rounded at the ends. */
function limb(parent: THREE.Object3D, to: V3, r1: number, r2: number, mat: THREE.Material, fn: Paint, bulge = 0.2): void {
  const end = new THREE.Vector3(...to);
  const len = end.length();
  const profile = Array.from({ length: 11 }, (_, i) => {
    const t = i / 10;
    return new THREE.Vector2((r1 + (r2 - r1) * t) * (1 + bulge * Math.sin(Math.PI * t * 0.85)), len * t);
  });
  const tube = paint(new THREE.LatheGeometry(profile, 14), fn);
  const q = new THREE.Quaternion().setFromUnitVectors(Y, end.clone().normalize());
  add(parent, tube, mat).quaternion.copy(q);
  add(parent, paint(new THREE.SphereGeometry(r1, 12, 8), fn), mat);
  add(parent, paint(new THREE.SphereGeometry(r2, 12, 8), fn), mat, to);
}

const flat = (hex: number): Paint => (_x, _y, _z, c) => { c.setHex(hex); return 0; };

const materials = new Map<string, THREE.Material>();
function cached<T extends THREE.Material>(key: string, make: () => T): T {
  let m = materials.get(key) as T | undefined;
  if (!m) materials.set(key, m = make());
  return m;
}
const lit = (color: number, k: number): THREE.MeshBasicMaterial =>
  cached(`l${color}|${k}`, () => new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(k), toneMapped: false }));
const solid = (color: number, roughness = 0.6): THREE.MeshStandardMaterial =>
  cached(`s${color}|${roughness}`, () => new THREE.MeshStandardMaterial({ color, roughness }));

/**
 * One draw call per joint and material: merge each group's rigid pieces. Meshes that animate on
 * their own (listed in `keep`) or carry a hit outline stay separate.
 */
function bake(root: THREE.Object3D, keep: Set<THREE.Object3D>): void {
  const groups: THREE.Object3D[] = [];
  root.traverse((o) => { if (!(o as THREE.Mesh).isMesh) groups.push(o); });
  for (const g of groups) {
    const byMat = new Map<THREE.Material, THREE.Mesh[]>();
    for (const c of g.children) {
      const m = c as THREE.Mesh;
      if (!m.isMesh || m.children.length || keep.has(m)) continue;
      const list = byMat.get(m.material as THREE.Material);
      if (list) list.push(m); else byMat.set(m.material as THREE.Material, [m]);
    }
    for (const [mat, list] of byMat) {
      if (list.length < 2) continue;
      const parts = list.map((m) => {
        m.updateMatrix();
        const geo = (m.geometry.index ? m.geometry.toNonIndexed() : m.geometry.clone()).applyMatrix4(m.matrix);
        geo.deleteAttribute('uv');
        return geo;
      });
      const merged = mergeGeometries(parts);
      if (!merged) continue;
      for (const m of list) g.remove(m);
      const one = new THREE.Mesh(merged, mat);
      merged.computeBoundingSphere();
      one.castShadow = merged.boundingSphere!.radius > 6; // teeth, claws and warts skip the shadow pass
      g.add(one);
    }
  }
}

function rig(height: number): Rig {
  const root = new THREE.Group();
  const pivot = new THREE.Group();
  root.add(pivot);
  return { root, pivot, hulls: [], height, animate: () => undefined };
}

/** Time since the last attack, in ms (Infinity before the first). */
function attackClock(R: Rig): (t: number) => number {
  let start = -1;
  let asked = false;
  R.act = (name) => { if (name === 'attack') asked = true; };
  return (t) => {
    if (asked) { asked = false; start = t; }
    return start < 0 ? Infinity : t - start;
  };
}

// ---------------------------------------------------------------------------------- frog

export function caveFrog(r: number): Rig {
  const R = rig(1.75 * r);
  const mat = skin(0.5, 0x2fd6b0, 0.22);
  const hop = group(R.pivot);
  const body = group(hop, [0, 0.66 * r, 0]);

  const back = new THREE.Color(0x3f6b24), dark = new THREE.Color(0x1f3a14), belly = new THREE.Color(0xd8cf94), flank = new THREE.Color(0x7a8a2c);
  /** Unit-sphere direction -> point on the frog's skin. */
  const shape = (v: THREE.Vector3, out: THREE.Vector3): THREE.Vector3 => {
    const fwd = Math.max(0, v.z), rear = Math.max(0, -v.z);
    let y = v.y * 0.64 * (v.y < 0 ? 0.72 : 1) * (1 - 0.24 * Math.max(0, v.z - 0.15));
    y -= 0.1 * rear * rear;
    return out.set(v.x * 0.94 * (1 - 0.2 * fwd * fwd) * (1 - 0.1 * rear), y, v.z * 1.08).multiplyScalar(r);
  };
  const skinAt: Paint = (x, y, z, c) => {
    const n = noise(x / r * 4.2, y / r * 4.2, z / r * 4.2);
    const h = y / r;
    c.copy(back);
    if (n > 0.6) c.lerp(dark, Math.min(1, (n - 0.6) * 6));
    else if (n < 0.34) c.lerp(flank, 0.7);
    const line = Math.abs(h - 0.14);
    if (line < 0.08 && Math.abs(x / r) > 0.45) c.lerp(dark, 1 - line / 0.08);
    c.lerp(belly, THREE.MathUtils.smoothstep(-h, 0.02, 0.2));
    return 0;
  };
  const geo = new THREE.SphereGeometry(1, 56, 40);
  const p = geo.attributes.position;
  const v = new THREE.Vector3(), q = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    shape(v.fromBufferAttribute(p, i), q);
    p.setXYZ(i, q.x, q.y, q.z);
  }
  geo.computeVertexNormals();
  const torso = add(body, paint(geo, skinAt), mat);
  R.hulls.push(outline(torso, 1.07));

  const on = (yaw: number, lift: number, out = 1.0): THREE.Vector3 =>
    shape(new THREE.Vector3(Math.sin(yaw) * Math.cos(lift), Math.sin(lift), Math.cos(yaw) * Math.cos(lift)), new THREE.Vector3()).multiplyScalar(out);

  // Wide mouth, nostrils, warts.
  const lips = new THREE.CatmullRomCurve3(Array.from({ length: 15 }, (_, i) => {
    const a = -1.35 + (i / 14) * 2.7;
    return on(a, -0.06 - 0.05 * Math.cos(a * 1.4), 1.002);
  }));
  add(body, new THREE.TubeGeometry(lips, 40, 0.016 * r, 8), solid(0x22361a));
  for (const s of [-1, 1]) add(body, GEO.sphereLo, solid(0x10190a), on(s * 0.16, 0.3, 1.0).toArray() as V3, 0.035 * r);
  const wart = solid(0x8d8a2e, 0.35), wartDark = solid(0x27421a, 0.35);
  for (let i = 0; i < 34; i++) {
    const a = Math.PI + (noise(i, 1.7, 0) - 0.5) * 4.4;
    const e = 0.28 + noise(0, i, 3.1) * 0.95;
    const s = (0.035 + noise(i, i, 9) * 0.06) * r;
    add(body, GEO.sphereLo, i % 3 ? wartDark : wart, on(a, e, 0.99).toArray() as V3, [s, s * 0.6, s]);
  }

  // Bulging gold eyes with slit pupils and lids that blink.
  const lids: THREE.Object3D[] = [];
  const iris = lit(0xffc63a, 1.15), black = solid(0x060604, 0.2), white = lit(0xffffff, 2);
  for (const s of [-1, 1]) {
    const eye = group(body, [s * 0.47 * r, 0.47 * r, 0.56 * r]);
    eye.rotation.y = s * 0.42;
    add(eye, paint(new THREE.SphereGeometry(0.31 * r, 24, 16), skinAt), mat, [0, 0, -0.03 * r]);
    add(eye, GEO.sphere, iris, [0, 0.09 * r, 0.1 * r], 0.22 * r);
    add(eye, GEO.sphere, black, [0, 0.09 * r, 0.3 * r], [0.15 * r, 0.055 * r, 0.035 * r]);
    add(eye, GEO.sphereLo, white, [s * 0.07 * r, 0.16 * r, 0.3 * r], 0.028 * r);
    const lid = group(eye, [0, 0.09 * r, 0.1 * r]);
    add(lid, paint(new THREE.SphereGeometry(0.235 * r, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2), flat(0x35581f)), mat);
    lids.push(lid);
  }

  const throat = add(body, paint(new THREE.SphereGeometry(1, 24, 16), flat(0xe6dc9c)), mat, [0, -0.17 * r, 0.7 * r], [0.48 * r, 0.26 * r, 0.36 * r]);

  // Legs: folded frog hind legs and short front arms, with webbed toes.
  const legPaint: Paint = (x, y, z, c) => { skinAt(x, Math.abs(y) * 0.4 + 0.2 * r, z, c); return 0; };
  const toeMat = solid(0x6f8a34, 0.4), web = new THREE.MeshStandardMaterial({ color: 0x55702a, roughness: 0.45, side: THREE.DoubleSide });
  const foot = (at: THREE.Object3D, s: number, len: number): void => {
    const tips: THREE.Vector3[] = [];
    for (const a of [-0.55, 0.05, 0.65]) {
      const to = new THREE.Vector3(Math.sin(a) * s * len, -0.02 * r, Math.cos(a) * len);
      tips.push(to);
      const toe = new THREE.CylinderGeometry(0.035 * r, 0.06 * r, to.length(), 8).translate(0, to.length() / 2, 0);
      add(at, toe, toeMat).quaternion.setFromUnitVectors(Y, to.clone().normalize());
      add(at, GEO.sphereLo, toeMat, to.toArray() as V3, 0.06 * r);
    }
    const w = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), tips[0], tips[1], new THREE.Vector3(), tips[1], tips[2]]);
    w.computeVertexNormals();
    add(at, w, web);
  };
  const hind = [-1, 1].map((s) => {
    const hip = group(body, [s * 0.66 * r, -0.14 * r, -0.46 * r]);
    const knee: V3 = [s * 0.52 * r, 0.12 * r, 0.42 * r];
    limb(hip, knee, 0.24 * r, 0.12 * r, mat, legPaint, 0.55);
    const shin = group(hip, knee);
    const ankle: V3 = [s * 0.06 * r, -0.54 * r, -0.66 * r];
    limb(shin, ankle, 0.13 * r, 0.065 * r, mat, legPaint, 0.45);
    const sole = group(shin, ankle);
    const ball: V3 = [s * 0.16 * r, -0.02 * r, 0.34 * r];
    limb(sole, ball, 0.09 * r, 0.075 * r, mat, legPaint);
    foot(group(sole, ball), s, 0.42 * r);
    return { hip, shin, sole };
  });
  const front = [-1, 1].map((s) => {
    const shoulder = group(body, [s * 0.56 * r, -0.2 * r, 0.5 * r]);
    const elbow: V3 = [s * 0.3 * r, -0.16 * r, -0.05 * r];
    limb(shoulder, elbow, 0.16 * r, 0.1 * r, mat, legPaint);
    const fore = group(shoulder, elbow);
    const wrist: V3 = [-s * 0.03 * r, -0.26 * r, 0.2 * r];
    limb(fore, wrist, 0.1 * r, 0.07 * r, mat, legPaint);
    foot(group(fore, wrist), s, 0.26 * r);
    return shoulder;
  });

  // Tongue: hidden until it strikes.
  const tongue = group(body, [0, -0.08 * r, 0.9 * r]);
  const pink = solid(0xe0507a, 0.3);
  const rod = add(tongue, new THREE.CylinderGeometry(0.07 * r, 0.11 * r, 1, 10).rotateX(Math.PI / 2).translate(0, 0, 0.5), pink);
  const tip = add(tongue, GEO.sphereLo, pink, [0, 0, 0], [0.15 * r, 0.11 * r, 0.15 * r]);
  tongue.visible = false;

  bake(hop, new Set<THREE.Object3D>([torso, throat, rod, tip]));
  const since = attackClock(R);
  const phase = Math.random() * 1000;
  let go = 0;
  R.animate = (time, moving) => {
    const t = time + phase;
    go += ((moving ? 1 : 0) - go) * 0.12;
    const u = (t % 520) / 520;
    const air = u < 0.68 ? Math.sin((u / 0.68) * Math.PI) * go : 0;
    const squash = u >= 0.68 ? Math.sin(((u - 0.68) / 0.32) * Math.PI) * go : 0;
    hop.position.y = air * 0.75 * r;
    body.rotation.x = -air * 0.28 + squash * 0.06;
    const breathe = Math.sin(t * 0.0032) * 0.025;
    body.scale.set(1 + squash * 0.1 - breathe * 0.4, 1 + breathe - squash * 0.18 + air * 0.06, 1 + squash * 0.08);
    for (const l of hind) {
      l.hip.rotation.x = air * 0.75;
      l.shin.rotation.x = air * 0.75;
      l.sole.rotation.x = air * 0.9;
    }
    for (const a of front) a.rotation.x = -air * 0.7;
    const croak = Math.max(0, Math.sin(t * 0.0021)) ** 6;
    throat.scale.set(0.48 * r * (1 + croak * 0.22), 0.26 * r * (1 + croak * 0.75), 0.36 * r * (1 + croak * 0.3));
    const blink = t % 2900 < 150 ? 1 : 0;
    for (const lid of lids) lid.rotation.x = -1.35 + blink * 2.7;
    const k = since(time) / 420;
    tongue.visible = k < 1;
    if (tongue.visible) {
      const len = Math.max(0.01, Math.sin(k * Math.PI)) * 2.6 * r;
      rod.scale.z = len;
      tip.position.z = len;
    }
  };
  return R;
}

// ---------------------------------------------------------------------------------- wolf

interface Flame { at: THREE.Vector3; q: THREE.Quaternion; w: number; h: number; seed: number }

const flameGeo = new THREE.ConeGeometry(1, 1, 7, 1, true).translate(0, 0.5, 0);
const flameMat = (color: number, k: number): THREE.MeshBasicMaterial => cached(`f${color}|${k}`, () => new THREE.MeshBasicMaterial({
  color: new THREE.Color(color).multiplyScalar(k), toneMapped: false, transparent: true, opacity: 0.7, blending: THREE.AdditiveBlending, depthWrite: false,
}));

/** Flickering flames on a joint; returns the per-frame update. */
function fire(parent: THREE.Object3D, list: Flame[]): (t: number, go: number) => void {
  // [width, height] of the outer tongue and its hot core.
  const layers = ([[flameMat(0xe83c02, 1.15), 1, 1], [flameMat(0xff9a14, 1.25), 0.55, 0.62]] as const).map(([mat, kw, kh]) => {
    const mesh = new THREE.InstancedMesh(flameGeo, mat, list.length);
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    mesh.frustumCulled = false;
    parent.add(mesh);
    return { mesh, kw, kh };
  });
  const m = new THREE.Matrix4(), s = new THREE.Vector3();
  return (t, go) => {
    for (const { mesh, kw, kh } of layers) {
      list.forEach((f, i) => {
        const wob = Math.sin(t * 0.021 + f.seed) * 0.5 + Math.sin(t * 0.0337 + f.seed * 2.3) * 0.5;
        mesh.setMatrixAt(i, m.compose(f.at, f.q, s.set(f.w * kw, f.h * kh * (1 + wob * 0.28 + go * 0.25), f.w * kw * 1.3)));
      });
      mesh.instanceMatrix.needsUpdate = true;
    }
  };
}

export function flameWolf(r: number, leader: boolean): Rig {
  const R = rig((leader ? 2.45 : 2.25) * r);
  const mat = skin(0.9, 0xff6a14, leader ? 0.24 : 0.16);
  const run = group(R.pivot);

  const coat = new THREE.Color(leader ? 0x3a3040 : 0x5c4a4c), chest = new THREE.Color(leader ? 0x7a2a30 : 0xa04a2c), saddle = new THREE.Color(0x231a20), muzzle = new THREE.Color(0x120d0e);
  const fur = (lowAt: number): Paint => (x, y, z, c) => {
    const n = noise(x / r * 5, y / r * 9, z / r * 3.2);
    c.copy(coat).multiplyScalar(0.8 + n * 0.55);
    c.lerp(chest, THREE.MathUtils.smoothstep(lowAt - y / r, -0.05, 0.3));
    c.lerp(saddle, THREE.MathUtils.smoothstep(y / r - lowAt, 0.34, 0.6) * 0.8);
    // Molten cracks along the flanks.
    const crack = 1 - Math.abs(noise(x / r * 4.6 + 7, y / r * 4.6, z / r * 4.6) * 2 - 1);
    const patch = noise(x / r * 1.7, y / r * 1.7 + 4, z / r * 1.7);
    return crack > 0.95 && patch > 0.55 ? (crack - 0.95) * (leader ? 16 : 10) : 0;
  };
  const plain: Paint = (x, y, z, c) => { c.copy(coat).multiplyScalar(0.8 + noise(x * 0.4, y * 0.4, z * 0.4) * 0.5); return 0; };

  const body = group(run);
  const torso = add(body, paint(loft([
    [-1.02, 1.17, 0.14, 0.16], [-0.76, 1.15, 0.4, 0.43], [-0.3, 1.19, 0.3, 0.32], [0.22, 1.12, 0.48, 0.56],
    [0.6, 1.19, 0.47, 0.54], [0.9, 1.4, 0.32, 0.37], [1.18, 1.64, 0.24, 0.28],
  ], r), fur(1.05)), mat);
  R.hulls.push(outline(torso, 1.08));

  const head = group(body, [0, 1.76 * r, 1.22 * r]);
  const skull = add(head, paint(loft([
    [-0.26, 0, 0.2, 0.22], [0.02, 0.03, 0.36, 0.31], [0.27, -0.03, 0.24, 0.2], [0.55, -0.08, 0.15, 0.13], [0.8, -0.09, 0.1, 0.09],
  ], r), (x, y, z, c) => { plain(x, y, z, c); c.lerp(muzzle, THREE.MathUtils.smoothstep(z / r, 0.25, 0.6)); return 0; }), mat);
  R.hulls.push(outline(skull, 1.1));
  add(head, GEO.sphere, solid(0x050405, 0.3), [0, -0.05 * r, 0.81 * r], [0.09 * r, 0.07 * r, 0.07 * r]);
  const jaw = group(head, [0, -0.13 * r, 0.12 * r]);
  add(jaw, paint(loft([[-0.05, -0.02, 0.19, 0.08], [0.3, -0.05, 0.13, 0.065], [0.6, -0.05, 0.075, 0.045]], r), plain), mat);
  add(jaw, GEO.sphere, lit(0xff4a10, 1.1), [0, 0.01 * r, 0.24 * r], [0.09 * r, 0.025 * r, 0.3 * r]);
  const fang = solid(0xf3ead2, 0.3);
  for (const s of [-1, 1]) {
    add(head, GEO.cone, fang, [s * 0.1 * r, -0.19 * r, 0.6 * r], [0.03 * r, 0.15 * r, 0.03 * r]).rotation.x = Math.PI;
    add(jaw, GEO.cone, fang, [s * 0.07 * r, 0.05 * r, 0.5 * r], [0.025 * r, 0.11 * r, 0.025 * r]);
    // Glowing eyes under a heavy brow.
    const eye = add(head, GEO.sphere, lit(leader ? 0xffe27a : 0xffa01e, 2.6), [s * 0.22 * r, 0.09 * r, 0.26 * r], [0.085 * r, 0.045 * r, 0.05 * r]);
    eye.rotation.set(0, s * 0.5, s * 0.35);
    add(head, GEO.sphere, solid(0x1c1418, 0.9), [s * 0.21 * r, 0.14 * r, 0.22 * r], [0.13 * r, 0.04 * r, 0.09 * r]).rotation.set(0, s * 0.45, s * 0.4);
    // Tall ears.
    const ear = group(head, [s * 0.21 * r, 0.24 * r, -0.06 * r]);
    ear.rotation.set(-0.3, 0, -s * 0.32);
    add(ear, paint(new THREE.ConeGeometry(0.14 * r, 0.46 * r, 8).translate(0, 0.2 * r, 0), plain), mat, [0, 0, 0], [1, 1, 0.55]);
    add(ear, GEO.cone, solid(0x7a2a18), [0, 0.18 * r, 0.04 * r], [0.07 * r, 0.3 * r, 0.03 * r]);
    if (leader) add(head, GEO.cone, solid(0x2a2226, 0.25), [s * 0.3 * r, 0.3 * r, -0.16 * r], [0.08 * r, 0.6 * r, 0.08 * r]).rotation.set(-1.0, 0, -s * 0.5);
    // Cheek ruff.
    for (let i = 0; i < 3; i++) {
      add(head, GEO.cone4, solid(0x241b1f, 0.95), [s * 0.31 * r, (-0.02 - i * 0.09) * r, (-0.06 - i * 0.03) * r], [0.07 * r, 0.32 * r, 0.05 * r]).rotation.set(-1.25, 0, -s * (0.75 + i * 0.3));
    }
  }

  // Burning mane: dark tufts with flames licking out of them, from the brow to the hips.
  // Each set of flames is two instanced meshes (outer and core), re-posed every frame to flicker.
  const flames: Flame[] = [];
  const flame = (at: V3, w: number, h: number, lean: number, side = 0): void => {
    flames.push({ at: new THREE.Vector3(...at), q: new THREE.Quaternion().setFromEuler(new THREE.Euler(lean, 0, side)), w, h, seed: flames.length * 1.7 });
  };
  const spine: V3[] = [[0, 2.0, 1.16], [0, 1.9, 0.94], [0, 1.74, 0.68], [0, 1.68, 0.4], [0, 1.62, 0.1], [0, 1.5, -0.2], [0, 1.52, -0.52], [0, 1.54, -0.8]];
  const tuft = solid(0x1a1316, 0.95);
  spine.forEach(([, y, z], i) => {
    const big = (i < 4 ? 1 : 0.62) * (leader ? 1.45 : 1);
    flame([0, (y - 0.1) * r, z * r], 0.1 * r * big, 0.4 * r * big, -1.05);
    for (const s of [-1, 1]) {
      add(body, GEO.cone4, tuft, [s * 0.17 * r, (y - 0.14) * r, z * r], [0.09 * r, 0.42 * r * big, 0.07 * r]).rotation.set(-1.05, 0, -s * 0.5);
      if (i % 3 === 0) flame([s * 0.24 * r, (y - 0.24) * r, z * r], 0.06 * r * big, 0.24 * r * big, -1.15, -s * 0.5);
    }
  });

  // Four jointed legs with clawed paws.
  const legFur = fur(0.2);
  const paw = (at: THREE.Object3D): void => {
    add(at, paint(new THREE.SphereGeometry(1, 14, 10), plain), mat, [0, 0, 0.07 * r], [0.15 * r, 0.09 * r, 0.21 * r]);
    for (const x of [-0.09, 0, 0.09]) add(at, GEO.cone, solid(0xd8cbb0, 0.35), [x * r, -0.02 * r, 0.27 * r], [0.025 * r, 0.11 * r, 0.025 * r]).rotation.x = Math.PI / 2 + 0.3;
  };
  const front = [-1, 1].map((s) => {
    const top = group(body, [s * 0.34 * r, 1.06 * r, 0.56 * r]);
    const elbow: V3 = [s * 0.04 * r, -0.5 * r, -0.12 * r];
    limb(top, elbow, 0.21 * r, 0.11 * r, mat, legFur);
    const low = group(top, elbow);
    const wrist: V3 = [0, -0.47 * r, 0.14 * r];
    limb(low, wrist, 0.115 * r, 0.085 * r, mat, legFur);
    paw(group(low, wrist));
    return { top, low };
  });
  const hind = [-1, 1].map((s) => {
    const top = group(body, [s * 0.32 * r, 1.1 * r, -0.72 * r]);
    const knee: V3 = [s * 0.06 * r, -0.44 * r, 0.25 * r];
    limb(top, knee, 0.27 * r, 0.12 * r, mat, legFur);
    const low = group(top, knee);
    const hock: V3 = [0, -0.34 * r, -0.34 * r];
    limb(low, hock, 0.12 * r, 0.085 * r, mat, legFur);
    const foot = group(low, hock);
    const toe: V3 = [0, -0.23 * r, 0.13 * r];
    limb(foot, toe, 0.085 * r, 0.08 * r, mat, legFur);
    paw(group(foot, toe));
    return { top, low };
  });

  // Bushy tail ending in fire.
  const tail: THREE.Object3D[] = [];
  let joint: THREE.Object3D = group(body, [0, 1.22 * r, -0.98 * r]);
  const girth = [0.14, 0.2, 0.23, 0.17, 0.08];
  for (let i = 0; i < 4; i++) {
    const to: V3 = [0, (0.14 - i * 0.07) * r, -0.3 * r];
    limb(joint, to, girth[i] * r, girth[i + 1] * r, mat, fur(0));
    tail.push(joint);
    joint = group(joint, to);
  }
  const maneFire = fire(body, flames.splice(0));
  for (let i = 0; i < 4; i++) flame([(i - 1.5) * 0.06 * r, (i % 2) * 0.07 * r, 0.06 * r], 0.09 * r, (leader ? 0.6 : 0.42) * r, -1.5 + (i % 2) * 0.35, (i - 1.5) * 0.2);
  const tailFire = fire(joint, flames.splice(0));

  bake(run, new Set<THREE.Object3D>([torso, skull]));
  const since = attackClock(R);
  const phase = Math.random() * 1000;
  let go = 0;
  R.animate = (time, moving) => {
    const t = time + phase;
    go += ((moving ? 1 : 0) - go) * 0.12;
    const a = (t / (leader ? 440 : 380)) * Math.PI * 2;
    // Gallop: the front pair and hind pair swing almost in opposition, each side slightly offset.
    front.forEach((l, i) => {
      const s = a + i * 0.6;
      l.top.rotation.x = -Math.sin(s) * 0.75 * go;
      l.low.rotation.x = -Math.max(0, Math.cos(s)) * 1.1 * go;
    });
    hind.forEach((l, i) => {
      const s = a + Math.PI * 0.85 + i * 0.6;
      l.top.rotation.x = -Math.sin(s) * 0.65 * go;
      l.low.rotation.x = Math.max(0, Math.cos(s)) * 0.8 * go;
    });
    const k = since(time) / 460;
    const bite = k < 1 ? Math.sin(k * Math.PI) : 0;
    run.position.y = Math.abs(Math.sin(a * 0.5 + 0.4)) * 0.22 * r * go;
    body.rotation.x = Math.sin(a) * 0.08 * go - bite * 0.12;
    body.scale.y = 1 + Math.sin(t * 0.0035) * 0.018 * (1 - go);
    head.rotation.x = Math.sin(t * 0.0017) * 0.06 * (1 - go) + 0.1 * go + bite * 0.28;
    head.rotation.y = Math.sin(t * 0.0009) * 0.3 * (1 - go) * (1 - bite);
    jaw.rotation.x = 0.14 + Math.max(0, Math.sin(t * 0.006)) * 0.07 + bite * 0.75;
    tail.forEach((s, i) => {
      s.rotation.y = Math.sin(t * 0.004 - i * 0.7) * (0.18 - go * 0.1);
      s.rotation.x = Math.sin(a - i * 0.6) * 0.18 * go + (i === 0 ? 0.15 * go : 0);
    });
    maneFire(t, go);
    tailFire(t, go);
  };
  return R;
}
