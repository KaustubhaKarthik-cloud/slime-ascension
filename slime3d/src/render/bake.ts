import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

/**
 * One draw call per group and material: merge a group's rigid pieces (creature joints, huts, rocks). Meshes that animate on
 * their own (listed in `keep`) or carry a hit outline stay separate.
 */
export function bake(root: THREE.Object3D, keep: Set<THREE.Object3D>): void {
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
