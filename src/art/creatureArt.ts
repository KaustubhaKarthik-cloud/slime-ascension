/**
 * Followers, items and the Old Dragon. Not in the 6 input files, so drawn here in the
 * same style: centred at (0,0), sized from r, forward = up, Graphics primitives only.
 */
import Phaser from 'phaser';

type G = Phaser.GameObjects.Graphics;

/** Goblin, wild or named. Named: bigger ears, red scarf, gold eyes (one accessory). */
export function drawGoblin(g: G, r: number, named: boolean): void {
  const body = named ? 0x5fbf4a : 0x6f9a52;
  const outline = 0x2f5a24;
  // ears (back)
  g.fillStyle(body, 1);
  g.fillTriangle(-0.6 * r, -0.3 * r, -1.25 * r, -0.85 * r, -0.35 * r, -0.65 * r);
  g.fillTriangle(0.6 * r, -0.3 * r, 1.25 * r, -0.85 * r, 0.35 * r, -0.65 * r);
  // body
  g.fillCircle(0, 0, 0.8 * r);
  g.lineStyle(0.08 * r, outline, 1);
  g.strokeCircle(0, 0, 0.8 * r);
  // eyes
  g.fillStyle(named ? 0xffc93c : 0xf2f2a0, 1);
  g.fillCircle(-0.28 * r, -0.2 * r, 0.14 * r);
  g.fillCircle(0.28 * r, -0.2 * r, 0.14 * r);
  g.fillStyle(0x1e2128, 1);
  g.fillCircle(-0.28 * r, -0.2 * r, 0.06 * r);
  g.fillCircle(0.28 * r, -0.2 * r, 0.06 * r);
  if (named) {
    g.fillStyle(0xd62828, 1);
    g.fillRect(-0.7 * r, 0.3 * r, 1.4 * r, 0.22 * r);
    g.fillTriangle(0.4 * r, 0.4 * r, 0.75 * r, 0.95 * r, 0.2 * r, 0.6 * r);
  }
}

/** Ogre, wild or named. Horns always; named gets a gold band. */
export function drawOgre(g: G, r: number, named: boolean): void {
  const body = named ? 0xc98a52 : 0xa87850;
  g.fillStyle(0xe8e0d0, 1);
  g.fillTriangle(-0.55 * r, -0.55 * r, -0.85 * r, -1.2 * r, -0.25 * r, -0.75 * r);
  g.fillTriangle(0.55 * r, -0.55 * r, 0.85 * r, -1.2 * r, 0.25 * r, -0.75 * r);
  g.fillStyle(body, 1);
  g.fillEllipse(0, 0, 1.9 * r, 1.7 * r);
  g.lineStyle(0.07 * r, 0x5e3410, 1);
  g.strokeEllipse(0, 0, 1.9 * r, 1.7 * r);
  g.fillStyle(0x3a2a1a, 1);
  g.fillCircle(-0.3 * r, -0.2 * r, 0.11 * r);
  g.fillCircle(0.3 * r, -0.2 * r, 0.11 * r);
  g.fillStyle(0xf0f0f0, 1);
  g.fillTriangle(-0.3 * r, 0.25 * r, -0.18 * r, 0.25 * r, -0.24 * r, 0.05 * r);
  g.fillTriangle(0.3 * r, 0.25 * r, 0.18 * r, 0.25 * r, 0.24 * r, 0.05 * r);
  if (named) {
    g.lineStyle(0.14 * r, 0xffc93c, 1);
    g.lineBetween(-0.75 * r, -0.5 * r, 0.75 * r, -0.5 * r);
  }
}

/** Glowing herb item. */
export function drawHerb(g: G, r: number): void {
  g.fillStyle(0xb6ff8a, 0.18);
  g.fillCircle(0, 0, 1.3 * r);
  g.fillStyle(0x2e7d32, 1);
  g.fillEllipse(-0.35 * r, 0, 0.5 * r, 1.0 * r);
  g.fillEllipse(0.35 * r, 0, 0.5 * r, 1.0 * r);
  g.fillStyle(0x4caf50, 1);
  g.fillEllipse(0, -0.2 * r, 0.55 * r, 1.2 * r);
  g.fillStyle(0xe8ffd0, 1);
  g.fillCircle(0, -0.75 * r, 0.16 * r);
}

/** Small gulpable mana crystal. */
export function drawManaCrystal(g: G, r: number): void {
  g.fillStyle(0x6fd3ff, 0.18);
  g.fillCircle(0, 0, 1.3 * r);
  g.fillStyle(0x2e7fd9, 1);
  g.fillTriangle(-0.45 * r, 0.6 * r, 0.45 * r, 0.6 * r, 0, -0.9 * r);
  g.fillStyle(0x6fd3ff, 1);
  g.fillTriangle(-0.1 * r, 0.6 * r, 0.45 * r, 0.6 * r, 0, -0.9 * r);
  g.fillStyle(0xffffff, 0.8);
  g.fillCircle(-0.12 * r, -0.2 * r, 0.1 * r);
}

/** The Old Dragon: a huge sleeping silhouette, curled. Eye drawn separately. */
export function drawDragon(g: G, r: number): void {
  const dark = 0x161a26;
  const edge = 0x46536e;
  g.fillStyle(dark, 1);
  // tail curl
  g.fillEllipse(0.55 * r, 0.55 * r, 0.9 * r, 0.45 * r);
  // folded wing
  g.fillTriangle(-0.4 * r, -0.3 * r, 0.7 * r, -0.95 * r, 0.6 * r, 0.1 * r);
  // body
  g.fillEllipse(0, 0, 1.6 * r, 1.1 * r);
  // neck + head resting on the floor, facing the player (left)
  g.fillEllipse(-0.75 * r, 0.1 * r, 0.7 * r, 0.42 * r);
  g.fillEllipse(-1.05 * r, 0.15 * r, 0.5 * r, 0.32 * r);
  g.fillTriangle(-0.9 * r, -0.02 * r, -0.8 * r, -0.3 * r, -0.72 * r, -0.02 * r);
  g.lineStyle(3, edge, 0.7);
  g.strokeEllipse(0, 0, 1.6 * r, 1.1 * r);
  // back spines
  g.fillStyle(edge, 1);
  for (let i = 0; i < 5; i++) {
    const x = -0.45 * r + i * 0.22 * r;
    g.fillTriangle(x - 0.06 * r, -0.5 * r, x + 0.06 * r, -0.5 * r, x, -0.66 * r);
  }
}

/** Dragon eye: closed = thin line, open = gold slit. */
export function drawDragonEye(g: G, r: number, open: boolean): void {
  if (open) {
    g.fillStyle(0xffd166, 0.25);
    g.fillCircle(0, 0, r * 2.2);
    g.fillStyle(0xffd166, 1);
    g.fillEllipse(0, 0, r * 2, r * 1.2);
    g.fillStyle(0x1e2128, 1);
    g.fillEllipse(0, 0, r * 0.35, r * 1.1);
  } else {
    g.lineStyle(3, 0x46536e, 1);
    g.lineBetween(-r, 0, r, 0);
  }
}
