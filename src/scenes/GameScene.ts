import Phaser from 'phaser';
import { CHECK_MS, JUICE } from '../config';
import { ZONES, VILLAGE } from '../data/zones';
import { SPECIES, SKILL_SLOTS, type Species } from '../data/enemies';
import { drawDuskOverlay } from '../art/zoneArt';
import { RUN, firstTime } from '../systems/state';
import { caveLayout, forestLayout } from '../systems/textures';
import type { Ctx } from '../systems/ctx';
import { Fx } from '../systems/fx';
import { Player } from '../systems/player';
import { Enemies } from '../systems/enemies';
import { Voice } from '../systems/voice';
import { Skills } from '../systems/skills';
import { Gulp } from '../systems/gulp';
import { Naming } from '../systems/naming';
import { Followers } from '../systems/followers';
import { Evolution } from '../systems/evolution';
import { Objectives } from '../systems/objectives';
import { Waves } from '../systems/waves';
import { VillageView } from '../systems/villageView';
import { Dragon } from '../systems/dragon';
import { Hud } from '../systems/hud';

type Keys = Record<'up' | 'down' | 'left' | 'right' | 'w' | 'a' | 's' | 'd', Phaser.Input.Keyboard.Key>;

/** Thin scene: builds the zone, wires systems together, routes input. */
export class GameScene extends Phaser.Scene {
  private c!: Ctx;
  private keys!: Keys;
  private voice!: Voice;
  private skills!: Skills;
  private gulp!: Gulp;
  private naming!: Naming;
  private followers!: Followers;
  private hud!: Hud;
  private objectives!: Objectives;
  private dragon: Dragon | null = null;
  private paused = false;
  private pauseText!: Phaser.GameObjects.Text;
  private leaving = false;

  constructor() { super('Game'); }

  create(): void {
    const s = RUN.s;
    const zone = ZONES[s.zone];
    this.dragon = null;
    this.paused = false;
    this.leaving = false;
    this.time.timeScale = 1;
    this.tweens.timeScale = 1;
    this.physics.world.timeScale = 1;

    // World
    this.add.image(0, 0, zone.floor === 'cave' ? 'floor_cave' : 'floor_forest').setOrigin(0).setDepth(0);
    const b = zone.bounds;
    this.physics.world.setBounds(b.x, b.y, b.w, b.h);
    this.cameras.main.setBounds(0, 0, zone.width, zone.height).fadeIn(600);
    const walls = this.physics.add.staticGroup();
    for (const it of zone.floor === 'cave' ? caveLayout() : forestLayout()) {
      if (it.collisionRadius <= 0) continue;
      const y = it.kind === 'tree' ? it.y + it.size * 0.85 : it.y;
      const r = it.collisionRadius;
      const z = this.add.zone(it.x, y, r * 2, r * 2);
      walls.add(z);
      (z.body as Phaser.Physics.Arcade.StaticBody).setCircle(r);
      if (it.kind === 'crystal') {
        const glow = this.add.image(it.x, it.y, 'glow').setTint(0x6fd3ff).setBlendMode(Phaser.BlendModes.ADD)
          .setScale(it.size / 34).setDepth(5).setAlpha(0.25);
        this.tweens.add({ targets: glow, alpha: 0.6, duration: 1200 + (it.x % 7) * 120, yoyo: true, repeat: -1, ease: 'Sine.InOut' });
      }
    }

    // Systems
    const bus = new Phaser.Events.EventEmitter();
    const fx = new Fx(this);
    const player = new Player(this, s, fx, bus, zone.spawn.x, zone.spawn.y);
    const enemies = new Enemies(this, s, player, fx, bus);
    this.c = { scene: this, bus, s, zone, fx, player, enemies };
    for (const e of zone.enemies) {
      if (!s.bossesDone.includes(e.species)) enemies.spawn(e.species, e.x, e.y);
    }
    this.physics.add.collider(player.sprite, walls);

    this.voice = new Voice(this, bus);
    this.skills = new Skills(this.c);
    this.gulp = new Gulp(this.c);
    this.naming = new Naming(this.c);
    this.followers = new Followers(this.c, this.skills);
    new Evolution(this.c);
    this.objectives = new Objectives(this.c);
    if (zone.floor === 'forest') new VillageView(this.c);
    if (zone.dragon) {
      this.dragon = new Dragon(this.c);
      this.physics.add.collider(player.sprite, this.dragon.barrier);
    }
    if (zone.dusk) {
      const g = this.add.graphics().setScrollFactor(0).setDepth(980);
      drawDuskOverlay(g, 960, 640);
      new Waves(this.c).begin();
    }
    this.hud = new Hud(this.c, this.skills, this.objectives);
    this.cameras.main.startFollow(player.sprite, true, 0.12, 0.12);

    bus.on('player-died', (by: Species) => this.onDeath(by));
    bus.on('zone-complete', () => this.leaveZone());

    this.bindInput();
    this.pauseText = this.add.text(480, 300, 'PAUSED\n\nP or Esc to resume', {
      fontFamily: 'Georgia, serif', fontSize: '36px', color: '#ffd166', align: 'center',
      backgroundColor: '#0b0d14cc', padding: { x: 30, y: 20 },
    }).setOrigin(0.5).setScrollFactor(0).setDepth(2000).setVisible(false);

    // Zone intro: banner + Voice + objective line
    fx.showBanner(zone.name, ['', 'Zone 1', 'Zone 2', 'The Finale'][zone.id]);
    bus.emit('say', zone.intro, 0);
    if (zone.id === 1) bus.emit('say', 'zone1_intro', 1);
    if (zone.id === 3) bus.emit('say', 'threat', 2);
    bus.emit('say', `objective_zone${zone.id}`);

    this.time.addEvent({ delay: CHECK_MS, loop: true, callback: () => this.checks() });
  }

  private bindInput(): void {
    const kb = this.input.keyboard!;
    this.keys = kb.addKeys('up,down,left,right,w,a,s,d') as Keys;
    const act = (fn: () => void) => () => { if (!this.paused && !this.leaving) fn(); };
    const attack = act(() => this.skills.cast());
    const gulp = act(() => { if (!this.gulp.tryGulp()) this.dragon?.interact(); });
    const name = act(() => this.naming.tryName());
    kb.on('keydown-SPACE', attack);
    kb.on('keydown-J', attack);
    kb.on('keydown-E', gulp);
    kb.on('keydown-K', gulp);
    kb.on('keydown-Q', name);
    kb.on('keydown-L', name);
    ['ONE', 'TWO', 'THREE', 'FOUR'].forEach((k, i) => kb.on(`keydown-${k}`, act(() => {
      if (RUN.s.skills.includes(SKILL_SLOTS[i])) RUN.s.selected = i;
    })));
    kb.on('keydown-P', () => this.togglePause());
    kb.on('keydown-ESC', () => this.togglePause());
  }

  private togglePause(): void {
    if (this.leaving) return;
    this.paused = !this.paused;
    this.pauseText.setVisible(this.paused);
    if (this.paused) {
      this.physics.world.pause();
      this.tweens.pauseAll();
      this.time.paused = true;
    } else {
      this.physics.world.resume();
      this.tweens.resumeAll();
      this.time.paused = false;
    }
  }

  /** Proximity work on a 250 ms timer: prompts, one-shot Voice tips, exits. */
  private checks(): void {
    const { player, s, zone, enemies, bus } = this.c;
    this.gulp.refreshPrompt();
    this.naming.refreshPrompt();
    this.dragon?.refresh();
    if (player.dead) return;
    for (const e of enemies.list) {
      const d = Math.hypot(e.x - player.x, e.y - player.y);
      if (d > 320) continue;
      if (e.species === 'lizard' && firstTime(s, 'seeLizard')) bus.emit('say', 'zone1_intro', 2);
      if (e.species === 'flameWolf' && firstTime(s, 'seeWolf')) bus.emit('say', 'zone2_intro', 2);
    }
    if (zone.dragon && player.x > zone.dragon.barrierX - 250 && firstTime(s, 'nearDragon')) bus.emit('say', 'zone1_intro', 3);
    const h = zone.highlands;
    if (h && player.x > h.x && player.y < h.y + h.h && firstTime(s, 'highlands')) bus.emit('say', 'zone2_intro', 3);
    if (zone.id === 2 && s.stats.goblins >= 3 && firstTime(s, 'partB')) bus.emit('say', 'zone2_partB');
    if (zone.id === 2 && this.objectives.onLast() && s.stats.returned === 0
      && Math.hypot(player.x - VILLAGE.x, player.y - VILLAGE.y) < 220) {
      s.stats.returned = 1;
      bus.emit('stats');
    }
  }

  private onDeath(by: Species): void {
    const { bus, zone, player } = this.c;
    bus.emit('say', SPECIES[by]?.deathLine ?? 'death_generic');
    this.time.delayedCall(JUICE.respawnDelayMs, () => player.respawn(zone.respawn.x, zone.respawn.y));
  }

  private leaveZone(): void {
    if (this.leaving) return;
    this.leaving = true;
    const s = RUN.s;
    this.c.player.frozen = true;
    this.time.delayedCall(s.zone === 3 ? 2500 : 900, () => {
      this.cameras.main.fadeOut(900);
      this.cameras.main.once(Phaser.Cameras.Scene2D.Events.FADE_OUT_COMPLETE, () => {
        if (s.zone === 3) return this.scene.start('End');
        s.zone = (s.zone + 1) as 2 | 3;
        this.scene.restart();
      });
    });
  }

  update(_time: number, delta: number): void {
    if (this.paused) return;
    const dt = delta * this.c.fx.timeScale;
    const k = this.keys;
    const mx = (k.right.isDown || k.d.isDown ? 1 : 0) - (k.left.isDown || k.a.isDown ? 1 : 0);
    const my = (k.down.isDown || k.s.isDown ? 1 : 0) - (k.up.isDown || k.w.isDown ? 1 : 0);
    this.c.player.update(dt, mx, my);
    this.c.enemies.update(dt);
    this.skills.update(dt);
    this.followers.update(dt);
    this.c.fx.update(dt);
    this.voice.update(delta);
    this.hud.update();
  }
}
