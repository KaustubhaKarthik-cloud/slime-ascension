import './style.css';
import { Renderer } from './render/renderer';
import { Input } from './core/input';
import { Ui } from './ui/ui';
import { RUN, newRun } from './systems/state';
import { Zone } from './game/zone';
import { Ending } from './game/ending';
import { unlockAudio } from './systems/audio';

unlockAudio();

const r = new Renderer(document.getElementById('app')!);
const ui = new Ui(r);
const input = new Input();

let zone: Zone | null = null;
let ending: Ending | null = null;
let title: HTMLDivElement | null = null;

function load(titleMode = false): void {
  zone?.dispose();
  zone = new Zone(r, ui, RUN.s, input, (end) => {
    if (end) {
      zone?.dispose();
      zone = null;
      ending = new Ending(r, ui, RUN.s);
      return;
    }
    RUN.s.zone = (RUN.s.zone + 1) as 2 | 3;
    load();
  }, titleMode);
}

function newGame(): void {
  ending?.dispose();
  ending = null;
  ui.clearVoice();
  RUN.s = newRun();
  load();
}

// Title screen: the live cave behind, the tiny slime idling in a slow orbit.
RUN.s = newRun();
load(true);
title = ui.overlay(`
  <div class="title">
    <h1>SLIME <span>to</span> DEMON LORD</h1>
    <p class="tagline">Every legend starts as something small.</p>
    <div class="controls">
      <div><kbd>WASD</kbd> move</div><div><kbd>Space</kbd> attack</div>
      <div><kbd>E</kbd> gulp</div><div><kbd>Q</kbd> name</div>
      <div><kbd>1-4</kbd> skill</div><div><kbd>P</kbd> pause</div>
    </div>
    <p class="go">Press Space to begin your small beginning</p>
  </div>`);

input.on(['Space', 'KeyJ'], () => {
  if (title) {
    title.classList.add('out');
    const t = title;
    setTimeout(() => t.remove(), 700);
    title = null;
    zone?.start();
    return;
  }
  zone?.attack();
});
input.on(['KeyE', 'KeyK'], () => zone?.gulpKey());
input.on(['KeyQ', 'KeyL'], () => zone?.nameKey());
['Digit1', 'Digit2', 'Digit3', 'Digit4'].forEach((k, i) => input.on([k], () => zone?.select(i)));
input.on(['KeyP', 'Escape'], () => zone?.togglePause());
input.on(['KeyR'], () => { if (ending?.done) newGame(); });

let last = performance.now();
let fpsAcc = 0;
let fpsN = 0;
const stats = { fps: 0 };
r.gl.setAnimationLoop((now) => {
  const realMs = Math.min(100, now - last);
  last = now;
  fpsAcc += realMs;
  fpsN++;
  if (fpsAcc > 1000) { stats.fps = Math.round((fpsN * 1000) / fpsAcc); fpsAcc = 0; fpsN = 0; }
  zone?.update(realMs);
  ending?.update(realMs);
  r.render(realMs);
});

if (import.meta.env.DEV) {
  (window as unknown as { game: unknown }).game = {
    get zone() { return zone; },
    get ending() { return ending; },
    get s() { return RUN.s; },
    stats,
    r,
    newGame,
  };
}
