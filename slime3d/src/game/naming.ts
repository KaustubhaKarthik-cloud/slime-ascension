import * as THREE from 'three';
import { PLAYER, COSTS, FOLLOWERS, JUICE } from '../config';
import { goblin, ogre, GOBLIN_R, OGRE_R } from '../meshes/creatures';
import type { Ctx } from './ctx';
import type { Skills } from './skills';
import { NAMES, firstTime, type FollowerInfo } from '../systems/state';
import { sfx } from '../systems/audio';
import { ground } from '../world/terrain';
import { ALL_NEUTRALS } from '../data/world';

interface Wild { key: string; kind: 'goblin' | 'ogre'; x: number; y: number; obj: THREE.Group; phase: number }

const build = (kind: 'goblin' | 'ogre', named: boolean): THREE.Group => (kind === 'ogre' ? ogre(named) : goblin(named));
const height = (kind: 'goblin' | 'ogre'): number => (kind === 'ogre' ? OGRE_R : GOBLIN_R) * 2.2;
/** Followers are drawn a little under full size so they never wall off the screen. */
const FOLLOWER_SCALE = 0.72;

/** Wild goblins and ogres stand neutral. Q near one spends mana to name it: it evolves and follows. */
export class Naming {
  readonly group = new THREE.Group();
  private wild: Wild[] = [];
  private near: Wild | null = null;

  constructor(private c: Ctx) {
    ALL_NEUTRALS.forEach((n, i) => {
      const key = `2:${i}`;
      if (c.s.namedSpawns.includes(key)) return;
      const obj = build(n.kind, false);
      obj.position.set(n.x, ground(n.x, n.y), n.y);
      obj.rotation.y = i * 1.3;
      this.group.add(obj);
      this.wild.push({ key, kind: n.kind, x: n.x, y: n.y, obj, phase: i });
    });
  }

  /** Chapter select: the followers a full run would have named by now. */
  grant(kinds: Array<'goblin' | 'ogre'>): void {
    const { s, bus, player } = this.c;
    for (const kind of kinds) {
      const w = this.wild.find((x) => x.kind === kind);
      if (!w) continue;
      const have = s.followers.filter((f) => f.kind === kind).length;
      const name = NAMES[kind][Math.min(have, NAMES[kind].length - 1)];
      s.followers.push({ name, kind });
      s.namedSpawns.push(w.key);
      s.firstName ||= name;
      this.wild.splice(this.wild.indexOf(w), 1);
      this.group.remove(w.obj);
      bus.emit('named', { name, kind, x: player.x - 40 + have * 30, y: player.y + 45 });
    }
  }

  /** For the compass. */
  nearest(x: number, y: number, kind: 'goblin' | 'ogre'): { x: number; y: number } | null {
    let best: Wild | null = null;
    let bd = Infinity;
    for (const w of this.wild) {
      const d = Math.hypot(w.x - x, w.y - y);
      if (w.kind === kind && d < bd) { bd = d; best = w; }
    }
    return best;
  }

  private cost(w: Wild): number { return w.kind === 'ogre' ? COSTS.nameOgre : COSTS.nameGoblin; }

  refreshPrompt(): void {
    const { player, ui, s } = this.c;
    this.near = null;
    let bd = PLAYER.nameRange + player.radius;
    for (const w of this.wild) {
      const d = Math.hypot(w.x - player.x, w.y - player.y);
      if (d < 300 && w.kind === 'goblin' && firstTime(s, 'seeGoblin')) ui.say('zone2_intro', 1);
      if (d < bd) { bd = d; this.near = w; }
    }
  }

  drawPrompt(): void {
    const w = this.near;
    if (!w || !this.c.player.canAct) return;
    const ok = this.c.s.mana >= this.cost(w);
    this.c.ui.prompt(`Q  name · ${this.cost(w)} mana`, w.x, height(w.kind) + 22, w.y, ok);
  }

  tryName(): void {
    const { s, ui, fx, player, clock, bus } = this.c;
    this.refreshPrompt(); // key press re-checks range now, never a stale timer result
    const w = this.near;
    if (!w || !player.canAct) return;
    if (s.followers.length >= FOLLOWERS.cap) return void ui.say('follower_cap');
    const cost = this.cost(w);
    if (s.mana < cost) return void ui.say('need_mana');

    s.mana -= cost;
    const named = s.followers.filter((f) => f.kind === w.kind).length;
    const name = NAMES[w.kind][Math.min(named, NAMES[w.kind].length - 1)];
    s.followers.push({ name, kind: w.kind });
    s.namedSpawns.push(w.key);
    if (w.kind === 'goblin') s.stats.goblins++;
    else s.stats.ogre = 1;
    if (!s.firstName) s.firstName = name;

    sfx.name();
    // The naming moment: gold light column, burst, flash, the body re-forms brighter.
    fx.burst(w.x, w.y, 0xffd166, 22, 220, 800, 3.2, 16);
    fx.burst(w.x, w.y, 0xffffff, 8, 120, 500, 2.5, 20);
    fx.ring(w.x, w.y, 0xffd166, 120, 800);
    fx.flash('#ffecb4', 160, 0.3);
    fx.hitStop(80);
    for (let i = 0; i < 10; i++) fx.emit(w.x + (fx.rand() - 0.5) * 20, 4, w.y + (fx.rand() - 0.5) * 20, 0, 160 + fx.rand() * 140, 0, 0xffd166, 700, 2.4, 2);
    this.wild.splice(this.wild.indexOf(w), 1);
    this.group.remove(w.obj);
    const fresh = build(w.kind, true);
    fresh.position.set(w.x, ground(w.x, w.y), w.y);
    fresh.scale.setScalar(0.5);
    this.group.add(fresh);
    clock.tween(fresh.scale, { to: { x: 1.3, y: 1.3, z: 1.3 }, ms: 260, yoyo: true, ease: (t) => 1 - (1 - t) ** 2,
      onDone: () => { this.group.remove(fresh); bus.emit('named', { name, kind: w.kind, x: w.x, y: w.y }); } });
    ui.say(`naming_${name}` as 'naming_Pip');
  }

  update(timeMs: number): void {
    for (const w of this.wild) {
      w.obj.position.y = ground(w.x, w.y) + Math.abs(Math.sin(timeMs * 0.004 + w.phase)) * 3;
    }
  }
}

interface Follower { info: FollowerInfo; obj: THREE.Group; x: number; y: number; fireT: number; hop: number; phase: number }

/** Followers follow in a loose fan and shoot the nearest enemy in range. They cannot die. */
export class Followers {
  readonly group = new THREE.Group();
  private list: Follower[] = [];
  frozen = false;

  constructor(private c: Ctx, private skills: Skills) {
    c.s.followers.forEach((f, i) => this.add(f, c.player.x - 40 + i * 20, c.player.y + 50));
    c.bus.on('named', (n: { name: string; kind: 'goblin' | 'ogre'; x: number; y: number }) => {
      const info = c.s.followers.find((f) => f.name === n.name);
      if (info) this.add(info, n.x, n.y);
    });
    c.bus.on('wave-clear', () => this.bounce());
    c.bus.on('awakening', () => {
      this.frozen = true;
      c.clock.after(JUICE.awakeningHoldMs, () => { this.frozen = false; });
    });
  }

  private add(info: FollowerInfo, x: number, y: number): void {
    const obj = build(info.kind, true);
    obj.position.set(x, ground(x, y), y);
    obj.scale.setScalar(FOLLOWER_SCALE);
    this.group.add(obj);
    this.list.push({ info, obj, x, y, fireT: this.c.fx.rand() * 600, hop: 0, phase: this.list.length });
  }

  private bounce(): void {
    this.list.forEach((f, i) => this.c.clock.tween(f, { to: { hop: 1 }, ms: 180, yoyo: true, repeat: 2, delay: i * 70 }));
  }

  update(dt: number, timeMs: number): void {
    const { player, enemies, s } = this.c;
    const n = this.list.length;
    const cam = this.c.r.camera.position;
    const ahead = Math.hypot(player.x - cam.x, player.y - cam.z) || 1;
    const fx = (player.x - cam.x) / ahead;
    const fz = (player.y - cam.z) / ahead;
    const mult = s.stage >= 3 ? FOLLOWERS.seedStageDamageMultiplier : 1;
    for (let i = 0; i < n; i++) {
      const f = this.list[i];
      const stats = FOLLOWERS[f.info.kind];
      let moving = false;
      if (!this.frozen) {
        // Flank in pairs, left and right, a little further out each pair; the back stays clear.
        const pair = Math.floor(i / 2);
        const a = player.facing + (i % 2 ? -1 : 1) * (1.45 + pair * 0.3);
        const out = stats.followDistance * (1 + pair * 0.28);
        const tx = player.x + Math.cos(a) * out;
        const ty = player.y + Math.sin(a) * out;
        const k = Math.min(1, dt * 0.006);
        const dx = (tx - f.x) * k;
        const dy = (ty - f.y) * k;
        f.x += dx;
        f.y += dy;
        moving = Math.abs(dx) + Math.abs(dy) > 0.15;
        if (moving) f.obj.rotation.y = Math.atan2(dx, dy);
        f.fireT -= dt;
        if (f.fireT <= 0) {
          const e = enemies.nearest(f.x, f.y, stats.range);
          if (e) {
            f.obj.rotation.y = Math.atan2(e.x - f.x, e.y - f.y);
            this.skills.firePellet(f.x, f.y, e, stats.projectileSpeed, stats.range + 40,
              stats.damage * mult, f.info.kind === 'ogre' ? 0xc98a52 : 0x9be36a);
            f.fireT = stats.fireMs;
          } else f.fireT = 200;
        }
      } else {
        f.obj.rotation.y = Math.atan2(player.x - f.x, player.y - f.y);
      }
      const run = moving ? Math.abs(Math.sin(timeMs * 0.018 + f.phase)) * 4 : 0;
      f.obj.position.set(f.x, ground(f.x, f.y) + f.hop * 16 + run, f.y);
      // Hide one that has drifted into the line of sight close to the camera.
      const depth = (f.x - cam.x) * fx + (f.y - cam.z) * fz;
      const side = Math.abs((f.x - cam.x) * fz - (f.y - cam.z) * fx);
      f.obj.visible = !(depth > -20 && depth < ahead * 0.8 && side < 55);
    }
  }

  drawLabels(): void {
    for (const f of this.list) if (f.obj.visible) this.c.ui.name(f.info.name, f.x, height(f.info.kind) * FOLLOWER_SCALE + 10 + f.hop * 16, f.y);
  }
}
