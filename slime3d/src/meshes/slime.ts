import * as THREE from 'three';
import { toon, glow, GEO, mesh } from '../render/materials';

/** Radii from the 2D art (slimeArt.ts STAGE_RADII). */
export const STAGE_RADII: Record<1 | 2 | 3 | 4, number> = { 1: 14, 2: 18, 3: 24, 4: 32 };

const STAGES = {
  1: { body: 0x5f9fd6, belly: 0xbde9fa, eye: 0x1c2a3c, rim: 0xcfeaff },
  2: { body: 0x6aa4dc, belly: 0xa8dcf5, eye: 0x0c121a, rim: 0xcfeaff },
  3: { body: 0x5b54c7, belly: 0x8e88e0, eye: 0xffb627, rim: 0xb388ff },
  4: { body: 0x4a2b8a, belly: 0x7b5cd6, eye: 0xffd166, rim: 0xffd166 },
} as const;

/** Shared jelly uniforms: one time value drives every slime material. */
const U = { uTime: { value: 0 }, uAmp: { value: 1 } };

/**
 * Jelly material: toon shading + vertex wobble + fresnel rim, slightly translucent so the
 * gulped target is visible inside the body. NaN-safe: pow() guarded with max().
 */
export function jelly(color: number, rim: number, rimK = 0.9, wobble = 1): THREE.MeshPhysicalMaterial {
  // Glossy wet jelly: clearcoat + sheen, slightly see-through so swallowed prey shows inside.
  const m = new THREE.MeshPhysicalMaterial({ color, roughness: 0.18, metalness: 0, clearcoat: 1, clearcoatRoughness: 0.08,
    sheen: 0.6, sheenColor: new THREE.Color(rim), transparent: true, opacity: 0.84 });
  const uRim = { value: new THREE.Color(rim) };
  m.customProgramCacheKey = () => `jelly${rimK}|${wobble}`;
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uTime = U.uTime;
    sh.uniforms.uAmp = U.uAmp;
    sh.uniforms.uRim = uRim;
    sh.vertexShader = 'uniform float uTime;\nuniform float uAmp;\n' + sh.vertexShader.replace('#include <begin_vertex>',
      `#include <begin_vertex>
       float w = (sin(position.y * 5.0 + uTime * 7.0) * 0.045 + sin(position.x * 4.0 + position.z * 3.0 + uTime * 5.0) * 0.035) * ${wobble.toFixed(3)};
       transformed += normal * w * uAmp;`);
    sh.fragmentShader = 'uniform vec3 uRim;\n' + sh.fragmentShader.replace('#include <opaque_fragment>',
      `float rimK = 1.0 - abs(dot(normalize(normal + vec3(1e-5)), normalize(vViewPosition + vec3(1e-5))));
       outgoingLight += uRim * pow(max(0.0001, rimK), 2.2) * ${rimK.toFixed(3)};
       #include <opaque_fragment>`);
  };
  return m;
}

/**
 * Dome body from the stage 1/2 design sheets: a flat-bottomed jelly drop with gently rounded
 * sides, a tucked-under base and a soft crown. Unit radius, base at y = 0, height DOME_H.
 */
const DOME_H = 0.78;
const PROFILE: THREE.Vector2[] = (() => {
  const pts = [new THREE.Vector2(0.001, 0), new THREE.Vector2(0.78, 0), new THREE.Vector2(0.9, 0.012), new THREE.Vector2(0.965, 0.04)];
  const n = 2.5;
  for (let i = 0; i <= 28; i++) {
    const t = (i / 28) * (Math.PI / 2);
    const x = Math.pow(Math.cos(t), 2 / n);
    const y = 0.07 + (DOME_H - 0.07) * Math.pow(Math.sin(t), 2 / n);
    pts.push(new THREE.Vector2(Math.max(0.001, x * 0.995 + 0.005 * Math.cos(t)), y));
  }
  return pts;
})();
const DOME = new THREE.LatheGeometry(PROFILE, 56); // Lathe's own normals: no zero-length ones at the poles

/** Body radius at height y (unit space). */
function radiusAt(y: number): number {
  for (let i = 1; i < PROFILE.length; i++) {
    const a = PROFILE[i - 1];
    const b = PROFILE[i];
    if (y >= a.y && y <= b.y) return a.x + (b.x - a.x) * ((y - a.y) / Math.max(1e-6, b.y - a.y));
  }
  return 0;
}
/** Height of the dome surface above radius x (unit space). */
function heightAt(x: number): number {
  for (let i = PROFILE.length - 1; i > 0; i--) {
    const a = PROFILE[i];
    const b = PROFILE[i - 1];
    if (x >= a.x && x <= b.x) return a.y + (b.y - a.y) * ((x - a.x) / Math.max(1e-6, b.x - a.x));
  }
  return 0;
}
/** Put a face decal on the dome surface at (x, y), facing outward. */
function onSurface(o: THREE.Object3D, x: number, y: number, out = 0.012): THREE.Object3D {
  const R = radiusAt(y);
  const z = Math.sqrt(Math.max(0, R * R - x * x));
  const ang = Math.atan2(x, z);
  o.position.set(Math.sin(ang) * (R + out), y, Math.cos(ang) * (R + out));
  o.rotation.order = 'YXZ';
  o.rotation.y = ang;
  // Tilt back to follow the dome's slope.
  const dR = radiusAt(Math.min(DOME_H, y + 0.02)) - R;
  o.rotation.x = -Math.atan2(-dR, 0.02) * 0.9 + (dR < 0 ? 0 : 0);
  return o;
}
/** Thin curved line: a torus arc centred on its top (up = true) or its bottom. */
function arcLine(radius: number, tube: number, arc: number, up: boolean, mat: THREE.Material): THREE.Mesh {
  const m = new THREE.Mesh(new THREE.TorusGeometry(radius, tube, 6, 20, arc), mat);
  m.rotation.z = (up ? Math.PI / 2 : -Math.PI / 2) - arc / 2;
  const g = new THREE.Group();
  g.add(m);
  m.position.y = up ? -radius : radius;
  return g as unknown as THREE.Mesh;
}

const SCARF = new THREE.MeshStandardMaterial({ color: 0xefe4c8, roughness: 0.88, side: THREE.DoubleSide, emissive: 0x4a4234 });
/** Scarf tail: a tapered ribbon with a torn, jagged end (unit length along -y). */
function tail(len: number, w: number): THREE.BufferGeometry {
  const sh = new THREE.Shape();
  sh.moveTo(-w / 2, 0);
  sh.lineTo(w / 2, 0);
  sh.lineTo(w * 0.42, -len * 0.82);
  const teeth = 5;
  for (let i = 0; i <= teeth; i++) {
    const x = w * 0.42 - (i / teeth) * w * 0.84;
    sh.lineTo(x, -len * (i % 2 ? 0.86 : 1) - (i % 3) * 0.02);
  }
  sh.lineTo(-w / 2, 0);
  const g = new THREE.ShapeGeometry(sh, 4);
  // Gentle twist so the ribbon reads as cloth, not paper.
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) { const y = p.getY(i); p.setZ(i, Math.sin(-y * 4) * 0.04 + p.getX(i) * -y * 0.25); }
  return g;
}

/** The stage 2 scarf: a wrinkled band around the lower dome, knotted at the front, two torn tails. */
function scarf(): { group: THREE.Group; tails: THREE.Object3D[] } {
  const group = new THREE.Group();
  const y0 = 0.1;
  const y1 = 0.3;
  const prof: THREE.Vector2[] = [];
  for (let i = 0; i <= 8; i++) {
    const y = y0 + ((y1 - y0) * i) / 8;
    prof.push(new THREE.Vector2(radiusAt(y) * 1.03 + 0.012 + Math.sin((i / 8) * Math.PI) * 0.035, y));
  }
  const band = new THREE.LatheGeometry(prof, 64);
  const p = band.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const a = Math.atan2(p.getX(i), p.getZ(i));
    const k = 1 + Math.sin(a * 13 + p.getY(i) * 20) * 0.012 + Math.sin(a * 5) * 0.008;
    p.setX(i, p.getX(i) * k);
    p.setZ(i, p.getZ(i) * k);
  }
  band.computeVertexNormals();
  const bandM = new THREE.Mesh(band, SCARF);
  group.add(bandM);
  const ym = (y0 + y1) / 2;
  const front = radiusAt(ym) + 0.06;
  // Knot: a fat squashed bun with two small loops.
  const knot = new THREE.Mesh(new THREE.SphereGeometry(0.1, 16, 12), SCARF);
  knot.scale.set(1.1, 0.95, 0.75);
  knot.position.set(0.12, ym, front * 0.97);
  group.add(knot);
  for (const sx of [-1, 1]) {
    const loop = new THREE.Mesh(new THREE.TorusGeometry(0.06, 0.03, 8, 14), SCARF);
    loop.position.set(0.12 + sx * 0.09, ym + 0.01, front * 0.95);
    loop.rotation.set(0.3, sx * 0.5, sx * 0.9);
    group.add(loop);
  }
  const tails: THREE.Object3D[] = [];
  for (const [i, len] of [[0, 0.62], [1, 0.48]] as const) {
    const t = new THREE.Mesh(tail(len, 0.15), SCARF);
    const pivot = new THREE.Group();
    pivot.position.set(0.18 + i * 0.04, ym, front * 0.9);
    pivot.rotation.set(0.25, 0.6 + i * 0.3, 1.15 + i * 0.25); // trailing off to the side
    pivot.add(t);
    group.add(pivot);
    tails.push(pivot);
  }
  return { group, tails };
}

const JELLY = {
  1: jelly(STAGES[1].body, STAGES[1].rim, 0.5, 0.35), 2: jelly(STAGES[2].body, STAGES[2].rim, 0.5, 0.35),
  3: jelly(STAGES[3].body, STAGES[3].rim), 4: jelly(STAGES[4].body, STAGES[4].rim),
};

/** Wing outline from 2D slimeArt.ts drawWing (units of r), extruded thin. */
export const WING = (() => {
  const pts: Array<[number, number]> = [[-0.2, -0.2], [-0.7, -0.7], [-1.1, -0.95], [-1.6, -0.9], [-1.4, -0.6],
    [-1.45, -0.35], [-1.15, -0.3], [-1.1, -0.05], [-0.75, -0.02], [-0.5, 0.15], [-0.2, 0.05]];
  const shape = new THREE.Shape(pts.map(([x, y]) => new THREE.Vector2(x, -y)));
  return new THREE.ExtrudeGeometry(shape, { depth: 0.06, bevelEnabled: false });
})();

export class SlimeMesh {
  readonly root = new THREE.Group();   // position + yaw
  readonly body: THREE.Mesh;
  /** Things being swallowed sit here, inside the jelly. */
  readonly inner = new THREE.Group();
  private face = new THREE.Group();     // eyes, blush, accessories: scale with the body
  private extras: THREE.Object3D[] = [];
  private wings: THREE.Mesh[] = [];
  private orbit = new THREE.Group();
  private aura: THREE.Mesh;
  stage: 1 | 2 | 3 | 4 = 1;
  private wob = 0;
  private xray: THREE.Mesh;
  private tails: THREE.Object3D[] = [];
  private deco = new THREE.Group();

  constructor() {
    this.body = mesh(DOME, JELLY[1]);
    this.body.receiveShadow = false; // see-through jelly: self-shadow shows as stair-step acne
    this.aura = new THREE.Mesh(GEO.ring, glow(0x7b61ff, 1.6, 0.7));
    this.aura.rotation.x = -Math.PI / 2;
    // X-ray silhouette: drawn last, only where something is in front, so trees never hide the player.
    this.xray = new THREE.Mesh(this.body.geometry, new THREE.MeshBasicMaterial({ color: 0x9fe8ff, transparent: true, opacity: 0.22, depthFunc: THREE.GreaterDepth, depthWrite: false }));
    this.xray.scale.setScalar(1.04); // a shell just outside the jelly: never passes over its own surface
    this.xray.renderOrder = 999;
    this.body.add(this.xray);
    this.root.add(this.body, this.face, this.inner, this.aura, this.orbit);
    this.face.add(this.deco);
    this.setStage(1);
  }

  get radius(): number { return STAGE_RADII[this.stage]; }

  setStage(stage: 1 | 2 | 3 | 4): void {
    this.stage = stage;
    const r = STAGE_RADII[stage];
    const c = STAGES[stage];
    this.body.material = JELLY[stage];
    (this.xray.material as THREE.MeshBasicMaterial).color.setHex(c.rim);
    for (const o of this.extras) this.face.remove(o);
    this.extras = [];
    this.wings = [];
    this.tails = [];
    this.deco.clear();
    this.deco.scale.setScalar(r);
    this.orbit.clear();
    const add = <T extends THREE.Object3D>(o: T): T => { this.extras.push(o); this.face.add(o); return o; };

    // Stages 1-2 follow the design sheets (unit space in deco, scaled by r).
    if (stage <= 2) {
      const d = this.deco;
      const ink = new THREE.MeshBasicMaterial({ color: c.eye });
      // Two glossy highlights, upper left.
      const shine = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.95 });
      for (const [x, y, s] of [[-0.42, 0.6, 0.055], [-0.28, 0.66, 0.04]] as const) {
        const g = new THREE.Mesh(GEO.sphereLo, shine);
        g.scale.setScalar(s);
        d.add(onSurface(g, x, y, 0.035));
      }
      if (stage === 1) {
        // Sleepy closed eyes: soft upward arcs, no mouth.
        for (const sx of [-1, 1]) d.add(onSurface(arcLine(0.16, 0.012, 1.5, true, ink), sx * 0.3, 0.47, 0.045));
      } else {
        // Dot eyes, a small smile.
        for (const sx of [-1, 1]) {
          const eye = new THREE.Mesh(GEO.sphere, ink);
          eye.scale.set(0.045, 0.055, 0.025);
          d.add(onSurface(eye, sx * 0.28, 0.45, 0.04));
        }
        d.add(onSurface(arcLine(0.09, 0.009, 1.6, false, ink), 0, 0.39, 0.045));
        // Ivory horns near the crown, leaning out.
        const hornMat = new THREE.MeshStandardMaterial({ color: 0xece1c6, roughness: 0.45 });
        for (const sx of [-1, 1]) {
          const x = sx * 0.4;
          const horn = new THREE.Mesh(new THREE.ConeGeometry(0.075, 0.24, 12).translate(0, 0.1, 0), hornMat);
          horn.position.set(x, heightAt(Math.abs(x)) - 0.03, 0.05);
          horn.rotation.z = -sx * 0.38;
          horn.rotation.x = -0.12;
          horn.castShadow = true;
          d.add(horn);
        }
        const sc = scarf();
        d.add(sc.group);
        this.tails = sc.tails;
      }
      this.aura.visible = false;
      return;
    }
    // Belly highlight + eyes (glint), on the front (+z faces the camera at yaw 0).
    add(mesh(GEO.sphere, toon(c.belly), 0, 0.55 * r, 0.55 * r)).scale.set(0.55 * r, 0.3 * r, 0.3 * r);
    for (const sx of [-1, 1]) {
      const eyeMat = stage >= 3 ? glow(c.eye, 1.8) : toon(c.eye);
      add(mesh(GEO.sphere, eyeMat, sx * 0.34 * r, 1.0 * r, 0.82 * r)).scale.setScalar(0.14 * r);
      add(mesh(GEO.sphereLo, glow(0xffffff, 1.2), sx * 0.34 * r + 0.05 * r, 1.06 * r, 0.94 * r)).scale.setScalar(0.045 * r);
      if (stage <= 2) {
        const blush = mesh(GEO.disc, glow(0xffa8b8, 0.9, 0.75), sx * 0.6 * r, 0.82 * r, 0.8 * r);
        blush.rotation.y = sx * 0.6;
        blush.scale.set(0.12 * r, 0.07 * r, 1);
        add(blush);
      }
    }
    if (stage === 2) {
      add(mesh(GEO.cyl, toon(0x2e7d32), 0, 1.85 * r, 0)).scale.set(0.04 * r, 0.35 * r, 0.04 * r);
      const leaf = mesh(GEO.sphere, toon(0x4caf50), 0.15 * r, 2.05 * r, 0);
      leaf.scale.set(0.28 * r, 0.08 * r, 0.14 * r);
      leaf.rotation.z = -0.5;
      add(leaf);
    }
    if (stage === 3) {
      add(mesh(GEO.cone, toon(0xe8e0f0), 0, 1.95 * r, 0)).scale.set(0.16 * r, 0.4 * r, 0.16 * r);
    }
    if (stage === 4) {
      const crown = mesh(GEO.cyl, glow(0xffc93c, 1.3), 0, 1.78 * r, 0);
      crown.scale.set(0.3 * r, 0.12 * r, 0.3 * r);
      add(crown);
      for (let i = 0; i < 5; i++) {
        const a = (i / 5) * Math.PI * 2;
        const spike = mesh(GEO.cone, glow(0xffc93c, 1.5), Math.cos(a) * 0.26 * r, 1.98 * r, Math.sin(a) * 0.26 * r);
        spike.scale.set(0.06 * r, 0.22 * r, 0.06 * r);
        add(spike);
      }
      for (const side of [-1, 1]) {
        const w = mesh(WING, toon(0x2e1a5e), 0, 1.1 * r, -0.4 * r);
        w.scale.set(-side * r, r, r);
        this.wings.push(w);
        add(w);
      }
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2;
        const p = new THREE.Mesh(GEO.sphereLo, glow(0xffd166, 2.2));
        p.position.set(Math.cos(a) * 1.6 * r, 0.9 * r, Math.sin(a) * 1.6 * r);
        p.scale.setScalar(0.06 * r);
        this.orbit.add(p);
      }
    }
    this.aura.visible = stage >= 3;
    this.aura.material = glow(stage === 4 ? 0xffd166 : 0x7b61ff, 1.6, 0.7);
    this.aura.scale.setScalar(1.45 * r);
    this.aura.position.y = 1.5;
  }

  /**
   * speed01: 0 idle .. 1 full run. stretch: 0..1 gulp stretch. yaw: facing in radians.
   * Squash and stretch: hop while moving, slow breathing idle, long stretch on gulp.
   */
  update(dt: number, timeMs: number, speed01: number, stretch: number): void {
    U.uTime.value = timeMs / 1000;
    U.uAmp.value = Math.max(0.3, 0.6 + speed01 * 0.8 + stretch);
    this.wob += dt * (speed01 > 0.1 ? 0.018 : 0.004);
    const amp = speed01 > 0.1 ? 0.1 : 0.03;
    const w = Math.sin(this.wob) * amp;
    const r = this.radius;
    const sx = (1 + w) * (1 - 0.25 * stretch);
    const sy = (1 - w) * (1 + 0.45 * stretch);
    this.body.scale.set(r * sx, r * sy, r * sx);
    this.body.position.y = 0;
    this.face.scale.set(sx, sy, sx);
    this.inner.position.y = r * 0.4 * sy;
    // Scarf tails trail and flutter, more when moving.
    for (let i = 0; i < this.tails.length; i++) {
      const f = Math.sin(timeMs * (0.006 + speed01 * 0.01) + i * 1.7);
      this.tails[i].rotation.z = 1.15 + i * 0.25 + f * (0.08 + speed01 * 0.18) + speed01 * 0.2;
      this.tails[i].rotation.x = 0.25 + f * 0.1 + speed01 * 0.5;
    }
    for (const wg of this.wings) wg.rotation.y = Math.sin(timeMs * 0.004) * 0.35 * (wg.scale.x > 0 ? 1 : -1);
    this.orbit.rotation.y = timeMs * 0.0012;
    if (this.aura.visible) {
      const k = 1 + 0.08 * Math.sin(timeMs * 0.004);
      this.aura.scale.setScalar(1.45 * r * k);
    }
  }
}
