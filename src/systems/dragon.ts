import Phaser from 'phaser';
import { DRAGON } from '../config';
import { DRAGON_R } from './textures';
import type { Ctx } from './ctx';

/** Zone 1: the Old Dragon behind a barrier. Its eye opens as you approach; E names you. */
export class Dragon {
  readonly barrier: Phaser.GameObjects.Rectangle;
  private eye: Phaser.GameObjects.Image;
  private exit: Phaser.GameObjects.Image | null = null;
  private busy = false;

  constructor(private c: Ctx) {
    const d = c.zone.dragon!;
    const { scene } = c;
    scene.add.image(d.x, d.y, 'dragon').setDepth(200).setOrigin(1.5 / 2.8, 1.1 / 2.2);
    this.eye = scene.add.image(d.x - DRAGON_R * 1.0, d.y + DRAGON_R * 0.08, 'eyeClosed').setDepth(201);
    const b = c.zone.bounds;
    this.barrier = scene.add.rectangle(d.barrierX, b.y + b.h / 2, 14, b.h, 0x7b61ff, 0.45).setDepth(210);
    scene.physics.add.existing(this.barrier, true);
    scene.tweens.add({ targets: this.barrier, alpha: 0.2, duration: 900, yoyo: true, repeat: -1, ease: 'Sine.InOut' });
    if (c.s.stats.named) this.showExit();
  }

  /** Proximity timer. */
  refresh(): void {
    const { player, zone, s, bus } = this.c;
    const near = Math.abs(player.x - zone.dragon!.barrierX) < DRAGON.eyeOpenRange;
    const key = near || s.stats.named ? 'eyeOpen' : 'eyeClosed';
    if (this.eye.texture.key !== key) this.eye.setTexture(key);
    if (this.exit && s.stats.exited === 0 && Math.hypot(player.x - this.exit.x, player.y - this.exit.y) < 50) {
      s.stats.exited = 1;
      bus.emit('stats');
    }
  }

  /** E near the barrier when nothing is gulpable. */
  interact(): void {
    const { player, zone, s, bus, scene, fx } = this.c;
    if (this.busy || s.stats.named || player.x < zone.dragon!.barrierX - DRAGON.interactRange) return;
    if (s.stats.items < 3 || !s.stats.waterBlade) return void bus.emit('say', 'dragon_locked');
    this.busy = true;
    player.frozen = true;
    fx.slowMo(800);
    scene.cameras.main.flash(400, 255, 209, 102);
    bus.emit('say', 'dragon', 0);
    scene.time.delayedCall(1800, () => {
      s.stats.named = 1;
      bus.emit('dragon-named');
      bus.emit('stats');
    });
    scene.time.delayedCall(3400, () => {
      player.frozen = false;
      bus.emit('say', 'dragon', 1);
      this.showExit();
    });
  }

  private showExit(): void {
    const { scene, zone } = this.c;
    const e = zone.exit!;
    const glow = scene.add.image(e.x, e.y, 'glow').setScale(3).setTint(0xfff3b0).setBlendMode(Phaser.BlendModes.ADD).setDepth(150);
    this.exit = scene.add.image(e.x, e.y, 'ring').setScale(0.7).setTint(0xfff3b0).setDepth(151);
    scene.tweens.add({ targets: [glow, this.exit], alpha: 0.5, duration: 700, yoyo: true, repeat: -1 });
  }
}
