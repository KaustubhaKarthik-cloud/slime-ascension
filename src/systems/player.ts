import Phaser from 'phaser';
import { PLAYER, SEED, JUICE } from '../config';
import { STAGE_RADII } from '../art/slimeArt';
import type { Species } from '../data/enemies';
import type { RunState } from './state';
import type { Fx } from './fx';
import { sfx } from './audio';

/** The slime: movement, squash and stretch, HP, invulnerability, popping. */
export class Player {
  readonly sprite: Phaser.Physics.Arcade.Image;
  private aura: Phaser.GameObjects.Image;
  facing = 0;
  lockedMs = 0;
  frozen = false; // cinematics
  dead = false;
  /** 0..1, tweened by gulps: stretches the slime. */
  stretch = 0;
  private invulnMs = 0;
  private wobble = 0;

  constructor(private scene: Phaser.Scene, private s: RunState, private fx: Fx,
    private bus: Phaser.Events.EventEmitter, x: number, y: number) {
    this.aura = scene.add.image(x, y, 'ring').setDepth(499).setVisible(false);
    this.sprite = scene.physics.add.image(x, y, 'slime1').setDepth(500);
    this.sprite.setCollideWorldBounds(true);
    this.setStage(s.stage);
  }

  get x(): number { return this.sprite.x; }
  get y(): number { return this.sprite.y; }
  get radius(): number { return STAGE_RADII[this.s.stage]; }
  get canAct(): boolean { return !this.dead && !this.frozen && this.lockedMs <= 0; }

  setStage(stage: 1 | 2 | 3 | 4): void {
    this.sprite.setTexture(`slime${stage}`);
    const r = STAGE_RADII[stage];
    const half = this.sprite.width / 2;
    const br = r * 0.85;
    this.sprite.body!.setCircle(br, half - br, half - br);
    this.aura.setVisible(stage >= 3).setTint(stage === 4 ? 0xffd166 : 0x7b61ff);
  }

  speed(): number {
    return PLAYER.speed * (this.s.stage >= 3 ? SEED.playerSpeedMult : 1);
  }

  update(dt: number, mx: number, my: number): void {
    const body = this.sprite.body as Phaser.Physics.Arcade.Body;
    if (this.lockedMs > 0) this.lockedMs -= dt;
    if (this.invulnMs > 0) {
      this.invulnMs -= dt;
      this.sprite.setAlpha(this.invulnMs > 0 && Math.floor(this.invulnMs / 80) % 2 === 0 ? 0.35 : 1);
    }
    const moving = this.canAct && (mx !== 0 || my !== 0);
    if (moving) {
      const len = Math.hypot(mx, my);
      this.facing = Math.atan2(my, mx);
      body.setVelocity((mx / len) * this.speed(), (my / len) * this.speed());
    } else {
      body.setVelocity(0, 0);
    }
    // Squash and stretch: bouncy hop while moving, slow breath when idle, long stretch on gulp.
    this.wobble += dt * (moving ? 0.018 : 0.004);
    const amp = moving ? 0.1 : 0.03;
    const w = Math.sin(this.wobble) * amp;
    this.sprite.setScale((1 + w) * (1 - 0.25 * this.stretch), (1 - w) * (1 + 0.4 * this.stretch));
    if (this.aura.visible) {
      this.aura.setPosition(this.x, this.y);
      const pulse = 0.5 + 0.25 * Math.sin(this.wobble * 0.7);
      this.aura.setScale(this.radius * 2.9 / 128).setAlpha(pulse);
    }
  }

  heal(n: number): void {
    this.s.hp = Math.min(PLAYER.maxHp, this.s.hp + n);
  }

  hurt(damage: number, by: Species): void {
    if (this.dead || this.invulnMs > 0 || this.frozen) return;
    this.s.hp -= damage;
    this.invulnMs = PLAYER.invulnerableMs;
    sfx.hurt();
    if (damage >= JUICE.bigHitTaken) this.fx.shake();
    if (this.s.hp <= 0) this.pop(by);
  }

  /** Death: pop into droplets, reform at the respawn point. No game over. */
  private pop(by: Species): void {
    this.dead = true;
    this.s.hp = 0;
    sfx.pop();
    this.fx.burst(this.x, this.y, 0x7ed6f2, 16, 260, 700, 1.4);
    this.sprite.setVisible(false);
    this.aura.setVisible(false);
    (this.sprite.body as Phaser.Physics.Arcade.Body).setVelocity(0, 0).setEnable(false);
    this.bus.emit('player-died', by);
  }

  respawn(x: number, y: number): void {
    this.s.mana -= Math.floor(this.s.mana * PLAYER.deathManaLossPct);
    this.s.hp = PLAYER.maxHp;
    this.dead = false;
    this.sprite.setPosition(x, y).setVisible(true).setAlpha(1);
    (this.sprite.body as Phaser.Physics.Arcade.Body).setEnable(true);
    this.setStage(this.s.stage);
    this.invulnMs = PLAYER.invulnerableMs;
    this.fx.burst(x, y, 0x7ed6f2, 10, -120, 500); // droplets gather back
    this.scene.cameras.main.flash(250, 126, 214, 242);
  }

  /** Long stretch for gulps. */
  gulpStretch(ms: number): void {
    this.scene.tweens.add({ targets: this, stretch: 1, duration: ms / 2, yoyo: true, ease: 'Sine.InOut' });
  }
}
