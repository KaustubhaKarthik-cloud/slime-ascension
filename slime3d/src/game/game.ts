import * as THREE from 'three';
import { CHECK_MS, JUICE } from '../config';
import { SPECIES, SKILL_SLOTS, type Species } from '../data/enemies';
import { CHAPTERS, ALL_ENEMIES } from '../data/world';
import { Clock } from '../core/clock';
import { Bus } from '../core/bus';
import type { Input } from '../core/input';
import type { CameraRig } from '../core/camera';
import { STAGE_CAMERA, type Renderer } from '../render/renderer';
import { OpenWorld } from '../world/openworld';
import { tickModels } from '../render/models';
import { ground, caveDepthAt, aboveCave, inCrater, VILLAGE_C } from '../world/terrain';
import type { Ui } from '../ui/ui';
import { firstTime, type RunState } from '../systems/state';
import { Objectives } from '../systems/objectives';
import type { Ctx } from './ctx';
import { Fx } from './fx';
import { Player } from './player';
import { Enemies } from './enemies';
import { Skills } from './skills';
import { Gulp } from './gulp';
import { Naming, Followers } from './naming';
import { Specials } from './specials';
import { Village, villageTier } from './village';
import { Evolution, Dragon, Waves, stageCamera } from './story';
import { music } from '../systems/audio';
import { speak, hush } from '../systems/voice';
import { frame, type Shot } from './cinema';

/** The opening, spoken over four shots: the sealed dragon, the dark, the slime, the start. */
const INTRO = [
  'Long ago, an ancient dragon was sealed beneath the mountain.',
  'In the same darkness, the smallest thing in the world woke up.',
  'No name. No power. Only hunger.',
  'Every legend starts as something small. This one starts now.',
];
const SKIP_INTRO = location.search.includes('test') && !location.search.includes('intro');

const CHAPTER_SUB = ['', 'Chapter 1', 'Chapter 2', 'The Finale'];

/**
 * One run in one seamless open world. Chapters (the old zones) only swap the objective list,
 * the respawn point, music and light: the world is never reloaded.
 */
const REVEAL_MS = 6500;

export class Game {
  readonly c: Ctx;
  readonly skills: Skills;
  private readonly specials: Specials;
  /** A soft column of light over the current objective, so you can see where to go. */
  private readonly beacon = new THREE.Mesh(new THREE.CylinderGeometry(7, 11, 620, 14, 1, true).translate(0, 310, 0),
    new THREE.MeshBasicMaterial({ color: new THREE.Color(0xffc93c).multiplyScalar(1.3), transparent: true, opacity: 0.22,
      blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false, toneMapped: false }));
  readonly gulp: Gulp;
  readonly naming: Naming;
  readonly followers: Followers;
  objectives: Objectives;
  readonly village: Village;
  readonly dragon: Dragon;
  paused = false;
  started = false;
  leaving = false;
  private orbit = 0;
  private cinematicMs = 0;
  /** Leaving the cave: a crane shot rises over the world above, then settles back. */
  private revealMs = 0;
  private moteT = 0;
  private disposed = false;
  /** Menu reel and opening: the shot being played and how far into it. */
  private reel: Shot[] = [];
  private reelI = 0;
  private shot: Shot | null = null;
  private shotT = 0;
  private introOn = false;

  constructor(r: Renderer, private ui: Ui, s: RunState, private input: Input, cam: CameraRig,
    quality: 'low' | 'high', private onEnd: () => void) {
    const zone = CHAPTERS[s.zone];
    const clock = new Clock();
    const bus = new Bus();
    const root = new THREE.Group();
    r.scene.add(root);
    const world = new OpenWorld(r.scene, r.gl, quality);
    const fx = new Fx(clock, r, ui);
    root.add(fx.group);
    const player = new Player(s, fx, bus, clock, zone, world.colliders, zone.spawn.x, zone.spawn.y);
    root.add(player.root);
    const enemies = new Enemies(s, zone, player, fx, bus, clock, ui);
    root.add(enemies.group);
    this.c = { bus, clock, s, zone, r, cam, root, world, ui, fx, player, enemies };
    for (const e of ALL_ENEMIES) if (!s.bossesDone.includes(e.species)) enemies.spawn(e.species, e.x, e.y);

    this.skills = new Skills(this.c);
    this.specials = new Specials(this.c, this.skills.vfx);
    root.add(this.specials.group, this.beacon);
    this.gulp = new Gulp(this.c);
    root.add(this.gulp.group);
    this.naming = new Naming(this.c);
    root.add(this.naming.group);
    this.followers = new Followers(this.c, this.skills);
    root.add(this.followers.group);
    new Evolution(this.c);
    this.village = new Village(this.c);
    this.dragon = new Dragon(this.c);
    this.objectives = new Objectives(this.c);

    // Camera: the run opens on a close-up of the tiny slime; the first gulp pulls it back.
    const tiny = s.zone === 1 && s.stats.items === 0;
    const rig = STAGE_CAMERA[tiny ? 0 : s.stage];
    r.rig.dist = rig.dist;
    r.rig.lift = rig.lift;
    cam.yaw = Math.PI * 0.75; // facing the first herb
    cam.pitch = 0.25;
    if (tiny) bus.on('first-gulp', () => stageCamera(this.c, 1, 2600));

    bus.on('player-died', (by: Species) => this.onDeath(by));
    bus.on('zone-complete', () => this.nextChapter());
    bus.on('cinematic', (ms: number) => { this.cinematicMs = ms; this.orbit = cam.yaw; });
    clock.every(CHECK_MS, () => this.checks());

    music.play('cave');
    ui.setDusk(0);
    player.frozen = true;
    ui.showHud(false);
    ui.fade(false, 1500);
    this.buildReel();
    ui.cinema(true);
  }

  /** Behind the title menu: a loop of shots of the cast, each fading through black. */
  private buildReel(): void {
    const { player, enemies } = this.c;
    const slime = (): { x: number; y: number; z: number } => ({ x: player.x, y: player.h + 6, z: player.y });
    const dragon = (): { x: number; y: number; z: number } => {
      const f = this.dragon.focus;
      return { x: f.x, y: f.y + 70, z: f.z };
    };
    const toSpawn = Math.atan2(CHAPTERS[1].spawn.y - this.dragon.focus.z, CHAPTERS[1].spawn.x - this.dragon.focus.x);
    const beast = (sp: Species) => (): { x: number; y: number; z: number } => {
      const e = enemies.list.find((q) => q.species === sp && q.active);
      return e ? { x: e.x, y: e.h + 20, z: e.y } : { x: VILLAGE_C.x, y: ground(VILLAGE_C.x, VILLAGE_C.y) + 20, z: VILLAGE_C.y };
    };
    this.reel = [
      { at: dragon, a0: toSpawn - 0.35, a1: toSpawn + 0.2, r0: 300, r1: 210, h0: 30, h1: 60, ms: 9000 },
      { at: slime, a0: 0.4, a1: 1.5, r0: 120, r1: 95, h0: 85, h1: 60, ms: 8000 },
      { at: beast('packLeader'), a0: 2.2, a1: 3.0, r0: 170, r1: 125, h0: 25, h1: 45, ms: 8000 },
      { at: beast('stormEagle'), a0: 4.0, a1: 4.8, r0: 220, r1: 170, h0: 40, h1: 90, ms: 8000 },
      { at: () => ({ x: 2600, y: ground(2600, 3600), z: 3600 }), a0: 0.2, a1: 0.75, r0: 2300, r1: 2100, h0: 1100, h1: 950, ms: 11000 },
    ];
    this.shot = this.reel[0];
    this.shotT = 0;
  }

  /** Step the menu reel: fade out near the end of a shot, cut, fade back in. */
  private stepReel(realMs: number): void {
    const s = this.shot;
    if (!s) return;
    this.shotT += realMs;
    if (this.shotT > s.ms - 700 && this.shotT - realMs <= s.ms - 700) this.ui.fade(true, 650);
    if (this.shotT >= s.ms) {
      this.reelI = (this.reelI + 1) % this.reel.length;
      this.shot = this.reel[this.reelI];
      this.shotT = 0;
      this.ui.fade(false, 900);
    }
  }

  /** The spoken opening (fresh run only). Space or click skips. */
  private async intro(): Promise<void> {
    const { player } = this.c;
    const slime = (): { x: number; y: number; z: number } => ({ x: player.x, y: player.h + 6, z: player.y });
    const f = this.dragon.focus;
    const dragon = (): { x: number; y: number; z: number } => ({ x: f.x, y: f.y + 70, z: f.z });
    const toSpawn = Math.atan2(player.y - f.z, player.x - f.x);
    const behind = Math.atan2(-Math.cos(this.c.cam.yaw), -Math.sin(this.c.cam.yaw)) + Math.PI;
    const shots: Shot[] = [
      { at: dragon, a0: toSpawn - 0.25, a1: toSpawn + 0.1, r0: 330, r1: 190, h0: 60, h1: 30, ms: 6000 },
      { at: slime, a0: behind + 1.4, a1: behind + 0.8, r0: 420, r1: 150, h0: 200, h1: 50, ms: 6000 },
      { at: slime, a0: behind + 0.9, a1: behind + 0.35, r0: 115, r1: 85, h0: 70, h1: 45, ms: 5000 },
      { at: slime, a0: behind + 0.35, a1: behind, r0: 85, r1: 70, h0: 45, h1: 32, ms: 5000 },
    ];
    this.ui.fade(false, 700);
    for (let i = 0; i < INTRO.length; i++) {
      if (!this.introOn) return;
      this.shot = shots[i];
      this.shotT = 0;
      this.ui.subtitle(INTRO[i]);
      await speak(INTRO[i], `intro_${i + 1}`);
    }
    this.endIntro();
  }

  private endIntro(): void {
    if (!this.introOn || this.disposed) return;
    this.introOn = false;
    hush();
    this.shot = null;
    this.ui.cinema(false);
    this.c.player.frozen = false;
    this.ui.showHud(true);
    this.chapterIntro();
  }

  /** Leave the menu: the chapter intro. */
  start(): void {
    if (this.started) return;
    this.started = true;
    const fresh = this.c.s.zone === 1 && this.c.s.stats.items === 0;
    if (fresh && !SKIP_INTRO) {
      this.introOn = true;
      void this.intro();
      return;
    }
    this.shot = null;
    this.ui.cinema(false);
    this.ui.fade(false, 600);
    this.c.player.frozen = false;
    this.ui.showHud(true);
    this.chapterIntro();
  }

  /**
   * Chapter select: start at chapter n with the state a full run would have by then
   * (cave items, dragon named, gate open; for III also the forest skills and the seed form).
   */
  startAt(n: 1 | 2 | 3): void {
    if (n === 1 || this.started) return this.start();
    const c = this.c;
    const { s, player } = c;
    this.started = true;
    this.shot = null;
    this.ui.cinema(false);
    this.ui.fade(false, 600);
    this.objectives.retire(); // the skipped chapter's goals are not to be tracked
    player.frozen = false;
    this.ui.showHud(true);
    Object.assign(s.stats, { items: 3, waterBlade: 1, named: 1, exited: 1 });
    s.skills = ['waterBlade', 'stickyThread'];
    s.gulped = ['lizard', 'spider'];
    s.firstSkill = 'Water Blade';
    for (const m of c.world.openGate()) m.parent?.remove(m);
    let x = CHAPTERS[1].exit!.x;
    let y = CHAPTERS[1].exit!.y;
    let stage: 2 | 3 = 2;
    if (n === 3) {
      Object.assign(s.stats, { leader: 1, eagle: 1, goblins: 3, ogre: 1, lifetimeMana: 900 });
      s.skills.push('fireBreath', 'lightningStrike');
      s.gulped.push('flameWolf', 'packLeader', 'stormEagle');
      s.bossesDone.push('packLeader', 'stormEagle');
      s.mana = 300;
      stage = 3;
      x = VILLAGE_C.x;
      y = VILLAGE_C.y + 260;
    }
    s.stage = stage;
    player.setStage(stage);
    Object.assign(c.r.rig, STAGE_CAMERA[stage]);
    this.village.refresh(); // chapter III starts with Dewdrop standing
    player.x = x;
    player.y = y;
    player.h = ground(x, y);
    player.sync();
    if (n === 3) this.naming.grant(['goblin', 'goblin', 'goblin', 'ogre']);
    s.zone = (n - 1) as 1 | 2;
    this.nextChapter();
  }

  private chapterIntro(): void {
    const { ui, zone } = this.c;
    ui.showBanner(zone.name, CHAPTER_SUB[zone.id]);
    ui.say(zone.intro, 0);
    if (zone.id === 1) ui.say('zone1_intro', 1);
    if (zone.id === 3) {
      ui.say('threat', 2);
      new Waves(this.c).begin();
    }
    ui.say(`objective_zone${zone.id}` as 'objective_zone1');
  }

  /** Objectives done: the next chapter starts right where you stand. */
  private nextChapter(): void {
    const c = this.c;
    const { s, clock } = c;
    if (s.zone === 3) return this.finish();
    s.zone = (s.zone + 1) as 2 | 3;
    clock.after(1200, () => {
      c.zone = CHAPTERS[s.zone];
      c.player.setZone(c.zone);
      c.enemies.setZone(c.zone);
      this.objectives.retire();
      this.objectives = new Objectives(c);
      if (s.zone === 2) { music.play('forest'); this.revealMs = REVEAL_MS; }
      else this.beginDusk();
      this.chapterIntro();
    });
  }

  /** Chapter 3: day bleeds into dusk over the village as the army arrives. */
  private beginDusk(): void {
    const { world, ui, clock, fx } = this.c;
    music.play('dusk');
    this.village.setLit(false);
    const d = { k: 0 };
    clock.tween(d, { to: { k: 1 }, ms: 7000, delay: 1200, ease: (t) => t,
      onDone: () => { world.setDusk(1, true); this.village.setLit(true); } });
    fx.add(() => { world.setDusk(d.k); ui.setDusk(d.k); return d.k < 1; });
  }

  // ---- input ----
  private act(fn: () => void): void {
    if (this.introOn) return this.endIntro(); // any action skips the opening
    if (this.started && !this.paused && !this.leaving) fn();
  }
  attack(): void { this.act(() => this.skills.cast()); }
  ultimate(): void { this.act(() => this.skills.ultimate()); }
  gulpKey(): void { this.act(() => { if (!this.gulp.tryGulp()) this.dragon.interact(); }); }
  nameKey(): void { this.act(() => this.naming.tryName()); }
  jump(): void { this.act(() => this.c.player.jump()); }
  fly(): void { this.act(() => this.c.player.toggleFly()); }
  select(i: number): void { this.act(() => { if (this.c.s.skills.includes(SKILL_SLOTS[i])) this.c.s.selected = i; }); }
  setPaused(on: boolean): void {
    if (this.leaving || !this.started) return;
    this.paused = on;
    this.c.clock.paused = on;
  }

  /** Proximity work on a 250 ms timer: prompts, one-shot Voice tips, exits. */
  private checks(): void {
    const { player, s, zone, enemies, ui, bus } = this.c;
    this.gulp.refreshPrompt();
    this.naming.refreshPrompt();
    this.dragon.refresh();
    if (player.dead || !this.started || this.introOn) return;
    for (const e of enemies.list) {
      if (Math.hypot(e.x - player.x, e.y - player.y) > 360) continue;
      if (e.species === 'lizard' && firstTime(s, 'seeLizard')) ui.say('zone1_intro', 2);
      if (e.species === 'flameWolf' && firstTime(s, 'seeWolf')) ui.say('zone2_intro', 2);
    }
    const d = CHAPTERS[1].dragon!;
    if (player.x > d.barrierX - 250 && inCrater(player.x, player.y) && !aboveCave(player.x, player.y, player.h) && firstTime(s, 'nearDragon')) ui.say('zone1_intro', 3);
    const h = zone.highlands;
    if (h && player.x > h.x && player.y < h.y + h.h && firstTime(s, 'highlands')) ui.say('zone2_intro', 3);
    if (zone.id === 2 && s.stats.goblins >= 3 && firstTime(s, 'partB')) ui.say('zone2_partB');
    if (zone.id === 2 && this.objectives.onLast() && s.stats.returned === 0
      && Math.hypot(player.x - VILLAGE_C.x, player.y - VILLAGE_C.y) < 260) {
      s.stats.returned = 1;
      bus.emit('stats');
    }
    if (s.stage >= 3 && firstTime(s, 'flyTip')) ui.showBanner('WINGS', 'Double-tap Space to fly  ·  Space / Ctrl: up / down', '#b388ff');
  }

  /** Where the compass points for the current objective (null = no single target). */
  private target(): { x: number; y: number } | null {
    const { zone, s, player, enemies } = this.c;
    const o = zone.objectives[this.objectives.index];
    if (!o) return null;
    const find = (sp: Species): { x: number; y: number } | null => {
      let best: { x: number; y: number } | null = null;
      let bd = Infinity;
      for (const e of enemies.list) {
        if (e.species !== sp || !e.active) continue;
        const d = Math.hypot(e.x - player.x, e.y - player.y);
        if (d < bd) { bd = d; best = e; }
      }
      return best;
    };
    switch (o.stat) {
      case 'items': return this.gulp.nearestItem(player.x, player.y);
      case 'waterBlade': return find('lizard');
      case 'named': return { x: CHAPTERS[1].dragon!.barrierX - 60, y: CHAPTERS[1].dragon!.y };
      case 'exited': return CHAPTERS[1].exit!;
      case 'leader': return find('packLeader');
      case 'eagle': return find('stormEagle');
      case 'goblins': return this.naming.nearest(player.x, player.y, 'goblin');
      case 'ogre': return this.naming.nearest(player.x, player.y, 'ogre');
      case 'returned': return VILLAGE_C;
      case 'lifetimeMana': return null;
      default: return s.zone === 3 ? VILLAGE_C : null;
    }
  }

  private onDeath(by: Species): void {
    const { ui, clock, player } = this.c;
    ui.say(SPECIES[by]?.deathLine ?? 'death_generic');
    clock.after(JUICE.respawnDelayMs, () => player.respawn(this.c.zone.respawn.x, this.c.zone.respawn.y));
  }

  private finish(): void {
    if (this.leaving) return;
    this.leaving = true;
    const { player, clock, ui } = this.c;
    player.frozen = true;
    player.flying = false;
    // The final pull-out: the camera rises over the town you built.
    stageCamera(this.c, 5, 3200);
    clock.after(3600, () => { ui.fade(true, 1000); clock.after(1100, () => this.onEnd()); });
  }

  update(realMs: number): void {
    const c = this.c;
    const { r, clock, player, ui, s, cam } = c;
    const dt = clock.update(Math.min(realMs, 50));
    const input = this.input;
    if (this.started && !this.paused) {
      const m = input.takeMouse();
      const tk = input.turnKeys();
      const px = realMs * 1.1 / Math.max(0.2, cam.sensitivity); // ~2.4 rad/s at any sensitivity
      if (this.cinematicMs <= 0) cam.turn(m.x + tk.x * px, m.y + tk.y * px * 0.6);
    } else input.takeMouse();
    if (!this.paused) {
      const live = this.started && !this.leaving;
      const ax = live ? input.axis() : { x: 0, y: 0 };
      const t = clock.now;
      player.hidden = cam.fpp && this.started;
      player.update(dt, ax.x, ax.y, cam.yaw, live && input.isDown('Space'),
        live && input.isDown('ControlLeft', 'ControlRight', 'KeyC'), live && input.isDown('ShiftLeft', 'ShiftRight'), t);
      if (!this.introOn) c.enemies.update(dt, t); // the cast holds still for the opening
      this.specials.update(dt);
      this.skills.update(dt);
      this.followers.update(dt, t);
      this.gulp.update(t);
      this.naming.update(t);
      this.village.update(t);
      this.dragon.update(dt, t);
      c.world.update(player.x, player.y, player.h, t);
      c.fx.update(realMs, dt);
      tickModels(dt / 1000);
      // Ambient life: dust drifting in the cave light, pollen and motes outside.
      this.moteT -= dt;
      if (this.moteT <= 0) {
        this.moteT = 70;
        const fx = c.fx;
        const a = fx.rand() * Math.PI * 2;
        const d = 60 + fx.rand() * 340;
        const x = player.x + Math.cos(a) * d;
        const z = player.y + Math.sin(a) * d;
        const cave = caveDepthAt(player.x, player.y, player.h) > 0.5;
        const dusk = s.zone === 3;
        const col = cave ? 0x9cc8ff : dusk ? 0xff9a50 : 0xfff0b0;
        fx.emit(x, 10 + fx.rand() * 120, z, (fx.rand() - 0.5) * 12, cave ? -4 : 6, (fx.rand() - 0.5) * 12, col, 2600, cave ? 1.1 : 1.3, 1.4, 0);
      }
      if (s.zone === 3) music.setIntensity(Math.min(1, c.enemies.list.length / 10));
    }
    if (this.disposed) return; // the run ended during this frame's clock tick
    // Camera
    const eye = player.height * 0.85;
    if (this.shot && (!this.started || this.introOn)) {
      if (!this.started) this.stepReel(realMs); else this.shotT += realMs;
      frame(r.camera, this.shot, this.shotT);
    } else if (!this.started) {
      this.orbit += realMs * 0.00004;
      cam.orbit(2600, ground(2600, 3600), 3600, 2300, 1100, this.orbit);
    } else if (this.revealMs > 0) {
      this.revealMs -= realMs;
      const t = 1 - Math.max(0, this.revealMs) / REVEAL_MS;
      const k = Math.sin(Math.PI * Math.min(1, t * 1.15)) ** 2;
      cam.orbit(player.x, player.h + player.height * 0.5, player.y, r.rig.dist + k * 1100, r.rig.lift + k * 650, cam.yaw + t * 0.9);
      if (this.revealMs <= 0) cam.update(player.x, player.y, player.h, eye, realMs, true);
    } else if (this.cinematicMs > 0) {
      this.cinematicMs -= realMs;
      this.orbit += realMs * 0.0006;
      cam.orbit(player.x, player.h + player.height * 0.5, player.y, r.rig.dist * 1.1 + 40, r.rig.lift + 20, this.orbit);
    } else {
      cam.update(player.x, player.y, player.h, eye, realMs);
    }
    ui.updateVoice(realMs);
    ui.updatePops(realMs);
    ui.showCrosshair(this.started && !this.leaving);
    if (this.started) {
      ui.updateHud(s, this.skills, this.objectives.text, villageTier(s));
      const tg = this.target();
      this.beacon.visible = !!tg && player.canAct && Math.hypot(tg.x - player.x, tg.y - player.y) > 260;
      if (tg) this.beacon.position.set(tg.x, ground(tg.x, tg.y), tg.y);
      if (tg) {
        const dx = tg.x - player.x;
        const dy = tg.y - player.y;
        const fwd = -Math.sin(cam.yaw) * dx - Math.cos(cam.yaw) * dy;
        const right = Math.cos(cam.yaw) * dx - Math.sin(cam.yaw) * dy;
        ui.compass(Math.atan2(right, fwd), Math.hypot(dx, dy));
      } else ui.compass(null, 0);
      ui.beginWorld();
      for (const e of c.enemies.list) {
        if (e.active && !e.captured && e.dying === 0 && e.hp < e.maxHp) ui.bar(e.hp / e.maxHp, e.weakened, e.x, e.h - ground(e.x, e.y) + e.rig.height + 8, e.y);
      }
      if (player.canAct) {
        this.gulp.drawPrompt();
        this.naming.drawPrompt();
        this.dragon.drawPrompt();
      }
      this.followers.drawLabels();
      ui.endWorld();
    }
  }

  dispose(): void {
    this.disposed = true;
    this.introOn = false;
    hush();
    this.ui.cinema(false);
    const c = this.c;
    c.bus.clear();
    c.clock.clear();
    c.fx.dispose();
    c.r.scene.remove(c.root);
    c.r.scene.remove(c.world.group);
    c.r.scene.environment = null;
    c.r.scene.fog = null;
    this.ui.beginWorld();
    this.ui.endWorld();
    this.ui.compass(null, 0);
    this.ui.showCrosshair(false);
  }
}
