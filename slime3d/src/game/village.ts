import * as THREE from 'three';
import { VILLAGE_C, VILLAGE_H } from '../world/terrain';
import { toon, glow, GEO, mesh } from '../render/materials';
import { bake } from '../render/bake';
import type { Ctx } from './ctx';
import type { RunState } from '../systems/state';
import { sfx } from '../systems/audio';

/** Tier from the brief: camp 1-2 named, village 3, town at Demon Lord Seed or 6 named. */
export function villageTier(s: RunState): 0 | 1 | 2 | 3 {
  const named = s.followers.length;
  if (s.stage >= 3 || named >= 6) return 3;
  if (named >= 3) return 2;
  return named >= 1 ? 1 : 0;
}

interface Piece { obj: THREE.Object3D; tier: number; collider?: number }

const X = VILLAGE_C.x;
const Z = VILLAGE_C.y;

function hut(r: number, lit: boolean, roof = 0xb58f4a): THREE.Group {
  const g = new THREE.Group();
  const wall = mesh(GEO.cyl, toon(0xd9b98a), 0, r * 0.5, 0);
  wall.scale.set(r, r, r);
  const rf = mesh(GEO.cone, toon(roof), 0, r * 1.45, 0);
  rf.scale.set(r * 1.35, r * 1.0, r * 1.35);
  const door = mesh(GEO.box, toon(0x5a3a22), 0, r * 0.32, r * 0.95);
  door.scale.set(r * 0.4, r * 0.62, r * 0.12);
  const win = new THREE.Mesh(GEO.box, lit ? glow(0xffc93c, 2.2) : toon(0x3a2a1a));
  win.position.set(r * 0.55, r * 0.62, r * 0.78);
  win.scale.set(r * 0.26, r * 0.22, r * 0.1);
  win.rotation.y = 0.6;
  win.name = 'window';
  g.add(wall, rf, door, win);
  // Timber frame, stone footing, a second eave, a door frame and a chimney.
  const wood = toon(0x6b4428);
  const part = (geo: THREE.BufferGeometry, mat: THREE.Material, x: number, y: number, z: number, sx: number, sy: number, sz: number): THREE.Mesh => {
    const m = mesh(geo, mat, x, y, z);
    m.scale.set(sx, sy, sz);
    g.add(m);
    return m;
  };
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2 + 0.4;
    part(GEO.box, wood, Math.sin(a) * r * 0.99, r * 0.5, Math.cos(a) * r * 0.99, r * 0.09, r * 1.0, r * 0.09).rotation.y = a;
  }
  part(GEO.cyl, toon(0x77727c), 0, r * 0.1, 0, r * 1.09, r * 0.2, r * 1.09);
  part(GEO.cyl, wood, 0, r * 0.98, 0, r * 1.05, r * 0.09, r * 1.05);
  part(GEO.cone, toon(roof - 0x161008), 0, r * 1.22, 0, r * 1.52, r * 0.52, r * 1.52);
  part(GEO.cyl, wood, 0, r * 1.98, 0, r * 0.07, r * 0.3, r * 0.07);
  for (const sx of [-1, 1]) part(GEO.box, wood, sx * r * 0.24, r * 0.34, r * 0.99, r * 0.08, r * 0.7, r * 0.1);
  part(GEO.box, wood, 0, r * 0.69, r * 0.99, r * 0.58, r * 0.09, r * 0.1);
  part(GEO.box, toon(0x8a7466), -r * 0.62, r * 1.55, -r * 0.3, r * 0.24, r * 0.75, r * 0.24);
  return g;
}

function tent(color: number): THREE.Group {
  const g = new THREE.Group();
  const t = mesh(GEO.cone4, toon(color), 0, 20, 0);
  t.scale.set(30, 40, 30);
  t.rotation.y = Math.PI / 4;
  const flap = mesh(GEO.cone4, toon(0x3a2a1a), 0, 10, 16);
  flap.scale.set(8, 20, 4);
  flap.rotation.y = Math.PI / 4;
  g.add(t, flap);
  return g;
}

function torch(): THREE.Group {
  const g = new THREE.Group();
  const pole = mesh(GEO.cyl, toon(0x5a3a22), 0, 18, 0);
  pole.scale.set(2.5, 36, 2.5);
  const bowl = mesh(GEO.cyl, toon(0x3a3a3f), 0, 37, 0);
  bowl.scale.set(6, 4, 6);
  const flame = new THREE.Mesh(GEO.cone, glow(0xff9f1c, 2.6));
  flame.position.y = 46;
  flame.scale.set(5, 14, 5);
  flame.name = 'flame';
  g.add(pole, bowl, flame);
  return g;
}

function campfire(): THREE.Group {
  const g = new THREE.Group();
  for (let i = 0; i < 4; i++) {
    const log = mesh(GEO.cyl, toon(0x6b4a2b), 0, 4, 0);
    log.scale.set(3.5, 34, 3.5);
    log.rotation.set(Math.PI / 2, 0, 0);
    log.rotation.y = (i / 4) * Math.PI;
    const holder = new THREE.Group();
    holder.rotation.y = (i / 4) * Math.PI;
    holder.add(log);
    g.add(holder);
  }
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    const st = mesh(GEO.dodeca, toon(0x6e6e78), Math.cos(a) * 22, 3, Math.sin(a) * 22);
    st.scale.setScalar(5);
    g.add(st);
  }
  const f = new THREE.Mesh(GEO.cone, glow(0xff7a29, 2.4));
  f.position.y = 16;
  f.scale.set(12, 26, 12);
  f.name = 'flame';
  const f2 = new THREE.Mesh(GEO.cone, glow(0xffe08a, 3));
  f2.position.y = 12;
  f2.scale.set(6, 16, 6);
  f2.name = 'flame';
  g.add(f, f2);
  return g;
}

function hall(lit: boolean): THREE.Group {
  const g = new THREE.Group();
  const base = mesh(GEO.box, toon(0xc9a272), 0, 28, 0);
  base.scale.set(130, 56, 80);
  const roof = mesh(GEO.cone4, toon(0x7b1e1e), 0, 82, 0);
  roof.scale.set(100, 54, 62);
  roof.rotation.y = Math.PI / 4;
  const door = mesh(GEO.box, toon(0x3a2a1a), 0, 20, 41);
  door.scale.set(26, 40, 2);
  g.add(base, roof, door);
  for (const sx of [-1, 1]) {
    const w = new THREE.Mesh(GEO.box, lit ? glow(0xffc93c, 2.2) : toon(0x3a2a1a));
    w.position.set(sx * 40, 34, 41);
    w.scale.set(16, 14, 2);
    w.name = 'window';
    const pole = mesh(GEO.cyl, toon(0x5a3a22), sx * 72, 50, 44);
    pole.scale.set(2, 100, 2);
    const banner = mesh(GEO.box, toon(0x5b54c7, 0x2a1f60, 0.6), sx * 72 + sx * -0.1, 80, 48);
    banner.scale.set(18, 34, 1.5);
    const sigil = new THREE.Mesh(GEO.sphereLo, glow(0xffd166, 1.8));
    sigil.position.set(sx * 72, 84, 49.5);
    sigil.scale.set(5, 5, 1);
    g.add(w, pole, banner, sigil);
  }
  return g;
}

function stall(): THREE.Group {
  const g = new THREE.Group();
  const counter = mesh(GEO.box, toon(0x8b6f47), 0, 10, 0);
  counter.scale.set(50, 20, 24);
  g.add(counter);
  for (let i = 0; i < 4; i++) {
    const stripe = mesh(GEO.box, toon(i % 2 ? 0xffffff : 0xd62828), -18.75 + i * 12.5, 40, 0);
    stripe.scale.set(12.5, 2, 30);
    stripe.rotation.x = -0.25;
    g.add(stripe);
  }
  for (const sx of [-1, 1]) {
    const p = mesh(GEO.cyl, toon(0x5a3a22), sx * 24, 20, -10);
    p.scale.set(1.6, 40, 1.6);
    g.add(p);
  }
  for (let i = 0; i < 3; i++) {
    const fruit = mesh(GEO.sphereLo, toon([0xff6b6b, 0xffc93c, 0x9be36a][i]), -12 + i * 12, 23, 0);
    fruit.scale.setScalar(5);
    g.add(fruit);
  }
  return g;
}

/**
 * The village that builds itself: every tier-up raises new buildings out of the ground with
 * a bounce, staggered, with dust and a gold ripple. Huts are solid.
 */
export class Village {
  readonly group = new THREE.Group();
  private tier = 0;
  private pieces: Piece[] = [];
  private flames: THREE.Object3D[] = [];
  private windows: THREE.Mesh[] = [];

  constructor(private c: Ctx) {
    this.group.position.set(X, VILLAGE_H, Z);
    const lit = false;
    const P = (obj: THREE.Object3D, tier: number, x: number, z: number, ry = 0, collider = 0): void => {
      obj.position.set(x, 0, z);
      obj.rotation.y = ry;
      obj.visible = false;
      this.pieces.push({ obj, tier, collider });
      this.group.add(obj);
    };
    // Tier 1: camp
    P(campfire(), 1, 0, 0, 0, 22);
    P(tent(0x9fb4c8), 1, -95, -45, 0.4, 28);
    P(tent(0xc8a89f), 1, 95, -45, -0.4, 28);
    // Tier 2: village
    P(hut(34, lit), 2, -250, 100, 0.9, 38);
    P(hut(34, lit), 2, 250, 100, -0.9, 38);
    P(hut(34, lit), 2, 0, -220, 0, 38);
    for (let i = 0; i < 4; i++) {
      const [x, z] = [[0, -265], [265, 0], [-265, 0], [0, 265]][i];
      P(torch(), 2, x, z);
    }
    // Fence ring with gaps for the west path and the south gate.
    for (let i = 0; i < 40; i++) {
      const a = (i / 40) * Math.PI * 2;
      if (Math.abs(Math.atan2(Math.sin(a - Math.PI), Math.cos(a - Math.PI))) < 0.28) continue;
      if (Math.abs(Math.atan2(Math.sin(a - Math.PI / 2), Math.cos(a - Math.PI / 2))) < 0.22) continue;
      const post = mesh(GEO.cyl, toon(0x8b6f47), 0, 12, 0);
      post.scale.set(3.2, 24 + (i % 2) * 6, 3.2);
      const holder = new THREE.Group();
      holder.add(post);
      P(holder, 2, Math.cos(a) * 300, Math.sin(a) * 300);
    }
    // Tier 3: town
    P(hut(42, lit, 0x7b5cd6), 3, -200, -150, 0.6, 46);
    P(hut(42, lit, 0x7b5cd6), 3, 200, -150, -0.6, 46);
    P(hall(lit), 3, 0, -110, 0, 66);
    P(stall(), 3, 140, 60, -0.5);
    P(torch(), 3, -45, 200);
    P(torch(), 3, 45, 200);
    // Flames flicker and windows light up on their own; everything else merges per building.
    const lively = new Set<THREE.Object3D>();
    this.group.traverse((o) => { if (o.name) lively.add(o); });
    bake(this.group, lively);
    this.group.traverse((o) => {
      if (o.name === 'flame') this.flames.push(o);
      if (o.name === 'window') this.windows.push(o as THREE.Mesh);
    });
    c.root.add(this.group);
    this.tier = villageTier(c.s);
    this.show(this.tier, false);
    c.bus.on('named', () => this.refresh());
    c.bus.on('evolution', () => this.refresh());
  }

  get currentTier(): number { return this.tier; }

  refresh(): void {
    const t = villageTier(this.c.s);
    if (t <= this.tier) return;
    const from = this.tier;
    this.tier = t;
    for (let k = from + 1; k <= t; k++) this.show(k, true);
    const { fx } = this.c;
    fx.ring(X, Z, 0xffc93c, 380, 1300, 2.2);
    fx.burst(X, Z, 0xffd166, 16, 260, 900, 3, 30);
  }

  /** Reveal every piece of tiers <= t; animate only pieces of the new tier. */
  private show(t: number, animate: boolean): void {
    let n = 0;
    for (const p of this.pieces) {
      if (p.tier > t || p.obj.visible) continue;
      p.obj.visible = true;
      if (p.collider) this.c.world.colliders.push({ x: X + p.obj.position.x, y: Z + p.obj.position.z, r: p.collider, top: VILLAGE_H + 140 });
      if (!animate) continue;
      const delay = n++ * 90;
      const o = p.obj;
      o.scale.set(0.6, 0.01, 0.6);
      o.position.y = -20;
      const k = { t: 0 };
      this.c.clock.tween(k, {
        to: { t: 1 }, ms: 520, delay, ease: (x) => { const c = 1.9; return 1 + (c + 1) * (x - 1) ** 3 + c * (x - 1) ** 2; },
        onDone: () => { o.scale.set(1, 1, 1); o.position.y = 0; },
      });
      this.c.fx.add(() => {
        o.scale.set(0.6 + 0.4 * k.t, Math.max(0.01, k.t), 0.6 + 0.4 * k.t);
        o.position.y = -20 * (1 - Math.min(1, k.t));
        return k.t < 1;
      });
      this.c.clock.after(delay, () => sfx.build());
      this.c.clock.after(delay, () => this.c.fx.burst(X + o.position.x, Z + o.position.z, 0xc9a272, 6, 120, 500, 3.5, 4, 1, 0.3));
    }
  }

  update(timeMs: number): void {
    for (let i = 0; i < this.flames.length; i++) {
      const f = this.flames[i];
      const k = 1 + 0.15 * Math.sin(timeMs * 0.02 + i * 1.7) + 0.08 * Math.sin(timeMs * 0.047 + i);
      f.scale.y = (f.userData.h ??= f.scale.y) * k;
    }
  }

  setLit(on: boolean): void {
    for (const w of this.windows) w.material = on ? glow(0xffc93c, 2.2) : toon(0x3a2a1a);
  }
}
