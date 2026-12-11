import * as THREE from 'three';

/** 3-step toon ramp shared by every toon material. */
const ramp = (() => {
  const t = new THREE.DataTexture(new Uint8Array([130, 130, 130, 255, 200, 200, 200, 255, 255, 255, 255, 255]), 3, 1);
  t.minFilter = THREE.NearestFilter;
  t.magFilter = THREE.NearestFilter;
  t.needsUpdate = true;
  return t;
})();

const cache = new Map<string, THREE.Material>();

/** Cached toon material. emissive > 0 makes it glow (and bloom when intensity > 1). */
export function toon(color: number, emissive = 0, intensity = 1): THREE.MeshToonMaterial {
  const key = `t${color}|${emissive}|${intensity}`;
  let m = cache.get(key) as THREE.MeshToonMaterial | undefined;
  if (!m) {
    m = new THREE.MeshToonMaterial({ color, gradientMap: ramp });
    if (emissive) { m.emissive.setHex(emissive); m.emissiveIntensity = intensity; }
    cache.set(key, m);
  }
  return m;
}

/** Unlit glowing material: blooms. k > 1 pushes it over the bloom threshold. */
export function glow(color: number, k = 2, opacity = 1): THREE.MeshBasicMaterial {
  const key = `g${color}|${k}|${opacity}`;
  let m = cache.get(key) as THREE.MeshBasicMaterial | undefined;
  if (!m) {
    m = new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(k), toneMapped: false,
      transparent: opacity < 1, opacity, depthWrite: opacity >= 1 });
    cache.set(key, m);
  }
  return m;
}

export const OUTLINE = new THREE.MeshBasicMaterial({ color: 0x0b0d14, side: THREE.BackSide });

/** Inverted-hull outline: a slightly bigger back-face copy in near-black. */
export function outline(mesh: THREE.Mesh, k = 1.08, mat: THREE.Material = OUTLINE): THREE.Mesh {
  const o = new THREE.Mesh(mesh.geometry, mat);
  o.scale.setScalar(k);
  o.castShadow = false;
  mesh.add(o);
  return o;
}

/** Mesh helper: geometry + material, casts shadows, optional position. */
export function mesh(geo: THREE.BufferGeometry, mat: THREE.Material, x = 0, y = 0, z = 0): THREE.Mesh {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(x, y, z);
  m.castShadow = true;
  return m;
}

// Shared unit geometries: scale the mesh, never allocate new geometry per entity.
export const GEO = {
  sphere: new THREE.SphereGeometry(1, 20, 14),
  sphereLo: new THREE.SphereGeometry(1, 10, 8),
  ico: new THREE.IcosahedronGeometry(1, 0),
  dodeca: new THREE.DodecahedronGeometry(1, 0),
  cone: new THREE.ConeGeometry(1, 1, 10),
  cone4: new THREE.ConeGeometry(1, 1, 4),
  cyl: new THREE.CylinderGeometry(1, 1, 1, 12),
  box: new THREE.BoxGeometry(1, 1, 1),
  torus: new THREE.TorusGeometry(1, 0.08, 6, 40),
  ring: new THREE.RingGeometry(0.85, 1, 48),
  disc: new THREE.CircleGeometry(1, 32),
  plane: new THREE.PlaneGeometry(1, 1),
  octa: new THREE.OctahedronGeometry(1, 0),
};
