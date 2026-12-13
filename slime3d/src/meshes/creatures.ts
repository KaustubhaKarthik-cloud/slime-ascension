import * as THREE from 'three';
import { toon, glow, GEO, mesh, outline } from '../render/materials';
import { halo } from '../render/glow';
import { Model, hasModel } from '../render/models';
import { wearOn, jellyArm } from './hero';
import { tex } from './enemies';

function part(parent: THREE.Object3D, geo: THREE.BufferGeometry, mat: THREE.Material,
  x: number, y: number, z: number, sx: number, sy: number, sz: number): THREE.Mesh {
  const m = mesh(geo, mat, x, y, z);
  m.scale.set(sx, sy, sz);
  parent.add(m);
  return m;
}

export const GOBLIN_R = 14;
export const OGRE_R = 22;

/** Goblin; named = brighter, red scarf, gold eyes (one accessory). */
export function goblin(named: boolean): THREE.Group {
  const r = GOBLIN_R;
  const g = new THREE.Group();
  if (hasModel('puglin') && hasModel('heroAnims')) {
    // Puglin (Quaternius Bestiary): a pig-nosed goblin with a stick; named ones glow gold.
    g.add(new Model('puglin', r * 2.7, named ? { glow: 0xffc040, glowI: 0.12, roughness: 0.6 } : { roughness: 0.6 }).auto().obj);
    return g;
  }
  if (hasModel('goblin')) {
    g.add(new Model('goblin', r * 2.4, named ? { tint: 0xa8b080, glow: 0xffc040, glowI: 0.15 } : { tint: 0x9aa480 }).auto().obj);
    return g;
  }
  const body = part(g, GEO.sphere, toon(named ? 0x5fbf4a : 0x6f9a52), 0, 0.85 * r, 0, 0.8 * r, 0.85 * r, 0.75 * r);
  outline(body);
  for (const sx of [-1, 1]) {
    const ear = part(g, GEO.cone, toon(named ? 0x5fbf4a : 0x6f9a52), sx * 0.85 * r, 1.25 * r, 0, 0.18 * r, 0.7 * r, 0.12 * r);
    ear.rotation.z = -sx * 1.1;
    part(g, GEO.sphereLo, named ? glow(0xffc93c, 1.6) : toon(0xf2f2a0), sx * 0.3 * r, 1.05 * r, 0.62 * r, 0.14 * r, 0.14 * r, 0.1 * r);
  }
  if (named) part(g, GEO.torus, toon(0xd62828), 0, 0.55 * r, 0, 0.75 * r, 0.75 * r, 2.4 * r).rotation.x = Math.PI / 2;
  return g;
}

export function ogre(named: boolean): THREE.Group {
  const r = OGRE_R;
  const g = new THREE.Group();
  if (hasModel('orc') && hasModel('heroAnims')) {
    // A hulking orc (Quaternius Fantasy Races) in leather and boots.
    const m = new Model('orc', r * 3.7, named ? { glow: 0xffc040, glowI: 0.1, roughness: 0.65, plainEyes: true } : { roughness: 0.65, plainEyes: true });
    for (const k of ['fitLegs', 'fitBoots', 'fitBelts', 'fitBracer'] as const) wearOn(m, k, tex('hero/outfit/ogre.jpg'));
    m.obj.traverse((o) => {
      const sk = o as THREE.SkinnedMesh;
      if (sk.isSkinnedMesh && /Orc_Male_Body/.test(sk.name)) jellyArm(sk, sk.material as THREE.MeshStandardMaterial, true, false);
    });
    m.obj.scale.set(1.4, 1, 1.35); // hulking, not just tall
    g.add(m.auto().obj);
    return g;
  }
  if (hasModel('ogre')) {
    g.add(new Model('ogre', r * 2.5, named ? { tint: 0xa89478, glow: 0xffc040, glowI: 0.15 } : { tint: 0xa39684 }).auto().obj);
    return g;
  }
  const body = part(g, GEO.sphere, toon(named ? 0xc98a52 : 0xa87850), 0, 0.95 * r, 0, 0.95 * r, 0.95 * r, 0.85 * r);
  outline(body);
  for (const sx of [-1, 1]) {
    part(g, GEO.cone, toon(0xe8e0d0), sx * 0.45 * r, 1.95 * r, 0, 0.12 * r, 0.5 * r, 0.12 * r).rotation.z = -sx * 0.4;
    part(g, GEO.sphereLo, toon(0x3a2a1a), sx * 0.3 * r, 1.25 * r, 0.75 * r, 0.1 * r, 0.1 * r, 0.08 * r);
    part(g, GEO.cone, toon(0xf0f0f0), sx * 0.25 * r, 0.75 * r, 0.8 * r, 0.06 * r, 0.2 * r, 0.06 * r);
  }
  if (named) part(g, GEO.torus, glow(0xffc93c, 1.2), 0, 1.55 * r, 0, 0.7 * r, 0.7 * r, 2 * r).rotation.x = Math.PI / 2;
  return g;
}

/** Glowing herb: the first gulp of the game. */
export function herb(): THREE.Group {
  const g = new THREE.Group();
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2;
    const leaf = part(g, GEO.sphere, toon(i === 0 ? 0x4caf50 : 0x2e7d32), Math.cos(a) * 3, 7, Math.sin(a) * 3, 3.5, 8, 1.6);
    leaf.rotation.set(Math.sin(a) * 0.5, a, -Math.cos(a) * 0.5);
  }
  part(g, GEO.sphereLo, glow(0xf2ffe0, 2), 0, 15, 0, 1.6, 1.6, 1.6);
  const bud = halo(0x9dff6a, 17);
  bud.position.y = 15;
  g.add(bud);
  const pool = new THREE.Mesh(GEO.disc, glow(0xb6ff8a, 1.2, 0.22));
  pool.rotation.x = -Math.PI / 2;
  pool.position.y = 0.8;
  pool.scale.setScalar(13);
  g.add(pool);
  return g;
}

export function manaCrystal(): THREE.Group {
  const g = new THREE.Group();
  part(g, GEO.octa, glow(0x6fd3ff, 1.9), 0, 12, 0, 5, 11, 5);
  part(g, GEO.octa, glow(0x2e7fd9, 1.2), 5, 6, 2, 2.6, 6, 2.6).rotation.z = -0.4;
  const halo = new THREE.Mesh(GEO.disc, glow(0x6fd3ff, 1.1, 0.3));
  halo.rotation.x = -Math.PI / 2;
  halo.position.y = 0.8;
  halo.scale.setScalar(15);
  g.add(halo);
  return g;
}
