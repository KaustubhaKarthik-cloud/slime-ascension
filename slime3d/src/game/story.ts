import * as THREE from 'three';
import { EVOLUTION, JUICE, DRAGON, WAVES } from '../config';
import type { LineKey } from '../data/lines';
import type { Species } from '../data/enemies';
import { STAGE_CAMERA } from '../render/renderer';
import { glow, GEO } from '../render/materials';
import type { Ctx } from './ctx';
import { firstTime } from '../systems/state';
import { stageTitle } from '../ui/ui';
import { sfx } from '../systems/audio';
import { oldDragon, type OldDragon } from '../meshes/oldDragon';
import { ground, CRATER, GATE, aboveCave, inCrater } from '../world/terrain';
import { CHAPTERS } from '../data/world';

const Z1 = CHAPTERS[1];


/** Pull the camera back for a stage: the world shrinks as you grow. */
export function stageCamera(c: Ctx, stage: number, ms = 1800): void {
  const cam = STAGE_CAMERA[stage];
  c.clock.kill(c.r.rig);
  c.clock.tween(c.r.rig, { to: { dist: cam.dist, lift: cam.lift }, ms, ease: (t) => (t < 0.5 ? 2 * t * t : 1 - ((-2 * t + 2) ** 2) / 2) });
}

/** Light column + burst used by evolutions and the Awakening. */
function pillar(c: Ctx, color: number, ms = 1400): void {
  const { player, fx } = c;
  const m = new THREE.Mesh(GEO.cyl, glow(color, 2.2, 0.55));
  m.material = (m.material as THREE.MeshBasicMaterial).clone();
  const mat = m.material as THREE.MeshBasicMaterial;
  mat.blending = THREE.AdditiveBlending;
  c.root.add(m);
  let t = 0;
  fx.add((dt) => {
    t += dt;
    const p = t / ms;
    m.position.set(player.x, player.h + 300, player.y);
    const w = player.radius * (1.4 + 0.6 * Math.sin(p * Math.PI)) * (1 - p * 0.6);
    m.scale.set(w, 600, w);
    mat.opacity = 0.3 * (1 - p) * (1 - p);
    mat.depthWrite = false;
    if (p >= 1) { c.root.remove(m); mat.dispose(); return false; }
    return true;
  });
}

/**
 * Stages: Slime -> Named Slime (Old Dragon) -> Demon Lord Seed (800 lifetime mana)
 * -> True Demon Lord (30 souls). Every evolution: banner, Voice line, slow motion, camera pull-back.
 */
export class Evolution {
  constructor(private c: Ctx) {
    c.bus.on('dragon-named', () => this.evolve(2));
    c.bus.on('gulp', () => this.check());
    c.bus.on('enemy-killed', () => this.check());
  }

  private check(): void {
    const { s } = this.c;
    if (s.stage === 2 && s.stats.lifetimeMana >= EVOLUTION.seedLifetimeMana) this.evolve(3);
    if (s.stage === 3 && s.stats.souls >= EVOLUTION.awakeningSouls) this.awaken();
  }

  private evolve(stage: 2 | 3 | 4): void {
    const c = this.c;
    const { s, player, fx, ui, bus } = c;
    if (s.stage >= stage) return;
    s.stage = stage;
    sfx.evolve();
    if (stage === 3) this.transform();
    else player.setStage(stage);
    fx.slowMo();
    const col = stage === 4 ? 0xffd166 : 0x7b61ff;
    pillar(c, col);
    fx.burst(player.x, player.y, col, 28, 300, 1000, 3.6, 20);
    fx.ring(player.x, player.y, stage === 4 ? 0xffd166 : 0xb388ff, 260 + stage * 60, 1400);
    fx.ring(player.x, player.y, 0xffffff, 140, 700);
    fx.shake(0.5);
    ui.flash(stage === 4 ? '#ffd166' : '#b388ff', 500, 0.35);
    ui.showBanner(stageTitle(stage).toUpperCase(), `Evolution ${stage} of 4`);
    stageCamera(c, stage);
    ui.say(stage === 2 ? 'evolution_named' : stage === 3 ? 'evolution_seed' : 'evolution_lord');
    if (stage === 3 && firstTime(s, 'threat')) {
      ui.say('threat', 0);
      ui.say('threat', 1);
    }
    bus.emit('evolution', stage);
  }

  /**
   * Slime -> humanoid: the body stretches into a jelly column of light, and the new form
   * rises out of it, under slow motion with the camera orbiting.
   */
  private transform(): void {
    const c = this.c;
    const { player, fx, clock, bus } = c;
    player.frozen = true;
    fx.slowMo(2600, 0.45);
    bus.emit('cinematic', 2600);
    const k = { t: 0 };
    clock.tween(player, { to: { stretch: 1.6 }, ms: 520 });
    clock.after(560, () => {
      player.setStage(3);
      const b = player.body!;
      b.form = 0.05;
      fx.burst(player.x, player.y, 0x9fe8ff, 24, 260, 900, 3.4, 30);
      clock.tween(k, { to: { t: 1 }, ms: 900, ease: (t) => 1 - (1 - t) ** 3,
        onDone: () => { b.form = 1; player.stretch = 0; player.frozen = false; } });
      fx.add(() => { b.form = 0.05 + 0.95 * k.t; return k.t < 1; });
    });
  }

  /** The Awakening: slow motion, gold light, followers face the player, then Big Gulp. */
  private awaken(): void {
    const c = this.c;
    const { s, player, fx, bus, ui, clock } = c;
    if (!firstTime(s, 'awakening')) return;
    player.frozen = true;
    fx.slowMo(JUICE.slowMoMs * 2);
    ui.flash('#ffd166', 600, 0.5);
    pillar(c, 0xffd166, 2400);
    bus.emit('awakening');
    ui.say('finale', 0);
    clock.after(JUICE.awakeningHoldMs, () => {
      player.frozen = false;
      s.hasBigGulp = true;
      this.evolve(4);
      ui.say('skill_bigGulp', 0);
      ui.say('skill_bigGulp', 1);
    });
  }
}

/** Zone 1: the Old Dragon behind a barrier. Its eye opens as you approach; E names you. */
export class Dragon {
  readonly group = new THREE.Group();
  private art: OldDragon;
  private barrier: THREE.Mesh;
  private exit: THREE.Group | null = null;
  private busy = false;
  private open = 0;

  /** Where the dragon's body sits (for cinematic shots). */
  get focus(): THREE.Vector3 { return this.art.root.position; }

  constructor(private c: Ctx) {
    const d = Z1.dragon!;
    // Head toward where the slime wakes up, turned a little so you see it three-quarters on.
    const dx = Z1.spawn.x - d.x, dz = Z1.spawn.y - d.y, len = Math.hypot(dx, dz);
    const turn = 0.6;
    const fx = -1 + (dx / len + 1) * turn, fz = (dz / len) * turn, fl = Math.hypot(fx, fz);
    this.art = oldDragon(fx / fl, fz / fl, (x, y, z, vx, vy, vz, color, ms, size) => c.fx.emit(x, y, z, vx, vy, vz, color, ms, size, 0.9));
    // The snout stops just short of the barrier.
    const px = d.barrierX + this.art.reach * Math.abs(fx / fl) + 12;
    this.art.root.position.set(px, ground(px, d.y), d.y);
    this.group.add(this.art.root);
    const b = CRATER;
    const mat = glow(0x7b61ff, 1.3, 0.2).clone();
    mat.side = THREE.DoubleSide;
    mat.blending = THREE.AdditiveBlending;
    this.barrier = new THREE.Mesh(GEO.plane, mat);
    this.barrier.position.set(d.barrierX, 20, b.y + b.h / 2);
    this.barrier.rotation.y = Math.PI / 2;
    this.barrier.scale.set(b.h, 40, 1);
    this.group.add(this.barrier);
    // Rune posts along the barrier.
    for (let z = b.y + 40; z < b.y + b.h; z += 110) {
      const post = new THREE.Mesh(GEO.octa, glow(0xb388ff, 2));
      post.position.set(d.barrierX, 46, z);
      post.scale.set(3, 7, 3);
      this.group.add(post);
    }
    c.player.barrierX = d.barrierX;
    this.barrier.position.y = ground(d.barrierX, b.y + b.h / 2) + 20;
    this.group.children.forEach((o) => { if (o !== this.barrier && o !== this.art.root) o.position.y += ground(d.barrierX, o.position.z); });
    if (c.s.stats.named) this.showExit();
    c.root.add(this.group);
  }

  refresh(): void {
    const { player, s, ui } = this.c;
    if (this.exit && s.stats.exited === 0 && Math.hypot(player.x - Z1.exit!.x, player.y - Z1.exit!.y) < 80) {
      s.stats.exited = 1;
      this.c.bus.emit('stats');
    }
    void ui;
  }

  drawPrompt(): void {
    const { player, s, ui } = this.c;
    if (!s.stats.named && !this.busy && this.near() && player.canAct) {
      ui.prompt('E  speak to the Old Dragon', Z1.dragon!.barrierX - 30, 70, player.y, true);
    }
  }

  interact(): void {
    const c = this.c;
    const { player, s, ui, clock, fx, bus } = c;
    if (this.busy || s.stats.named || !this.near()) return;

    if (s.stats.items < 3 || !s.stats.waterBlade) return void ui.say('dragon_locked');
    this.busy = true;
    player.frozen = true;
    fx.slowMo(800);
    ui.flash('#ffd166', 400, 0.45);
    ui.say('dragon', 0);
    this.art.speak();
    fx.shake(0.4);
    // Cinematic: the camera drops low to face the eye.
    clock.tween(c.r.rig, { to: { dist: 170, lift: 70 }, ms: 900 });
    bus.emit('cinematic', 3400);
    clock.after(1800, () => {
      s.stats.named = 1;
      bus.emit('dragon-named');
      bus.emit('stats');
    });
    clock.after(3400, () => {
      player.frozen = false;
      ui.say('dragon', 1);
      this.art.speak();
      this.openGate();
      this.showExit();
    });
  }

  private near(): boolean {
    const { player } = this.c;
    return player.x > Z1.dragon!.barrierX - DRAGON.interactRange && inCrater(player.x, player.y)
      && !aboveCave(player.x, player.y, player.h);
  }

  /** The dragon's word cracks the rock gate in the north wall: boulders shake, sink and crumble. */
  private openGate(): void {
    const { world, fx, clock } = this.c;
    if (world.gateOpen) return;
    const rocks = world.openGate();
    fx.shake(0.8);
    sfx.bigGulpBoom();
    rocks.forEach((m, i) => {
      const y0 = m.position.y;
      const k = { t: 0 };
      clock.tween(k, { to: { t: 1 }, ms: 1400, delay: i * 120, ease: (t) => t * t,
        onDone: () => { m.parent?.remove(m); } });
      fx.add(() => {
        m.position.y = y0 - k.t * 160;
        m.rotation.z = Math.sin(k.t * 40) * 0.05 * (1 - k.t);
        if (fx.rand() < 0.3) fx.burst(m.position.x, m.position.z, 0x8b8178, 2, 160, 700, 5, 10, 1, 0.5);
        return k.t < 1;
      });
    });
  }

  private showExit(): void {
    const e = Z1.exit!;
    const g = new THREE.Group();
    const beam = new THREE.Mesh(GEO.cyl, glow(0xfff3b0, 1.8, 0.35));
    beam.position.y = 200;
    beam.scale.set(36, 400, 36);
    const ring = new THREE.Mesh(GEO.ring, glow(0xfff3b0, 2.2, 0.9));
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 2;
    ring.scale.setScalar(46);
    g.add(beam, ring);
    g.position.set(e.x, ground(e.x, e.y), e.y);
    this.exit = g;
    this.group.add(g);
  }

  update(dt: number, timeMs: number): void {
    const { player, s } = this.c;
    const near = (Math.abs(player.x - Z1.dragon!.barrierX) < DRAGON.eyeOpenRange && inCrater(player.x, player.y) && !aboveCave(player.x, player.y, player.h)) || s.stats.named > 0;
    this.open += ((near ? 1 : 0) - this.open) * Math.min(1, dt * 0.004);
    // The cave is under a mountain: draw it only from inside, or from the gate's canyon.
    const seen = (inCrater(player.x, player.y) && !aboveCave(player.x, player.y, player.h))
      || Math.hypot(player.x - GATE.x, player.y - GATE.y) < 700;
    for (const part of this.group.children) if (part !== this.art.root && part !== this.exit) part.visible = seen;
    for (const part of this.art.root.children) if (!(part as THREE.Light).isLight) part.visible = seen;
    if (seen) this.art.update(dt, timeMs, this.open);
    (this.barrier.material as THREE.MeshBasicMaterial).opacity = s.stats.named ? 0.07 : 0.16 + 0.07 * Math.sin(timeMs * 0.003);
    if (this.exit) {
      this.exit.rotation.y = timeMs * 0.001;
      this.exit.children[0].scale.x = this.exit.children[0].scale.z = 36 + 6 * Math.sin(timeMs * 0.004);
    }
  }
}

const WAVE_LINES: Array<[LineKey, number]> = [['zone3_intro', 1], ['zone3_intro', 2], ['wave3', 0]];

/** Zone 3 defence: wave 1 8 soldiers, wave 2 12 + captain, Awakening, wave 3 15 for Big Gulp. */
export class Waves {
  private pending = 0;
  /** Last wave already cleared: each one is handled once, whatever else dies afterwards. */
  private cleared = -1;
  private started = -1;

  constructor(private c: Ctx) {
    c.bus.on('enemy-killed', () => this.onKill());
  }

  begin(): void { this.c.clock.after(4000, () => this.start(0)); }

  private start(w: number): void {
    const { s, ui, clock, enemies, zone } = this.c;
    s.wave = w;
    this.started = w;
    ui.say(...WAVE_LINES[w]);
    sfx.horn();
    ui.showBanner(`WAVE ${w + 1}`, w === 2 ? 'Big Gulp them all' : 'Defend Dewdrop', '#ff9f7a');
    const pts = zone.waveSpawns!;
    const queue: Species[] = Array(WAVES.soldiers[w]).fill('soldier');
    if (w === WAVES.captainWave) queue.push('captain');
    this.pending = queue.length;
    queue.forEach((sp, i) => {
      clock.after(i * WAVES.spawnGapMs, () => {
        const p = pts[i % pts.length];
        enemies.spawn(sp, p.x + ((i * 37) % 60) - 30, p.y + ((i * 23) % 60) - 30, true);
        if (sp === 'captain') ui.say('zone3_intro', 3);
        this.pending--;
      });
    });
  }

  // Waves run strictly 1, 2, 3. The awakening (30 souls) can happen at any point before the
  // third, so it must not start or reorder waves: that left the last wave unreachable.
  private onKill(): void {
    const { s, ui, clock, enemies, bus } = this.c;
    const w = this.started;
    if (w < 0 || w <= this.cleared || this.pending > 0 || enemies.aliveWave() > 0) return;
    this.cleared = w;
    bus.emit('wave-clear');
    if (w === 0) {
      ui.say('wave_clear');
      clock.after(WAVES.breakMs, () => this.start(1));
    } else if (w === 1) {
      // Long enough for the awakening to play out first.
      clock.after(WAVES.breakMs + 4000, () => this.start(2));
    } else {
      s.stats.wave3 = 1;
      bus.emit('stats');
    }
  }
}
