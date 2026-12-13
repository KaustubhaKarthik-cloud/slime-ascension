/**
 * The Demon Lord's hand-built gear, after the team's design sheet: fluffy hair, knotted cream
 * scarf, waist sash, black fur collar, gold-trimmed coat tails and ribbed bat wings.
 * Everything is built once per hero and merged, so each piece is a single draw call.
 */
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { BAT_TIPS } from './humanoid';

const V = THREE.Vector3;

/** Small seeded noise: the same hero every time. */
function seeded(seed: number): () => number {
  let s = seed;
  return () => (s = (s * 16807) % 2147483647) / 2147483647;
}

/** position + colour + normal only, so any two pieces can be merged. */
function paint(g: THREE.BufferGeometry, color: THREE.Color): THREE.BufferGeometry {
  g.deleteAttribute('uv');
  const n = g.attributes.position.count;
  const c = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) color.toArray(c, i * 3);
  g.setAttribute('color', new THREE.BufferAttribute(c, 3));
  if (!g.index) g.setIndex([...Array(n).keys()]);
  return g;
}

/** A tube along a curve whose cross-section and colour change along it (hair lock, wing bone). */
function taper(
  curve: THREE.Curve<THREE.Vector3>, segs: number, sides: number,
  wide: (t: number) => number, thick: (t: number) => number, normal: THREE.Vector3,
  from: THREE.Color, to: THREE.Color,
): THREE.BufferGeometry {
  const pos: number[] = [];
  const col: number[] = [];
  const idx: number[] = [];
  const p = new V();
  const tan = new V();
  const a = new V();
  const b = new V();
  const c = new THREE.Color();
  for (let i = 0; i <= segs; i++) {
    const t = i / segs;
    curve.getPoint(t, p);
    curve.getTangent(t, tan);
    a.crossVectors(tan, normal).normalize();
    b.crossVectors(a, tan).normalize();
    c.copy(from).lerp(to, t);
    for (let s = 0; s < sides; s++) {
      const ang = (s / sides) * Math.PI * 2;
      const x = Math.cos(ang) * wide(t);
      const y = Math.sin(ang) * thick(t);
      pos.push(p.x + a.x * x + b.x * y, p.y + a.y * x + b.y * y, p.z + a.z * x + b.z * y);
      col.push(c.r, c.g, c.b);
    }
  }
  for (let i = 0; i < segs; i++) {
    for (let s = 0; s < sides; s++) {
      const q = i * sides + s;
      const r = i * sides + ((s + 1) % sides);
      idx.push(q, r, q + sides, r, r + sides, q + sides);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

const cloth = (extra: THREE.MeshStandardMaterialParameters = {}): THREE.MeshStandardMaterial =>
  new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, side: THREE.DoubleSide, ...extra });

function mesh(parts: THREE.BufferGeometry[], mat: THREE.Material): THREE.Mesh {
  const m = new THREE.Mesh(mergeGeometries(parts), mat);
  m.castShadow = true;
  return m;
}

/**
 * Fluffy, spiky locks grown out of an existing hair cap, so they fit the skull exactly.
 * Built in the cap's own space; bangs stop above `browY` so the eyes stay visible.
 */
export function hairLocks(cap: THREE.BufferGeometry, browY: number, length: number): THREE.Mesh {
  const rnd = seeded(7);
  const pos = cap.attributes.position;
  const nor = cap.attributes.normal;
  cap.computeBoundingBox();
  const box = cap.boundingBox!;
  const centre = box.getCenter(new V());
  const size = box.getSize(new V());
  const unit = size.x / 0.19; // the reference skull is 19 cm across
  const crown = new V(centre.x, box.max.y, centre.z - size.z * 0.12);
  const roots: THREE.Vector3[] = [];
  const parts: THREE.BufferGeometry[] = [];
  const dark = new THREE.Color(0x6fb4dd);
  const light = new THREE.Color(0xdcf7ff);
  const p = new V();
  const n = new V();
  for (let i = 0; i < pos.count; i++) {
    p.fromBufferAttribute(pos, i);
    n.fromBufferAttribute(nor, i).normalize();
    if (n.dot(new V().subVectors(p, centre).normalize()) < 0.3) continue; // inner side of the cap
    if (roots.some((q) => q.distanceTo(p) < 0.019 * unit)) continue;
    roots.push(p.clone());
    const flow = new V().subVectors(p, crown);
    flow.addScaledVector(n, -flow.dot(n));
    if (flow.lengthSq() < 1e-6) flow.set(0, 0, 1);
    flow.normalize();
    flow.y -= 0.35;
    const dir = flow.addScaledVector(n, 0.3 + rnd() * 0.25)
      .add(new V((rnd() - 0.5) * 0.5, (rnd() - 0.5) * 0.3, (rnd() - 0.5) * 0.5)).normalize();
    const back = p.z < centre.z;
    const len = length * unit * (0.75 + rnd() * 0.55) * (back ? 1.25 : 1);
    const mid = p.clone().addScaledVector(dir, len * 0.55).addScaledVector(n, len * 0.22);
    const tip = p.clone().addScaledVector(dir, len);
    tip.y -= len * 0.22;
    if (tip.z > centre.z + size.z * 0.2 && Math.abs(tip.x - centre.x) < size.x * 0.42) {
      tip.y = Math.max(tip.y, browY + rnd() * 0.012 * unit);
      mid.y = Math.max(mid.y, tip.y);
    }
    const w = (0.017 + rnd() * 0.008) * unit;
    parts.push(taper(
      new THREE.QuadraticBezierCurve3(p.clone().addScaledVector(n, -0.004 * unit), mid, tip), 5, 4,
      (t) => w * (1 - t * t) + 0.0004 * unit, (t) => w * 0.45 * (1 - t) + 0.0003 * unit, n, dark, light,
    ));
  }
  // The loose tuft on top.
  for (let i = 0; i < 3; i++) {
    const a = crown.clone().add(new V((i - 1) * 0.012 * unit, -0.01 * unit, 0.012 * unit));
    const tip = a.clone().add(new V((i - 1) * 0.022 * unit, (0.038 - Math.abs(i - 1) * 0.01) * unit, 0.025 * unit));
    const mid = a.clone().add(new V((i - 1) * 0.006 * unit, 0.04 * unit, 0));
    parts.push(taper(new THREE.QuadraticBezierCurve3(a, mid, tip), 6, 4,
      (t) => 0.009 * unit * (1 - t) + 0.0004 * unit, (t) => 0.004 * unit * (1 - t) + 0.0003 * unit, new V(0, 0, 1), dark, light));
  }
  return mesh(parts, cloth({ roughness: 0.55, emissive: 0x10202c }));
}

const CREAM = new THREE.Color(0xf1e6c9);
const CREAM_SHADE = new THREE.Color(0xc4b48f);

/** A wrinkled roll of cloth around a neck or waist (ellipse rx by rz, tube radius r). */
function roll(rx: number, rz: number, r: number, y: number, tilt: number, phase: number): THREE.BufferGeometry {
  const g = paint(new THREE.TorusGeometry(1, 1, 10, 56), CREAM);
  const p = g.attributes.position;
  const col = g.attributes.color;
  const c = new THREE.Color();
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i);
    const yy = p.getY(i);
    const a = Math.atan2(yy, x);
    const dr = Math.hypot(x, yy) - 1; // -1..1 across the tube
    const up = p.getZ(i);
    const fold = Math.sin(a * 4 + phase + up * 3) * 0.11 + Math.sin(a * 9 + phase) * 0.04;
    const k = 1 + fold + Math.sin(Math.atan2(up, dr) * 5 + a * 3) * 0.14; // creases
    const lx = Math.cos(a) * (rx + dr * r * k * 0.6);
    const lz = Math.sin(a) * (rz + dr * r * k * 0.6);
    p.setXYZ(i, lx, y + up * r * 1.45 * k - lz * tilt, lz);
    c.copy(CREAM).lerp(CREAM_SHADE, THREE.MathUtils.clamp(0.45 - fold * 1.6 - up * 0.3, 0, 1));
    col.setXYZ(i, c.r, c.g, c.b);
  }
  g.computeVertexNormals();
  return g;
}

/** A hanging strip with folds and a torn end. Origin at the knot, hangs down -y. */
export function clothTail(length: number, top: number, bottom: number, seed: number): THREE.Mesh {
  const rnd = seeded(seed);
  const g = paint(new THREE.PlaneGeometry(1, 1, 8, 18), CREAM);
  const p = g.attributes.position;
  const col = g.attributes.color;
  const torn = Array.from({ length: 9 }, () => rnd());
  const c = new THREE.Color();
  for (let i = 0; i < p.count; i++) {
    const u = p.getX(i); // -0.5..0.5
    const v = 0.5 - p.getY(i); // 0 at the knot, 1 at the end
    const w = THREE.MathUtils.lerp(top, bottom, Math.sqrt(v));
    const fold = Math.sin(u * 13 + v * 4 + seed);
    let y = -v * length;
    if (v > 0.97) y += (torn[Math.round((u + 0.5) * 8)] - 0.6) * length * 0.2;
    p.setXYZ(i, u * w + Math.sin(v * 5 + seed) * top * 0.18, y, fold * w * 0.1 + Math.sin(v * 7) * length * 0.025 + v * length * 0.1);
    c.copy(CREAM).lerp(CREAM_SHADE, 0.35 - fold * 0.35);
    col.setXYZ(i, c.r, c.g, c.b);
  }
  g.computeVertexNormals();
  const m = new THREE.Mesh(g, cloth({ emissive: 0x1c1912 }));
  m.castShadow = true;
  return m;
}

function knot(r: number, at: THREE.Vector3): THREE.BufferGeometry {
  const g = paint(new THREE.IcosahedronGeometry(r, 2), CREAM);
  const p = g.attributes.position;
  const v = new V();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    v.multiplyScalar(1 + Math.sin(v.x * 4 / r) * Math.sin(v.y * 3 / r) * 0.07);
    p.setXYZ(i, v.x * 1.15 + at.x, v.y * 0.75 + at.y, v.z * 0.65 + at.z);
  }
  g.computeVertexNormals();
  return g;
}

/** Neck scarf, around the origin at neck height. */
export function scarf(H: number): THREE.Mesh {
  return mesh([
    roll(H * 0.04, H * 0.04, H * 0.012, H * 0.006, 0.22, 0.4),
    roll(H * 0.048, H * 0.049, H * 0.013, -H * 0.007, 0.26, 2.6),
    knot(H * 0.012, new V(H * 0.022, -H * 0.03, H * 0.058)),
  ], cloth({ emissive: 0x1c1912 }));
}

/** Waist sash with its knot on the hip. Around the origin at waist height. */
export function sash(H: number): THREE.Mesh {
  return mesh([
    roll(H * 0.078, H * 0.062, H * 0.01, 0, 0, 1.1),
    roll(H * 0.08, H * 0.064, H * 0.008, -H * 0.015, 0.06, 4),
    knot(H * 0.012, new V(H * 0.042, -H * 0.01, H * 0.068)),
  ], cloth({ emissive: 0x17140e }));
}

/** Shaggy black fur over the shoulders with two short lapels down the chest (stage 4). */
export function furCollar(H: number): THREE.Mesh {
  const rnd = seeded(11);
  const parts: THREE.BufferGeometry[] = [];
  const dark = new THREE.Color(0x0c0c10);
  const tipCol = new THREE.Color(0x44424f);
  const up = new V(0, 1, 0);
  const tuft = (at: THREE.Vector3, out: THREE.Vector3, size: number): void => {
    for (let k = 0; k < 4; k++) {
      const start = at.clone().add(new V(rnd() - 0.5, rnd() - 0.5, rnd() - 0.5).multiplyScalar(H * 0.022));
      const dir = out.clone().add(new V((rnd() - 0.5) * 1.1, -rnd() * 0.9, (rnd() - 0.5) * 1.1)).normalize();
      const len = H * size * (0.7 + rnd() * 0.6);
      const end = start.clone().addScaledVector(dir, len);
      const mid = start.clone().addScaledVector(dir, len * 0.5).addScaledVector(up, len * 0.2);
      parts.push(taper(new THREE.QuadraticBezierCurve3(start, mid, end), 4, 4,
        (t) => H * 0.011 * (1 - t) + H * 0.0004, (t) => H * 0.008 * (1 - t) + H * 0.0003, out, dark, tipCol));
    }
  };
  // Around the back of the neck, out over both shoulders (angle 0 = straight ahead).
  for (let i = 0; i <= 30; i++) {
    const a = Math.PI * 0.3 + (i / 30) * Math.PI * 1.4;
    const out = new V(Math.sin(a), 0.25, Math.cos(a));
    for (const [r, y] of [[0.064, 0.008], [0.102, -0.022]] as const) {
      tuft(new V(Math.sin(a) * H * r * 1.15, H * y, Math.cos(a) * H * r * 0.72 - H * 0.012), out, 0.042);
    }
  }
  for (const side of [-1, 1]) {
    for (let i = 0; i <= 6; i++) {
      const t = i / 6;
      tuft(new V(side * H * (0.082 - t * 0.026), -H * (0.012 + t * 0.085), H * (0.042 + Math.sin(t * Math.PI * 0.7) * 0.026)),
        new V(side * 0.6, 0.1, 0.8), 0.028 - t * 0.012);
    }
  }
  return mesh(parts, cloth({ roughness: 1, emissive: 0x050508 }));
}

/** One half of the long coat below the waist, hanging from the origin: folds plus gold trim. */
export function coatTail(H: number, length: number, mid: number, span: number): THREE.Mesh {
  const at = (a: number, t: number, lift = 0): THREE.Vector3 => {
    const r = H * (0.084 + 0.072 * t) * (1 + Math.sin(a * 13) * 0.07 * t) + lift;
    return new V(Math.sin(a) * r, -length * t * (1 + Math.cos((a - mid) * 2.5) * 0.04 * t), Math.cos(a) * r);
  };
  const outer = new THREE.Color(0x17161d);
  const g = paint(new THREE.PlaneGeometry(1, 1, 24, 10), outer);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const a = mid + p.getX(i) * span;
    const v = at(a, 0.5 - p.getY(i));
    p.setXYZ(i, v.x, v.y, v.z);
  }
  g.computeVertexNormals();
  const gold = new THREE.Color(0xf0bb45);
  const edge = (pts: THREE.Vector3[]): THREE.BufferGeometry => taper(
    new THREE.CatmullRomCurve3(pts), 24, 5, () => H * 0.0036, () => H * 0.0036, new V(0.2, 0.3, 0.93).normalize(), gold, gold,
  );
  const hem = Array.from({ length: 25 }, (_, i) => at(mid - span / 2 + (i / 24) * span, 0.99, H * 0.001));
  const side = (a: number): THREE.Vector3[] => Array.from({ length: 6 }, (_, i) => at(a, i / 5, H * 0.001));
  return mesh([g, edge(hem), edge(side(mid - span / 2)), edge(side(mid + span / 2))], cloth({ roughness: 0.65 }));
}

/**
 * A ribbed bat wing in the XY plane, root at the origin, reaching towards -x. Arm and finger
 * bones with claws, membrane that bellies between them.
 */
export function wing(): THREE.Mesh {
  const at = (x: number, y: number, z = 0): THREE.Vector3 => new V(x, y, z);
  const root = at(0, 0.08);
  const elbow = at(-0.42, 0.5);
  const wrist = at(-0.9, 0.78);
  const tail = at(0, -0.34);
  const tips = BAT_TIPS.map(([x, y]) => at(x * 1.06, y * 1.12));
  const inner = new THREE.Color(0x1b1822);
  const outer = new THREE.Color(0x4a3a52);
  const parts: THREE.BufferGeometry[] = [];
  // Membrane panels, fanned from the wrist; each trailing edge scallops inwards.
  const edges = [...tips, tail];
  for (let i = 0; i < edges.length - 1; i++) {
    const a = edges[i];
    const b = edges[i + 1];
    const scallop = a.clone().add(b).multiplyScalar(0.5).lerp(wrist, 0.3);
    const curve = new THREE.QuadraticBezierCurve3(a, scallop, b);
    const pos: number[] = [];
    const col: number[] = [];
    const idx: number[] = [];
    const q = new V();
    const c = new THREE.Color();
    const N = 10;
    for (let v = 0; v <= N; v++) {
      for (let u = 0; u <= N; u++) {
        curve.getPoint(u / N, q);
        q.lerpVectors(wrist, q, v / N);
        q.z = -Math.sin((Math.PI * u) / N) * Math.sin((Math.PI * 0.85 * v) / N) * 0.11;
        pos.push(q.x, q.y, q.z);
        c.copy(inner).lerp(outer, Math.sin((Math.PI * u) / N) * (v / N));
        col.push(c.r, c.g, c.b);
      }
    }
    for (let v = 0; v < N; v++) {
      for (let u = 0; u < N; u++) {
        const k = v * (N + 1) + u;
        idx.push(k, k + N + 1, k + 1, k + 1, k + N + 1, k + N + 2);
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    g.setIndex(idx);
    g.computeVertexNormals();
    parts.push(g);
  }
  // The panel between the arm and the body.
  const arm = new THREE.BufferGeometry().setFromPoints([wrist, tail, root, wrist, root, elbow]);
  arm.computeVertexNormals();
  parts.push(paint(arm, inner));
  const bone = new THREE.Color(0x3b3644);
  const claw = new THREE.Color(0xb9aeb4);
  const Z = at(0, 0, 1);
  const rod = (a: THREE.Vector3, m: THREE.Vector3, b: THREE.Vector3, r0: number, r1: number): void => {
    parts.push(taper(new THREE.QuadraticBezierCurve3(a, m, b), 10, 6,
      (t) => r0 + (r1 - r0) * t, (t) => r0 + (r1 - r0) * t, Z, bone, bone));
  };
  rod(root, at(-0.24, 0.27, 0.02), elbow, 0.06, 0.042);
  rod(elbow, at(-0.64, 0.7, 0.02), wrist, 0.044, 0.036);
  tips.forEach((tip, i) => {
    const bend = wrist.clone().lerp(tip, 0.5).add(at(i < 2 ? -0.05 : -0.09, i < 2 ? 0.08 : 0.02, 0.01));
    rod(wrist, bend, tip, 0.028, 0.008);
  });
  const hook = (a: THREE.Vector3, m: THREE.Vector3, b: THREE.Vector3): void => {
    parts.push(taper(new THREE.QuadraticBezierCurve3(a, m, b), 6, 5,
      (t) => 0.022 * (1 - t) + 0.001, (t) => 0.022 * (1 - t) + 0.001, Z, bone, claw));
  };
  hook(wrist, at(-0.93, 0.9), at(-0.85, 0.93)); // thumb claw
  return mesh(parts, cloth({ roughness: 0.7, emissive: 0x0d0812 }));
}
