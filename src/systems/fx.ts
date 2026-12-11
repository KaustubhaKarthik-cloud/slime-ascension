import Phaser from 'phaser';
import { JUICE } from '../config';

interface Particle {
  img: Phaser.GameObjects.Image;
  active: boolean;
  x: number; y: number; vx: number; vy: number;
  life: number; max: number;
  homing: boolean; tx: number; ty: number;
}

interface Effect {
  g: Phaser.GameObjects.Graphics;
  active: boolean;
  t: number; ms: number;
  x: number; y: number;
  follow: { x: number; y: number; active?: boolean } | null;
  draw: ((g: Phaser.GameObjects.Graphics, p: number) => void) | null;
}

/**
 * Cheap juice: pooled particles (capped at JUICE.maxParticles), pooled effect graphics,
 * banners, rings, shake and slow motion. Nothing allocates per frame.
 */
export class Fx {
  timeScale = 1;
  private parts: Particle[] = [];
  private effects: Effect[] = [];
  private banner: Phaser.GameObjects.Text;
  private sub: Phaser.GameObjects.Text;

  constructor(private scene: Phaser.Scene) {
    for (let i = 0; i < JUICE.maxParticles; i++) {
      const img = scene.add.image(0, 0, 'dot').setVisible(false).setDepth(900);
      this.parts.push({ img, active: false, x: 0, y: 0, vx: 0, vy: 0, life: 0, max: 1, homing: false, tx: 0, ty: 0 });
    }
    this.banner = scene.add.text(480, 260, '', {
      fontFamily: 'Georgia, serif', fontSize: '54px', color: '#ffd166', fontStyle: 'bold',
      stroke: '#1a0f2e', strokeThickness: 8,
    }).setOrigin(0.5).setScrollFactor(0).setDepth(1100).setAlpha(0);
    this.sub = scene.add.text(480, 318, '', {
      fontFamily: 'Georgia, serif', fontSize: '20px', color: '#ffffff', stroke: '#1a0f2e', strokeThickness: 5,
    }).setOrigin(0.5).setScrollFactor(0).setDepth(1100).setAlpha(0);
  }

  private take(): Particle | null {
    for (const p of this.parts) if (!p.active) return p;
    return null; // cap reached: skip the particle, never allocate
  }

  /** World-space burst. */
  burst(x: number, y: number, tint: number, count: number, speed: number, lifeMs: number, scale = 1): void {
    for (let i = 0; i < count; i++) {
      const p = this.take();
      if (!p) return;
      const a = (i / count) * Math.PI * 2 + Math.random() * 0.4;
      const s = speed * (0.6 + Math.random() * 0.4);
      this.start(p, x, y, Math.cos(a) * s, Math.sin(a) * s, lifeMs, tint, scale, false, false);
    }
  }

  /** Mana orbs from a world point to a screen point (the HUD mana counter). */
  manaOrbs(worldX: number, worldY: number, hudX: number, hudY: number, count: number): void {
    const cam = this.scene.cameras.main;
    for (let i = 0; i < count; i++) {
      const p = this.take();
      if (!p) return;
      const a = Math.random() * Math.PI * 2;
      this.start(p, worldX - cam.scrollX, worldY - cam.scrollY, Math.cos(a) * 160, Math.sin(a) * 160, 900, 0x6fd3ff, 1.1, true, true);
      p.tx = hudX;
      p.ty = hudY;
    }
  }

  private start(p: Particle, x: number, y: number, vx: number, vy: number, life: number, tint: number,
    scale: number, homing: boolean, screen: boolean): void {
    p.active = true;
    p.x = x; p.y = y; p.vx = vx; p.vy = vy;
    p.life = life; p.max = life; p.homing = homing;
    p.img.setVisible(true).setTint(tint).setScale(scale).setAlpha(1)
      .setScrollFactor(screen ? 0 : 1).setDepth(screen ? 1050 : 900);
  }

  /** Run a skill effect: draw(g, progress 0..1) each frame for ms, at (x,y) or following a target. */
  play(x: number, y: number, ms: number, draw: (g: Phaser.GameObjects.Graphics, p: number) => void,
    follow: Effect['follow'] = null, depth = 800): void {
    let e = this.effects.find((f) => !f.active);
    if (!e) {
      if (this.effects.length >= 40) return;
      e = { g: this.scene.add.graphics(), active: false, t: 0, ms: 1, x: 0, y: 0, follow: null, draw: null };
      this.effects.push(e);
    }
    e.active = true; e.t = 0; e.ms = ms; e.x = x; e.y = y; e.follow = follow; e.draw = draw;
    e.g.setVisible(true).setDepth(depth);
  }

  update(dt: number): void {
    const s = dt / 1000;
    for (const p of this.parts) {
      if (!p.active) continue;
      p.life -= dt;
      if (p.life <= 0) { p.active = false; p.img.setVisible(false); continue; }
      if (p.homing) {
        // curve toward the HUD target after a short spray
        const k = 1 - p.life / p.max;
        p.vx += ((p.tx - p.x) * 14 * k - p.vx * 2) * s;
        p.vy += ((p.ty - p.y) * 14 * k - p.vy * 2) * s;
        if (Math.abs(p.tx - p.x) + Math.abs(p.ty - p.y) < 14) { p.active = false; p.img.setVisible(false); continue; }
      } else {
        p.vx *= 1 - 2 * s;
        p.vy *= 1 - 2 * s;
        p.img.setAlpha(p.life / p.max);
      }
      p.x += p.vx * s;
      p.y += p.vy * s;
      p.img.setPosition(p.x, p.y);
    }
    for (const e of this.effects) {
      if (!e.active || !e.draw) continue;
      e.t += dt;
      if (e.t >= e.ms || (e.follow && e.follow.active === false)) {
        e.active = false; e.g.clear(); e.g.setVisible(false); continue;
      }
      e.g.clear();
      e.g.setPosition(e.follow ? e.follow.x : e.x, e.follow ? e.follow.y : e.y);
      e.draw(e.g, e.t / e.ms);
    }
  }

  /** Full-screen centre banner for evolutions and zone names. */
  showBanner(title: string, subtitle = '', color = '#ffd166'): void {
    this.scene.tweens.killTweensOf([this.banner, this.sub]);
    this.banner.setText(title).setColor(color).setAlpha(0).setScale(0.6);
    this.sub.setText(subtitle).setAlpha(0);
    this.scene.tweens.add({ targets: this.banner, alpha: 1, scale: 1, duration: 450, ease: 'Back.Out',
      hold: 1800, yoyo: true });
    this.scene.tweens.add({ targets: this.sub, alpha: 1, duration: 450, delay: 200, hold: 1600, yoyo: true });
  }

  /** Gold ring flash (tier upgrades, awakening). */
  ring(x: number, y: number, color: number, maxScale: number): void {
    const r = this.scene.add.image(x, y, 'ring').setTint(color).setDepth(850).setScale(0.2);
    this.scene.tweens.add({ targets: r, scale: maxScale, alpha: 0, duration: 700, ease: 'Cubic.Out', onComplete: () => r.destroy() });
  }

  shake(): void {
    this.scene.cameras.main.shake(180, 0.008);
  }

  /** Brief slow motion, measured in real milliseconds. */
  slowMo(realMs = JUICE.slowMoMs): void {
    const k = JUICE.slowMoScale;
    this.setScale(k);
    window.setTimeout(() => { if (this.scene.sys.isActive()) this.setScale(1); }, realMs);
  }

  private setScale(k: number): void {
    this.timeScale = k;
    this.scene.time.timeScale = k;
    this.scene.tweens.timeScale = k;
    this.scene.physics.world.timeScale = 1 / k;
  }
}
