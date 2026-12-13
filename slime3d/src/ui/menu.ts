import { setVolume } from '../systems/audio';

export interface Settings { sensitivity: number; invertY: boolean; volume: number; quality: 'high' | 'low' }

const KEY = 'slime-demon-lord-settings';
const DEFAULTS: Settings = { sensitivity: 1, invertY: false, volume: 0.8, quality: 'high' };

export function loadSettings(): Settings {
  try {
    return { ...DEFAULTS, ...(JSON.parse(localStorage.getItem(KEY) ?? '{}') as Partial<Settings>) };
  } catch {
    return { ...DEFAULTS };
  }
}

const CONTROLS = `
  <div class="ctl">
    <div><kbd>W A S D</kbd></div><div>Move (relative to the camera)</div>
    <div><kbd>Mouse</kbd></div><div>Look around</div>
    <div><kbd>Arrow keys</kbd></div><div>Turn the camera (handy on a laptop touchpad)</div>
    <div><kbd>Left click</kbd> / <kbd>J</kbd></div><div>Attack with the selected skill</div>
    <div><kbd>Right click</kbd> / <kbd>E</kbd></div><div>Gulp (items, weakened monsters), talk</div>
    <div><kbd>Q</kbd></div><div>Name a goblin or ogre (costs mana)</div>
    <div><kbd>1 - 4</kbd></div><div>Select a skill</div>
    <div><kbd>Space</kbd></div><div>Jump (double jump once named)</div>
    <div><kbd>Space</kbd> ×2</div><div>Fly (Demon Lord forms), Space / Ctrl up and down</div>
    <div><kbd>Shift</kbd></div><div>Sprint</div>
    <div><kbd>R</kbd></div><div>Big Gulp (after the Awakening)</div>
    <div><kbd>Wheel</kbd></div><div>Zoom in / out</div>
    <div><kbd>V</kbd></div><div>Third person / first person</div>
    <div><kbd>Esc</kbd></div><div>Pause menu</div>
  </div>
  <p class="hint">Kill monsters for mana. Weaken one (white flashing bar) and gulp it to steal its power.</p>`;

/**
 * Main menu (over a slow flyover of the world) and the pause menu. Settings persist in
 * localStorage. All DOM.
 */
export class Menu {
  readonly settings = loadSettings();
  private el: HTMLDivElement;
  open = true;
  private mode: 'main' | 'pause' = 'main';

  constructor(parent: HTMLElement, private h: {
    play: (chapter: 1 | 2 | 3) => void; resume: () => void; quit: () => void; apply: (s: Settings) => void;
  }) {
    this.el = document.createElement('div');
    this.el.className = 'menu';
    parent.appendChild(this.el);
    setVolume(this.settings.volume);
    this.main();
  }

  private render(html: string, buttons: Array<[string, () => void]>): void {
    this.el.classList.toggle('main-reel', this.mode === 'main');
    this.el.innerHTML = html;
    const box = document.createElement('div');
    box.style.cssText = 'display:flex;flex-direction:column;gap:12px;align-items:center;margin-top:10px';
    for (const [label, fn] of buttons) {
      const b = document.createElement('button');
      b.textContent = label;
      b.dataset.label = label;
      b.addEventListener('click', (e) => { e.stopPropagation(); fn(); });
      box.appendChild(b);
    }
    this.el.appendChild(box);
    (box.firstChild as HTMLButtonElement | null)?.focus();
  }

  main(): void {
    this.mode = 'main';
    this.show(true);
    this.el.classList.remove('dim');
    this.render(`<h1>SLIME ASCENSION</h1><p class="tagline">Every legend starts as something small.</p>`, [
      ['Play', () => { this.show(false); this.h.play(1); }],
      ['Chapters', () => this.chapters()],
      ['Controls', () => this.controls()],
      ['Settings', () => this.settingsPage()],
      ['Credits', () => this.credits()],
    ]);
  }

  pause(): void {
    this.mode = 'pause';
    this.show(true);
    this.el.classList.add('dim');
    this.render('<h2>Paused</h2>', [
      ['Resume', () => { this.show(false); this.h.resume(); }],
      ['Controls', () => this.controls()],
      ['Settings', () => this.settingsPage()],
      ['Quit to menu', () => { this.h.quit(); this.main(); }],
    ]);
  }

  /** Chapter select: jump to a later chapter with the powers a full run would have there. */
  private chapters(): void {
    this.render('<h2>Chapters</h2><p class="tagline">Jump in where you like. Later chapters start with the powers you would have earned.</p>', [
      ['I · The Sealed Cave', () => { this.show(false); this.h.play(1); }],
      ['II · The World Above', () => { this.show(false); this.h.play(2); }],
      ['III · Demon Lord at Dusk', () => { this.show(false); this.h.play(3); }],
      ['Back', () => this.main()],
    ]);
  }

  private back(): void { if (this.mode === 'main') this.main(); else this.pause(); }

  private controls(): void {
    this.render(`<h2>Controls</h2><div class="panel">${CONTROLS}</div>`, [['Back', () => this.back()]]);
  }

  private credits(): void {
    this.render(`<h2>Credits</h2><div class="panel credits">
      Team T1 · Game Jam Hyderabad 2026 · theme: Small Beginnings<br>
      Built with Three.js, TypeScript and Vite.<br>
      Creature, character and nature models (CC0, public domain), restyled in-engine:<br>
      · Ultimate Monsters, Ultimate Stylized Nature, Universal Base Characters, Universal Animation Library, Modular Character Outfits – Fantasy, Bestiary – Dungeon Monsters and Characters – Fantasy Races by Quaternius (quaternius.com)<br>
      · Old Dragon model generated with Tripo (AI)<br>
      · KayKit Adventurers and Skeletons by Kay Lousberg (kaylousberg.itch.io)<br>
      The slime, world, cave, effects, sounds and music are made in code at runtime.<br>
      AI assistance: Claude (Anthropic) via Claude Code.</div>`, [['Back', () => this.back()]]);
  }

  private settingsPage(): void {
    const s = this.settings;
    this.render(`<h2>Settings</h2><div class="panel">
      <label>Mouse sensitivity <input id="sens" type="range" min="0.3" max="2.5" step="0.1" value="${s.sensitivity}"></label>
      <label>Invert Y <input id="inv" type="checkbox" ${s.invertY ? 'checked' : ''}></label>
      <label>Volume <input id="vol" type="range" min="0" max="1" step="0.05" value="${s.volume}"></label>
      <label>Graphics <select id="q"><option value="high">High (shadows, bloom)</option><option value="low">Low (faster)</option></select></label>
      </div>`, [['Back', () => this.back()]]);
    const q = this.el.querySelector<HTMLSelectElement>('#q')!;
    q.value = s.quality;
    const read = (): void => {
      s.sensitivity = Number(this.el.querySelector<HTMLInputElement>('#sens')!.value);
      s.invertY = this.el.querySelector<HTMLInputElement>('#inv')!.checked;
      s.volume = Number(this.el.querySelector<HTMLInputElement>('#vol')!.value);
      s.quality = q.value === 'low' ? 'low' : 'high';
      setVolume(s.volume);
      try { localStorage.setItem(KEY, JSON.stringify(s)); } catch { /* private mode */ }
      this.h.apply(s);
    };
    this.el.querySelectorAll('input, select').forEach((i) => i.addEventListener('input', read));
  }

  show(on: boolean): void {
    this.open = on;
    this.el.style.display = on ? '' : 'none';
  }
}
