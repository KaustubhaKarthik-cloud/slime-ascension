import * as THREE from 'three';
import { toon, glow, GEO, mesh } from '../render/materials';

/** Radii from the 2D art (slimeArt.ts STAGE_RADII). */
export const STAGE_RADII: Record<1 | 2 | 3 | 4, number> = { 1: 14, 2: 18, 3: 24, 4: 32 };

const STAGES = {
  1: { body: 0x7ed6f2, belly: 0xbde9fa, eye: 0x0f3552, rim: 0x9fe8ff },
  2: { body: 0x4fb3e8, belly: 0xa8dcf5, eye: 0x0f3552, rim: 0x9fe8ff },
  3: { body: 0x5b54c7, belly: 0x8e88e0, eye: 0xffb627, rim: 0xb388ff },
  4: { body: 0x4a2b8a, belly: 0x7b5cd6, eye: 0xffd166, rim: 0xffd166 },
} as const;

/** Shared jelly uniforms: one time value drives every slime material. */
const U = { uTime: { value: 0 }, uAmp: { value: 1 } };

/**
 * Jelly material: toon shading + vertex wobble + fresnel rim, slightly translucent so the
 * gulped target is visible inside the body. NaN-safe: pow() guarded with max().
 */
export function jelly(color: number, rim: number): THREE.MeshPhysicalMaterial {
  // Glossy wet jelly: clearcoat + sheen, slightly see-through so swallowed prey shows inside.
  const m = new THREE.MeshPhysicalMaterial({ color, roughness: 0.18, metalness: 0, clearcoat: 1, clearcoatRoughness: 0.08,
    sheen: 0.6, sheenColor: new THREE.Color(rim), transparent: true, opacity: 0.84 });
  const uRim = { value: new THREE.Color(rim) };
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uTime = U.uTime;
    sh.uniforms.uAmp = U.uAmp;
    sh.uniforms.uRim = uRim;
    sh.vertexShader = 'uniform float uTime;\nuniform float uAmp;\n' + sh.vertexShader.replace('#include <begin_vertex>',
      `#include <begin_vertex>
       float w = sin(position.y * 5.0 + uTime * 7.0) * 0.045 + sin(position.x * 4.0 + position.z * 3.0 + uTime * 5.0) * 0.035;
       transformed += normal * w * uAmp;`);
    sh.fragmentShader = 'uniform vec3 uRim;\n' + sh.fragmentShader.replace('#include <opaque_fragment>',
      `float rimK = 1.0 - abs(dot(normalize(normal + vec3(1e-5)), normalize(vViewPosition + vec3(1e-5))));
       outgoingLight += uRim * pow(max(0.0001, rimK), 2.2) * 0.9;
       #include <opaque_fragment>`);
  };
  return m;
}

const JELLY = {
  1: jelly(STAGES[1].body, STAGES[1].rim), 2: jelly(STAGES[2].body, STAGES[2].rim),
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

  constructor() {
    this.body = mesh(new THREE.SphereGeometry(1, 40, 28), JELLY[1]);
    this.aura = new THREE.Mesh(GEO.ring, glow(0x7b61ff, 1.6, 0.7));
    this.aura.rotation.x = -Math.PI / 2;
    // X-ray silhouette: drawn last without depth test, so trees never hide the player.
    this.xray = new THREE.Mesh(this.body.geometry, new THREE.MeshBasicMaterial({ color: 0x9fe8ff, transparent: true, opacity: 0.22, depthTest: false, depthWrite: false }));
    this.xray.renderOrder = 999;
    this.body.add(this.xray);
    this.root.add(this.body, this.face, this.inner, this.aura, this.orbit);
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
    this.orbit.clear();
    const add = <T extends THREE.Object3D>(o: T): T => { this.extras.push(o); this.face.add(o); return o; };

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
    U.uAmp.value = 0.6 + speed01 * 0.8 + stretch;
    this.wob += dt * (speed01 > 0.1 ? 0.018 : 0.004);
    const amp = speed01 > 0.1 ? 0.1 : 0.03;
    const w = Math.sin(this.wob) * amp;
    const r = this.radius;
    const sx = (1 + w) * (1 - 0.25 * stretch);
    const sy = (1 - w) * (1 + 0.45 * stretch);
    this.body.scale.set(r * sx, r * 0.9 * sy, r * sx);
    this.body.position.y = r * 0.9 * sy;
    this.face.scale.set(sx, sy, sx);
    this.inner.position.y = r * 0.9 * sy;
    for (const wg of this.wings) wg.rotation.y = Math.sin(timeMs * 0.004) * 0.35 * (wg.scale.x > 0 ? 1 : -1);
    this.orbit.rotation.y = timeMs * 0.0012;
    if (this.aura.visible) {
      const k = 1 + 0.08 * Math.sin(timeMs * 0.004);
      this.aura.scale.setScalar(1.45 * r * k);
    }
  }
}
