import { PLAYER, SKILLS, FOLLOWERS, EVOLUTION, VOICE } from '../config';
import { speak, hush } from '../systems/voice';
import { SKILL_SLOTS, SKILL_NAMES } from '../data/enemies';
import { LINES, type LineKey } from '../data/lines';
import type { RunState } from '../systems/state';
import { sfx } from '../systems/audio';
import type { Renderer } from '../render/renderer';
import { ground } from '../world/terrain';

interface Pop { e: HTMLDivElement; x: number; y: number; z: number; age: number }

const STAGE_TITLE = ['', 'Slime', 'Named Slime', 'Demon Lord Seed', 'True Demon Lord'];
export const stageTitle = (stage: number): string => STAGE_TITLE[stage];
export const TIER_NAME = ['Empty clearing', 'Camp', 'Village', 'Town'];
const SKILL_COLORS = ['#4fc3f7', '#f2f2ea', '#ff7a29', '#ffe94d'];
const SKILL_GLYPH = ['≈', '✳', '▲', 'ϟ'];

const el = <K extends keyof HTMLElementTagNameMap>(tag: K, cls: string, parent: HTMLElement, text = ''): HTMLElementTagNameMap[K] => {
  const e = document.createElement(tag);
  e.className = cls;
  if (text) e.textContent = text;
  parent.appendChild(e);
  return e;
};

/** Immediate-mode pool of world-anchored DOM tags (prompts, names, HP bars). */
class TagPool {
  private els: HTMLDivElement[] = [];
  private used = 0;
  constructor(private parent: HTMLElement, private cls: string) {}
  begin(): void { this.used = 0; }
  next(): HTMLDivElement {
    let e = this.els[this.used];
    if (!e) { e = el('div', this.cls, this.parent); this.els.push(e); }
    this.used++;
    e.style.display = '';
    return e;
  }
  end(): void { for (let i = this.used; i < this.els.length; i++) this.els[i].style.display = 'none'; }
}

export interface CooldownView { cooldowns: Record<string, number> }

/** All screen UI is DOM: crisp text at any resolution, and no per-frame canvas redraws. */
export class Ui {
  readonly root: HTMLDivElement;
  private hud: HTMLDivElement;
  private hpFill: HTMLDivElement;
  private title: HTMLDivElement;
  private mana: HTMLDivElement;
  private objective: HTMLDivElement;
  private team: HTMLDivElement;
  private slots: HTMLDivElement[] = [];
  private sweeps: HTMLDivElement[] = [];
  private ult: HTMLDivElement;
  private voiceBox: HTMLDivElement;
  private letterbox: HTMLDivElement;
  private sub: HTMLDivElement;
  private talking = false;
  private banner: HTMLDivElement;
  private bannerT: HTMLDivElement;
  private bannerS: HTMLDivElement;
  private flashEl: HTMLDivElement;
  private fadeEl: HTMLDivElement;
  private compassEl: HTMLDivElement;
  private crosshair: HTMLDivElement;
  private pops: Pop[] = [];
  private popLayer: HTMLDivElement;
  private vignette: HTMLDivElement;
  private prompts: TagPool;
  private names: TagPool;
  private bars: TagPool;
  private cache = '';
  private pt = { x: 0, y: 0, visible: false };
  // Voice queue
  private queue: string[] = [];
  private line = '';
  private shown = 0;
  private holdLeft = 0;
  private charAcc = 0;

  constructor(private r: Renderer) {
    this.root = el('div', 'ui', document.body);
    const world = el('div', 'world', this.root);
    this.bars = new TagPool(world, 'hpbar');
    this.names = new TagPool(world, 'tag name');
    this.prompts = new TagPool(world, 'tag prompt');
    this.vignette = el('div', 'vignette', this.root);
    this.hud = el('div', 'hud', this.root);
    const hp = el('div', 'hp', this.hud);
    this.hpFill = el('div', 'fill', hp);
    this.title = el('div', 'stage', this.hud);
    this.mana = el('div', 'mana', this.hud);
    this.objective = el('div', 'objective', this.hud);
    this.team = el('div', 'team', this.hud);
    const bar = el('div', 'skills', this.hud);
    for (let i = 0; i < 4; i++) {
      const s = el('div', 'slot', bar);
      el('span', 'key', s, `${i + 1}`);
      const g = el('span', 'glyph', s, SKILL_GLYPH[i]);
      g.style.color = SKILL_COLORS[i];
      this.sweeps.push(el('div', 'sweep', s));
      this.slots.push(s);
    }
    this.ult = el('div', 'ult', this.hud);
    this.voiceBox = el('div', 'voice', this.root);
    this.letterbox = el('div', 'bars', this.root);
    this.sub = el('div', 'subtitle', this.root);
    this.banner = el('div', 'banner', this.root);
    this.bannerT = el('div', 'bt', this.banner);
    this.bannerS = el('div', 'bs', this.banner);
    this.flashEl = el('div', 'flash', this.root);
    this.fadeEl = el('div', 'fade', this.root);
    this.popLayer = el('div', 'world', this.root);
    this.crosshair = el('div', 'crosshair', this.hud);
    this.compassEl = el('div', 'compass', this.hud);
  }

  showHud(on: boolean): void { this.hud.style.display = on ? '' : 'none'; }
  setDusk(k: number): void { this.vignette.style.opacity = `${0.35 + 0.1 * k}`; }

  /** Full-screen colour flash. reduce-flash: alpha capped, never more than ~3/s by design. */
  flash(color: string, ms = 250, alpha = 0.55): void {
    const f = this.flashEl;
    f.style.transition = 'none';
    f.style.background = color;
    f.style.opacity = `${alpha}`;
    void f.offsetWidth;
    f.style.transition = `opacity ${ms}ms ease-out`;
    f.style.opacity = '0';
  }

  fade(toBlack: boolean, ms: number): void {
    this.fadeEl.style.transition = `opacity ${ms}ms ease`;
    this.fadeEl.style.opacity = toBlack ? '1' : '0';
  }

  showBanner(title: string, sub: string, color = '#ffd166'): void {
    this.bannerT.textContent = title;
    this.bannerT.style.color = color;
    this.bannerS.textContent = sub;
    const b = this.banner;
    b.classList.remove('on');
    void b.offsetWidth;
    b.classList.add('on');
  }

  say(key: LineKey, index = 0): void {
    const l = LINES[key];
    const line = l[index] ?? l[0];
    if (line === this.line || this.queue.includes(line)) return;
    if (this.queue.length >= VOICE.maxQueue) this.queue.shift();
    this.queue.push(line);
  }

  /** Real (unscaled) ms: slow motion never slows The Voice. */
  updateVoice(realMs: number): void {
    if (this.line && this.shown < this.line.length) {
      this.charAcc += realMs;
      while (this.charAcc >= VOICE.charMs && this.shown < this.line.length) {
        this.charAcc -= VOICE.charMs;
        this.shown++;
        if (this.shown % 3 === 0) sfx.voice();
      }
      this.voiceBox.textContent = this.line.slice(0, this.shown);
      return;
    }
    if (this.line) {
      this.holdLeft -= realMs;
      if (this.talking) return;
      const done = this.queue.length > 0 ? this.holdLeft <= VOICE.holdMs - VOICE.gapMs : this.holdLeft <= 0;
      if (!done) return;
      this.line = '';
      this.voiceBox.classList.remove('on');
    }
    const next = this.queue.shift();
    if (next) {
      this.line = next;
      this.shown = 0;
      this.charAcc = 0;
      this.holdLeft = VOICE.holdMs;
      this.voiceBox.textContent = '';
      this.voiceBox.classList.add('on');
      this.talking = true;
      void speak(next).then(() => { if (this.line === next) this.talking = false; });
    }
  }

  /** Letterbox bars for cinematics. */
  cinema(on: boolean): void { this.letterbox.classList.toggle('on', on); if (!on) this.subtitle(''); }

  /** Large centred subtitle for narration ('' hides it). */
  subtitle(text: string): void {
    this.sub.classList.toggle('on', !!text);
    if (text) this.sub.textContent = text;
  }

  clearVoice(): void {
    this.queue.length = 0;
    this.line = '';
    this.talking = false;
    hush();
    this.voiceBox.classList.remove('on');
  }

  // ---- world-anchored tags, immediate mode ----
  beginWorld(): void { this.prompts.begin(); this.names.begin(); this.bars.begin(); }
  endWorld(): void { this.prompts.end(); this.names.end(); this.bars.end(); }

  private place(e: HTMLElement, x: number, y: number, z: number): boolean {
    this.r.toScreen(x, y + ground(x, z), z, this.pt);
    if (!this.pt.visible) { e.style.display = 'none'; return false; }
    e.style.transform = `translate(${this.pt.x.toFixed(1)}px, ${this.pt.y.toFixed(1)}px) translate(-50%, -100%)`;
    return true;
  }

  prompt(text: string, x: number, y: number, z: number, gold = false): void {
    const e = this.prompts.next();
    if (e.textContent !== text) e.textContent = text;
    e.classList.toggle('gold', gold);
    this.place(e, x, y, z);
  }

  name(text: string, x: number, y: number, z: number): void {
    const e = this.names.next();
    if (e.textContent !== text) e.textContent = text;
    this.place(e, x, y, z);
  }

  bar(frac: number, weakened: boolean, x: number, y: number, z: number): void {
    const e = this.bars.next();
    if (!e.firstChild) el('div', 'f', e);
    const f = e.firstChild as HTMLDivElement;
    f.style.width = `${(frac * 100).toFixed(0)}%`;
    e.classList.toggle('weak', weakened);
    this.place(e, x, y, z);
  }

  /** Floating damage number at an absolute world point. */
  damage(n: number, x: number, y: number, z: number, big: boolean): void {
    let p = this.pops.find((q) => q.age < 0);
    if (!p) {
      if (this.pops.length >= 24) return;
      p = { e: el('div', 'dmg', this.popLayer), x: 0, y: 0, z: 0, age: -1 };
      this.pops.push(p);
    }
    Object.assign(p, { x: x + (Math.random() - 0.5) * 10, y, z, age: 0 });
    p.e.textContent = `${Math.round(n)}`;
    p.e.classList.toggle('big', big);
    p.e.style.display = '';
  }

  /** Real ms: rise and fade the damage numbers. */
  updatePops(realMs: number): void {
    for (const p of this.pops) {
      if (p.age < 0) continue;
      p.age += realMs;
      const k = p.age / 750;
      if (k >= 1) { p.age = -1; p.e.style.display = 'none'; continue; }
      this.r.toScreen(p.x, p.y + k * 30, p.z, this.pt);
      if (!this.pt.visible) { p.e.style.display = 'none'; continue; }
      p.e.style.display = '';
      p.e.style.opacity = `${1 - k * k}`;
      p.e.style.transform = `translate(${this.pt.x.toFixed(1)}px, ${this.pt.y.toFixed(1)}px) translate(-50%, -100%) scale(${1 + 0.4 * Math.max(0, 1 - k * 5)})`;
    }
  }

  /** Objective compass: rel = angle of the target relative to the camera (0 = ahead). */
  compass(rel: number | null, dist: number): void {
    if (rel === null) { this.compassEl.style.display = 'none'; return; }
    this.compassEl.style.display = '';
    const deg = (rel * 180) / Math.PI;
    const t = `<span style="transform:rotate(${deg.toFixed(0)}deg)">▲</span> ${Math.round(dist / 10)} m`;
    if (this.compassEl.innerHTML !== t) this.compassEl.innerHTML = t;
  }

  showCrosshair(on: boolean): void { this.crosshair.style.display = on ? '' : 'none'; }

  updateHud(s: RunState, cd: CooldownView, objective: string, tier: number): void {
    this.hpFill.style.width = `${Math.max(0, s.hp) / PLAYER.maxHp * 100}%`;
    this.hpFill.classList.toggle('low', s.hp < 35);
    for (let i = 0; i < 4; i++) {
      const id = SKILL_SLOTS[i];
      const c = cd.cooldowns[id];
      const f = c > 0 ? c / SKILLS[id].cooldownMs : 0;
      this.sweeps[i].style.background = f > 0 ? `conic-gradient(rgba(0,0,0,.65) ${f * 360}deg, transparent 0)` : 'none';
    }
    const ultCdMs = cd.cooldowns.bigGulp;
    const ultReady = ultCdMs <= 0;
    const ultCd = Math.ceil(ultCdMs / 1000);
    const souls = s.zone === 3 ? `<span class="sub">Souls ${Math.min(s.stats.souls, EVOLUTION.awakeningSouls)}/${EVOLUTION.awakeningSouls}</span>` : '';
    const life = s.zone >= 2 && s.stage < 3 ? `<span class="sub">Lifetime ${s.stats.lifetimeMana}/${EVOLUTION.seedLifetimeMana}</span>` : '';
    const key = `${s.stage}|${s.mana}|${life}|${souls}|${objective}|${s.followers.length}|${s.selected}|${s.skills.length}|${s.hasBigGulp}|${ultReady}|${ultCd}|${tier}`;
    if (key === this.cache) return;
    this.cache = key;
    this.title.textContent = stageTitle(s.stage);
    this.title.dataset.stage = `${s.stage}`;
    this.mana.innerHTML = `<b>◆ ${s.mana}</b> mana${life}${souls}`;
    this.objective.textContent = objective;
    this.objective.style.display = objective ? '' : 'none';
    this.team.textContent = `Followers ${s.followers.length}/${FOLLOWERS.cap}  ·  ${TIER_NAME[tier]}`;
    for (let i = 0; i < 4; i++) {
      const owned = s.skills.includes(SKILL_SLOTS[i]);
      this.slots[i].classList.toggle('owned', owned);
      this.slots[i].classList.toggle('sel', owned && i === s.selected);
      this.slots[i].title = owned ? SKILL_NAMES[SKILL_SLOTS[i]] : 'locked';
    }
    const sel = SKILL_SLOTS[s.selected];
    const hand = s.skills.includes(sel) ? SKILL_NAMES[sel] : 'Body Bump';
    const melee = s.stage >= 3 ? 'Punch' : 'Body Bump';
    const hand2 = hand === 'Body Bump' ? melee : hand;
    const fly = s.stage >= 3 ? '  ·  Space×2: fly' : '';
    this.ult.innerHTML = s.hasBigGulp
      ? (ultReady ? `<b class="ready">R · BIG GULP READY</b>  ·  Click: ${hand2}` : `Big Gulp ${ultCd}s  ·  Click: ${hand2}${fly}`)
      : `Click: ${hand2}${fly}`;
  }

  /** Title / end overlays share one element. */
  overlay(html: string): HTMLDivElement {
    const o = el('div', 'overlay', this.root);
    o.innerHTML = html;
    return o;
  }
}
