import * as THREE from 'three';
import { buildCaveLayout, buildForestLayout, mulberry32, HIGHLANDS_RECT, type LayoutItem } from '../data/layout';
import { VILLAGE, WORLD, type ZoneDef } from '../data/zones';
import { toon, glow, GEO } from './materials';

export interface Collider { x: number; y: number; r: number }

/** Collects instances per (geometry, material) and emits one InstancedMesh each. */
class Batch {
  private sets = new Map<string, { geo: THREE.BufferGeometry; mat: THREE.Material; m: THREE.Matrix4[]; c: THREE.Color[] | null; shadow: boolean }>();
  private q = new THREE.Quaternion();
  private e = new THREE.Euler();

  add(key: string, geo: THREE.BufferGeometry, mat: THREE.Material, x: number, y: number, z: number,
    sx: number, sy: number, sz: number, rx = 0, ry = 0, rz = 0, color?: number, shadow = true): void {
    let s = this.sets.get(key);
    if (!s) { s = { geo, mat, m: [], c: color !== undefined ? [] : null, shadow }; this.sets.set(key, s); }
    this.q.setFromEuler(this.e.set(rx, ry, rz));
    s.m.push(new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), this.q, new THREE.Vector3(sx, sy, sz)));
    if (s.c && color !== undefined) s.c.push(new THREE.Color(color));
  }

  build(group: THREE.Group): void {
    for (const s of this.sets.values()) {
      const im = new THREE.InstancedMesh(s.geo, s.mat, s.m.length);
      s.m.forEach((m, i) => im.setMatrixAt(i, m));
      if (s.c) s.c.forEach((c, i) => im.setColorAt(i, c));
      im.castShadow = s.shadow;
      im.receiveShadow = true;
      group.add(im);
    }
  }
}

const SKY = {
  cave: { bg: 0x10141f, sky: 0xa8c4f0, ground: 0x3a4560, hemi: 1.9, sun: 0xb8d0ff, sunI: 1.4, fogNear: 900, fogFar: 2300 },
  forest: { bg: 0x9fd3e8, sky: 0xcfe8ff, ground: 0x4a6b3a, hemi: 0.95, sun: 0xfff1d6, sunI: 1.15, fogNear: 1200, fogFar: 3200 },
  dusk: { bg: 0x2a1f40, sky: 0x7a5aa8, ground: 0x2a1a3a, hemi: 0.75, sun: 0xff9a5a, sunI: 0.85, fogNear: 1100, fogFar: 3000 },
};

/** One zone's ground, decor, walls and lights. Sim (x, y) maps to world (x, z). */
export class World {
  readonly group = new THREE.Group();
  readonly colliders: Collider[] = [];
  readonly sun = new THREE.DirectionalLight();
  readonly hemi = new THREE.HemisphereLight();
  /** 0 = day/cave look, 1 = dusk. Tweened in the finale. */
  dusk = 0;
  private crystalMat: THREE.MeshBasicMaterial | null = null;
  private fog: THREE.Fog;
  private look: typeof SKY.cave;
  private c1 = new THREE.Color();
  private c2 = new THREE.Color();

  constructor(private scene: THREE.Scene, zone: ZoneDef) {
    const cave = zone.floor === 'cave';
    this.look = cave ? SKY.cave : SKY.forest;
    this.dusk = zone.dusk ? 1 : 0;
    this.fog = new THREE.Fog(this.look.bg, this.look.fogNear, this.look.fogFar);
    scene.fog = this.fog;
    scene.background = new THREE.Color(this.look.bg);

    // Ground: painted once into a canvas texture.
    const ground = new THREE.Mesh(new THREE.PlaneGeometry(WORLD.w, WORLD.h),
      new THREE.MeshToonMaterial({ map: groundTexture(cave) }));
    ground.rotation.x = -Math.PI / 2;
    ground.position.set(WORLD.w / 2, 0, WORLD.h / 2);
    ground.receiveShadow = true;
    this.group.add(ground);
    const skirt = new THREE.Mesh(GEO.plane, toon(cave ? 0x141821 : 0x2f6430));
    skirt.rotation.x = -Math.PI / 2;
    skirt.scale.set(WORLD.w * 3, WORLD.h * 3, 1);
    skirt.position.set(WORLD.w / 2, -1, WORLD.h / 2);
    this.group.add(skirt);

    const b = new Batch();
    const items = cave ? buildCaveLayout(zone.seed) : buildForestLayout(zone.seed, VILLAGE, VILLAGE.clearRadius);
    const rng = mulberry32(zone.seed ^ 0x9e3779b9);
    for (const it of items) this.decor(b, it, rng);
    if (cave) this.caveWalls(b, rng);
    else this.forestEdge(b, rng);
    b.build(this.group);

    // Lights
    this.hemi.position.set(0, 1, 0);
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(2048, 2048);
    const sc = this.sun.shadow.camera;
    sc.left = -700; sc.right = 700; sc.top = 700; sc.bottom = -700; sc.near = 10; sc.far = 2000;
    this.sun.shadow.bias = -0.0008;
    this.group.add(this.hemi, this.sun, this.sun.target);
    this.applyLook();
    scene.add(this.group);
  }

  private decor(b: Batch, it: LayoutItem, rng: () => number): void {
    const s = it.size;
    const { x, y } = it;
    const rot = rng() * Math.PI * 2;
    switch (it.kind) {
      case 'stalagmite':
        b.add('stal', GEO.cone, toon(0x3a4358), x, 1.5 * s, y, 0.55 * s, 3 * s, 0.55 * s, 0, rot);
        b.add('stal', GEO.cone, toon(0x3a4358), x + 0.6 * s, 0.7 * s, y + 0.2 * s, 0.3 * s, 1.4 * s, 0.3 * s);
        this.colliders.push({ x, y, r: it.collisionRadius });
        break;
      case 'crystal': {
        this.crystalMat ??= glow(0x6fd3ff, 1.6).clone();
        b.add('crbase', GEO.dodeca, toon(0x232936), x, 0.1 * s, y, 0.7 * s, 0.3 * s, 0.7 * s, 0, rot);
        const n = s < 36 ? 3 : s < 48 ? 4 : 5;
        for (let i = 0; i < n; i++) {
          const a = rot + (i / n) * Math.PI * 2;
          const tilt = i === 0 ? 0 : 0.35 + rng() * 0.3;
          const len = (i === 0 ? 1.15 : 0.6 + rng() * 0.3) * s;
          const ox = i === 0 ? 0 : Math.cos(a) * 0.3 * s;
          const oz = i === 0 ? 0 : Math.sin(a) * 0.3 * s;
          b.add('crystal', GEO.octa, this.crystalMat, x + ox, 0.45 * len, y + oz, 0.16 * s, 0.6 * len, 0.16 * s,
            Math.sin(a) * tilt, 0, -Math.cos(a) * tilt, undefined, false);
        }
        this.colliders.push({ x, y, r: it.collisionRadius });
        break;
      }
      case 'pool':
        b.add('pool', GEO.disc, glow(0x1f6d7c, 0.9), x, 0.6, y, s, s * 0.6, 1, -Math.PI / 2, 0, 0, undefined, false);
        break;
      case 'pebble':
        b.add('pebble', GEO.dodeca, toon(0x3a4358), x, 0.2 * s, y, 0.35 * s, 0.25 * s, 0.35 * s, 0, rot);
        break;
      case 'tree': {
        const ty = y + s * 0.85; // trunk base, where the collider sits
        b.add('trunk', GEO.cyl, toon(0x6b4a2b), x, 0.5 * s, ty, 0.13 * s, s, 0.13 * s);
        b.add('canopyA', GEO.ico, toon(0x2c5c2e), x, 1.25 * s, ty, 0.8 * s, 0.7 * s, 0.8 * s, 0, rot);
        b.add('canopyB', GEO.ico, toon(0x38763c), x - 0.15 * s, 1.6 * s, ty + 0.1 * s, 0.6 * s, 0.55 * s, 0.6 * s, 0, rot + 1);
        b.add('canopyC', GEO.ico, toon(0x4c9a4e), x - 0.2 * s, 1.9 * s, ty + 0.15 * s, 0.35 * s, 0.32 * s, 0.35 * s, 0, rot + 2);
        this.colliders.push({ x, y: ty, r: it.collisionRadius });
        break;
      }
      case 'burntTree':
        b.add('burnt', GEO.cyl, toon(0x3a2e28), x, 0.8 * s, y, 0.07 * s, 1.6 * s, 0.07 * s);
        b.add('burnt', GEO.cyl, toon(0x3a2e28), x - 0.2 * s, 1.2 * s, y, 0.04 * s, 0.7 * s, 0.04 * s, 0, 0, 0.8);
        b.add('burnt', GEO.cyl, toon(0x3a2e28), x + 0.2 * s, 1.35 * s, y, 0.04 * s, 0.6 * s, 0.04 * s, 0, 0, -0.7);
        b.add('ember', GEO.sphereLo, glow(0xff7a29, 1.4), x, 0.15 * s, y, 0.05 * s, 0.05 * s, 0.05 * s, 0, 0, 0, undefined, false);
        this.colliders.push({ x, y, r: it.collisionRadius });
        break;
      case 'bush':
        b.add('bush', GEO.sphereLo, toon(0x2f6b34), x, 0.45 * s, y, 0.75 * s, 0.6 * s, 0.75 * s);
        b.add('bush', GEO.sphereLo, toon(0x2f6b34), x + 0.5 * s, 0.35 * s, y + 0.2 * s, 0.5 * s, 0.45 * s, 0.5 * s);
        b.add('berry', GEO.sphereLo, toon(0xe87aa1), x + 0.3 * s, 0.85 * s, y + 0.3 * s, 0.09 * s, 0.09 * s, 0.09 * s);
        break;
      case 'flower':
        for (let i = 0; i < 4; i++) {
          const cols = [0xf2c14e, 0xe87aa1, 0xffffff];
          b.add('flower', GEO.sphereLo, toon(0xffffff), x + (rng() - 0.5) * s, 2, y + (rng() - 0.5) * s,
            2.2, 1.6, 2.2, 0, 0, 0, cols[i % 3], false);
        }
        break;
      case 'tuft':
        b.add('tuft', GEO.cone, toon(0x4c9146), x, 0.5 * s, y, 0.18 * s, s, 0.18 * s, 0.2, rot, 0.1, undefined, false);
        b.add('tuft', GEO.cone, toon(0x4c9146), x + 0.2 * s, 0.4 * s, y, 0.15 * s, 0.8 * s, 0.15 * s, -0.3, rot, -0.2, undefined, false);
        break;
      case 'rock':
        b.add('rock', GEO.dodeca, toon(0x8b9096), x, 0.3 * s, y, s, 0.65 * s, 0.85 * s, 0, rot);
        if (it.collisionRadius > 0) this.colliders.push({ x, y, r: it.collisionRadius });
        break;
      case 'boulder':
        b.add('boulder', GEO.dodeca, toon(0x9a7a5c), x, 0.45 * s, y, s, 0.85 * s, s, 0, rot);
        b.add('boulderTop', GEO.dodeca, toon(0xb58f6a), x - 0.2 * s, 0.8 * s, y - 0.1 * s, 0.55 * s, 0.35 * s, 0.5 * s, 0, rot);
        this.colliders.push({ x, y, r: it.collisionRadius });
        break;
    }
  }

  /** Towering rock ring outside the walkable cave. */
  private caveWalls(b: Batch, rng: () => number): void {
    const step = 64;
    const place = (x: number, y: number): void => {
      const r = 60 + rng() * 50;
      b.add('wall', GEO.dodeca, toon(rng() < 0.5 ? 0x1c212e : 0x2a3142), x, r * 0.8, y, r, r * (1.6 + rng()), r, 0, rng() * 6);
    };
    for (let x = -40; x <= WORLD.w + 40; x += step) { place(x, 30 + rng() * 60); place(x, WORLD.h - 30 - rng() * 60); }
    for (let y = 40; y <= WORLD.h - 40; y += step) { place(30 + rng() * 60, y); place(WORLD.w - 30 - rng() * 60, y); }
  }

  /** Dense tree line outside the forest bounds. */
  private forestEdge(b: Batch, rng: () => number): void {
    const tree = (x: number, y: number): void => {
      const s = 50 + rng() * 30;
      b.add('trunk', GEO.cyl, toon(0x6b4a2b), x, 0.5 * s, y, 0.13 * s, s, 0.13 * s);
      b.add('canopyA', GEO.ico, toon(0x2c5c2e), x, 1.3 * s, y, 0.85 * s, 0.75 * s, 0.85 * s, 0, rng() * 6);
      b.add('canopyB', GEO.ico, toon(0x38763c), x, 1.7 * s, y, 0.6 * s, 0.55 * s, 0.6 * s, 0, rng() * 6);
    };
    for (let x = -60; x <= WORLD.w + 60; x += 70) { tree(x, -40 + rng() * 40); tree(x, WORLD.h + 10 + rng() * 40); }
    for (let y = 0; y <= WORLD.h; y += 70) {
      if (Math.abs(y - 600) > 60) tree(-40 + rng() * 30, y); // gap at the cave-side entrance
      tree(WORLD.w + 10 + rng() * 30, y);
    }
  }

  private applyLook(): void {
    const a = this.look;
    const d = SKY.dusk;
    const k = this.dusk;
    const mix = (x: number, y: number): THREE.Color => this.c1.setHex(x).lerp(this.c2.setHex(y), k);
    this.hemi.color.copy(mix(a.sky, d.sky));
    this.hemi.groundColor.copy(mix(a.ground, d.ground));
    this.hemi.intensity = a.hemi + (d.hemi - a.hemi) * k;
    this.sun.color.copy(mix(a.sun, d.sun));
    this.sun.intensity = a.sunI + (d.sunI - a.sunI) * k;
    const bg = mix(a.bg, d.bg);
    (this.scene.background as THREE.Color).copy(bg);
    this.fog.color.copy(bg);
  }

  /** Sun follows the player so the shadow map stays sharp; crystals pulse; dusk lerps. */
  update(px: number, py: number, timeMs: number): void {
    this.sun.position.set(px - 260, 620, py + 300);
    this.sun.target.position.set(px, 0, py);
    if (this.crystalMat) this.crystalMat.color.setHex(0x6fd3ff).multiplyScalar(1.2 + 0.6 * Math.sin(timeMs * 0.002));
    if (this.dusk > 0 && this.dusk < 1) this.applyLook();
  }

  setDusk(k: number): void {
    this.dusk = k;
    this.applyLook();
  }

  dispose(): void {
    this.scene.remove(this.group);
    this.group.traverse((o) => { if (o instanceof THREE.InstancedMesh) o.dispose(); });
  }
}

/** Paint the ground once. 1 canvas px = 1600/1024 world px. */
function groundTexture(cave: boolean): THREE.CanvasTexture {
  const W = 1024;
  const H = 768;
  const k = W / WORLD.w;
  const cv = document.createElement('canvas');
  cv.width = W;
  cv.height = H;
  const g = cv.getContext('2d')!;
  const rng = mulberry32(cave ? 77 : 99);
  const r = (a: number, b: number): number => a + (b - a) * rng();
  const blob = (color: string, alpha: number, x: number, y: number, rx: number, ry: number): void => {
    g.globalAlpha = alpha;
    g.fillStyle = color;
    g.beginPath();
    g.ellipse(x, y, rx, ry, r(0, 3), 0, Math.PI * 2);
    g.fill();
  };
  if (cave) {
    g.fillStyle = '#4a5674';
    g.fillRect(0, 0, W, H);
    for (let i = 0; i < 40; i++) blob('#3a4560', r(0.2, 0.4), r(0, W), r(0, H), r(60, 180), r(40, 110));
    for (let i = 0; i < 30; i++) blob('#5f6f96', r(0.12, 0.25), r(0, W), r(0, H), r(50, 150), r(30, 90));
    g.globalAlpha = 0.5;
    g.strokeStyle = '#1c212e';
    for (let i = 0; i < 40; i++) {
      let x = r(60, W - 60);
      let y = r(60, H - 60);
      g.beginPath();
      g.moveTo(x, y);
      for (let s = 0; s < 4; s++) { x += r(-20, 20); y += r(-20, 20); g.lineTo(x, y); }
      g.stroke();
    }
  } else {
    g.fillStyle = '#3e7d3a';
    g.fillRect(0, 0, W, H);
    for (let i = 0; i < 50; i++) blob('#356b32', r(0.2, 0.4), r(0, W), r(0, H), r(60, 170), r(40, 110));
    for (let i = 0; i < 40; i++) blob('#58a050', r(0.15, 0.3), r(0, W), r(0, H), r(50, 150), r(30, 90));
    // Orange highlands, NE corner, soft edge
    const h = HIGHLANDS_RECT;
    for (let i = 0; i < 160; i++) {
      const x = r(h.x - 60, WORLD.w) * k;
      const y = r(0, h.y + h.h + 60) * k;
      const inside = x / k > h.x + 40 && y / k < h.y + h.h - 40;
      blob(rng() < 0.7 ? '#b5763f' : '#c98a52', inside ? 0.9 : 0.35, x, y, r(30, 70), r(25, 55));
    }
    for (let i = 0; i < 12; i++) blob('#6e6259', 0.35, r(h.x + 60, WORLD.w - 30) * k, r(20, h.h - 60) * k, r(15, 40), r(10, 25));
    // Village clearing: feathered dirt disc
    const cx = VILLAGE.x * k;
    const cy = VILLAGE.y * k;
    const R = VILLAGE.clearRadius * k;
    const grad = g.createRadialGradient(cx, cy, R * 0.6, cx, cy, R * 1.12);
    grad.addColorStop(0, 'rgba(138,106,72,1)');
    grad.addColorStop(0.75, 'rgba(138,106,72,0.9)');
    grad.addColorStop(1, 'rgba(138,106,72,0)');
    g.globalAlpha = 1;
    g.fillStyle = grad;
    g.beginPath();
    g.arc(cx, cy, R * 1.12, 0, Math.PI * 2);
    g.fill();
    for (let i = 0; i < 20; i++) blob('#9c7a54', 0.3, cx + r(-R, R) * 0.7, cy + r(-R, R) * 0.7, r(15, 40), r(10, 25));
    // Path from the west entrance to the village
    g.globalAlpha = 0.55;
    g.strokeStyle = '#8a6a48';
    g.lineWidth = 34 * k;
    g.lineCap = 'round';
    g.beginPath();
    g.moveTo(0, 600 * k);
    g.quadraticCurveTo(300 * k, 640 * k, cx - R * 0.9, cy - 10 * k);
    g.stroke();
  }
  g.globalAlpha = 1;
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}
