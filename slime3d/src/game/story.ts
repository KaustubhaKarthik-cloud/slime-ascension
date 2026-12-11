import * as THREE from 'three';
import { EVOLUTION, JUICE, DRAGON, WAVES } from '../config';
import type { LineKey } from '../data/lines';
import type { Species } from '../data/enemies';
import { STAGE_CAMERA } from '../render/renderer';
import { dragon } from '../meshes/creatures';
import { glow, GEO } from '../render/materials';
import type { Ctx } from './ctx';
import { firstTime } from '../systems/state';
import { stageTitle } from '../ui/ui';
import { sfx } from '../systems/audio';

const DRAGON_R = 170;

/** Pull the camera back for a stage: the world shrinks as you grow. */
export function stageCamera(c: Ctx, stage: number, ms = 1800): void {
  const cam = STAGE_CAMERA[stage];
  c.clock.kill(c.r.rig);
  c.clock.tween(c.r.rig, { to: { height: cam.height, back: cam.back }, ms, ease: (t) => (t < 0.5 ? 2 * t * t : 1 - ((-2 * t + 2) ** 2) / 2) });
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
    m.position.set(player.x, 300, player.y);
    const w = player.radius * (1.4 + 0.6 * Math.sin(p * Math.PI)) * (1 - p * 0.6);
    m.scale.set(w, 600, w);
    mat.opacity = 0.55 * (1 - p);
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
    player.setStage(stage);
    sfx.evolve();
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
  private eye: THREE.Mesh;
  private lid: THREE.Mesh;
  private barrier: THREE.Mesh;
  private exit: THREE.Group | null = null;
  private busy = false;
  private open = 0;

  constructor(private c: Ctx) {
    const d = c.zone.dragon!;
    const dr = dragon(DRAGON_R);
    dr.root.position.set(d.x, 0, d.y);
    this.eye = dr.eye;
    this.lid = dr.lid;
    this.group.add(dr.root);
    const b = c.zone.bounds;
    const mat = glow(0x7b61ff, 1.6, 0.35).clone();
    mat.side = THREE.DoubleSide;
    mat.blending = THREE.AdditiveBlending;
    this.barrier = new THREE.Mesh(GEO.plane, mat);
    this.barrier.position.set(d.barrierX, 45, b.y + b.h / 2);
    this.barrier.rotation.y = Math.PI / 2;
    this.barrier.scale.set(b.h, 90, 1);
    this.group.add(this.barrier);
    // Rune posts along the barrier.
    for (let z = b.y + 40; z < b.y + b.h; z += 110) {
      const post = new THREE.Mesh(GEO.octa, glow(0xb388ff, 2));
      post.position.set(d.barrierX, 96, z);
      post.scale.set(5, 10, 5);
      this.group.add(post);
    }
    c.player.barrierX = d.barrierX;
    if (c.s.stats.named) this.showExit();
    c.root.add(this.group);
  }

  refresh(): void {
    const { player, zone, s, ui } = this.c;
    if (this.exit && s.stats.exited === 0 && Math.hypot(player.x - zone.exit!.x, player.y - zone.exit!.y) < 50) {
      s.stats.exited = 1;
      this.c.bus.emit('stats');
    }
    void ui;
  }

  drawPrompt(): void {
    const { player, zone, s, ui } = this.c;
    if (!s.stats.named && !this.busy && player.x > zone.dragon!.barrierX - DRAGON.interactRange && player.canAct) {
      ui.prompt('E  speak to the Old Dragon', zone.dragon!.barrierX - 30, 70, player.y, true);
    }
  }

  interact(): void {
    const c = this.c;
    const { player, zone, s, ui, clock, fx, bus } = c;
    if (this.busy || s.stats.named || player.x < zone.dragon!.barrierX - DRAGON.interactRange) return;
    if (s.stats.items < 3 || !s.stats.waterBlade) return void ui.say('dragon_locked');
    this.busy = true;
    player.frozen = true;
    fx.slowMo(800);
    ui.flash('#ffd166', 400, 0.45);
    ui.say('dragon', 0);
    // Cinematic: the camera drops low to face the eye.
    clock.tween(c.r.rig, { to: { height: 160, back: 260 }, ms: 900 });
    clock.after(1800, () => {
      s.stats.named = 1;
      bus.emit('dragon-named');
      bus.emit('stats');
    });
    clock.after(3400, () => {
      player.frozen = false;
      ui.say('dragon', 1);
      this.showExit();
    });
  }

  private showExit(): void {
    const e = this.c.zone.exit!;
    const g = new THREE.Group();
    const beam = new THREE.Mesh(GEO.cyl, glow(0xfff3b0, 1.8, 0.35));
    beam.position.y = 200;
    beam.scale.set(36, 400, 36);
    const ring = new THREE.Mesh(GEO.ring, glow(0xfff3b0, 2.2, 0.9));
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 2;
    ring.scale.setScalar(46);
    g.add(beam, ring);
    g.position.set(e.x, 0, e.y);
    this.exit = g;
    this.group.add(g);
  }

  update(dt: number, timeMs: number): void {
    const { player, zone, s } = this.c;
    const near = Math.abs(player.x - zone.dragon!.barrierX) < DRAGON.eyeOpenRange || s.stats.named > 0;
    this.open += ((near ? 1 : 0) - this.open) * Math.min(1, dt * 0.004);
    this.lid.scale.y = DRAGON_R * 0.04 * (1 - this.open) + 0.01;
    this.lid.position.y = DRAGON_R * (0.3 + 0.03 * this.open);
    this.eye.scale.y = DRAGON_R * 0.035 * (0.15 + 0.85 * this.open);
    (this.barrier.material as THREE.MeshBasicMaterial).opacity = s.stats.named ? 0.12 : 0.22 + 0.14 * Math.sin(timeMs * 0.003);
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

  constructor(private c: Ctx) {
    c.bus.on('enemy-killed', () => this.onKill());
    c.bus.on('evolution', (stage: number) => { if (stage === 4) this.start(2); });
  }

  begin(): void { this.c.clock.after(4000, () => this.start(0)); }

  private start(w: number): void {
    const { s, ui, clock, enemies, zone } = this.c;
    s.wave = w;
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

  private onKill(): void {
    const { s, ui, clock, enemies, bus } = this.c;
    if (this.pending > 0 || enemies.aliveWave() > 0) return;
    bus.emit('wave-clear');
    if (s.wave === 0) {
      ui.say('wave_clear');
      clock.after(WAVES.breakMs, () => this.start(1));
    } else if (s.wave === 2) {
      s.stats.wave3 = 1;
      bus.emit('stats');
    }
  }
}
