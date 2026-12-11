import * as THREE from 'three';
import { CHECK_MS, JUICE } from '../config';
import { ZONES, VILLAGE } from '../data/zones';
import { SPECIES, SKILL_SLOTS, type Species } from '../data/enemies';
import { Clock } from '../core/clock';
import { Bus } from '../core/bus';
import type { Input } from '../core/input';
import { STAGE_CAMERA, type Renderer } from '../render/renderer';
import { World } from '../render/world';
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
import { Village, villageTier } from './village';
import { Evolution, Dragon, Waves, stageCamera } from './story';
import { music } from '../systems/audio';

/** One zone: builds the world, wires systems, routes input. Thrown away on zone change. */
export class Zone {
  readonly c: Ctx;
  readonly skills: Skills;
  readonly gulp: Gulp;
  readonly naming: Naming;
  readonly followers: Followers;
  readonly objectives: Objectives;
  readonly village: Village | null = null;
  readonly dragon: Dragon | null = null;
  paused = false;
  started = false;
  leaving = false;
  private orbit = 0;
  private disposed = false;

  constructor(r: Renderer, private ui: Ui, s: RunState, private input: Input,
    private onLeave: (ending: boolean) => void, title = false) {
    const zone = ZONES[s.zone];
    const clock = new Clock();
    const bus = new Bus();
    const root = new THREE.Group();
    r.scene.add(root);
    const world = new World(r.scene, zone);
    const fx = new Fx(clock, r, ui);
    root.add(fx.group);
    const player = new Player(s, fx, bus, clock, zone, world.colliders, zone.spawn.x, zone.spawn.y);
    root.add(player.mesh.root);
    const enemies = new Enemies(s, zone, player, fx, bus, clock);
    root.add(enemies.group);
    this.c = { bus, clock, s, zone, r, root, world, ui, fx, player, enemies };
    for (const e of zone.enemies) if (!s.bossesDone.includes(e.species)) enemies.spawn(e.species, e.x, e.y);

    this.skills = new Skills(this.c);
    this.gulp = new Gulp(this.c);
    root.add(this.gulp.group);
    this.naming = new Naming(this.c);
    root.add(this.naming.group);
    this.followers = new Followers(this.c, this.skills);
    root.add(this.followers.group);
    new Evolution(this.c);
    this.objectives = new Objectives(this.c);
    if (zone.floor === 'forest') this.village = new Village(this.c);
    if (zone.dragon) this.dragon = new Dragon(this.c);

    // Camera: zone 1 opens on a close-up of the tiny slime; the first gulp lifts it.
    const tiny = zone.id === 1 && s.stats.items === 0;
    const cam = STAGE_CAMERA[tiny ? 0 : s.stage];
    r.rig.height = cam.height;
    r.rig.back = cam.back;
    r.follow(player.x, player.y, 16, true);
    if (tiny) bus.on('first-gulp', () => stageCamera(this.c, 1, 2600));

    bus.on('player-died', (by: Species) => this.onDeath(by));
    bus.on('zone-complete', () => this.leave());
    clock.every(CHECK_MS, () => this.checks());

    if (zone.dusk) {
      // Day bleeds into dusk as the threat arrives.
      world.setDusk(0);
      const d = { k: 0 };
      clock.tween(d, { to: { k: 1 }, ms: 7000, delay: 1200, ease: (t) => t,
        onDone: () => { world.setDusk(1); this.village?.setLit(true); } });
      fx.add(() => { world.setDusk(d.k); ui.setDusk(d.k); return d.k < 1; });
      this.village?.setLit(false);
    } else ui.setDusk(zone.floor === 'cave' ? 0.15 : 0);

    music.play(zone.dusk ? 'dusk' : zone.floor === 'cave' ? 'cave' : 'forest');
    if (!title) this.start();
    else { player.frozen = true; ui.showHud(false); ui.fade(false, 1500); }
  }

  /** Zone intro: banner + Voice + objective line. */
  start(): void {
    if (this.started) return;
    this.started = true;
    const { ui, zone, player, s } = this.c;
    player.frozen = false;
    ui.showHud(true);
    ui.fade(false, 700);
    ui.showBanner(zone.name, ['', 'Zone 1', 'Zone 2', 'The Finale'][zone.id]);
    ui.say(zone.intro, 0);
    if (zone.id === 1) ui.say('zone1_intro', 1);
    if (zone.id === 3) {
      ui.say('threat', 2);
      new Waves(this.c).begin();
    }
    ui.say(`objective_zone${zone.id}` as 'objective_zone1');
    void s;
  }

  // ---- input ----
  private act(fn: () => void): void { if (this.started && !this.paused && !this.leaving) fn(); }
  attack(): void { this.act(() => this.skills.cast()); }
  gulpKey(): void { this.act(() => { if (!this.gulp.tryGulp()) this.dragon?.interact(); }); }
  nameKey(): void { this.act(() => this.naming.tryName()); }
  select(i: number): void { this.act(() => { if (this.c.s.skills.includes(SKILL_SLOTS[i])) this.c.s.selected = i; }); }
  togglePause(): void {
    if (this.leaving || !this.started) return;
    this.paused = !this.paused;
    this.c.clock.paused = this.paused;
    this.ui.setPaused(this.paused);
  }

  /** Proximity work on a 250 ms timer: prompts, one-shot Voice tips, exits. */
  private checks(): void {
    const { player, s, zone, enemies, ui, bus } = this.c;
    this.gulp.refreshPrompt();
    this.naming.refreshPrompt();
    this.dragon?.refresh();
    if (player.dead || !this.started) return;
    for (const e of enemies.list) {
      if (Math.hypot(e.x - player.x, e.y - player.y) > 320) continue;
      if (e.species === 'lizard' && firstTime(s, 'seeLizard')) ui.say('zone1_intro', 2);
      if (e.species === 'flameWolf' && firstTime(s, 'seeWolf')) ui.say('zone2_intro', 2);
    }
    if (zone.dragon && player.x > zone.dragon.barrierX - 250 && firstTime(s, 'nearDragon')) ui.say('zone1_intro', 3);
    const h = zone.highlands;
    if (h && player.x > h.x && player.y < h.y + h.h && firstTime(s, 'highlands')) ui.say('zone2_intro', 3);
    if (zone.id === 2 && s.stats.goblins >= 3 && firstTime(s, 'partB')) ui.say('zone2_partB');
    if (zone.id === 2 && this.objectives.onLast() && s.stats.returned === 0
      && Math.hypot(player.x - VILLAGE.x, player.y - VILLAGE.y) < 220) {
      s.stats.returned = 1;
      bus.emit('stats');
    }
  }

  private onDeath(by: Species): void {
    const { ui, zone, player, clock } = this.c;
    ui.say(SPECIES[by]?.deathLine ?? 'death_generic');
    clock.after(JUICE.respawnDelayMs, () => player.respawn(zone.respawn.x, zone.respawn.y));
  }

  private leave(): void {
    if (this.leaving) return;
    this.leaving = true;
    const { s, player, clock, ui } = this.c;
    player.frozen = true;
    if (s.zone === 3) {
      // The final pull-out: the camera rises over the town you built.
      stageCamera(this.c, 5, 3200);
      clock.after(3600, () => { ui.fade(true, 1000); clock.after(1100, () => this.onLeave(true)); });
      return;
    }
    clock.after(900, () => {
      ui.fade(true, 800);
      clock.after(900, () => this.onLeave(false));
    });
  }

  update(realMs: number): void {
    const c = this.c;
    const { r, clock, player, ui, s } = c;
    const dt = clock.update(Math.min(realMs, 50));
    if (!this.paused) {
      const ax = this.started ? this.input.axis() : { x: 0, y: 0 };
      const t = clock.now;
      player.update(dt, ax.x, ax.y, t);
      c.enemies.update(dt, t);
      this.skills.update(dt);
      this.followers.update(dt, t);
      this.gulp.update(t);
      this.naming.update(t);
      this.village?.update(t);
      this.dragon?.update(dt, t);
      c.world.update(player.x, player.y, t);
      c.fx.update(realMs, dt);
      if (c.zone.dusk) music.setIntensity(Math.min(1, c.enemies.list.length / 10));
    }
    if (!this.started) {
      // Title: slow orbit around the tiny slime.
      this.orbit += realMs * 0.00015;
      r.target.set(player.x, 0, player.y);
      r.camera.position.set(player.x + Math.sin(this.orbit) * 80, 40, player.y + Math.cos(this.orbit) * 80);
      r.camera.lookAt(player.x, 10, player.y);
    } else {
      r.follow(player.x, player.y, realMs);
    }
    if (this.disposed) return; // the zone ended during this frame's clock tick
    ui.updateVoice(realMs);
    if (this.started) {
      ui.updateHud(s, this.skills, this.objectives.text, villageTier(s));
      ui.beginWorld();
      for (const e of c.enemies.list) {
        if (e.active && !e.captured && e.hp < e.maxHp) ui.bar(e.hp / e.maxHp, e.weakened, e.x, e.rig.height + 8, e.y);
      }
      if (player.canAct) {
        this.gulp.drawPrompt();
        this.naming.drawPrompt();
        this.dragon?.drawPrompt();
      }
      this.followers.drawLabels();
      ui.endWorld();
    }
  }

  dispose(): void {
    this.disposed = true;
    const c = this.c;
    c.bus.clear();
    c.clock.clear();
    c.fx.dispose();
    c.world.dispose();
    c.r.scene.remove(c.root);
    this.ui.beginWorld();
    this.ui.endWorld();
  }
}
