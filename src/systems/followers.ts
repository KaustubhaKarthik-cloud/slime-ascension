import Phaser from 'phaser';
import { FOLLOWERS, JUICE } from '../config';
import type { Ctx } from './ctx';
import type { Skills } from './skills';
import type { FollowerInfo } from './state';

interface Follower {
  info: FollowerInfo;
  img: Phaser.GameObjects.Image;
  label: Phaser.GameObjects.Text;
  fireT: number;
  hop: number; // bounce offset, tweened
}

/**
 * Followers do exactly two things: follow the player in loose formation and shoot the
 * nearest enemy in range. They cannot die. No pathfinding: they float over decor.
 */
export class Followers {
  private list: Follower[] = [];
  frozen = false;

  constructor(private c: Ctx, private skills: Skills) {
    c.s.followers.forEach((f, i) => this.add(f, c.player.x - 40 + i * 20, c.player.y + 50));
    c.bus.on('named', (n: { name: string; kind: 'goblin' | 'ogre'; x: number; y: number }) => {
      const info = c.s.followers.find((f) => f.name === n.name);
      if (info) this.add(info, n.x, n.y);
    });
    c.bus.on('wave-clear', () => this.bounce());
    c.bus.on('awakening', () => this.faceThePlayer());
  }

  private add(info: FollowerInfo, x: number, y: number): void {
    const img = this.c.scene.add.image(x, y, `${info.kind}_named`).setDepth(390);
    const label = this.c.scene.add.text(x, y, info.name, {
      fontFamily: 'Georgia, serif', fontSize: '12px', color: '#ffd166', stroke: '#0b0d14', strokeThickness: 3,
    }).setOrigin(0.5).setDepth(955);
    this.list.push({ info, img, label, fireT: Math.random() * 600, hop: 0 });
  }

  /** Followers bounce when a wave is cleared. */
  private bounce(): void {
    this.list.forEach((f, i) => {
      this.c.scene.tweens.add({ targets: f, hop: 1, duration: 180, yoyo: true, repeat: 2, delay: i * 70, ease: 'Sine.Out' });
    });
  }

  /** The Awakening: everyone stops and faces the player for a moment. */
  private faceThePlayer(): void {
    this.frozen = true;
    this.c.scene.time.delayedCall(JUICE.awakeningHoldMs, () => { this.frozen = false; });
  }

  update(dt: number): void {
    const { player, enemies, s } = this.c;
    const n = this.list.length;
    const mult = s.stage >= 3 ? FOLLOWERS.seedStageDamageMultiplier : 1;
    for (let i = 0; i < n; i++) {
      const f = this.list[i];
      const stats = FOLLOWERS[f.info.kind];
      if (!this.frozen) {
        // Loose fan behind the player's facing direction.
        const a = player.facing + Math.PI + (i - (n - 1) / 2) * 0.75;
        const tx = player.x + Math.cos(a) * stats.followDistance;
        const ty = player.y + Math.sin(a) * stats.followDistance;
        const k = Math.min(1, dt * 0.006);
        f.img.x += (tx - f.img.x) * k;
        f.img.y += (ty - f.img.y) * k;
        f.fireT -= dt;
        if (f.fireT <= 0) {
          const e = enemies.nearest(f.img.x, f.img.y, stats.range);
          if (e) {
            this.skills.firePellet(f.img.x, f.img.y, e, stats.projectileSpeed, stats.range + 40,
              stats.damage * mult, f.info.kind === 'ogre' ? 0xc98a52 : 0x9be36a);
            f.fireT = stats.fireMs;
          } else f.fireT = 200;
        }
        f.img.setRotation(0);
      } else {
        f.img.setRotation(Math.atan2(player.y - f.img.y, player.x - f.img.x) + Math.PI / 2);
      }
      const hopY = -f.hop * 14;
      f.img.setDisplayOrigin(f.img.width / 2, f.img.height / 2 - hopY);
      f.label.setPosition(f.img.x, f.img.y - 26 + hopY);
    }
  }
}
