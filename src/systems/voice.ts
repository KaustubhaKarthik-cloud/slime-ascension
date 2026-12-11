import Phaser from 'phaser';
import { VOICE } from '../config';
import { LINES, type LineKey } from '../data/lines';
import { sfx } from './audio';

/**
 * The Voice: bottom-centre text queue, typewriter effect, auto-dismiss after 3 s,
 * or the next line takes over after a short gap. Listens for 'say' on the bus.
 */
export class Voice {
  private box: Phaser.GameObjects.Rectangle;
  private text: Phaser.GameObjects.Text;
  private queue: string[] = [];
  private line = '';
  private shown = 0;
  private holdLeft = 0;
  private charAcc = 0;

  constructor(scene: Phaser.Scene, bus: Phaser.Events.EventEmitter) {
    this.box = scene.add.rectangle(472, 592, 480, 52, 0x0b0d14, 0.78)
      .setStrokeStyle(1, 0x7ed6f2, 0.5).setScrollFactor(0).setDepth(1000).setVisible(false);
    this.text = scene.add.text(472, 592, '', {
      fontFamily: 'Georgia, serif', fontSize: '17px', color: '#e8f6ff', align: 'center',
      wordWrap: { width: 460 },
    }).setOrigin(0.5).setScrollFactor(0).setDepth(1001);
    bus.on('say', (key: LineKey, index = 0) => this.say(LINES[key][index] ?? LINES[key][0]));
  }

  say(line: string): void {
    if (line === this.line || this.queue.includes(line)) return;
    if (this.queue.length >= VOICE.maxQueue) this.queue.shift();
    this.queue.push(line);
  }

  /** realDelta: unscaled ms, so slow motion never slows The Voice. */
  update(realDelta: number): void {
    if (this.line && this.shown < this.line.length) {
      this.charAcc += realDelta;
      while (this.charAcc >= VOICE.charMs && this.shown < this.line.length) {
        this.charAcc -= VOICE.charMs;
        this.shown++;
        if (this.shown % 3 === 0) sfx.voice();
      }
      this.text.setText(this.line.slice(0, this.shown));
      return;
    }
    if (this.line) {
      this.holdLeft -= realDelta;
      // Next line takes over after a short gap; otherwise hold the full 3 s.
      const done = this.queue.length > 0 ? this.holdLeft <= VOICE.holdMs - VOICE.gapMs : this.holdLeft <= 0;
      if (!done) return;
      this.line = '';
      this.text.setText('');
      this.box.setVisible(false);
    }
    const next = this.queue.shift();
    if (next) {
      this.line = next;
      this.shown = 0;
      this.charAcc = 0;
      this.holdLeft = VOICE.holdMs;
      this.box.setVisible(true);
    }
  }
}
