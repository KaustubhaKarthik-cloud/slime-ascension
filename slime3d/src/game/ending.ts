import * as THREE from 'three';
import type { Renderer } from '../render/renderer';
import type { Ui } from '../ui/ui';
import type { RunState } from '../systems/state';
import { LINES } from '../data/lines';
import { Clock } from '../core/clock';
import { toon, glow, GEO, mesh } from '../render/materials';
import { herb, goblin } from '../meshes/creatures';
import { tickModels } from '../render/models';
import { SlimeMesh } from '../meshes/slime';
import { sfx, music } from '../systems/audio';

const SKILL_COLOR: Record<string, number> = {
  'Water Blade': 0x4fc3f7, 'Sticky Thread': 0xf2f2ea, 'Fire Breath': 0xff7a29, 'Lightning Strike': 0xffe94d,
};

/**
 * The ending is the theme: five pedestals, each bigger than the last, holding the chain from
 * your own run (1 herb -> first skill -> first name -> a village -> a Demon Lord). The camera
 * dollies along them while the captions land, then pulls back to show the whole chain.
 */
export class Ending {
  private root = new THREE.Group();
  private clock = new Clock();
  private items: THREE.Object3D[] = [];
  private slime = new SlimeMesh();
  private cam = { x: 0, h: 40, back: 90, look: 20 };
  private overlay: HTMLDivElement;
  done = false;

  constructor(private r: Renderer, ui: Ui, s: RunState) {
    const sc = r.scene;
    sc.background = new THREE.Color(0x140c26);
    sc.fog = new THREE.Fog(0x140c26, 500, 1800);
    const hemi = new THREE.HemisphereLight(0xb388ff, 0x1a0f2e, 1.1);
    const sun = new THREE.DirectionalLight(0xffd8a0, 1.2);
    sun.position.set(-200, 600, 400);
    sun.castShadow = true;
    sun.shadow.mapSize.set(1024, 1024);
    Object.assign(sun.shadow.camera, { left: -700, right: 700, top: 500, bottom: -500, far: 2000 });
    sun.target.position.set(500, 0, 0);
    this.root.add(hemi, sun, sun.target);
    const floor = new THREE.Mesh(new THREE.CircleGeometry(1400, 64), toon(0x221638));
    floor.rotation.x = -Math.PI / 2;
    floor.position.x = 500;
    floor.receiveShadow = true;
    this.root.add(floor);

    // Pedestals grow: 1x .. 5x.
    const sizes = [16, 26, 38, 56, 80];
    const xs = [0, 140, 310, 540, 860];
    for (let i = 0; i < 5; i++) {
      const p = mesh(GEO.cyl, toon(0x3a2f5c), xs[i], sizes[i] * 0.35, 0);
      p.scale.set(sizes[i] * 1.3, sizes[i] * 0.7, sizes[i] * 1.3);
      p.receiveShadow = true;
      const rim = new THREE.Mesh(GEO.ring, glow(0xffd166, 1.6, 0.8));
      rim.rotation.x = -Math.PI / 2;
      rim.position.set(xs[i], sizes[i] * 0.7 + 0.5, 0);
      rim.scale.setScalar(sizes[i] * 1.3);
      this.root.add(p, rim);
      const item = this.item(i, s, sizes[i]);
      item.position.set(xs[i], sizes[i] * 0.7, 0);
      item.scale.multiplyScalar(0.001);
      item.userData.s = item.scale.x / 0.001;
      this.items.push(item);
      this.root.add(item);
    }
    sc.add(this.root);

    const chain = ['1 herb', s.firstSkill || 'a first skill', s.firstName ? `${s.firstName}, the first name` : 'a first name',
      'a village', 'a Demon Lord'];
    const names = s.followers.map((f) => f.name).join(', ') || 'none';
    this.overlay = ui.overlay(`
      <div class="end">
        <div class="chain">${chain.map((c, i) => `<span class="step s${i}">${c}</span>`).join('<span class="arrow">→</span>')}</div>
        <div class="final">
          <h1>TRUE DEMON LORD</h1>
          <p>Total mana gathered: ${s.stats.lifetimeMana} · Named: ${names}</p>
          <p class="line">${LINES.finale[2]}</p>
          <p class="again">Press R to play again</p>
        </div>
      </div>`);
    ui.showHud(false);
    music.play('end');
    ui.fade(false, 1200);

    // Dolly: one beat per pedestal, then pull back.
    this.cam.x = xs[0];
    const steps = this.overlay.querySelectorAll<HTMLElement>('.step, .arrow');
    for (let i = 0; i < 5; i++) {
      this.clock.after(600 + i * 1500, () => {
        this.clock.tween(this.cam, { to: { x: xs[i], h: 30 + sizes[i] * 2.2, back: 60 + sizes[i] * 3, look: sizes[i] * 0.9 }, ms: 1100,
          ease: (t) => (t < 0.5 ? 2 * t * t : 1 - ((-2 * t + 2) ** 2) / 2) });
        this.clock.after(500, () => {
          const it = this.items[i];
          this.clock.tween(it.scale, { to: { x: it.userData.s, y: it.userData.s, z: it.userData.s }, ms: 600,
            ease: (t) => { const c = 1.70158; return 1 + (c + 1) * (t - 1) ** 3 + c * (t - 1) ** 2; } });
          steps[i * 2]?.classList.add('on');
          steps[i * 2 - 1]?.classList.add('on');
          if (i === 4) { sfx.evolve(); ui.flash('#ffd166', 500, 0.3); } else sfx.name();
        });
      });
    }
    this.clock.after(600 + 5 * 1500 + 300, () => {
      this.clock.tween(this.cam, { to: { x: 470, h: 420, back: 640, look: 30 }, ms: 2600,
        ease: (t) => (t < 0.5 ? 2 * t * t : 1 - ((-2 * t + 2) ** 2) / 2) });
      this.clock.after(1600, () => { this.overlay.classList.add('final-on'); this.done = true; });
    });
  }

  private item(i: number, s: RunState, size: number): THREE.Object3D {
    if (i === 0) { const h = herb(); h.scale.setScalar(size / 18); return h; }
    if (i === 1) {
      const g = new THREE.Group();
      const orb = new THREE.Mesh(GEO.ico, glow(SKILL_COLOR[s.firstSkill] ?? 0x4fc3f7, 2.2));
      orb.position.y = size * 0.7;
      orb.scale.setScalar(size * 0.45);
      g.add(orb);
      return g;
    }
    if (i === 2) { const gb = goblin(true); gb.scale.setScalar(size / 18); return gb; }
    if (i === 3) {
      const g = new THREE.Group();
      for (let k = 0; k < 4; k++) {
        const a = (k / 4) * Math.PI * 2 + 0.4;
        const wall = mesh(GEO.cyl, toon(0xd9b98a), Math.cos(a) * size * 0.55, size * 0.18, Math.sin(a) * size * 0.55);
        wall.scale.set(size * 0.22, size * 0.36, size * 0.22);
        const roof = mesh(GEO.cone, toon(0xb58f4a), wall.position.x, size * 0.5, wall.position.z);
        roof.scale.set(size * 0.3, size * 0.3, size * 0.3);
        g.add(wall, roof);
      }
      const fire = new THREE.Mesh(GEO.cone, glow(0xff9f1c, 2.6));
      fire.position.y = size * 0.15;
      fire.scale.set(size * 0.08, size * 0.25, size * 0.08);
      g.add(fire);
      return g;
    }
    this.slime.setStage(4);
    const g = new THREE.Group();
    g.add(this.slime.root);
    this.slime.root.scale.setScalar(size / 32);
    this.slime.root.rotation.y = -0.5;
    return g;
  }

  update(realMs: number): void {
    this.clock.update(realMs);
    tickModels(realMs / 1000);
    const t = this.clock.now;
    this.slime.update(realMs, t, 0, 0);
    for (let i = 0; i < this.items.length; i++) this.items[i].rotation.y = i === 4 ? 0 : t * 0.0006 + i;
    const c = this.r.camera;
    c.position.set(this.cam.x - this.cam.back * 0.35, this.cam.h, this.cam.back);
    c.lookAt(this.cam.x, this.cam.look, 0);
  }

  dispose(): void {
    this.r.scene.remove(this.root);
    this.overlay.remove();
  }
}
