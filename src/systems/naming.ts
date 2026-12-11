import Phaser from 'phaser';
import { PLAYER, COSTS, FOLLOWERS } from '../config';
import type { Ctx } from './ctx';
import { NAMES, firstTime } from './state';
import { sfx } from './audio';

interface Wild {
  key: string;
  kind: 'goblin' | 'ogre';
  x: number; y: number;
  img: Phaser.GameObjects.Image;
}

/** Wild goblins and ogres stand neutral. Q near one spends mana to name it: it evolves and follows. */
export class Naming {
  private wild: Wild[] = [];
  private prompt: Phaser.GameObjects.Text;
  private near: Wild | null = null;

  constructor(private c: Ctx) {
    c.zone.neutrals.forEach((n, i) => {
      const key = `${c.zone.id}:${i}`;
      if (c.s.namedSpawns.includes(key)) return;
      const img = c.scene.add.image(n.x, n.y, n.kind).setDepth(350);
      c.scene.tweens.add({ targets: img, y: n.y - 3, duration: 700 + i * 60, yoyo: true, repeat: -1, ease: 'Sine.InOut' });
      this.wild.push({ key, kind: n.kind, x: n.x, y: n.y, img });
    });
    this.prompt = c.scene.add.text(0, 0, '', {
      fontFamily: 'Georgia, serif', fontSize: '13px', color: '#ffd166', backgroundColor: '#0b0d14aa',
      padding: { x: 4, y: 1 },
    }).setOrigin(0.5).setDepth(960).setVisible(false);
  }

  private cost(w: Wild): number {
    return w.kind === 'ogre' ? COSTS.nameOgre : COSTS.nameGoblin;
  }

  /** Proximity timer: name prompt and the first-goblin Voice tip. */
  refreshPrompt(): void {
    const { player, bus, s } = this.c;
    this.near = null;
    let bd = PLAYER.nameRange + player.radius;
    for (const w of this.wild) {
      const d = Math.hypot(w.x - player.x, w.y - player.y);
      if (d < 300 && w.kind === 'goblin' && firstTime(s, 'seeGoblin')) bus.emit('say', 'zone2_intro', 1);
      if (d < bd) { bd = d; this.near = w; }
    }
    const w = this.near;
    this.prompt.setVisible(!!w && player.canAct);
    if (w) this.prompt.setText(`Q  name for ${this.cost(w)} mana`).setPosition(w.x, w.y - 36);
  }

  tryName(): void {
    const { s, bus, fx, scene, player } = this.c;
    const w = this.near;
    if (!w || !player.canAct) return;
    if (s.followers.length >= FOLLOWERS.cap) return void bus.emit('say', 'follower_cap');
    const cost = this.cost(w);
    if (s.mana < cost) return void bus.emit('say', 'need_mana');

    s.mana -= cost; // spending never reduces lifetime mana
    const named = s.followers.filter((f) => f.kind === w.kind).length;
    const name = NAMES[w.kind][Math.min(named, NAMES[w.kind].length - 1)];
    s.followers.push({ name, kind: w.kind });
    s.namedSpawns.push(w.key);
    if (w.kind === 'goblin') s.stats.goblins++;
    else s.stats.ogre = 1;
    if (!s.firstName) s.firstName = name;

    sfx.name();
    fx.burst(w.x, w.y, 0xffd166, 18, 220, 700, 1.2);
    fx.burst(w.x, w.y, 0xffffff, 8, 120, 500);
    scene.cameras.main.flash(120, 255, 236, 180);
    this.wild.splice(this.wild.indexOf(w), 1);
    this.prompt.setVisible(false);
    scene.tweens.killTweensOf(w.img);
    w.img.setTexture(`${w.kind}_named`).setScale(0.6);
    scene.tweens.add({
      targets: w.img, scale: 1.25, duration: 260, yoyo: true, ease: 'Back.Out',
      onComplete: () => {
        w.img.destroy();
        bus.emit('named', { name, kind: w.kind, x: w.x, y: w.y });
      },
    });
    bus.emit('say', `naming_${name}`);
  }
}
