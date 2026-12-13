import './style.css';
import { Renderer } from './render/renderer';
import { Input } from './core/input';
import { CameraRig } from './core/camera';
import { Ui } from './ui/ui';
import { Menu, type Settings } from './ui/menu';
import { RUN, newRun } from './systems/state';
import { Game } from './game/game';
import { Ending } from './game/ending';
import { unlockAudio } from './systems/audio';
import { ground } from './world/terrain';
import { preloadModels } from './render/models';

unlockAudio();

const r = new Renderer(document.getElementById('app')!);
const ui = new Ui(r);
const input = new Input(r.gl.domElement);
const cam = new CameraRig(r);

let game: Game | null = null;
let ending: Ending | null = null;

const apply = (s: Settings): void => {
  cam.sensitivity = s.sensitivity;
  cam.invertY = s.invertY;
  r.setQuality(s.quality);
  game?.c.world.setQuality(s.quality);
};

function newRunGame(): void {
  game?.dispose();
  ending?.dispose();
  ending = null;
  ui.clearVoice();
  RUN.s = newRun();
  game = new Game(r, ui, RUN.s, input, cam, menu.settings.quality, () => {
    game?.dispose();
    game = null;
    input.unlock();
    ending = new Ending(r, ui, RUN.s);
  });
}

const menu = new Menu(ui.root, {
  play: (ch) => { if (!game) return; input.enabled = true; game.startAt(ch); input.lock(); },
  resume: () => { input.enabled = true; game?.setPaused(false); input.lock(); },
  quit: () => { newRunGame(); input.enabled = false; },
  apply,
});
apply(menu.settings);
input.enabled = false;
const loading = document.createElement('div');
loading.className = 'loading';
ui.root.appendChild(loading);
void preloadModels((k) => { loading.textContent = `Summoning creatures… ${Math.round(k * 100)}%`; }).then(() => {
  loading.remove();
  newRunGame();
});

const openPause = (): void => {
  if (!game?.started || game.leaving || menu.open) return;
  game.setPaused(true);
  input.enabled = false;
  menu.pause();
};
// Browsers swallow Esc while the pointer is locked: losing the lock opens the pause menu.
input.onLockChange = (locked) => { if (!locked) openPause(); };
r.gl.domElement.addEventListener('click', () => { if (game?.started && !menu.open) input.lock(); });

input.on(['Mouse0', 'KeyJ'], () => game?.attack());
input.on(['Mouse2', 'KeyE', 'KeyK'], () => game?.gulpKey());
input.on(['KeyQ', 'KeyL'], () => game?.nameKey());
input.on(['Space'], () => { if (ending && !ending.done) ending.skip(); else game?.jump(); });
input.onDoubleTap = (code) => { if (code === 'Space') game?.fly(); };
['Digit1', 'Digit2', 'Digit3', 'Digit4'].forEach((k, i) => input.on([k], () => game?.select(i)));
input.on(['KeyV'], () => { cam.fpp = !cam.fpp; });
// Wheel zoom in play only (menus keep their scrolling). Also stops Ctrl+wheel zooming the page.
window.addEventListener('wheel', (e) => {
  if (!input.enabled || !game?.started) return;
  e.preventDefault();
  cam.wheel(e.deltaY * (e.deltaMode === 1 ? 33 : 1));
}, { passive: false });
input.on(['KeyR'], () => {
  if (ending?.done) {
    newRunGame();
    input.enabled = false;
    menu.main();
    return;
  }
  game?.ultimate();
});
input.on(['Escape', 'KeyP'], () => {
  if (menu.open && game?.paused) { menu.show(false); game.setPaused(false); input.enabled = true; input.lock(); }
  else openPause();
});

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
  game?.update(realMs);
  ending?.update(realMs);
  r.render(realMs);
});

if (import.meta.env.DEV || location.search.includes('test')) {
  (window as unknown as { game: unknown }).game = {
    get zone() { return game; },
    get ending() { return ending; },
    get s() { return RUN.s; },
    stats,
    r,
    cam,
    menu,
    input,
    newGame: newRunGame,
    ground,
  };
}
