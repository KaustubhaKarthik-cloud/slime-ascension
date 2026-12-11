import Phaser from 'phaser';
import { bakeAll } from '../systems/textures';
import { RUN, newRun } from '../systems/state';

const FONT = 'Georgia, serif';

export class StartScene extends Phaser.Scene {
  constructor() { super('Start'); }

  create(): void {
    bakeAll(this); // camera is still at 0,0 here, which texture baking needs
    this.cameras.main.setBackgroundColor('#141a26');
    this.add.text(480, 120, 'SLIME TO DEMON LORD', {
      fontFamily: FONT, fontSize: '50px', color: '#ffd166', fontStyle: 'bold', stroke: '#1a0f2e', strokeThickness: 8,
    }).setOrigin(0.5);
    this.add.text(480, 172, 'Every legend starts as something small.', {
      fontFamily: FONT, fontSize: '18px', color: '#9fe8ff', fontStyle: 'italic',
    }).setOrigin(0.5);

    const slime = this.add.image(480, 270, 'slime1').setScale(2.4);
    this.tweens.add({ targets: slime, scaleX: 2.7, scaleY: 2.1, duration: 520, yoyo: true, repeat: -1, ease: 'Sine.InOut' });

    const controls = [
      'WASD / Arrows   move',
      'Space / J   attack with the selected skill',
      'E / K   gulp a weakened monster or an item',
      'Q / L   name a wild monster (costs mana)',
      '1 - 4   select skill        P / Esc   pause',
    ];
    this.add.text(480, 410, controls.join('\n'), {
      fontFamily: FONT, fontSize: '16px', color: '#e8f6ff', align: 'center', lineSpacing: 6,
    }).setOrigin(0.5);

    const go = this.add.text(480, 560, 'Press Space to begin your small beginning.', {
      fontFamily: FONT, fontSize: '22px', color: '#ffd166',
    }).setOrigin(0.5);
    this.tweens.add({ targets: go, alpha: 0.35, duration: 800, yoyo: true, repeat: -1 });

    this.input.keyboard!.once('keydown-SPACE', () => {
      RUN.s = newRun();
      this.scene.start('Game');
    });
  }
}
