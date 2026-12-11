import Phaser from 'phaser';
import { PLAYER, COSTS, HEAL, ENEMIES, RESPAWN, GULP } from '../config';
import { SKILL_SLOTS, SKILL_NAMES } from '../data/enemies';
import type { Ctx } from './ctx';
import type { Enemy } from './enemies';
import { addMana, firstTime } from './state';
import { sfx } from './audio';

interface Item {
  kind: 'herb' | 'crystal';
  x: number; y: number;
  img: Phaser.GameObjects.Image;
  active: boolean;
}

/** Gulping: items any time, weakened monsters in range. First gulp of a species grants its skill. */
export class Gulp {
  private items: Item[] = [];
  private prompt: Phaser.GameObjects.Text;

  constructor(private c: Ctx) {
    for (const it of c.zone.items) {
      const img = c.scene.add.image(it.x, it.y, it.kind).setDepth(300);
      // Crystals pulse, herbs sway: one looping tween each, no per-frame work.
      c.scene.tweens.add({
        targets: img, duration: it.kind === 'crystal' ? 900 : 1300, yoyo: true, repeat: -1, ease: 'Sine.InOut',
        ...(it.kind === 'crystal' ? { alpha: 0.55 } : { scale: 1.12 }),
      });
      this.items.push({ kind: it.kind, x: it.x, y: it.y, img, active: true });
    }
    this.prompt = c.scene.add.text(0, 0, 'E  gulp', {
      fontFamily: 'Georgia, serif', fontSize: '13px', color: '#ffffff', backgroundColor: '#0b0d14aa',
      padding: { x: 4, y: 1 },
    }).setOrigin(0.5).setDepth(960).setVisible(false);
    c.bus.on('gulp-enemy', (e: Enemy) => this.rewardEnemy(e));
  }

  private target(): Item | Enemy | null {
    const { player, enemies } = this.c;
    let best: Item | Enemy | null = null;
    let bd = PLAYER.gulpRange + player.radius;
    for (const it of this.items) {
      if (!it.active) continue;
      const d = Math.hypot(it.x - player.x, it.y - player.y);
      if (d < bd) { bd = d; best = it; }
    }
    for (const e of enemies.list) {
      if (!e.active || e.captured || !e.weakened) continue;
      const d = Math.hypot(e.x - player.x, e.y - player.y) - e.def.radius;
      if (d < bd) { bd = d; best = e; }
    }
    return best;
  }

  /** Called on the proximity timer: show the gulp prompt over the best target. */
  refreshPrompt(): void {
    const t = this.c.player.canAct ? this.target() : null;
    this.prompt.setVisible(!!t);
    if (t) this.prompt.setPosition(t.x, t.y - 34);
  }

  /** E: returns false if nothing was in range (the scene may use E for something else). */
  tryGulp(): boolean {
    const { player, s, bus, scene } = this.c;
    if (!player.canAct) return true;
    const t = this.target();
    if (!t) return false;
    if ('species' in t && t.maxHp > s.stage * GULP.maxHpPerStage) {
      bus.emit('say', 'gulp_tooStrong');
      return true;
    }
    player.lockedMs = PLAYER.gulpTimeMs;
    player.gulpStretch(PLAYER.gulpTimeMs);
    sfx.gulp();
    const img = 'species' in t ? t.sprite : t.img;
    if ('species' in t) this.c.enemies.capture(t);
    else t.active = false;
    scene.tweens.killTweensOf(img);
    scene.tweens.add({
      targets: img, x: player.x, y: player.y, scale: 0, duration: PLAYER.gulpTimeMs, ease: 'Cubic.In',
      onComplete: () => ('species' in t ? this.rewardEnemy(t) : this.rewardItem(t)),
    });
    return true;
  }

  private rewardItem(it: Item): void {
    const { s, bus, player, scene } = this.c;
    addMana(s, it.kind === 'herb' ? COSTS.herbMana : COSTS.crystalMana);
    if (it.kind === 'herb') player.heal(HEAL.herb);
    s.stats.items++;
    this.orbs(2);
    if (firstTime(s, 'firstGulp')) bus.emit('say', 'firstGulp', 0); // "A small beginning."
    else if (it.kind === 'herb' && firstTime(s, 'secondHerb')) bus.emit('say', 'firstGulp', 1);
    else if (it.kind === 'crystal' && firstTime(s, 'firstCrystal')) bus.emit('say', 'firstGulp', 2);
    it.img.setVisible(false);
    // Items come back too, so mana never runs dry.
    scene.time.delayedCall(RESPAWN.ms, () => {
      it.active = true;
      it.img.setPosition(it.x, it.y).setScale(1).setAlpha(1).setVisible(true);
      scene.tweens.add({ targets: it.img, duration: 1100, yoyo: true, repeat: -1, ease: 'Sine.InOut',
        ...(it.kind === 'crystal' ? { alpha: 0.55 } : { scale: 1.12 }) });
    });
    bus.emit('gulp', it.kind);
  }

  private rewardEnemy(e: Enemy): void {
    const { s, bus, player, enemies } = this.c;
    addMana(s, ENEMIES[e.species].mana);
    const skill = e.def.skill;
    if (firstTime(s, 'firstGulp')) bus.emit('say', 'firstGulp', 0);
    if (skill && !s.skills.includes(skill)) {
      s.skills.push(skill);
      s.selected = SKILL_SLOTS.indexOf(skill); // new skill goes straight into the hand
      if (!s.firstSkill) s.firstSkill = SKILL_NAMES[skill];
      bus.emit('say', `skill_${skill}`, 0);
      this.c.fx.showBanner(SKILL_NAMES[skill], `Skill acquired  ·  key ${s.selected + 1}`, '#9fe8ff');
    } else {
      player.heal(COSTS.repeatGulpHeal);
    }
    if (skill === 'waterBlade') s.stats.waterBlade = 1;
    if (e.species === 'packLeader') s.stats.leader = 1;
    if (e.species === 'stormEagle') s.stats.eagle = 1;
    if (!s.gulped.includes(e.species)) s.gulped.push(e.species);
    this.orbs(5);
    enemies.remove(e);
    bus.emit('gulp', e.species);
  }

  private orbs(n: number): void {
    const { fx, player } = this.c;
    fx.manaOrbs(player.x, player.y, 480, 22, n);
  }
}
