/**
 * Village art for SLIME TO DEMON LORD: Camp, Village, Town (Dewdrop).
 *
 * - Every building draws centred at (0,0) and scales from `size` (its width).
 * - Draw functions only ADD shapes. To animate: g.clear(), then redraw with a new phase.
 * - Use one Graphics per layout item, positioned at centre + (x, y). Draw order is:
 *   dirt and paths, then the ring, then items in layout order (use depth = y).
 * - Rings and paths take coordinates relative to the village centre.
 * - Rings have collisionRadius 0: do NOT give them a circle collider.
 * - In ring layout items, `size` is the ring radius. Gate: 90 deg, widths 90 / 110.
 *
 * Layout `kind` -> call:
 *   tent / tentPatched        drawTent(g, size, false / true)
 *   campfire, logBench, cratePile, well
 *   woodenHouse / chiefHouse  drawWoodenHouse(g, size, false / true)
 *   stoneHouseBlue            drawStoneHouse(g, size, VILLAGE_COLORS.tileBlue)
 *   stoneHouseRed             drawStoneHouse(g, size, VILLAGE_COLORS.shingleRed)
 *   stoneHouseRedFlowers      drawStoneHouse(g, size, VILLAGE_COLORS.shingleRed, true)
 *   watchtower, marketStall, bannerPole, lanternPost
 *   fenceRing / wallRing      drawFenceRing / drawStoneWallRing(g, size, 90, 90 / 110)
 *
 * Dirt (a zero-length path draws one circle; `width` is its diameter):
 *   Camp:    drawDirtPath(g, 0, 0, 0, 0, 300, 0.5)
 *   Village: from the well (0,10) to (0,-82), (-165,14), (165,14), width 34;
 *            also (0,10) to (0,265), width 34, to lead out of the gate
 *   Town:    drawDirtPath(g, 0, 300, 0, 0, 44); drawDirtPath(g, 0, 0, 0, 0, 140)
 */
import type * as Phaser from 'phaser';

type G = Phaser.GameObjects.Graphics;
export type LayoutItem = { kind: string; x: number; y: number; size: number; collisionRadius: number };

export const SHADOW_ALPHA = 0.25;

export const VILLAGE_COLORS = {
  woodLight: 0xb07a45, woodDark: 0x7d5228, plankLine: 0x5f3d1e,
  thatch: 0xd9a441, shingleRed: 0xa8442f, tileBlue: 0x4a6076,
  stoneLight: 0x9aa0a8, stoneDark: 0x6e747c, stoneLine: 0x565b63,
  canvasBrown: 0xa9825a, canvasPatched: 0x7d8471, patch: 0x9c6b4f,
  windowGlow: 0xffd98a, lanternGlow: 0xffb84d,
  flameOuter: 0xff7a29, flameInner: 0xffc93d, flameCore: 0xfff3b0,
  bannerBlue: 0x2e7fd9, bannerGold: 0xf2c14e,
  awningRed: 0xc94f4f, awningCream: 0xf3e5cf,
  dirt: 0x8a6a48, grassRing: 0x3f7a3a, shadow: 0x000000,
} as const;

const C = VILLAGE_COLORS;
const TAU = Math.PI * 2;

/** Darken (f < 1) or lighten (f > 1) a colour without adding a new hue. */
function shade(color: number, f: number): number {
  const ch = (v: number) => Math.round(f <= 1 ? v * f : v + (255 - v) * (f - 1));
  return (ch((color >> 16) & 255) << 16) | (ch((color >> 8) & 255) << 8) | ch(color & 255);
}
const wave = (phase: number) => Math.sin(phase * TAU);

function poly(g: G, color: number, xy: number[], alpha = 1): void {
  const pts: { x: number; y: number }[] = [];
  for (let i = 0; i < xy.length; i += 2) pts.push({ x: xy[i], y: xy[i + 1] });
  g.fillStyle(color, alpha).fillPoints(pts as Phaser.Math.Vector2[], true);
}
function box(g: G, color: number, x: number, y: number, w: number, h: number): void {
  g.fillStyle(color, 1).fillRect(x, y, w, h);
}
function dot(g: G, color: number, x: number, y: number, r: number, alpha = 1): void {
  g.fillStyle(color, alpha).fillCircle(x, y, r);
}
function line(g: G, color: number, w: number, x1: number, y1: number, x2: number, y2: number): void {
  g.lineStyle(w, color, 1).lineBetween(x1, y1, x2, y2);
}
/** `base` is the building's ground line; the shadow sits 6 below it. */
function shadow(g: G, size: number, base: number): void {
  g.fillStyle(C.shadow, SHADOW_ALPHA).fillEllipse(0, base + 6, size * 1.1, size * 0.32);
}
function glowWindow(g: G, x: number, y: number, w: number, frame: number): void {
  box(g, frame, x - w / 2 - 2, y - w / 2 - 2, w + 4, w + 4);
  box(g, C.windowGlow, x - w / 2, y - w / 2, w, w);
  line(g, frame, 2, x, y - w / 2, x, y + w / 2);
  line(g, frame, 2, x - w / 2, y, x + w / 2, y);
}

export function drawTent(graphics: G, size: number, patched = false): void {
  const g = graphics, s = size;
  const canvas = patched ? C.canvasPatched : C.canvasBrown;
  shadow(g, s, s * 0.34);
  for (const d of [-1, 1]) {
    line(g, C.awningCream, 1.5, d * s * 0.2, -s * 0.2, d * s * 0.55, s * 0.28);
    box(g, C.plankLine, d * s * 0.55 - 2, s * 0.23, 4, 10);
  }
  // two roof slopes running back, then the front triangle
  poly(g, shade(canvas, 1.15), [0, -s * 0.46, 0, -s * 0.2, -s * 0.4, s * 0.34, -s * 0.5, s * 0.14]);
  poly(g, shade(canvas, 0.72), [0, -s * 0.46, 0, -s * 0.2, s * 0.4, s * 0.34, s * 0.5, s * 0.14]);
  poly(g, canvas, [0, -s * 0.2, -s * 0.4, s * 0.34, s * 0.4, s * 0.34]);
  poly(g, shade(C.plankLine, 0.45), [0, -s * 0.02, -s * 0.15, s * 0.34, s * 0.15, s * 0.34]);
  line(g, C.woodDark, 3, 0, -s * 0.46, 0, -s * 0.2);
  if (patched) {
    box(g, C.patch, -s * 0.34, -s * 0.03, s * 0.16, s * 0.15);
    g.lineStyle(1, C.awningCream, 0.8).strokeRect(-s * 0.32, -s * 0.01, s * 0.12, s * 0.11);
  }
}

export function drawCampfire(graphics: G, size: number, phase = 0): void {
  const g = graphics, s = size;
  const f = 1 + 0.14 * wave(phase);
  shadow(g, s, s * 0.24);
  dot(g, C.flameOuter, 0, 0, s * 0.85 * f, 0.18);
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * TAU;
    dot(g, i % 2 ? C.stoneDark : C.stoneLight, Math.cos(a) * s * 0.38, Math.sin(a) * s * 0.24 + s * 0.08, s * 0.1);
  }
  line(g, C.woodDark, s * 0.11, -s * 0.27, s * 0.02, s * 0.27, s * 0.2);
  line(g, C.woodLight, s * 0.11, -s * 0.27, s * 0.2, s * 0.27, s * 0.02);
  line(g, C.plankLine, s * 0.11, -s * 0.3, s * 0.12, s * 0.3, s * 0.12);
  const flame = (color: number, w: number, h: number) => {
    const by = s * 0.1, tip = by - h * f;
    poly(g, color, [0, tip, w * 0.55, by - h * 0.5, w, by - h * 0.2, w * 0.6, by,
      0, by + w * 0.3, -w * 0.6, by, -w, by - h * 0.2, -w * 0.55, by - h * 0.5]);
  };
  flame(C.flameOuter, s * 0.22, s * 0.62);
  flame(C.flameInner, s * 0.15, s * 0.43);
  flame(C.flameCore, s * 0.08, s * 0.25);
}

export function drawLogBench(graphics: G, size: number): void {
  const g = graphics, s = size;
  shadow(g, s, s * 0.16);
  box(g, C.plankLine, -s * 0.32, s * 0.05, s * 0.09, s * 0.14);
  box(g, C.plankLine, s * 0.23, s * 0.05, s * 0.09, s * 0.14);
  g.fillStyle(C.woodDark, 1).fillRoundedRect(-s * 0.48, -s * 0.13, s * 0.96, s * 0.25, s * 0.1);
  line(g, C.woodLight, s * 0.07, -s * 0.36, -s * 0.07, s * 0.36, -s * 0.07);
  for (const x of [-s * 0.4, s * 0.4]) {
    dot(g, C.woodLight, x, -s * 0.005, s * 0.12);
    g.lineStyle(1.5, C.plankLine, 1).strokeCircle(x, -s * 0.005, s * 0.075).strokeCircle(x, -s * 0.005, s * 0.03);
  }
}

export function drawCratePile(graphics: G, size: number): void {
  const g = graphics, s = size;
  shadow(g, s, s * 0.45);
  const crate = (x: number, y: number, w: number) => {
    box(g, C.woodLight, x, y, w, w);
    g.lineStyle(3, C.woodDark, 1).strokeRect(x, y, w, w);
    line(g, C.plankLine, 1.5, x, y + w * 0.33, x + w, y + w * 0.33);
    line(g, C.plankLine, 1.5, x, y + w * 0.66, x + w, y + w * 0.66);
    line(g, C.woodDark, 3, x, y + w, x + w, y);
  };
  crate(-s * 0.36, -s * 0.18, s * 0.63);
  crate(-s * 0.12, -s * 0.66, s * 0.5);
}

export function drawWoodenHouse(graphics: G, size: number, chief = false): void {
  // The chief's layout size (150 vs 120) already makes this house bigger.
  const g = graphics, s = size;
  const top = -s * 0.45, eave = s * 0.045, base = s * 0.45;
  const roof = chief ? C.shingleRed : C.thatch;
  shadow(g, s, base);
  box(g, C.woodLight, -s * 0.43, eave, s * 0.86, base - eave);
  for (const k of [0.25, 0.5, 0.75]) {
    const y = eave + (base - eave) * k;
    line(g, C.plankLine, 1.5, -s * 0.43, y, s * 0.43, y);
  }
  poly(g, roof, [-s * 0.5, eave, -s * 0.34, top, s * 0.34, top, s * 0.5, eave]);
  box(g, shade(roof, 0.7), -s * 0.5, eave - 3, s, 7);
  for (const k of [0.33, 0.66]) {
    const y = top + (eave - top) * k, hw = s * (0.34 + 0.16 * k);
    line(g, shade(roof, 0.8), 2, -hw, y, hw, y);
  }
  box(g, shade(C.woodDark, 0.65), -s * 0.1, s * 0.17, s * 0.2, base - s * 0.17);
  dot(g, C.bannerGold, s * 0.055, s * 0.32, s * 0.018);
  glowWindow(g, -s * 0.27, s * 0.23, s * 0.14, C.plankLine);
  glowWindow(g, s * 0.27, s * 0.23, s * 0.14, C.plankLine);
  if (chief) {
    box(g, C.stoneDark, s * 0.17, -s * 0.56, s * 0.12, s * 0.24);
    box(g, C.stoneLine, s * 0.155, -s * 0.58, s * 0.15, s * 0.045);
    dot(g, C.awningCream, s * 0.25, -s * 0.65, s * 0.04, 0.6);
    dot(g, C.awningCream, s * 0.3, -s * 0.73, s * 0.055, 0.4);
    dot(g, C.awningCream, s * 0.37, -s * 0.82, s * 0.065, 0.25);
  }
}

export function drawStoneHouse(graphics: G, size: number, roofColor: number = C.tileBlue, flowerBox = false): void {
  const g = graphics, s = size;
  const top = -s * 0.45, eave = s * 0.045, base = s * 0.45, h = base - eave;
  shadow(g, s, base);
  box(g, C.stoneLight, -s * 0.43, eave, s * 0.86, h);
  line(g, C.stoneLine, 1.5, -s * 0.43, eave + h * 0.37, s * 0.43, eave + h * 0.37);
  line(g, C.stoneLine, 1.5, -s * 0.43, eave + h * 0.69, s * 0.43, eave + h * 0.69);
  for (const x of [-0.29, 0.16, 0.38]) line(g, C.stoneLine, 1.5, s * x, eave + h * 0.69, s * x, base);
  poly(g, roofColor, [-s * 0.5, eave, -s * 0.36, top, s * 0.36, top, s * 0.5, eave]);
  box(g, shade(roofColor, 0.7), -s * 0.5, eave - 3, s, 7);
  box(g, shade(roofColor, 1.25), -s * 0.37, top - 2, s * 0.74, 6);
  for (const k of [0.34, 0.66]) {
    const y = top + (eave - top) * k, hw = s * (0.36 + 0.14 * k);
    line(g, shade(roofColor, 0.75), 2, -hw, y, hw, y);
  }
  box(g, C.stoneLine, -s * 0.12, s * 0.15, s * 0.24, base - s * 0.15);
  box(g, C.woodDark, -s * 0.095, s * 0.175, s * 0.19, base - s * 0.175);
  dot(g, C.bannerGold, s * 0.05, s * 0.32, s * 0.018);
  glowWindow(g, -s * 0.27, s * 0.22, s * 0.14, C.stoneLine);
  glowWindow(g, s * 0.27, s * 0.22, s * 0.14, C.stoneLine);
  if (flowerBox) {
    box(g, C.woodDark, -s * 0.37, s * 0.31, s * 0.2, s * 0.06);
    [C.awningRed, C.bannerGold, C.awningRed].forEach((c, i) => dot(g, c, -s * (0.33 - i * 0.06), s * 0.305, s * 0.025));
  }
}

/** Blue banner with gold emblem. `sway` moves only the bottom edge. */
function cloth(g: G, x: number, y: number, w: number, h: number, sway: number): void {
  poly(g, C.bannerBlue, [x - w / 2, y, x + w / 2, y, x + w / 2 + sway, y + h,
    x + sway, y + h * 0.82, x - w / 2 + sway, y + h]);
  box(g, C.bannerGold, x - w / 2, y, w, 3);
  dot(g, C.bannerGold, x + sway * 0.45, y + h * 0.42, w * 0.25);
}

export function drawWatchtower(graphics: G, size: number, phase = 0): void {
  // Tallest building. Base stays near the collision circle; the roof reaches upward.
  const g = graphics, s = size;
  shadow(g, s, s * 0.5);
  poly(g, C.stoneLight, [-s * 0.38, s * 0.5, -s * 0.3, -s * 0.08, s * 0.3, -s * 0.08, s * 0.38, s * 0.5]);
  for (const y of [0.1, 0.3]) line(g, C.stoneLine, 2, -s * 0.34, s * y, s * 0.34, s * y);
  box(g, shade(C.woodDark, 0.65), -s * 0.1, s * 0.31, s * 0.2, s * 0.19);
  box(g, shade(C.plankLine, 0.5), -s * 0.3, -s * 0.47, s * 0.6, s * 0.38); // open cabin interior
  for (const x of [-0.34, -0.21, 0.14, 0.27]) box(g, C.woodLight, s * x, -s * 0.47, s * 0.07, s * 0.4);
  box(g, C.woodLight, -s * 0.4, -s * 0.2, s * 0.8, s * 0.05);
  box(g, C.woodDark, -s * 0.42, -s * 0.1, s * 0.84, s * 0.09);
  poly(g, C.shingleRed, [-s * 0.48, -s * 0.45, 0, -s * 0.92, s * 0.48, -s * 0.45]);
  poly(g, shade(C.shingleRed, 0.75), [0, -s * 0.92, s * 0.48, -s * 0.45, s * 0.12, -s * 0.45]);
  dot(g, C.bannerGold, 0, -s * 0.93, s * 0.04);
  box(g, C.plankLine, -s * 0.17, -s * 0.45, s * 0.34, 4);
  cloth(g, 0, -s * 0.43, s * 0.27, s * 0.57, wave(phase) * s * 0.07);
}

export function drawWell(graphics: G, size: number): void {
  const g = graphics, s = size;
  shadow(g, s, s * 0.36);
  g.fillStyle(C.stoneDark, 1).fillEllipse(0, s * 0.22, s * 0.84, s * 0.4);
  box(g, C.stoneDark, -s * 0.42, s * 0.08, s * 0.84, s * 0.14);
  g.fillStyle(C.stoneLight, 1).fillEllipse(0, s * 0.08, s * 0.84, s * 0.4);
  g.fillStyle(shade(C.tileBlue, 0.55), 1).fillEllipse(0, s * 0.08, s * 0.6, s * 0.25);
  box(g, C.woodDark, -s * 0.37, -s * 0.4, s * 0.08, s * 0.5);
  box(g, C.woodDark, s * 0.29, -s * 0.4, s * 0.08, s * 0.5);
  poly(g, C.thatch, [-s * 0.5, -s * 0.32, -s * 0.2, -s * 0.62, s * 0.2, -s * 0.62, s * 0.5, -s * 0.32]);
  box(g, shade(C.thatch, 0.7), -s * 0.5, -s * 0.34, s, 5);
  line(g, C.awningCream, 1.5, 0, -s * 0.3, 0, -s * 0.07);
  box(g, C.woodLight, -s * 0.09, -s * 0.07, s * 0.18, s * 0.15);
  line(g, C.plankLine, 2, -s * 0.09, -s * 0.02, s * 0.09, -s * 0.02);
}

export function drawMarketStall(graphics: G, size: number): void {
  const g = graphics, s = size;
  shadow(g, s, s * 0.4);
  for (const x of [-0.4, -0.28, 0.2, 0.32]) box(g, C.plankLine, s * x, -s * 0.3, s * 0.05, s * (x === -0.4 || x === 0.32 ? 0.7 : 0.45));
  box(g, C.woodLight, -s * 0.4, s * 0.08, s * 0.77, s * 0.25);
  box(g, C.woodDark, -s * 0.43, s * 0.05, s * 0.83, s * 0.07);
  [C.awningRed, C.bannerGold, C.flameOuter].forEach((c, i) => dot(g, c, -s * (0.27 - i * 0.17), -s * 0.01, s * 0.065));
  for (let i = 0; i < 5; i++) {
    const c = i % 2 ? C.awningCream : C.awningRed, x = -s * 0.47 + i * s * 0.188;
    dot(g, c, x + s * 0.094, -s * 0.2, s * 0.094);
    poly(g, c, [x + s * 0.04, -s * 0.46, x + s * 0.148, -s * 0.46, x + s * 0.188, -s * 0.2, x, -s * 0.2]);
  }
  g.fillStyle(C.woodDark, 1).fillRoundedRect(s * 0.34, s * 0.14, s * 0.18, s * 0.27, s * 0.05);
  line(g, C.stoneLine, 2, s * 0.34, s * 0.21, s * 0.52, s * 0.21);
  line(g, C.stoneLine, 2, s * 0.34, s * 0.34, s * 0.52, s * 0.34);
}

export function drawLanternPost(graphics: G, size: number, phase = 0): void {
  const g = graphics, s = size, p = wave(phase);
  shadow(g, s, s);
  dot(g, C.lanternGlow, s * 0.2, -s * 0.5, s * (0.85 + 0.08 * p), 0.2 + 0.05 * p);
  box(g, shade(C.plankLine, 0.55), -s * 0.2, -s, s * 0.14, s * 2);
  box(g, shade(C.plankLine, 0.55), -s * 0.2, -s, s * 0.5, s * 0.1);
  box(g, shade(C.plankLine, 0.55), s * 0.02, -s * 0.78, s * 0.36, s * 0.54);
  box(g, C.lanternGlow, s * 0.07, -s * 0.7, s * 0.26, s * 0.38);
  box(g, C.flameCore, s * 0.15, -s * 0.61, s * 0.1, s * 0.2);
}

export function drawBannerPole(graphics: G, size: number, phase = 0): void {
  const g = graphics, s = size;
  shadow(g, s, s * 1.3);
  box(g, C.woodDark, -s * 0.07, -s * 1.3, s * 0.14, s * 2.6);
  box(g, C.plankLine, -s * 0.46, -s * 1.15, s * 0.92, s * 0.12);
  dot(g, C.bannerGold, 0, -s * 1.34, s * 0.13);
  cloth(g, 0, -s * 1.03, s * 0.76, s * 1.5, wave(phase) * s * 0.18);
}

export function drawFenceRing(graphics: G, radius: number, gateAngleDeg: number, gateWidth: number): void {
  const g = graphics;
  const half = gateWidth / 2 / radius;
  const start = (gateAngleDeg * Math.PI) / 180 + half;
  const sweep = TAU - 2 * half;
  const n = Math.round((radius * sweep) / 36);
  const px: number[] = [], py: number[] = [];
  for (let i = 0; i <= n; i++) {
    const a = start + (sweep * i) / n;
    px.push(Math.cos(a) * radius);
    py.push(Math.sin(a) * radius);
  }
  g.fillStyle(C.shadow, SHADOW_ALPHA);
  for (let i = 0; i <= n; i++) g.fillEllipse(px[i], py[i] + 8, 16, 7);
  for (let i = 0; i < n; i++) {
    line(g, C.woodDark, 4, px[i], py[i] - 12, px[i + 1], py[i + 1] - 12);
    line(g, C.woodDark, 4, px[i], py[i] - 2, px[i + 1], py[i + 1] - 2);
  }
  for (let i = 0; i <= n; i++) {
    box(g, C.woodLight, px[i] - 4, py[i] - 18, 8, 26);
    box(g, C.plankLine, px[i] - 4, py[i] - 18, 8, 3);
  }
}

export function drawStoneWallRing(graphics: G, radius: number, gateAngleDeg: number, gateWidth: number): void {
  const g = graphics;
  const gate = (gateAngleDeg * Math.PI) / 180;
  const half = gateWidth / 2 / radius;
  const start = gate + half, end = gate - half + TAU;
  const band = (color: number, alpha: number, width: number, dy: number) => {
    g.lineStyle(width, color, alpha).beginPath();
    g.arc(0, dy, radius, start, end, false);
    g.strokePath();
  };
  band(C.shadow, SHADOW_ALPHA, 26, 8);
  band(C.stoneLine, 1, 24, 0);
  band(C.stoneDark, 1, 18, -2);
  band(C.stoneLight, 1, 8, -7);
  const n = Math.round((radius * (end - start)) / 34);
  for (let i = 0; i <= n; i++) {
    const a = start + ((end - start) * i) / n;
    const x = Math.cos(a) * radius, y = Math.sin(a) * radius;
    box(g, C.stoneLine, x - 7, y - 19, 14, 12);
    box(g, C.stoneLight, x - 5, y - 18, 10, 8);
  }
  // gate: doors swung inward, then pillars and banner poles
  for (const d of [-1, 1]) {
    const a = gate + d * half;
    const x = Math.cos(a) * radius, y = Math.sin(a) * radius;
    const ix = -Math.cos(gate) * 38 + d * Math.sin(gate) * 22; // inward, angled into the opening
    const iy = -Math.sin(gate) * 38 - d * Math.cos(gate) * 22;
    poly(g, C.woodDark, [x, y, x + ix, y + iy, x + ix, y + iy - 28, x, y - 28]);
    line(g, C.woodLight, 3, x, y - 20, x + ix, y + iy - 20);
    line(g, C.stoneLine, 3, x, y - 8, x + ix, y + iy - 8);
    box(g, C.stoneDark, x - 13, y - 38, 26, 46);
    box(g, C.stoneLight, x - 16, y - 46, 32, 11);
    const bx = Math.cos(gate + d * (half + 32 / radius)) * radius;
    const by = Math.sin(gate + d * (half + 32 / radius)) * radius;
    box(g, C.woodDark, bx - 2, by - 72, 4, 66);
    box(g, C.plankLine, bx - 12, by - 68, 24, 4);
    cloth(g, bx, by - 64, 20, 38, 0);
  }
}

/** Rounded-end path. If the two points are equal, draws a circle of diameter `width`. */
export function drawDirtPath(graphics: G, x1: number, y1: number, x2: number, y2: number, width: number, alpha = 1): void {
  const r = width / 2;
  if (x1 === x2 && y1 === y2) {
    dot(graphics, C.dirt, x1, y1, r, alpha);
    return;
  }
  const a = Math.atan2(y2 - y1, x2 - x1);
  const xy: number[] = [];
  for (let i = 0; i <= 8; i++) {
    const t = a - Math.PI / 2 + (Math.PI * i) / 8;
    xy.push(x2 + Math.cos(t) * r, y2 + Math.sin(t) * r);
  }
  for (let i = 0; i <= 8; i++) {
    const t = a + Math.PI / 2 + (Math.PI * i) / 8;
    xy.push(x1 + Math.cos(t) * r, y1 + Math.sin(t) * r);
  }
  poly(graphics, C.dirt, xy, alpha);
}

const at = (kind: string, x: number, y: number, size: number, collisionRadius: number): LayoutItem =>
  ({ kind, x, y, size, collisionRadius });

export const VILLAGE_LAYOUTS: { camp: LayoutItem[]; village: LayoutItem[]; town: LayoutItem[] } = {
  camp: [
    at('tent', -110, -70, 96, 44),
    at('tentPatched', 115, -55, 96, 44),
    at('campfire', 0, 0, 64, 30),
    at('logBench', -40, 55, 84, 26),
    at('cratePile', 80, 60, 56, 30),
  ],
  village: [
    at('chiefHouse', 0, -150, 150, 62),
    at('woodenHouse', -165, -40, 120, 52),
    at('woodenHouse', 165, -40, 120, 52),
    at('fenceRing', 0, 0, 265, 0),
    at('well', 0, 10, 72, 38),
    at('lanternPost', -70, 60, 28, 12),
    at('lanternPost', 70, 60, 28, 12),
  ],
  town: [
    at('watchtower', 0, -185, 120, 48),
    at('stoneHouseBlue', -180, -95, 132, 56),
    at('stoneHouseRed', 180, -95, 132, 56),
    at('bannerPole', -55, -60, 30, 10),
    at('bannerPole', 55, -60, 30, 10),
    at('wallRing', 0, 0, 300, 0),
    at('lanternPost', -120, 10, 28, 12),
    at('lanternPost', 120, 10, 28, 12),
    at('stoneHouseRedFlowers', -195, 55, 132, 56),
    at('stoneHouseBlue', 195, 55, 132, 56),
    at('marketStall', -95, 95, 104, 44),
    at('marketStall', 95, 95, 104, 44),
    at('bannerPole', -55, 150, 30, 10),
    at('bannerPole', 55, 150, 30, 10),
    at('lanternPost', -40, 205, 28, 12),
    at('lanternPost', 40, 205, 28, 12),
  ],
};
