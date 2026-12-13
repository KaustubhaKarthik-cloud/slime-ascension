import * as THREE from 'three';
import { ground } from '../world/terrain';
import { halo } from '../render/glow';
import type { Fx } from './fx';

/**
 * Skill VFX. One distinct 3D silhouette per ability (threejs-aaa-vfx-builder law 3):
 * bump = forward 120° shock arc, water = flying crescent blade + droplet trail,
 * thread = rails shot in a cone, fire = flame cone + embers, lightning = jagged sky bolt,
 * Big Gulp = 5-beat dome (suction, expand, hold, implode, aftermath). All meshes pooled.
 */

const bm = (color: number, k: number, opacity = 1, additive = true): THREE.MeshBasicMaterial =>
  new THREE.MeshBasicMaterial({
    color: new THREE.Color(color).multiplyScalar(k), toneMapped: false, transparent: true, opacity,
    depthWrite: false, side: THREE.DoubleSide, blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending,
  });

// Geometries built once.
const ARC = new THREE.RingGeometry(0.75, 1, 40, 1, Math.PI / 2 - Math.PI / 3, (Math.PI * 2) / 3).rotateX(-Math.PI / 2);
const CRESCENT = new THREE.TorusGeometry(1, 0.16, 6, 28, Math.PI).rotateX(Math.PI / 2).translate(0, 0, -0.4);
const ROD = new THREE.CylinderGeometry(1, 1, 1, 5).translate(0, 0.5, 0).rotateX(Math.PI / 2); // base at origin, along +z
const FIRE = new THREE.ConeGeometry(1, 1, 24, 4, true).translate(0, -0.5, 0).rotateX(-Math.PI / 2);
const DOME = new THREE.SphereGeometry(1, 40, 18, 0, Math.PI * 2, 0, Math.PI / 2);
const PLANE = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);

const WEB_TEX = (() => {
  const cv = document.createElement('canvas');
  cv.width = cv.height = 128;
  const g = cv.getContext('2d')!;
  g.strokeStyle = '#fff';
  g.lineWidth = 2.5;
  g.translate(64, 64);
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    g.beginPath(); g.moveTo(0, 0); g.lineTo(Math.cos(a) * 62, Math.sin(a) * 62); g.stroke();
  }
  for (const r of [16, 32, 48, 60]) {
    g.beginPath();
    for (let i = 0; i <= 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      const rr = r * (i % 2 ? 0.92 : 1);
      if (i) g.lineTo(Math.cos(a) * rr, Math.sin(a) * rr); else g.moveTo(rr, 0);
    }
    g.stroke();
  }
  const t = new THREE.CanvasTexture(cv);
  return t;
})();

const SCORCH_TEX = (() => {
  const cv = document.createElement('canvas');
  cv.width = cv.height = 64;
  const g = cv.getContext('2d')!;
  const grd = g.createRadialGradient(32, 32, 2, 32, 32, 31);
  grd.addColorStop(0, 'rgba(0,0,0,0.85)');
  grd.addColorStop(0.6, 'rgba(10,8,20,0.5)');
  grd.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = grd;
  g.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(cv);
})();

class Pool {
  private free: THREE.Mesh[] = [];
  constructor(private parent: THREE.Object3D, private make: () => THREE.Mesh) {}
  get(): THREE.Mesh {
    const m = this.free.pop() ?? this.make();
    m.visible = true;
    this.parent.add(m);
    return m;
  }
  put(m: THREE.Mesh): void {
    m.visible = false;
    this.parent.remove(m);
    this.free.push(m);
  }
}

const yawOf = (ang: number): number => Math.atan2(Math.cos(ang), Math.sin(ang));

export class Vfx {
  readonly group = new THREE.Group();
  private arcs: Pool;
  private blades: Pool;
  private rods: Pool;
  private fires: Pool;
  private webs: Pool;
  private scorch: Pool;
  private domes: Pool;
  private pellets: Pool;
  private a = new THREE.Vector3();
  private b = new THREE.Vector3();

  constructor(private fx: Fx) {
    const g = this.group;
    this.arcs = new Pool(g, () => new THREE.Mesh(ARC, bm(0xbfefff, 1.8)));
    this.blades = new Pool(g, () => {
      const m = new THREE.Mesh(CRESCENT, bm(0x4fc3f7, 2.2, 0.95));
      const core = new THREE.Mesh(CRESCENT, bm(0xffffff, 2.6, 0.9));
      core.scale.set(0.8, 0.5, 0.8);
      m.add(core);
      return m;
    });
    this.rods = new Pool(g, () => new THREE.Mesh(ROD, bm(0xc8d2e0, 1.3, 0.95, false)));
    this.fires = new Pool(g, () => {
      const m = new THREE.Mesh(FIRE, bm(0xff7a29, 1.8, 0.75));
      const core = new THREE.Mesh(FIRE, bm(0xffe08a, 2.6, 0.7));
      core.scale.set(0.45, 0.45, 0.8);
      m.add(core);
      return m;
    });
    this.webs = new Pool(g, () => new THREE.Mesh(PLANE, new THREE.MeshBasicMaterial({ map: WEB_TEX, transparent: true, depthWrite: false, color: 0xeeeeff })));
    this.scorch = new Pool(g, () => new THREE.Mesh(PLANE, new THREE.MeshBasicMaterial({ map: SCORCH_TEX, transparent: true, depthWrite: false })));
    this.domes = new Pool(g, () => new THREE.Mesh(DOME, bm(0xffc93c, 1.4, 0.3)));
    this.pellets = new Pool(g, () => {
      const m = new THREE.Mesh(new THREE.SphereGeometry(0.45, 8, 6), bm(0xffffff, 1.8));
      m.add(halo(0x9be36a, 6));
      return m;
    });
  }

  /** Body bump: a 120° shock arc that bursts forward. */
  bump(x: number, z: number, ang: number, r: number): void {
    const m = this.arcs.get();
    const mat = m.material as THREE.MeshBasicMaterial;
    const by = this.fx.base(x, z);
    m.position.set(x, by + 2 + r * 0.4, z);
    m.rotation.y = yawOf(ang);
    let t = 0;
    this.fx.add((dt) => {
      t += dt / 220;
      const e = 1 - (1 - Math.min(1, t)) ** 2;
      m.scale.setScalar(r + 40 * e);
      m.position.set(x + Math.cos(ang) * 18 * e, by + 2 + r * 0.4, z + Math.sin(ang) * 18 * e);
      mat.opacity = 1 - Math.min(1, t);
      if (t >= 1) { this.arcs.put(m); return false; }
      return true;
    });
  }

  /** Water blade visual: returns a mesh the projectile drives; call endBlade on hit/expiry. */
  blade(ang: number): THREE.Mesh {
    const m = this.blades.get();
    m.rotation.set(0, yawOf(ang), 0);
    m.scale.setScalar(16);
    return m;
  }

  endBlade(m: THREE.Mesh): void {
    this.fx.burst(m.position.x, m.position.z, 0x4fc3f7, 8, 140, 380, 2.4, m.position.y - this.fx.base(m.position.x, m.position.z));
    this.blades.put(m);
  }

  pellet(color: number): THREE.Mesh {
    const m = this.pellets.get();
    (m.children[0] as THREE.Sprite).material.color.setHex(color).multiplyScalar(1.8);
    m.scale.setScalar(3.2);
    return m;
  }

  endPellet(m: THREE.Mesh): void { this.pellets.put(m); }

  /** Sticky thread: rails shoot out across the cone, then snap back. */
  threads(x: number, z: number, ang: number, range: number, coneDeg: number, y: number): void {
    const n = 7;
    const half = (coneDeg / 2) * (Math.PI / 180);
    const rods: THREE.Mesh[] = [];
    for (let i = 0; i < n; i++) {
      const m = this.rods.get();
      const a = ang - half + (2 * half * i) / (n - 1) + (this.fx.rand() - 0.5) * 0.08;
      m.position.set(x, y + this.fx.base(x, z), z);
      m.rotation.set(-0.06, yawOf(a), 0);
      rods.push(m);
    }
    let t = 0;
    this.fx.add((dt) => {
      t += dt / 420;
      const out = t < 0.45 ? 1 - (1 - t / 0.45) ** 3 : 1 - ((t - 0.45) / 0.55) ** 2;
      for (let i = 0; i < n; i++) rods[i].scale.set(0.9, 0.9, Math.max(0.01, range * out * (0.85 + (i % 3) * 0.08)));
      if (t >= 1) { for (const m of rods) this.rods.put(m); return false; }
      return true;
    });
  }

  /** Web stuck to an enemy while it is slowed. follow is read live. */
  web(follow: { x: number; y: number; active: boolean }, r: number, ms: number): void {
    const m = this.webs.get();
    const mat = m.material as THREE.MeshBasicMaterial;
    let t = 0;
    this.fx.add((dt) => {
      t += dt;
      const p = t / ms;
      m.position.set(follow.x, ground(follow.x, follow.y) + 3, follow.y);
      m.scale.setScalar(r * 3.2 * Math.min(1, t / 120));
      m.rotation.y += dt * 0.0006;
      mat.opacity = p > 0.8 ? (1 - p) * 5 : 0.85;
      if (p >= 1 || !follow.active) { this.webs.put(m); return false; }
      return true;
    });
  }

  /** Fire breath: flickering flame cone + ember spray along the cone. */
  fire(getX: () => number, getZ: () => number, ang: number, range: number, coneDeg: number, y: number, ms: number): void {
    const m = this.fires.get();
    const mat = m.material as THREE.MeshBasicMaterial;
    const w = Math.tan((coneDeg / 2) * (Math.PI / 180));
    let t = 0;
    let acc = 0;
    this.fx.add((dt) => {
      t += dt;
      const p = t / ms;
      const grow = Math.min(1, p * 4);
      const flick = 0.9 + 0.1 * Math.sin(t * 0.08);
      const L = range * grow;
      m.position.set(getX(), y + this.fx.base(getX(), getZ()), getZ());
      m.rotation.set(0.08, yawOf(ang), 0);
      m.scale.set(L * w * flick, L * w * 0.6 * flick, L);
      mat.opacity = p > 0.7 ? (1 - p) / 0.3 * 0.75 : 0.75;
      acc += dt;
      while (acc > 22) {
        acc -= 22;
        const a = ang + (this.fx.rand() - 0.5) * 2 * Math.atan(w);
        const sp = range * (2.2 + this.fx.rand());
        this.fx.emit(m.position.x, m.position.y - this.fx.base(m.position.x, m.position.z), m.position.z, Math.cos(a) * sp, 20 + this.fx.rand() * 60, Math.sin(a) * sp,
          this.fx.rand() < 0.5 ? 0xff7a29 : 0xffc93c, 320, 2.6, 2);
      }
      if (p >= 1) { this.fires.put(m); return false; }
      return true;
    });
  }

  /** Lightning: a jagged bolt from the sky, re-rolled twice, then a scorch mark. */
  lightning(x: number, z: number): void {
    const gy = ground(x, z);
    const segs = 9;
    const rods: THREE.Mesh[] = [];
    const pts: THREE.Vector3[] = [];
    for (let i = 0; i <= segs; i++) pts.push(new THREE.Vector3());
    const roll = (): void => {
      for (let i = 0; i <= segs; i++) {
        const k = i / segs;
        const j = i === 0 || i === segs ? 0 : 22 * (1 - k * 0.5);
        pts[i].set(x + (this.fx.rand() - 0.5) * j * 2, gy + 520 * (1 - k), z + (this.fx.rand() - 0.5) * j * 2);
      }
      for (let i = 0; i < segs; i++) {
        const m = rods[i];
        this.a.copy(pts[i]);
        this.b.copy(pts[i + 1]);
        m.position.copy(this.a);
        m.lookAt(this.b);
        const d = this.a.distanceTo(this.b);
        m.scale.set(2.2, 2.2, d);
      }
    };
    for (let i = 0; i < segs; i++) {
      const m = this.rods.get();
      (m.material as THREE.MeshBasicMaterial).color.setHex(0xfff6b0).multiplyScalar(3);
      rods.push(m);
    }
    roll();
    const sc = this.scorch.get();
    sc.position.set(x, gy + 1.2, z);
    sc.scale.setScalar(60);
    const scMat = sc.material as THREE.MeshBasicMaterial;
    scMat.opacity = 1;
    this.fx.ring(x, z, 0xffe94d, 80, 450, 2.6);
    this.fx.burst(x, z, 0xffe94d, 14, 260, 420, 2.4, 6, 2.4);
    let t = 0;
    let rolled = 0;
    this.fx.add((dt) => {
      t += dt;
      if (t > 60 && rolled === 0) { roll(); rolled++; }
      if (t > 120 && rolled === 1) { roll(); rolled++; }
      const vis = t < 200;
      for (const m of rods) m.visible = vis && !(t > 90 && t < 110);
      scMat.opacity = Math.max(0, 1 - t / 2500);
      if (t > 200 && rods.length) {
        for (const m of rods) {
          (m.material as THREE.MeshBasicMaterial).color.setHex(0xc8d2e0).multiplyScalar(1.3);
          this.rods.put(m);
        }
        rods.length = 0;
      }
      if (t >= 2500) { this.scorch.put(sc); return false; }
      return true;
    });
  }

  /**
   * Big Gulp, 5 beats: anticipation (suction, dark dome) -> telegraph (dome swells gold)
   * -> hold + climax (hit-stop, flash, implosion) -> payload (caught soldiers spiral in)
   * -> aftermath (falling gold embers).
   */
  bigGulp(cx: () => number, cz: () => number, radius: number, onClimax: () => void): void {
    const dome = this.domes.get();
    const mat = dome.material as THREE.MeshBasicMaterial;
    let t = 0;
    let fired = false;
    let acc = 0;
    const T_ANT = 420;
    const T_EXP = 1000;
    const T_END = 1700;
    this.fx.add((dt) => {
      t += dt;
      const x = cx();
      const z = cz();
      dome.position.set(x, this.fx.base(x, z), z);
      if (t < T_ANT) {
        // Anticipation: inward suction streaks, small dark dome.
        mat.color.setHex(0x7b61ff).multiplyScalar(1.2);
        const k = t / T_ANT;
        dome.scale.setScalar(30 + 20 * k);
        mat.opacity = 0.35 * k;
        acc += dt;
        while (acc > 16) {
          acc -= 16;
          const a = this.fx.rand() * Math.PI * 2;
          const d = 220 + this.fx.rand() * 120;
          this.fx.emit(x + Math.cos(a) * d, 6 + this.fx.rand() * 60, z + Math.sin(a) * d,
            -Math.cos(a) * d * 2.6, 0, -Math.sin(a) * d * 2.6, 0xffd166, 380, 2.2, 2.2);
        }
      } else if (t < T_EXP) {
        // Telegraph: the dome swells gold across the screen.
        const k = (t - T_ANT) / (T_EXP - T_ANT);
        const e = 1 - (1 - k) ** 3;
        mat.color.setHex(0xffc93c).multiplyScalar(1.5);
        dome.scale.set(50 + radius * e, (50 + radius * e) * 0.55, 50 + radius * e);
        mat.opacity = 0.3;
      } else {
        if (!fired) {
          fired = true;
          onClimax();
        }
        // Implosion back into the slime, then fade.
        const k = Math.min(1, (t - T_EXP) / (T_END - T_EXP));
        const e = k * k;
        const s = (50 + radius) * (1 - e) + 1;
        dome.scale.set(s, s * 0.55, s);
        mat.opacity = 0.45 * (1 - k);
        if (k < 0.5 && this.fx.rand() < 0.6) {
          this.fx.emit(x + (this.fx.rand() - 0.5) * 300, 120 + this.fx.rand() * 60, z + (this.fx.rand() - 0.5) * 300,
            0, -30, 0, 0xffd166, 1400, 2.4, 1.8, 0.03);
        }
      }
      if (t >= T_END) { this.domes.put(dome); return false; }
      return true;
    });
  }
}
