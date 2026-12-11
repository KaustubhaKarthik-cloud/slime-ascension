import * as THREE from 'three';
import { toon, glow, GEO, mesh, outline } from '../render/materials';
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
    g.add(new Model('puglin', r * 2.7, named ? { glow: 0xffc040, glowI: 0.6, roughness: 0.6 } : { roughness: 0.6 }).auto().obj);
    return g;
  }
  if (hasModel('goblin')) {
    g.add(new Model('goblin', r * 2.4, named ? { tint: 0xa8b080, glow: 0xffc040, glowI: 1.1 } : { tint: 0x9aa480 }).auto().obj);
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
    const m = new Model('orc', r * 3.7, named ? { glow: 0xffc040, glowI: 0.5, roughness: 0.65, plainEyes: true } : { roughness: 0.65, plainEyes: true });
    for (const k of ['fitLegs', 'fitBoots', 'fitBelts', 'fitBracer'] as const) wearOn(m, k, tex('hero/outfit/ogre.jpg'));
    m.obj.traverse((o) => {
      const sk = o as THREE.SkinnedMesh;
      if (sk.isSkinnedMesh && /Orc_Male_Body/.test(sk.name)) jellyArm(sk, sk.material as THREE.MeshStandardMaterial, true, false);
    });
    g.add(m.auto().obj);
    return g;
  }
  if (hasModel('ogre')) {
    g.add(new Model('ogre', r * 2.5, named ? { tint: 0xa89478, glow: 0xffc040, glowI: 1.1 } : { tint: 0xa39684 }).auto().obj);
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
  part(g, GEO.sphereLo, glow(0xd8ffb0, 2.4), 0, 15, 0, 2.6, 2.6, 2.6);
  const halo = new THREE.Mesh(GEO.disc, glow(0xb6ff8a, 1.2, 0.35));
  halo.rotation.x = -Math.PI / 2;
  halo.position.y = 0.8;
  halo.scale.setScalar(16);
  g.add(halo);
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

/** The Old Dragon: a huge sleeping silhouette with one eye that opens. */
export function dragon(r: number): { root: THREE.Group; eye: THREE.Mesh; lid: THREE.Mesh; model?: Model } {
  const g = new THREE.Group();
  if (hasModel('dragon')) {
    // Asleep: the death clip held on its last frame lies it down; waking releases it into its hover.
    const model = new Model('dragon', r * 1.25, { tint: 0x3a4058, glow: 0xffb040, glowI: 1.2, roughness: 0.6 }).auto(false);
    model.obj.rotation.y = -Math.PI / 2; // head toward the barrier (-x)
    model.play('death', 4);
    g.add(model.obj);
    const hidden = (): THREE.Mesh => { const m = new THREE.Mesh(); m.visible = false; g.add(m); return m; };
    return { root: g, eye: hidden(), lid: hidden(), model };
  }
  const dark = toon(0x1a1f2c);
  const edge = toon(0x46536e);
  part(g, GEO.sphere, dark, 0, 0.45 * r, 0, 0.85 * r, 0.5 * r, 0.6 * r);
  part(g, GEO.sphere, dark, 0.65 * r, 0.2 * r, 0.45 * r, 0.5 * r, 0.22 * r, 0.25 * r);
  const wing = part(g, GEO.cone4, dark, 0.1 * r, 0.85 * r, -0.1 * r, 0.6 * r, 0.7 * r, 0.25 * r);
  wing.rotation.set(0.2, 0.3, -0.5);
  part(g, GEO.sphere, dark, -0.75 * r, 0.25 * r, 0.15 * r, 0.42 * r, 0.24 * r, 0.26 * r);
  part(g, GEO.sphere, dark, -1.1 * r, 0.2 * r, 0.2 * r, 0.32 * r, 0.18 * r, 0.22 * r);
  for (let i = 0; i < 6; i++) part(g, GEO.cone, edge, (-0.5 + i * 0.2) * r, (0.92 - Math.abs(i - 2.5) * 0.04) * r, 0, 0.05 * r, 0.16 * r, 0.05 * r);
  for (const sx of [-1, 1]) part(g, GEO.cone, edge, -1.15 * r, 0.42 * r, (0.2 + sx * 0.1) * r, 0.04 * r, 0.18 * r, 0.04 * r).rotation.z = 0.6;
  const eye = part(g, GEO.sphere, glow(0xffd166, 2.4), -1.05 * r, 0.3 * r, 0.38 * r, 0.06 * r, 0.035 * r, 0.03 * r);
  const lid = part(g, GEO.sphere, toon(0x46536e), -1.05 * r, 0.3 * r, 0.385 * r, 0.065 * r, 0.04 * r, 0.03 * r);
  return { root: g, eye, lid };
}
