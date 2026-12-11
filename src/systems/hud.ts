import Phaser from 'phaser';
import { PLAYER, SKILLS, FOLLOWERS, EVOLUTION } from '../config';
import { SKILL_SLOTS, SKILL_NAMES } from '../data/enemies';
import type { Ctx } from './ctx';
import type { Skills } from './skills';
import type { Objectives } from './objectives';
import { stageTitle } from './evolution';
import { villageTier, TIER_NAME } from './villageView';

const ICON_COLORS = [0x4fc3f7, 0xf2f2ea, 0xff7a29, 0xffe94d];
const FONT = 'Georgia, serif';

/** Fixed-screen HUD. Text is only re-set when its value changes. */
export class Hud {
  private hpFill: Phaser.GameObjects.Rectangle;
  private title: Phaser.GameObjects.Text;
  private mana: Phaser.GameObjects.Text;
  private objective: Phaser.GameObjects.Text;
  private team: Phaser.GameObjects.Text;
  private frames: Phaser.GameObjects.Rectangle[] = [];
  private icons: Phaser.GameObjects.Arc[] = [];
  private sweep: Phaser.GameObjects.Graphics;
  private ult: Phaser.GameObjects.Text;
  private cache = '';

  constructor(private c: Ctx, private skills: Skills, private objectives: Objectives) {
    const sc = c.scene;
    const fixed = <T extends Phaser.GameObjects.GameObject & Phaser.GameObjects.Components.ScrollFactor
      & Phaser.GameObjects.Components.Depth>(o: T): T => o.setScrollFactor(0).setDepth(1000);

    fixed(sc.add.rectangle(20, 20, 204, 16, 0x0b0d14, 0.8).setOrigin(0).setStrokeStyle(1, 0x7ed6f2, 0.6));
    this.hpFill = fixed(sc.add.rectangle(22, 22, 200, 12, 0x7ed6f2).setOrigin(0));
    this.title = fixed(sc.add.text(20, 40, '', { fontFamily: FONT, fontSize: '15px', color: '#e8f6ff' }));
    this.mana = fixed(sc.add.text(480, 22, '', { fontFamily: FONT, fontSize: '18px', color: '#9fe8ff',
      stroke: '#0b0d14', strokeThickness: 4 }).setOrigin(0.5));
    this.objective = fixed(sc.add.text(940, 18, '', { fontFamily: FONT, fontSize: '14px', color: '#ffd166',
      align: 'right', wordWrap: { width: 300 }, backgroundColor: '#0b0d14aa', padding: { x: 6, y: 4 } }).setOrigin(1, 0));
    this.team = fixed(sc.add.text(940, 620, '', { fontFamily: FONT, fontSize: '14px', color: '#e8f6ff',
      backgroundColor: '#0b0d14aa', padding: { x: 6, y: 3 } }).setOrigin(1, 1));

    for (let i = 0; i < 4; i++) {
      const x = 42 + i * 54;
      this.frames.push(fixed(sc.add.rectangle(x, 594, 46, 46, 0x0b0d14, 0.8).setStrokeStyle(2, 0x46536e)));
      this.icons.push(fixed(sc.add.circle(x, 594, 12, ICON_COLORS[i])));
      fixed(sc.add.text(x - 20, 573, `${i + 1}`, { fontFamily: FONT, fontSize: '12px', color: '#ffffff' }));
    }
    this.sweep = fixed(sc.add.graphics());
    this.ult = fixed(sc.add.text(42, 556, '', { fontFamily: FONT, fontSize: '14px', color: '#ffd166',
      stroke: '#0b0d14', strokeThickness: 4 }).setOrigin(0, 0.5));
  }

  update(): void {
    const { s } = this.c;
    this.hpFill.width = 200 * Math.max(0, s.hp) / PLAYER.maxHp;

    // Skill cooldown sweeps: a shrinking dark pie over each icon.
    this.sweep.clear();
    for (let i = 0; i < 4; i++) {
      const id = SKILL_SLOTS[i];
      const cd = this.skills.cooldowns[id];
      if (cd > 0) {
        const f = cd / SKILLS[id].cooldownMs;
        this.sweep.fillStyle(0x000000, 0.6);
        this.sweep.slice(42 + i * 54, 594, 23, -Math.PI / 2, -Math.PI / 2 + f * Math.PI * 2, false).fillPath();
      }
    }

    const ultReady = this.skills.cooldowns.bigGulp <= 0;
    const ultCd = Math.ceil(this.skills.cooldowns.bigGulp / 1000);
    const souls = s.zone === 3 ? `   Souls ${Math.min(s.stats.souls, EVOLUTION.awakeningSouls)}/${EVOLUTION.awakeningSouls}` : '';
    const life = s.zone >= 2 && s.stage < 3 ? `   Lifetime ${s.stats.lifetimeMana}/${EVOLUTION.seedLifetimeMana}` : '';
    const key = `${s.stage}|${s.mana}|${life}|${souls}|${this.objectives.text}|${s.followers.length}|${s.selected}|${s.skills.length}|${s.hasBigGulp}|${ultReady}|${ultCd}`;
    if (key === this.cache) return;
    this.cache = key;

    this.title.setText(stageTitle(s.stage));
    this.mana.setText(`Mana ${s.mana}${life}${souls}`);
    this.objective.setText(this.objectives.text).setVisible(this.objectives.text !== '');
    this.team.setText(`Followers ${s.followers.length}/${FOLLOWERS.cap}   ·   ${TIER_NAME[villageTier(s)]}`);
    for (let i = 0; i < 4; i++) {
      const owned = s.skills.includes(SKILL_SLOTS[i]);
      this.icons[i].setAlpha(owned ? 1 : 0.15);
      this.frames[i].setStrokeStyle(2, i === s.selected ? 0xffd166 : 0x46536e).setAlpha(owned ? 1 : 0.6);
    }
    const sel = SKILL_SLOTS[s.selected];
    const hand = s.skills.includes(sel) ? SKILL_NAMES[sel] : 'Body Bump';
    this.ult.setText(s.hasBigGulp
      ? (ultReady ? 'Space: BIG GULP ready' : `Big Gulp ${ultCd}s   ·   Space: ${hand}`)
      : `Space: ${hand}`);
  }
}
