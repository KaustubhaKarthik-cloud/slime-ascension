import * as THREE from 'three';
import { Sky } from 'three/examples/jsm/objects/Sky.js';
import { buildCaveLayout, buildForestLayout, mulberry32, type LayoutItem } from '../data/layout';
import { toon, glow, GEO } from '../render/materials';
import { modelParts, type ModelKey } from '../render/models';
import {
  ground, gridHeight, GRID, caveRoof, roofTop, mountain, ROOF_PAD, caveDepthAt, slope, fbm, WORLD_SIZE, CRATER, GATE, VILLAGE_C, HIGHLANDS, FOREST, LAKE, WATER_Y,
} from './terrain';

/** Solid circle in sim space; `top` = world height of its top, so you can fly over it. */
export interface Collider { x: number; y: number; r: number; top?: number }

const CAVE_OFF = { x: 600, y: 4300 };
const FOREST_OFF = { x: 1000, y: 2600 };

const CHUNK = 1500;

/** Instances per (geometry, material, world chunk); one InstancedMesh each. */
class Batch {
  private sets = new Map<string, { geo: THREE.BufferGeometry; mat: THREE.Material; m: THREE.Matrix4[]; c: THREE.Color[]; shadow: boolean }>();
  private q = new THREE.Quaternion();
  private e = new THREE.Euler();
  private v = new THREE.Vector3();
  private s = new THREE.Vector3();

  add(key: string, geo: THREE.BufferGeometry, mat: THREE.Material, x: number, y: number, z: number,
    sx: number, sy: number, sz: number, ry = 0, color = 0xffffff, shadow = true, rx = 0, rz = 0): void {
    // Chunked so the camera frustum can cull whole regions (one batch per type per chunk).
    const k = `${key}|${Math.floor(x / CHUNK)},${Math.floor(z / CHUNK)}`;
    let set = this.sets.get(k);
    if (!set) { set = { geo, mat, m: [], c: [], shadow }; this.sets.set(k, set); }
    this.q.setFromEuler(this.e.set(rx, ry, rz));
    set.m.push(new THREE.Matrix4().compose(this.v.set(x, y, z), this.q, this.s.set(sx, sy, sz)));
    set.c.push(new THREE.Color(color));
  }

  build(group: THREE.Group): void {
    for (const s of this.sets.values()) {
      const im = new THREE.InstancedMesh(s.geo, s.mat, s.m.length);
      s.m.forEach((m, i) => im.setMatrixAt(i, m));
      s.c.forEach((c, i) => im.setColorAt(i, c));
      im.castShadow = s.shadow;
      im.receiveShadow = true;
      im.computeBoundingSphere();
      group.add(im);
    }
  }
}

/** Grass that sways in the wind (vertex shader on the instanced blades; tips move, roots stay). */
const WIND = { value: 0 };
const GRASS_MAT = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 1, vertexColors: true, side: THREE.DoubleSide });
GRASS_MAT.onBeforeCompile = (sh) => {
  sh.uniforms.uWind = WIND;
  sh.vertexShader = 'uniform float uWind;\n' + sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
    #ifdef USE_INSTANCING
      vec4 wp = instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0);
      float sway = sin(uWind * 1.6 + wp.x * 0.013 + wp.z * 0.011) * 0.22 + sin(uWind * 3.3 + wp.x * 0.05) * 0.07;
      transformed.x += sway * position.y;
      transformed.z += sway * 0.55 * position.y;
    #endif`);
};

// Shared refined geometries.
const TRUNK = new THREE.CylinderGeometry(0.55, 1, 1, 8).translate(0, 0.5, 0);
/** A leafy canopy: a lumpy core with leaves poking out all round, so the outline is not a ball. */
const BLOB = (() => {
  const core = new THREE.IcosahedronGeometry(0.86, 0);
  const cp = core.attributes.position;
  const lump = (x: number, y: number, z: number): number => 1 + Math.sin(x * 5.1 + y * 3.3) * 0.1 + Math.sin(z * 4.7 - y * 2.9) * 0.1;
  for (let i = 0; i < cp.count; i++) {
    const k = lump(cp.getX(i), cp.getY(i), cp.getZ(i));
    cp.setXYZ(i, cp.getX(i) * k, cp.getY(i) * k, cp.getZ(i) * k);
  }
  core.computeVertexNormals(); // non-indexed, so each face stays crisp
  const pos = Array.from(cp.array);
  const nor = Array.from(core.attributes.normal.array);
  const n = new THREE.Vector3(), t = new THREE.Vector3(), u = new THREE.Vector3(), p = new THREE.Vector3();
  for (let i = 0; i < 40; i++) {
    // Leaves spread evenly over the sphere (golden-angle spiral).
    const y = 1 - (i + 0.5) / 20;
    const r = Math.sqrt(1 - y * y), a = i * 2.39996;
    n.set(Math.cos(a) * r, y, Math.sin(a) * r);
    t.set(-n.z, 0.35, n.x).normalize();
    u.crossVectors(n, t).normalize();
    p.copy(n).multiplyScalar(0.84);
    const tip = p.clone().addScaledVector(n, 0.27).addScaledVector(u, 0.1);
    const l = p.clone().addScaledVector(t, 0.19);
    const rr = p.clone().addScaledVector(t, -0.19);
    for (const v of [l, tip, rr, rr, tip, l]) pos.push(v.x, v.y, v.z);
    const ln = n.clone().addScaledVector(u, -0.3).normalize();
    for (let k = 0; k < 6; k++) nor.push(ln.x, ln.y, ln.z);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  return g;
})();
const PINE = new THREE.ConeGeometry(1, 1, 9).translate(0, 0.5, 0);
const ROCK = new THREE.DodecahedronGeometry(1, 1);
const CRYSTAL = new THREE.OctahedronGeometry(1, 0);
/** A tuft of seven bent, tapered blades: dark at the root, lighter at the tips. */
const BLADES = (() => {
  const pos: number[] = [], col: number[] = [], nor: number[] = [];
  for (let i = 0; i < 4; i++) {
    const a = i * 2.39996;
    const lean = 0.25 + (i % 3) * 0.17;
    const h = 0.62 + ((i * 5) % 7) * 0.065;
    const w = 0.11;
    const ox = Math.cos(a) * 0.16 * (i % 4), oz = Math.sin(a) * 0.16 * (i % 4);
    const sx = -Math.sin(a) * w, sz = Math.cos(a) * w;
    const at = (t: number): [number, number, number] => [ox + Math.cos(a) * lean * t * t, h * t * (1 - 0.12 * t), oz + Math.sin(a) * lean * t * t];
    const m = at(0.55), tip = at(1);
    const quad: Array<[number[], number]> = [
      [[ox - sx, 0, oz - sz], 0], [[ox + sx, 0, oz + sz], 0], [[m[0] + sx * 0.65, m[1], m[2] + sz * 0.65], 0.55],
      [[ox - sx, 0, oz - sz], 0], [[m[0] + sx * 0.65, m[1], m[2] + sz * 0.65], 0.55], [[m[0] - sx * 0.65, m[1], m[2] - sz * 0.65], 0.55],
      [[m[0] - sx * 0.65, m[1], m[2] - sz * 0.65], 0.55], [[m[0] + sx * 0.65, m[1], m[2] + sz * 0.65], 0.55], [tip, 1],
    ];
    for (const [v, t] of quad) {
      pos.push(v[0], v[1], v[2]);
      const k = 0.55 + t * 0.85;
      col.push(k, k, k * 0.9);
      nor.push(0, 1, 0); // lit like the ground it grows from
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  return g;
})();

const LOOK = {
  day: { sunEl: 24, sunAz: 125, sunColor: 0xffd3a0, sunI: 2.3, hemiSky: 0x9aaedc, hemiGround: 0x3a2c1e, hemiI: 0.75, fog: 0x96a4c0, turb: 7, ray: 1.8, exp: 0.52 },
  // A golden-red sunset that still reads: the sun stays high enough to light the ground.
  dusk: { sunEl: 14, sunAz: 245, sunColor: 0xff8a52, sunI: 2.7, hemiSky: 0xc48ab8, hemiGround: 0x6a4650, hemiI: 1.25, fog: 0x9a5a68, turb: 10, ray: 3.2, exp: 0.56 },
};

/** The whole open world: terrain, sky, light, decor, water, colliders, the crater gate. */
export class OpenWorld {
  readonly group = new THREE.Group();
  readonly colliders: Collider[] = [];
  readonly sun = new THREE.DirectionalLight();
  readonly hemi = new THREE.HemisphereLight();
  private sky = new Sky();
  private fog = new THREE.Fog(0xa9c6e0, 1900, 5600);
  private pmrem: THREE.PMREMGenerator;
  private env: THREE.WebGLRenderTarget | null = null;
  private envScene = new THREE.Scene();
  private sunDir = new THREE.Vector3();
  private crystalMat = glow(0x6fd3ff, 1.6).clone();
  private gate: { mesh: THREE.Mesh; col: Collider }[] = [];
  private water: THREE.Mesh;
  dusk = 0;
  /** The slime's own glow, lighting the dark cave around it. */
  private glowLight = new THREE.PointLight(0x7cc4ff, 0, 650, 1);
  private caveK = -1;
  private base = { sunI: 1, hemiI: 1, envI: 0.14, sky: new THREE.Color(), gnd: new THREE.Color(), fog: new THREE.Color() };
  private c1 = new THREE.Color();
  private c2 = new THREE.Color();

  constructor(private scene: THREE.Scene, private gl: THREE.WebGLRenderer, quality: 'low' | 'high') {
    scene.fog = this.fog;
    this.pmrem = new THREE.PMREMGenerator(gl);
    this.sky.scale.setScalar(16000);
    this.group.add(this.sky);
    this.group.add(this.terrain());

    // Water
    const wmat = new THREE.MeshStandardMaterial({ color: 0x2a6b8a, roughness: 0.08, metalness: 0.3, transparent: true, opacity: 0.82 });
    this.water = new THREE.Mesh(new THREE.CircleGeometry(LAKE.r + 120, 64).rotateX(-Math.PI / 2), wmat);
    this.water.position.set(LAKE.x, WATER_Y, LAKE.y);
    this.water.receiveShadow = true;
    this.group.add(this.water);

    const b = new Batch();
    const rng = mulberry32(2026);
    this.regions(b, rng);
    this.wilds(b, rng, quality === 'high' ? 1 : 0.55);
    this.group.add(this.peak(b, rng));
    this.buildGate(b);
    this.cave(b, rng);
    b.build(this.group);
    this.glowLight.position.set(0, -9999, 0);
    this.group.add(this.glowLight);

    this.hemi.position.set(0, 1, 0);
    this.sun.castShadow = quality === 'high';
    this.sun.shadow.mapSize.set(1536, 1536);
    const sc = this.sun.shadow.camera;
    sc.left = -650; sc.right = 650; sc.top = 650; sc.bottom = -650; sc.near = 10; sc.far = 3000;
    this.sun.shadow.bias = -0.0006;
    this.sun.shadow.normalBias = 1.5;
    this.group.add(this.hemi, this.sun, this.sun.target);
    this.applyLook(true);
    scene.add(this.group);
    this.group.traverse((o) => {
      if (o === this.sun || o === this.sun.target || o === this.glowLight || o === this.sky) return;
      o.updateMatrix();
      o.matrixAutoUpdate = false;
    });
  }

  // ---------- terrain ----------
  private terrain(): THREE.Mesh {
    const N = GRID;
    const geo = new THREE.PlaneGeometry(WORLD_SIZE, WORLD_SIZE, N, N).rotateX(-Math.PI / 2).translate(WORLD_SIZE / 2, 0, WORLD_SIZE / 2);
    const pos = geo.attributes.position as THREE.BufferAttribute;
    const col = new Float32Array(pos.count * 3);
    const c = new THREE.Color();
    const dirt = new THREE.Color(0x8a6a48);
    const cave = new THREE.Color(0x4a5368);
    const orange = new THREE.Color(0xb5763f);
    const sand = new THREE.Color(0xcdb98a);
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const z = pos.getZ(i);
      const h = gridHeight(Math.round(x / (WORLD_SIZE / N)), Math.round(z / (WORLD_SIZE / N)));
      pos.setY(i, h);
      const sl = slope(x, z);
      const n = fbm(x * 0.01, z * 0.01, 2);
      c.copy(GRASS).lerp(GRASS2, n);
      const inCrater = x > CRATER.x - 20 && x < CRATER.x + CRATER.w + 20 && z > CRATER.y - 20 && z < CRATER.y + CRATER.h + 20;
      if (inCrater) c.copy(cave).lerp(ROCKY, n * 0.4);
      const hl = x > HIGHLANDS.x && z < HIGHLANDS.y + HIGHLANDS.h && x < HIGHLANDS.x + HIGHLANDS.w + 200;
      if (hl && !inCrater) c.lerp(orange, 0.8);
      const dv = Math.hypot(x - VILLAGE_C.x, z - VILLAGE_C.y);
      if (dv < 360) c.lerp(dirt, 0.75 * (1 - Math.max(0, dv - 250) / 110));
      const dl = Math.hypot(x - LAKE.x, z - LAKE.y);
      if (dl < 720 && h < 12) c.lerp(sand, 0.8);
      alpine(c, sl, h);
      col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b;
    }
    geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
    geo.computeVertexNormals();
    const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, map: grainTexture() });
    const m = new THREE.Mesh(geo, mat);
    m.receiveShadow = true;
    return m;
  }

  // ---------- authored regions (crater + forest), from the tested 2D layouts ----------
  private regions(b: Batch, rng: () => number): void {
    for (const it of buildCaveLayout(1234)) this.decor(b, { ...it, x: it.x + CAVE_OFF.x, y: it.y + CAVE_OFF.y }, rng);
    const v = { x: 800, y: 700 };
    for (const it of buildForestLayout(4321, v, 320)) {
      const w = { ...it, x: it.x + FOREST_OFF.x, y: it.y + FOREST_OFF.y };
      if (Math.hypot(w.x - VILLAGE_C.x, w.y - VILLAGE_C.y) < 380) continue;
      this.decor(b, w, rng);
    }
  }

  /** Procedural wilds: forests by noise, pines on the heights, rocks, grass, flowers. */
  private wilds(b: Batch, rng: () => number, density: number): void {
    const avoid = (x: number, z: number): boolean => {
      // The steep rim fades into the sky: anything standing on it looks like it is floating.
      if (Math.min(x, z, WORLD_SIZE - x, WORLD_SIZE - z) < 720) return true;
      if (Math.hypot(x - VILLAGE_C.x, z - VILLAGE_C.y) < 460) return true;
      if (Math.hypot(x - LAKE.x, z - LAKE.y) < LAKE.r + 60) return true;
      if (x > CRATER.x - 200 && x < CRATER.x + CRATER.w + 200 && z > CRATER.y - 200 && z < CRATER.y + CRATER.h + 200) return true;
      if (Math.abs(x - 1745) < 110 && z > 3700 && z < 4500) return true; // corridor
      return x > FOREST.x - 40 && x < FOREST.x + FOREST.w + 40 && z > FOREST.y - 40 && z < FOREST.y + FOREST.h + 40;
    };
    density *= (WORLD_SIZE / 6000) ** 2; // the same spread over a bigger island
    const trees = Math.floor(1100 * density);
    for (let i = 0; i < trees * 3 && this.colliders.length < trees + 400; i++) {
      const x = 200 + rng() * (WORLD_SIZE - 400);
      const z = 200 + rng() * (WORLD_SIZE - 400);
      if (avoid(x, z)) continue;
      const dens = fbm(x * 0.0016 + 11, z * 0.0016 + 5);
      if (dens < 0.5 || rng() > (dens - 0.45) * 2.4) continue;
      const h = ground(x, z);
      if (h < 4 || slope(x, z) > 0.9) continue;
      const s = 40 + rng() * 45;
      if (h > 200) this.pine(b, x, h, z, s, rng);
      else this.broadleaf(b, x, h, z, s, rng);
    }
    for (let i = 0; i < 520 * density; i++) {
      const x = 200 + rng() * (WORLD_SIZE - 400);
      const z = 200 + rng() * (WORLD_SIZE - 400);
      if (avoid(x, z)) continue;
      const s = 10 + rng() * 40 * (rng() < 0.15 ? 2.5 : 1);
      const h = ground(x, z);
      b.add('rock', ROCK, toon(0xffffff, 0, 1, 0.92), x, h + s * 0.2, z, s, s * (0.5 + rng() * 0.4), s * (0.7 + rng() * 0.5), rng() * 6, rng() < 0.5 ? 0x8b9096 : 0x9a8f84);
      if (s > 22) this.colliders.push({ x, y: z, r: s * 0.85, top: h + s * 0.7 });
    }
    // Bushes scattered through the wilds (no collision).
    for (let i = 0; i < 420 * density; i++) {
      const x = 200 + rng() * (WORLD_SIZE - 400);
      const z = 200 + rng() * (WORLD_SIZE - 400);
      if (avoid(x, z)) continue;
      const h = ground(x, z);
      if (h < 4 || h > 380 || slope(x, z) > 0.8) continue;
      this.model(b, rng() < 0.7 ? 'bush' : 'bushFlowers', x, h - 1, z, 18 + rng() * 22, rng() * 6, 0x8e9682);
    }
    // Grass and flowers (no collision).
    const grassN = Math.floor(9000 * density);
    for (let i = 0; i < grassN; i++) {
      const x = 100 + rng() * (WORLD_SIZE - 200);
      const z = 100 + rng() * (WORLD_SIZE - 200);
      const h = ground(x, z);
      if (h < 2 || h > 380 || slope(x, z) > 0.7) continue;
      if (x > CRATER.x - 10 && x < CRATER.x + CRATER.w + 10 && z > CRATER.y - 10 && z < CRATER.y + CRATER.h + 10) continue;
      const s = 6 + rng() * 10;
      const g = 0.75 + rng() * 0.5;
      b.add('grass', BLADES, GRASS_MAT, x, h, z, s, s * (1 + rng()), s, rng() * 6, new THREE.Color(0.16 * g, 0.36 * g, 0.1 * g).getHex(), false);
      if (rng() < 0.08) {
        const fc = [0xf2c14e, 0xe87aa1, 0xffffff, 0xb388ff][Math.floor(rng() * 4)];
        b.add('flower', GEO.sphereLo, toon(0xffffff), x + 4, h + s * 0.9, z, 2.2, 1.6, 2.2, 0, fc, false);
      }
    }
  }

  /** Instance a CC0 nature model (all its parts) at height `height`; false if not loaded. */
  private model(b: Batch, key: ModelKey, x: number, h: number, z: number, height: number, ry: number, tint: number): boolean {
    const parts = modelParts(key);
    if (!parts) return false;
    parts.forEach((p, i) => b.add(`${key}:${i}`, p.geo, p.mat, x, h, z, height, height, height, ry, tint));
    return true;
  }

  /** Forest hero tree: a modelled maple or birch, darkened for the dark-fantasy palette. */
  private heroTree(b: Batch, x: number, h: number, z: number, s: number, rng: () => number): void {
    const key = (['maple1', 'maple2', 'birch1'] as const)[Math.floor(rng() * 3)];
    const g = 0.55 + rng() * 0.2;
    if (!this.model(b, key, x, h - 2, z, 2.4 * s, rng() * 6, new THREE.Color(g, g * 1.02, g * 0.92).getHex())) return this.broadleaf(b, x, h, z, s, rng);
    this.colliders.push({ x, y: z, r: 0.2 * s + 6, top: h + 2.3 * s });
  }

  private broadleaf(b: Batch, x: number, h: number, z: number, s: number, rng: () => number): void {
    const ry = rng() * 6;
    const g = 0.8 + rng() * 0.4;
    b.add('trunk', TRUNK, toon(0xffffff, 0, 1, 0.95), x, h, z, 0.13 * s, s * 1.05, 0.13 * s, ry, 0x6b4a2b);
    b.add('leaf', BLOB, toon(0xffffff, 0, 1, 0.85), x, h + 1.25 * s, z, 0.78 * s, 0.62 * s, 0.78 * s, ry, new THREE.Color(0.12 * g, 0.3 * g, 0.1 * g).getHex());
    b.add('leaf', BLOB, toon(0xffffff, 0, 1, 0.85), x - 0.25 * s, h + 1.6 * s, z + 0.1 * s, 0.55 * s, 0.48 * s, 0.55 * s, ry + 1, new THREE.Color(0.16 * g, 0.36 * g, 0.12 * g).getHex(), false);
    b.add('leaf', BLOB, toon(0xffffff, 0, 1, 0.85), x + 0.3 * s, h + 1.45 * s, z - 0.2 * s, 0.5 * s, 0.42 * s, 0.5 * s, ry + 2, new THREE.Color(0.2 * g, 0.42 * g, 0.14 * g).getHex(), false);
    this.colliders.push({ x, y: z, r: 0.2 * s + 6, top: h + 2.1 * s });
  }

  private pine(b: Batch, x: number, h: number, z: number, s: number, rng: () => number): void {
    const g = 0.8 + rng() * 0.3;
    const col = new THREE.Color(0.13 * g, 0.32 * g, 0.2 * g).getHex();
    b.add('trunk', TRUNK, toon(0xffffff, 0, 1, 0.95), x, h, z, 0.1 * s, s * 0.6, 0.1 * s, 0, 0x5a3e26);
    for (let k = 0; k < 3; k++) {
      b.add('pine', PINE, toon(0xffffff, 0, 1, 0.9), x, h + s * (0.35 + k * 0.55), z, s * (0.75 - k * 0.18), s * 0.9, s * (0.75 - k * 0.18), rng() * 6, col);
    }
    this.colliders.push({ x, y: z, r: 0.15 * s + 6, top: h + 2.1 * s });
  }

  private decor(b: Batch, it: LayoutItem, rng: () => number): void {
    const s = it.size;
    const { x, y } = it;
    const h = ground(x, y);
    const ry = rng() * 6;
    switch (it.kind) {
      case 'stalagmite':
        b.add('stal', PINE, toon(0xffffff, 0, 1, 0.9), x, h, y, 0.5 * s, 3 * s, 0.5 * s, ry, 0x4a5368);
        b.add('stal', PINE, toon(0xffffff, 0, 1, 0.9), x + 0.6 * s, h, y + 0.2 * s, 0.28 * s, 1.5 * s, 0.28 * s, ry, 0x5a6378);
        this.colliders.push({ x, y, r: it.collisionRadius, top: h + 3 * s });
        break;
      case 'crystal': {
        b.add('crbase', ROCK, toon(0xffffff, 0, 1, 0.9), x, h + 0.1 * s, y, 0.7 * s, 0.3 * s, 0.7 * s, ry, 0x2e3442);
        const n = s < 36 ? 3 : s < 48 ? 4 : 5;
        for (let i = 0; i < n; i++) {
          const a = ry + (i / n) * Math.PI * 2;
          const tilt = i === 0 ? 0 : 0.35 + rng() * 0.3;
          const len = (i === 0 ? 1.15 : 0.6 + rng() * 0.3) * s;
          const ox = i === 0 ? 0 : Math.cos(a) * 0.3 * s;
          const oz = i === 0 ? 0 : Math.sin(a) * 0.3 * s;
          b.add('crystal', CRYSTAL, this.crystalMat, x + ox, h + 0.45 * len, y + oz, 0.16 * s, 0.6 * len, 0.16 * s, 0, 0xffffff, false, Math.sin(a) * tilt, -Math.cos(a) * tilt);
        }
        this.colliders.push({ x, y, r: it.collisionRadius, top: h + s });
        break;
      }
      case 'pool':
        b.add('pool', GEO.disc, glow(0x1f6d7c, 0.9), x, h + 0.6, y, s, 1, s * 0.6, 0, 0xffffff, false, -Math.PI / 2);
        break;
      case 'pebble':
        b.add('pebble', ROCK, toon(0xffffff, 0, 1, 0.9), x, h + 0.2 * s, y, 0.35 * s, 0.25 * s, 0.35 * s, ry, 0x5a6378);
        break;
      case 'tree':
        this.heroTree(b, x, ground(x, y + s * 0.85), y + s * 0.85, s, rng);
        break;
      case 'burntTree':
        if (!this.model(b, rng() < 0.5 ? 'dead1' : 'dead2', x, h - 2, y, 1.9 * s, ry, 0x6a5a50)) b.add('trunk', TRUNK, toon(0xffffff, 0, 1, 0.95), x, h, y, 0.07 * s, 1.6 * s, 0.07 * s, ry, 0x3a2e28);
        this.colliders.push({ x, y, r: it.collisionRadius, top: h + 1.6 * s });
        break;
      case 'bush':
        if (this.model(b, rng() < 0.6 ? 'bush' : 'bushFlowers', x, h - 1, y, 0.9 * s, ry, 0x9aa08c)) break;
        b.add('bush', BLOB, toon(0xffffff, 0, 1, 0.85), x, h + 0.35 * s, y, 0.75 * s, 0.55 * s, 0.75 * s, ry, 0x2f6b34);
        b.add('berry', GEO.sphereLo, toon(0xe87aa1), x + 0.3 * s, h + 0.75 * s, y + 0.3 * s, 0.09 * s, 0.09 * s, 0.09 * s, 0, 0xffffff, false);
        break;
      case 'flower':
        b.add('flower', GEO.sphereLo, toon(0xffffff), x, h + 3, y, 2.2, 1.6, 2.2, 0, 0xf2c14e, false);
        break;
      case 'tuft':
        b.add('grass', BLADES, GRASS_MAT, x, h, y, s * 0.5, s, s * 0.5, ry, 0x4c9146, false);
        break;
      case 'rock':
      case 'boulder': {
        const k = it.kind === 'boulder' ? 1 : 0.7;
        b.add('rock', ROCK, toon(0xffffff, 0, 1, 0.92), x, h + 0.3 * s, y, s * k, 0.7 * s * k, 0.85 * s * k, ry, it.kind === 'boulder' ? 0x9a7a5c : 0x8b9096);
        if (it.collisionRadius > 0) this.colliders.push({ x, y, r: it.collisionRadius, top: h + s });
        break;
      }
    }
  }

  /** Boulders sealing the crater's north passage. They crumble when the dragon names you. */
  private buildGate(_b: Batch): void {
    const mat = toon(0x6e6a68, 0, 1, 0.95);
    for (let i = 0; i < 5; i++) {
      const x = GATE.x - 100 + i * 50;
      const z = GATE.y - 30 - (i % 2) * 20;
      const s = 46 + (i % 3) * 10;
      const m = new THREE.Mesh(ROCK, mat);
      m.position.set(x, ground(x, z) + s * 0.6, z);
      m.scale.set(s, s * 1.4, s);
      m.rotation.y = i;
      m.castShadow = true;
      m.receiveShadow = true;
      this.group.add(m);
      const col = { x, y: z, r: s * 0.9, top: 9999 };
      this.colliders.push(col);
      this.gate.push({ mesh: m, col });
    }
  }

  get gateOpen(): boolean { return this.gate.length === 0; }

  /** Returns the gate rocks so the caller can animate them crumbling. */
  openGate(): THREE.Mesh[] {
    const out = this.gate.map((g) => g.mesh);
    for (const g of this.gate) this.colliders.splice(this.colliders.indexOf(g.col), 1);
    this.gate.length = 0;
    return out;
  }

  /** The mountain top over the cave: meets the terrain's slopes at its edge, pines and snow above. */
  private peak(b: Batch, rng: () => number): THREE.Mesh {
    const pad = ROOF_PAD - 1;
    const x0 = CRATER.x - pad;
    const z0 = CRATER.y - pad;
    const w = CRATER.w + pad * 2;
    const d = CRATER.h + pad * 2;
    const NX = 120;
    const NZ = 80;
    const geo = new THREE.PlaneGeometry(w, d, NX, NZ).rotateX(-Math.PI / 2).translate(x0 + w / 2, 0, z0 + d / 2);
    const pos = geo.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < pos.count; i++) pos.setY(i, roofTop(pos.getX(i), pos.getZ(i)));
    geo.computeVertexNormals();
    const nor = geo.attributes.normal as THREE.BufferAttribute;
    const col = new Float32Array(pos.count * 3);
    const c = new THREE.Color();
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const z = pos.getZ(i);
      const h = pos.getY(i);
      const n = fbm(x * 0.01, z * 0.01, 2);
      c.copy(GRASS).lerp(GRASS2, n);
      const ny = Math.max(0.05, nor.getY(i));
      const sl = Math.sqrt(1 - ny * ny) / ny;
      c.lerp(ROCKY, Math.min(1, Math.max(0, (h - 430) / 200))); // bare stone above the tree line
      alpine(c, sl, h);
      col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b;
    }
    geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
    const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, map: grainTexture(), flatShading: true });
    const m = new THREE.Mesh(geo, mat);
    m.castShadow = true;
    m.receiveShadow = true;

    // Where the terrain is cut away underneath (the gate's canyon), close the mountain's face.
    const face: number[] = [];
    const edge = (ax: number, az: number, bx: number, bz: number): void => {
      const low = (x: number, z: number): number => Math.min(roofTop(x, z), Math.max(ground(x, z), caveRoof(x, z)));
      const ta = roofTop(ax, az);
      const tb = roofTop(bx, bz);
      const la = low(ax, az);
      const lb = low(bx, bz);
      if (ta - la < 2 && tb - lb < 2) return;
      face.push(ax, ta, az, ax, la, az, bx, tb, bz, bx, tb, bz, ax, la, az, bx, lb, bz);
    };
    for (let i = 0; i < NX; i++) {
      const a = x0 + (w * i) / NX;
      const bb = x0 + (w * (i + 1)) / NX;
      edge(a, z0, bb, z0);
      edge(a, z0 + d, bb, z0 + d);
    }
    for (let i = 0; i < NZ; i++) {
      const a = z0 + (d * i) / NZ;
      const bb = z0 + (d * (i + 1)) / NZ;
      edge(x0, a, x0, bb);
      edge(x0 + w, a, x0 + w, bb);
    }
    const fg = new THREE.BufferGeometry();
    fg.setAttribute('position', new THREE.Float32BufferAttribute(face, 3));
    fg.computeVertexNormals();
    const stone = new THREE.Mesh(fg, new THREE.MeshStandardMaterial({ color: 0x6e6a68, roughness: 0.95, flatShading: true, side: THREE.DoubleSide }));
    stone.castShadow = true;
    m.add(stone);

    // Boulders bank up around the gate's cut, so the mouth is a cave in a hillside, not a slab.
    for (let i = 0; i < 90; i++) {
      const x = GATE.x - 190 + rng() * 380;
      const lo = Math.max(ground(x, z0), caveRoof(x, z0));
      const hi = roofTop(x, z0);
      if (hi - lo < 12) continue;
      const t = rng();
      const s = 16 + rng() * 26;
      // Keep the opening itself clear: rocks sit above it, spilling a little over the lip.
      b.add('rock', ROCK, toon(0xffffff, 0, 1, 0.92), x, lo + 14 + t * (hi - lo - 14), z0 - rng() * 14, s, s * (0.6 + rng() * 0.6), s * 0.75, rng() * 6, rng() < 0.5 ? 0x6e6a68 : 0x85807a, true, rng() - 0.5, rng() - 0.5);
    }

    // Pines on the gentle lower slopes, boulders higher up (no colliders: the cave is underneath).
    for (let i = 0; i < 260; i++) {
      const x = CRATER.x - 500 + rng() * (CRATER.w + 1000);
      const z = CRATER.y - 380 + rng() * (CRATER.h + 760);
      if (mountain(x, z) < 40 || (Math.abs(x - GATE.x) < 190 && z < CRATER.y + 40)) continue;
      const over = x > x0 && x < x0 + w && z > z0 && z < z0 + d;
      const h = over ? roofTop(x, z) : ground(x, z);
      if (h < 200) continue;
      if (h < 560 && rng() < 0.65) {
        const before = this.colliders.length;
        this.pine(b, x, h - 6, z, 34 + rng() * 34, rng);
        this.colliders.length = before;
      } else {
        const s = 16 + rng() * 34;
        b.add('rock', ROCK, toon(0xffffff, 0, 1, 0.92), x, h, z, s, s * (0.7 + rng() * 0.8), s * (0.8 + rng() * 0.4), rng() * 6, rng() < 0.5 ? 0x8b9096 : 0x78726c);
      }
    }
    return m;
  }

  // ---------- the Sealed Cave ----------
  /** Rock roof over the crater (follows terrain.caveRoof), stalactites and faint light shafts. */
  private cave(b: Batch, rng: () => number): void {
    const PAD = 110;
    const w = CRATER.w + PAD * 2;
    const h = CRATER.h + PAD * 2;
    const geo = new THREE.PlaneGeometry(w, h, 96, 64).rotateX(Math.PI / 2)
      .translate(CRATER.x + CRATER.w / 2, 0, CRATER.y + CRATER.h / 2);
    const pos = geo.attributes.position;
    for (let i = 0; i < pos.count; i++) pos.setY(i, Math.min(420, caveRoof(pos.getX(i), pos.getZ(i))));
    geo.computeVertexNormals();
    const rock = new THREE.MeshStandardMaterial({ color: 0x3b3742, roughness: 0.95, flatShading: true, side: THREE.DoubleSide });
    // Dark from inside the cave; from above (you can fly onto it) the same weathered stone as the crater walls.
    rock.onBeforeCompile = (sh) => {
      sh.fragmentShader = sh.fragmentShader.replace('#include <color_fragment>',
        '#include <color_fragment>\n  if (!gl_FrontFacing) diffuseColor.rgb = vec3(0.42, 0.39, 0.36);');
    };
    rock.customProgramCacheKey = () => 'caveRoofTop';
    const roof = new THREE.Mesh(geo, rock);
    roof.castShadow = true;
    roof.receiveShadow = true;
    this.group.add(roof);
    // Stalactites hanging from the roof.
    const cone = new THREE.ConeGeometry(1, 1, 7).rotateX(Math.PI).translate(0, -0.5, 0);
    const stoneMat = toon(0xffffff, 0, 1, 0.9);
    for (let i = 0; i < 320; i++) {
      const x = CRATER.x + rng() * CRATER.w;
      const z = CRATER.y + rng() * CRATER.h;
      const top = caveRoof(x, z) - 5; // tucked under the faceted roof: hidden from above
      const len = 25 + rng() ** 2 * 120;
      const r = 5 + rng() * 12 + len * 0.06;
      b.add('stalactite', cone, stoneMat, x, top, z, r, len, r, rng() * 6, rng() < 0.5 ? 0x4a4552 : 0x3a3644, true);
    }
    // Pale light shafts through cracks in the roof.
    const shaftMat = new THREE.MeshBasicMaterial({ color: 0x9cc4ff, transparent: true, opacity: 0.055, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false });
    for (let i = 0; i < 6; i++) {
      const x = CRATER.x + 150 + rng() * (CRATER.w - 300);
      const z = CRATER.y + 120 + rng() * (CRATER.h - 240);
      const top = caveRoof(x, z);
      const r = 22 + rng() * 30;
      const shaft = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.6, r * 1.6, top, 20, 1, true), shaftMat);
      shaft.position.set(x, top / 2, z);
      shaft.rotation.z = (rng() - 0.5) * 0.25;
      this.group.add(shaft);
    }
  }

  /** Inside the cave: no sun, dark blue fog close in, the slime's glow as the key light. */
  private caveBlend(k: number): void {
    const B = this.base;
    this.sun.intensity = B.sunI * (1 - 0.9 * k);
    this.hemi.color.copy(B.sky).lerp(this.c1.setHex(0x6f8ad6), k);
    this.hemi.groundColor.copy(B.gnd).lerp(this.c1.setHex(0x3a2c58), k);
    this.hemi.intensity = B.hemiI + (1.35 - B.hemiI) * k;
    this.fog.color.copy(B.fog).lerp(this.c1.setHex(0x14213f), k);
    this.fog.near = 1900 + (320 - 1900) * k;
    this.fog.far = 5600 + (2300 - 5600) * k;
    this.scene.environmentIntensity = B.envI + (0.07 - B.envI) * k;
    this.glowLight.intensity = 220 * k;
  }

  // ---------- light / sky ----------
  private applyLook(regenEnv: boolean): void {
    const a = LOOK.day;
    const d = LOOK.dusk;
    const k = this.dusk;
    const L = (p: number, q: number): number => p + (q - p) * k;
    const col = (p: number, q: number): THREE.Color => this.c1.setHex(p).lerp(this.c2.setHex(q), k);
    const el = THREE.MathUtils.degToRad(90 - L(a.sunEl, d.sunEl));
    const az = THREE.MathUtils.degToRad(L(a.sunAz, d.sunAz));
    this.sunDir.setFromSphericalCoords(1, el, az);
    const u = this.sky.material.uniforms;
    u.sunPosition.value.copy(this.sunDir);
    u.turbidity.value = L(a.turb, d.turb);
    u.rayleigh.value = L(a.ray, d.ray);
    u.mieCoefficient.value = 0.005;
    u.mieDirectionalG.value = 0.8;
    this.sun.color.copy(col(a.sunColor, d.sunColor));
    this.sun.intensity = L(a.sunI, d.sunI);
    this.hemi.color.copy(col(a.hemiSky, d.hemiSky));
    this.hemi.groundColor.copy(col(a.hemiGround, d.hemiGround));
    this.hemi.intensity = L(a.hemiI, d.hemiI);
    this.fog.color.copy(col(a.fog, d.fog));
    this.gl.toneMappingExposure = L(a.exp, d.exp) * 2;
    if (regenEnv) {
      // Image-based lighting from the sky itself (rebuilt only at the ends of the dusk lerp).
      const sky2 = this.sky.clone();
      this.envScene.clear();
      this.envScene.add(sky2);
      this.env?.dispose();
      this.env = this.pmrem.fromScene(this.envScene);
      this.scene.environment = this.env.texture;
      this.base.envI = L(0.14, 0.16); // the sky PMREM holds an HDR sun disc: keep IBL subtle
    }
    const B = this.base;
    B.sunI = this.sun.intensity;
    B.hemiI = this.hemi.intensity;
    B.sky.copy(this.hemi.color);
    B.gnd.copy(this.hemi.groundColor);
    B.fog.copy(this.fog.color);
    this.caveBlend(Math.max(0, this.caveK));
  }

  /** Sun and its shadow box follow the player; crystals pulse. */
  update(px: number, py: number, ph: number, timeMs: number): void {
    WIND.value = timeMs * 0.001;
    const gy = ground(px, py);
    this.sun.position.set(px + this.sunDir.x * 1500, gy + this.sunDir.y * 1500, py + this.sunDir.z * 1500);
    this.sun.target.position.set(px, gy, py);
    const k = caveDepthAt(px, py, ph);
    if (Math.abs(k - this.caveK) > 0.003) { this.caveK = k; this.caveBlend(k); }
    this.glowLight.position.set(px, gy + 45, py);
    this.crystalMat.color.setHex(0x6fd3ff).multiplyScalar(1.3 + 0.6 * Math.sin(timeMs * 0.002));
    (this.water.material as THREE.MeshStandardMaterial).opacity = 0.8 + 0.04 * Math.sin(timeMs * 0.001);
  }

  setDusk(k: number, final = false): void {
    this.dusk = k;
    this.applyLook(final);
  }

  /** Lower quality: no shadows. */
  setQuality(q: 'low' | 'high'): void { this.sun.castShadow = q === 'high'; }
}

const GRASS = new THREE.Color(0x4f8a3a);
const GRASS2 = new THREE.Color(0x7aa24a);
const ROCKY = new THREE.Color(0x7d7a78);
const SNOW = new THREE.Color(0xe8eef5);

/** Bare rock on the steep parts, snow up high: shared by the terrain and the mountain top. */
function alpine(c: THREE.Color, slopeK: number, h: number): void {
  if (slopeK > 0.65) c.lerp(ROCKY, Math.min(1, (slopeK - 0.65) * 2.5));
  if (h > 620) c.lerp(SNOW, Math.min(1, (h - 620) / 170));
}

function grainTexture(): THREE.CanvasTexture {
  const cv = document.createElement('canvas');
  cv.width = cv.height = 128;
  const g = cv.getContext('2d')!;
  const img = g.createImageData(128, 128);
  const r = mulberry32(5);
  for (let i = 0; i < 128 * 128; i++) {
    const v = 200 + r() * 55;
    img.data[i * 4] = v; img.data[i * 4 + 1] = v; img.data[i * 4 + 2] = v; img.data[i * 4 + 3] = 255;
  }
  g.putImageData(img, 0, 0);
  const t = new THREE.CanvasTexture(cv);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(120, 120);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
