import Phaser from 'phaser';
import { RUN, newRun } from '../systems/state';
import { LINES } from '../data/lines';

const FONT = 'Georgia, serif';

/** The small beginning chain is the theme, so it is the last thing the player sees. */
export class EndScene extends Phaser.Scene {
  constructor() { super('End'); }

  create(): void {
    const s = RUN.s;
    this.cameras.main.setBackgroundColor('#1a0f2e').fadeIn(1200);
    this.add.image(480, 150, 'slime4').setScale(1.6);
    this.add.text(480, 250, 'TRUE DEMON LORD', {
      fontFamily: FONT, fontSize: '48px', color: '#ffd166', fontStyle: 'bold', stroke: '#000000', strokeThickness: 6,
    }).setOrigin(0.5);

    const chain = ['1 herb', s.firstSkill || 'first skill', s.firstName ? `${s.firstName}, the first name` : 'first named goblin',
      'a village', 'a Demon Lord'];
    chain.forEach((step, i) => {
      const t = this.add.text(480, 310 + i * 34, i < chain.length - 1 ? `${step}   ↓` : step, {
        fontFamily: FONT, fontSize: i === 0 ? '24px' : '20px', color: i === chain.length - 1 ? '#ffd166' : '#e8f6ff',
      }).setOrigin(0.5).setAlpha(0);
      this.tweens.add({ targets: t, alpha: 1, delay: 900 + i * 650, duration: 500 });
    });

    const names = s.followers.map((f) => f.name).join(', ') || 'none';
    const facts = this.add.text(480, 500, `Total mana gathered: ${s.stats.lifetimeMana}\nNamed monsters: ${names}`, {
      fontFamily: FONT, fontSize: '16px', color: '#b388ff', align: 'center',
    }).setOrigin(0.5).setAlpha(0);
    const line = this.add.text(480, 560, LINES.finale[2], {
      fontFamily: FONT, fontSize: '18px', color: '#9fe8ff', fontStyle: 'italic',
    }).setOrigin(0.5).setAlpha(0);
    const again = this.add.text(480, 605, 'Press R to play again', {
      fontFamily: FONT, fontSize: '16px', color: '#ffffff',
    }).setOrigin(0.5).setAlpha(0);
    this.tweens.add({ targets: [facts, line, again], alpha: 1, delay: 900 + chain.length * 650, duration: 600 });

    this.input.keyboard!.once('keydown-R', () => {
      RUN.s = newRun();
      this.scene.start('Game');
    });
  }
}
