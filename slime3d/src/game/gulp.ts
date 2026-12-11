import * as THREE from 'three';
import { PLAYER, COSTS, HEAL, ENEMIES, RESPAWN, GULP } from '../config';
import { SKILL_SLOTS, SKILL_NAMES } from '../data/enemies';
import { herb, manaCrystal } from '../meshes/creatures';
import type { Ctx } from './ctx';
import type { Enemy } from './enemies';
import { addMana, firstTime } from '../systems/state';
import { sfx } from '../systems/audio';
import { ground } from '../world/terrain';
import { ALL_ITEMS } from '../data/world';

interface Item {
  kind: 'herb' | 'crystal';
  x: number; y: number;
  obj: THREE.Group;
  active: boolean;
  phase: number;
  /** Ground height under the item. */
  g: number;
}

const easeIn = (t: number): number => t * t * t;

/** Gulping: items any time, weakened monsters in range. First gulp of a species grants its skill. */
export class Gulp {
  private items: Item[] = [];
  private promptAt: { x: number; y: number; h: number } | null = null;
  /** Where the first-ever gulp happened (for the ending). */
  readonly group = new THREE.Group();

  constructor(private c: Ctx) {
    ALL_ITEMS.forEach((it, i) => {
      const obj = it.kind === 'herb' ? herb() : manaCrystal();
      obj.position.set(it.x, ground(it.x, it.y), it.y);
      this.group.add(obj);
      this.items.push({ kind: it.kind, x: it.x, y: it.y, obj, active: true, phase: i * 1.7, g: ground(it.x, it.y) });
    });
    c.bus.on('gulp-enemy', (e: Enemy) => this.rewardEnemy(e));
  }

  private target(): Item | Enemy | null {
    const { player, enemies } = this.c;
    let best: Item | Enemy | null = null;
    let bd = PLAYER.gulpRange + player.radius;
    if (player.h - ground(player.x, player.y) > 60) return null; // land to gulp
    for (const it of this.items) {
      if (!it.active) continue;
      const d = Math.hypot(it.x - player.x, it.y - player.y);
      if (d < bd) { bd = d; best = it; }
    }
    for (const e of enemies.list) {
      if (!e.active || e.captured || e.dying > 0 || !e.weakened) continue;
      const d = Math.hypot(e.x - player.x, e.y - player.y) - e.def.radius;
      if (d < bd) { bd = d; best = e; }
    }
    return best;
  }

  /** For the compass. */
  nearestItem(x: number, y: number): { x: number; y: number } | null {
    let best: Item | null = null;
    let bd = Infinity;
    for (const it of this.items) {
      const d = Math.hypot(it.x - x, it.y - y);
      if (it.active && d < bd) { bd = d; best = it; }
    }
    return best;
  }

  refreshPrompt(): void {
    const t = this.c.player.canAct ? this.target() : null;
    this.promptAt = t ? { x: t.x, y: t.y, h: 'species' in t ? t.rig.height + 18 : 34 } : null;
  }

  drawPrompt(): void {
    const p = this.promptAt;
    if (p) this.c.ui.prompt('E / RMB  gulp', p.x, p.h, p.y);
  }

  /** E: returns false if nothing was in range (E is then used for the dragon). */
  tryGulp(): boolean {
    const { player, s, ui } = this.c;
    if (!player.canAct) return true;
    const t = this.target();
    if (!t) return false;
    if ('species' in t && t.maxHp > s.stage * GULP.maxHpPerStage) {
      ui.say('gulp_tooStrong');
      return true;
    }
    player.lockedMs = PLAYER.gulpTimeMs;
    player.gulpStretch(PLAYER.gulpTimeMs);
    sfx.gulp();
    if ('species' in t) {
      this.c.enemies.capture(t);
      this.swallow(t.rig.root, t, () => this.rewardEnemy(t));
    } else {
      t.active = false;
      this.swallow(t.obj, null, () => this.rewardItem(t));
    }
    return true;
  }

  /**
   * Anticipation: suction streaks pull in. Then the target flies into the mouth and stays
   * visible inside the jelly body, shrinking as it dissolves.
   */
  private swallow(obj: THREE.Object3D, e: Enemy | null, done: () => void): void {
    const { player, fx, clock } = this.c;
    const sx = obj.position.x;
    const sz = obj.position.z;
    const s0 = obj.scale.x;
    const a = { t: 0 };
    for (let i = 0; i < 6; i++) {
      const ang = Math.atan2(sz - player.y, sx - player.x) + (fx.rand() - 0.5) * 1.2;
      const d = 60 + fx.rand() * 30;
      fx.emit(player.x + Math.cos(ang) * d, 8 + fx.rand() * 20, player.y + Math.sin(ang) * d,
        -Math.cos(ang) * d * 3, 0, -Math.sin(ang) * d * 3, 0x9fe8ff, 300, 1.8, 2);
    }
    clock.tween(a, {
      to: { t: 1 }, ms: PLAYER.gulpTimeMs, ease: easeIn,
      onDone: () => {
        // Inside the jelly: parent to the slime body and dissolve.
        const inner = player.inner;
        obj.parent?.remove(obj);
        obj.position.set(0, 0, 0);
        const k = 0.55 * player.radius / Math.max(1, e ? e.def.radius : 16);
        obj.scale.setScalar(k);
        inner.add(obj);
        const d = { k };
        clock.tween(d, { to: { k: 0 }, ms: 700, ease: (t) => t * t, onDone: () => { inner.remove(obj); obj.scale.setScalar(s0); } });
        const spin = (dt: number): boolean => { obj.scale.setScalar(Math.max(0.001, d.k)); obj.rotation.y += dt * 0.004; return d.k > 0.001 && obj.parent === inner; };
        fx.add(spin);
        done();
      },
    });
    fx.add(() => {
      const t = a.t;
      if (t >= 1) return false; // already inside the jelly
      const x = sx + (player.x - sx) * t;
      const z = sz + (player.y - sz) * t;
      const y = Math.sin(t * Math.PI) * 30 + t * player.height * 0.5;
      if (e) { e.x = x; e.y = z; e.lift = y; e.scale = 1 - 0.55 * t; }
      else { obj.position.set(x, player.h + y, z); obj.scale.setScalar(s0 * (1 - 0.6 * t)); }
      return t < 1;
    });
  }

  private ripple(): void {
    const { player, fx, s } = this.c;
    fx.ring(player.x, player.y, s.stage === 4 ? 0xffd166 : 0x7ed6f2, 70 + s.stage * 55, 900 + s.stage * 150);
  }

  private rewardItem(it: Item): void {
    const { s, ui, player, clock, bus } = this.c;
    addMana(s, it.kind === 'herb' ? COSTS.herbMana : COSTS.crystalMana);
    if (it.kind === 'herb') player.heal(HEAL.herb);
    s.stats.items++;
    sfx.pickup();
    this.c.fx.manaOrbs(player.x, player.y, player.pos, 3);
    this.ripple();
    if (firstTime(s, 'firstGulp')) {
      ui.say('firstGulp', 0); // "A small beginning."
      bus.emit('first-gulp');
    } else if (it.kind === 'herb' && firstTime(s, 'secondHerb')) ui.say('firstGulp', 1);
    else if (it.kind === 'crystal' && firstTime(s, 'firstCrystal')) ui.say('firstGulp', 2);
    clock.after(RESPAWN.ms, () => {
      it.active = true;
      it.obj.scale.setScalar(0.01);
      it.obj.position.set(it.x, ground(it.x, it.y), it.y);
      this.group.add(it.obj);
      this.c.clock.tween(it.obj.scale, { to: { x: 1, y: 1, z: 1 }, ms: 500 });
    });
    bus.emit('gulp', it.kind);
  }

  private rewardEnemy(e: Enemy): void {
    const { s, ui, player, enemies, bus, fx } = this.c;
    addMana(s, ENEMIES[e.species].mana);
    const skill = e.def.skill;
    if (firstTime(s, 'firstGulp')) ui.say('firstGulp', 0);
    if (skill && !s.skills.includes(skill)) {
      s.skills.push(skill);
      s.selected = SKILL_SLOTS.indexOf(skill);
      if (!s.firstSkill) s.firstSkill = SKILL_NAMES[skill];
      ui.say(`skill_${skill}`, 0);
      ui.showBanner(SKILL_NAMES[skill], `Skill acquired  ·  key ${s.selected + 1}`, '#9fe8ff');
      // New power: the big moment. Slow-mo, a shockwave, a spiral of light rising off the body.
      fx.burst(player.x, player.y, 0x9fe8ff, 34, 260, 900, 3.4, 20);
      fx.ring(player.x, player.y, 0x9fe8ff, player.radius * 9, 900, 2.4);
      fx.ring(player.x, player.y, 0xffd166, player.radius * 5, 700, 2);
      for (let i = 0; i < 24; i++) {
        const a = (i / 24) * Math.PI * 4;
        const rr = player.radius * 1.6;
        fx.emit(player.x + Math.cos(a) * rr, 4 + i * 3, player.y + Math.sin(a) * rr, -Math.sin(a) * 60, 90 + i * 4, Math.cos(a) * 60, i % 2 ? 0xffd166 : 0x9fe8ff, 900, 2.6, 2.2);
      }
      fx.flash('#bff4ff', 260, 0.35);
      fx.shake(0.5);
      fx.hitStop(90);
      fx.slowMo(700, 0.35);
      bus.emit('first-skill');
    } else {
      player.heal(COSTS.repeatGulpHeal);
    }
    if (skill === 'waterBlade') s.stats.waterBlade = 1;
    if (e.species === 'packLeader') s.stats.leader = 1;
    if (e.species === 'stormEagle') s.stats.eagle = 1;
    if (!s.gulped.includes(e.species)) s.gulped.push(e.species);
    fx.manaOrbs(player.x, player.y, player.pos, 6);
    this.ripple();
    enemies.remove(e);
    bus.emit('gulp', e.species);
  }

  update(timeMs: number): void {
    for (const it of this.items) {
      if (!it.active || it.obj.parent !== this.group) continue;
      const t = timeMs * 0.002 + it.phase;
      it.obj.position.y = it.g + 2 + Math.sin(t) * 2;
      it.obj.rotation.y = it.kind === 'crystal' ? t * 0.6 : Math.sin(t * 0.7) * 0.3;
    }
  }
}
