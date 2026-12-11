import Phaser from 'phaser';
import { drawUpgradeBurst } from './village';
import { VILLAGE } from '../data/zones';
import type { Ctx } from './ctx';
import type { RunState } from './state';

/** Tier from the brief: camp 1-2 named, village 3, town at Demon Lord Seed or 6 named. */
export function villageTier(s: RunState): 0 | 1 | 2 | 3 {
  const named = s.followers.length;
  if (s.stage >= 3 || named >= 6) return 3;
  if (named >= 3) return 2;
  return named >= 1 ? 1 : 0;
}

export const TIER_NAME = ['Empty clearing', 'Camp', 'Village', 'Town'];

// Offsets from village.ts composite layout (torch flames sit ~45 above the pole base).
const TORCHES: Array<[number, number]> = [[0, -235], [235, 0], [-235, 0], [0, 235], [-45, 200], [45, 200]];
const HUT_WINDOWS: Array<[number, number, number]> = [ // x, y, scale
  [-250, 100, 1], [250, 100, 1], [0, -220, 1], [-200, -150, 1.2], [200, -150, 1.2],
];

/** Sprite swaps only: the baked tier texture, flickering torches, windows lit at dusk. */
export class VillageView {
  private img: Phaser.GameObjects.Image;
  private glows: Phaser.GameObjects.Image[] = [];
  private tier: number;

  constructor(private c: Ctx) {
    this.tier = villageTier(c.s);
    this.img = c.scene.add.image(VILLAGE.x, VILLAGE.y, 'village1').setDepth(100);
    this.show();
    c.bus.on('named', () => this.refresh());
    c.bus.on('evolution', () => this.refresh());
  }

  private refresh(): void {
    const t = villageTier(this.c.s);
    if (t <= this.tier) return;
    this.tier = t;
    this.show();
    const { fx } = this.c;
    fx.ring(VILLAGE.x, VILLAGE.y, 0xffc93c, 5); // gold ring on every tier upgrade
    fx.play(VILLAGE.x, VILLAGE.y, 500, (g, p) => drawUpgradeBurst(g, 0, 0, p), null, 700);
  }

  private show(): void {
    const { scene, zone } = this.c;
    this.img.setVisible(this.tier > 0);
    if (this.tier > 0) this.img.setTexture(`village${this.tier}`);
    for (const g of this.glows) g.destroy();
    this.glows.length = 0;
    const torchCount = this.tier === 3 ? 6 : this.tier === 2 ? 4 : 0;
    for (let i = 0; i < torchCount; i++) {
      const [x, y] = TORCHES[i];
      this.glows.push(scene.add.image(VILLAGE.x + x, VILLAGE.y + y - 45, 'glow')
        .setTint(0xff9f1c).setBlendMode(Phaser.BlendModes.ADD).setDepth(110).setScale(1.4));
    }
    if (zone.dusk) {
      const huts = this.tier === 3 ? 5 : this.tier === 2 ? 3 : 0;
      for (let i = 0; i < huts; i++) {
        const [x, y, k] = HUT_WINDOWS[i];
        this.glows.push(scene.add.image(VILLAGE.x + x - 20 * k, VILLAGE.y + y - 4 * k, 'glow')
          .setTint(0xffc93c).setBlendMode(Phaser.BlendModes.ADD).setDepth(110).setScale(0.9));
      }
    }
    if (this.glows.length) {
      scene.tweens.add({ targets: this.glows, alpha: 0.55, duration: 140, yoyo: true, repeat: -1,
        repeatDelay: 90, ease: 'Stepped' });
    }
  }
}
