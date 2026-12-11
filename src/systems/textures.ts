import Phaser from 'phaser';
import { STAGE_RADII, drawSlimeStage1, drawSlimeStage2, drawSlimeStage3, drawSlimeStage4 } from '../art/slimeArt';
import {
  drawCaveSpider, drawCaveLizard, drawFlameWolf, drawWolfPackLeader, drawStormEagle,
  drawHumanSoldier, drawHumanCaptain,
} from '../art/enemyArt';
import {
  drawCaveFloor, drawForestFloor, buildCaveLayout, buildForestLayout,
  drawCrystalCluster, drawStalagmite, drawPool, drawRock, drawTree, drawBurntTree, drawBush,
  drawFlowerCluster, drawGrassTuft, drawBoulder, type LayoutItem, type LayoutKind,
} from '../art/zoneArt';
import { drawGoblin, drawOgre, drawHerb, drawManaCrystal, drawDragon, drawDragonEye } from '../art/creatureArt';
import { drawCamp, drawVillage, drawTown } from './village';
import { SPECIES, type Species } from '../data/enemies';
import { VILLAGE, WORLD, ZONES } from '../data/zones';

type G = Phaser.GameObjects.Graphics;

export const SLIME_DRAW = [drawSlimeStage1, drawSlimeStage2, drawSlimeStage3, drawSlimeStage4];
const ENEMY_DRAW: Record<Species, (g: G, r: number, w: boolean) => void> = {
  spider: drawCaveSpider, lizard: drawCaveLizard, flameWolf: drawFlameWolf, packLeader: drawWolfPackLeader,
  stormEagle: drawStormEagle, soldier: drawHumanSoldier, captain: drawHumanCaptain,
};
const DECOR: Record<LayoutKind, (g: G, s: number) => void> = {
  crystal: drawCrystalCluster, stalagmite: drawStalagmite, pool: drawPool, pebble: (g, s) => drawRock(g, s, 'cave'),
  tree: drawTree, burntTree: drawBurntTree, bush: drawBush, flower: drawFlowerCluster, tuft: drawGrassTuft,
  rock: (g, s) => drawRock(g, s), boulder: drawBoulder,
};

export const GOBLIN_R = 14;
export const OGRE_R = 22;
export const ITEM_R = 12;
export const DRAGON_R = 170;
export const VILLAGE_TEX = 760;

/** Decor layouts are seeded, so the same call gives the same colliders every time. */
export const caveLayout = (): LayoutItem[] => buildCaveLayout(ZONES[1].seed);
export const forestLayout = (): LayoutItem[] => buildForestLayout(ZONES[2].seed, VILLAGE, VILLAGE.clearRadius);

function bake(scene: Phaser.Scene, key: string, w: number, h: number, draw: (g: G) => void, cx = w / 2, cy = h / 2): void {
  if (scene.textures.exists(key)) return;
  const g = scene.make.graphics({ x: 0, y: 0 }, false);
  g.translateCanvas(cx, cy);
  draw(g);
  g.generateTexture(key, w, h);
  g.destroy();
}

function decor(g: G, items: LayoutItem[]): void {
  for (const it of items) {
    g.save();
    g.translateCanvas(it.x, it.y);
    DECOR[it.kind](g, it.size);
    g.restore();
  }
}

/** Bake every texture once (call while the camera sits at 0,0). */
export function bakeAll(scene: Phaser.Scene): void {
  bake(scene, 'dot', 8, 8, (g) => { g.fillStyle(0xffffff, 1); g.fillCircle(0, 0, 4); });
  bake(scene, 'ring', 128, 128, (g) => { g.lineStyle(6, 0xffffff, 1); g.strokeCircle(0, 0, 58); });
  bake(scene, 'glow', 64, 64, (g) => {
    for (let i = 8; i > 0; i--) { g.fillStyle(0xffffff, 0.08); g.fillCircle(0, 0, i * 4); }
  });
  bake(scene, 'pellet', 12, 12, (g) => { g.fillStyle(0xffffff, 1); g.fillCircle(0, 0, 5); });

  SLIME_DRAW.forEach((draw, i) => {
    const r = STAGE_RADII[(i + 1) as 1 | 2 | 3 | 4];
    const s = Math.ceil(r * 3.6);
    bake(scene, `slime${i + 1}`, s, s, (g) => draw(g, r));
  });

  for (const sp of Object.keys(SPECIES) as Species[]) {
    const r = SPECIES[sp].radius;
    const s = Math.ceil(r * 3.8);
    bake(scene, `enemy_${sp}`, s, s, (g) => ENEMY_DRAW[sp](g, r, false));
    bake(scene, `enemy_${sp}_w`, s, s, (g) => ENEMY_DRAW[sp](g, r, true));
  }

  for (const named of [false, true]) {
    const sfx = named ? '_named' : '';
    bake(scene, `goblin${sfx}`, GOBLIN_R * 3, GOBLIN_R * 3, (g) => drawGoblin(g, GOBLIN_R, named));
    bake(scene, `ogre${sfx}`, OGRE_R * 3, OGRE_R * 3, (g) => drawOgre(g, OGRE_R, named));
  }
  bake(scene, 'herb', ITEM_R * 3, ITEM_R * 3, (g) => drawHerb(g, ITEM_R));
  bake(scene, 'crystal', ITEM_R * 3, ITEM_R * 3, (g) => drawManaCrystal(g, ITEM_R));
  bake(scene, 'dragon', DRAGON_R * 2.8, DRAGON_R * 2.2, (g) => drawDragon(g, DRAGON_R), DRAGON_R * 1.5, DRAGON_R * 1.1);
  bake(scene, 'eyeClosed', 60, 60, (g) => drawDragonEye(g, 12, false));
  bake(scene, 'eyeOpen', 60, 60, (g) => drawDragonEye(g, 12, true));

  bake(scene, 'floor_cave', WORLD.w, WORLD.h, (g) => {
    drawCaveFloor(g, WORLD.w, WORLD.h, ZONES[1].seed);
    decor(g, caveLayout());
  }, 0, 0);
  bake(scene, 'floor_forest', WORLD.w, WORLD.h, (g) => {
    drawForestFloor(g, WORLD.w, WORLD.h, ZONES[2].seed, VILLAGE, VILLAGE.clearRadius);
    decor(g, forestLayout());
  }, 0, 0);

  const c = VILLAGE_TEX / 2;
  bake(scene, 'village1', VILLAGE_TEX, VILLAGE_TEX, (g) => drawCamp(g, c, c), 0, 0);
  bake(scene, 'village2', VILLAGE_TEX, VILLAGE_TEX, (g) => drawVillage(g, c, c), 0, 0);
  bake(scene, 'village3', VILLAGE_TEX, VILLAGE_TEX, (g) => drawTown(g, c, c), 0, 0);
}
