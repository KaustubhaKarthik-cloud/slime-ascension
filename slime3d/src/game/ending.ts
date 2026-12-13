import * as THREE from 'three';
import { halo, GLOW_TEX } from '../render/glow';
import type { Renderer } from '../render/renderer';
import type { Ui } from '../ui/ui';
import type { RunState } from '../systems/state';
import { Clock } from '../core/clock';
import { toon } from '../render/materials';
import { herb, goblin, ogre } from '../meshes/creatures';
import { tickModels } from '../render/models';
import { SlimeMesh } from '../meshes/slime';
import { AnimeHero, hasAnimeHero } from '../meshes/hero';
import { music } from '../systems/audio';
import { speak, hush } from '../systems/voice';

const TITLE = 'Of Small Beginnings';

/** An original poem, read over the dawn; line 3 carries the first name from your run. */
const poem = (first: string): string[] => [
  'In the deep, a drop of nothing woke alone.',
  'It swallowed one small herb, and made a power its own.',
  `It spoke a name, ${first}, and was no longer one.`,
  "It built a home of firelight beneath a stranger's sun.",
  'Now wings span the dawn where once a puddle lay;',
  'the smallest things, in time, can swallow night away.',
];

const SKY_V = 'varying vec3 vDir; void main() { vDir = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }';
const SKY_F = `varying vec3 vDir;
void main() {
  float y = vDir.y;
  vec3 top = vec3(0.04, 0.04, 0.14), mid = vec3(0.34, 0.14, 0.34), low = vec3(1.0, 0.56, 0.3), under = vec3(0.07, 0.04, 0.1);
  vec3 c = y > 0.0 ? mix(mix(low, mid, smoothstep(0.0, 0.18, y)), top, smoothstep(0.18, 0.75, y)) : mix(low * 0.6, under, smoothstep(0.0, 0.08, -y));
  float sun = max(0.0, dot(vDir, normalize(vec3(0.0, 0.04, -1.0))));
  c += vec3(1.0, 0.6, 0.3) * pow(sun, 12.0) * 0.6;
  gl_FragColor = vec4(c, 1.0);
}`;

/**
 * The ending: dawn after the battle. The Demon Lord hovers over a cliff with his named
 * followers below and the very first herb at his feet, while a short poem is read aloud.
 * Then the title card with the run's chain. Space skips to the card; R plays again.
 */
export class Ending {
  private root = new THREE.Group();
  private clock = new Clock();
  private hero: AnimeHero | null = null;
  private slime: SlimeMesh | null = null;
  private holder = new THREE.Group();
  private motes: THREE.Points;
  private overlay: HTMLDivElement;
  private live = true;
  private t = 0;
  private cardAt = 0;
  done = false;

  constructor(private r: Renderer, private ui: Ui, s: RunState) {
    const sc = r.scene;
    sc.background = new THREE.Color(0x0a0a20);
    sc.fog = new THREE.Fog(0x3a2238, 700, 3200);

    const sky = new THREE.Mesh(new THREE.SphereGeometry(3500, 32, 16),
      new THREE.ShaderMaterial({ vertexShader: SKY_V, fragmentShader: SKY_F, side: THREE.BackSide, depthWrite: false, fog: false }));
    this.root.add(sky);
    const sunGlow = halo(0xff9a50, 1700, 1.1);
    const sunCore = halo(0xfff0c8, 380, 1.8);
    sunGlow.position.set(0, 120, -3000);
    sunCore.position.copy(sunGlow.position);
    this.root.add(sunGlow, sunCore);

    this.root.add(new THREE.HemisphereLight(0xffd2b0, 0x3a2a50, 2.1));
    const sun = new THREE.DirectionalLight(0xffb070, 2.4);
    sun.position.set(-120, 260, -700);
    sun.castShadow = true;
    sun.shadow.mapSize.set(1024, 1024);
    Object.assign(sun.shadow.camera, { left: -300, right: 300, top: 300, bottom: -300, far: 1600 });
    const fill = new THREE.DirectionalLight(0xc8d8ff, 1.6);
    fill.position.set(-200, 220, 650);
    this.root.add(sun, fill);

    // Ground, a cliff to stand above and far ridges against the sunrise.
    const floor = new THREE.Mesh(new THREE.CircleGeometry(3200, 48), toon(0x1e1626));
    floor.rotation.x = -Math.PI / 2;
    floor.receiveShadow = true;
    this.root.add(floor);
    const rock = toon(0x3a2d3e);
    const cliff = new THREE.Mesh(new THREE.DodecahedronGeometry(1, 1), rock);
    cliff.scale.set(70, 36, 60);
    cliff.position.set(0, 4, -10);
    cliff.receiveShadow = cliff.castShadow = true;
    this.root.add(cliff);
    const ridge = toon(0x160f20);
    for (let i = 0; i < 14; i++) {
      const m = new THREE.Mesh(new THREE.ConeGeometry(1, 1, 5), ridge);
      const x = -2600 + i * 400 + Math.sin(i * 7.3) * 150;
      m.scale.set(260 + Math.sin(i * 3.1) * 120, 260 + Math.abs(Math.sin(i * 2.3)) * 420, 260);
      m.position.set(x, m.scale.y / 2 - 10, -1700 - Math.abs(Math.sin(i * 5.1)) * 600);
      this.root.add(m);
    }

    // The cast.
    if (hasAnimeHero()) {
      this.hero = new AnimeHero(4);
      this.holder.add(this.hero.root);
    } else {
      this.slime = new SlimeMesh();
      this.slime.setStage(4);
      this.holder.add(this.slime.root);
    }
    this.holder.position.set(0, 44, -10);
    this.root.add(this.holder);
    const firstHerb = herb();
    firstHerb.position.set(14, 40, 22);
    firstHerb.scale.setScalar(1.3);
    this.root.add(firstHerb);
    const kinds = s.followers.length ? s.followers.map((f) => f.kind) : ['goblin', 'goblin', 'ogre'] as const;
    kinds.slice(0, 5).forEach((k, i, all) => {
      const a = Math.PI / 2 + (i - (all.length - 1) / 2) * 0.42;
      const f = k === 'ogre' ? ogre(true) : goblin(true);
      f.position.set(Math.cos(a) * 125, 0, Math.sin(a) * 125 - 10);
      f.rotation.y = Math.atan2(-f.position.x, -10 - f.position.z);
      this.root.add(f);
    });

    // Gold motes rising through the dawn light.
    const n = 260;
    const pos = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      pos[i * 3] = (Math.random() - 0.5) * 900;
      pos[i * 3 + 1] = Math.random() * 400;
      pos[i * 3 + 2] = (Math.random() - 0.5) * 700;
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    this.motes = new THREE.Points(g, new THREE.PointsMaterial({ map: GLOW_TEX, color: 0xffcf8a, size: 7, transparent: true,
      depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false }));
    this.root.add(this.motes);
    sc.add(this.root);

    const lines = poem(s.firstName || 'Pip');
    const chain = ['1 herb', s.firstSkill || 'a first skill', s.firstName || 'a first name', 'a village', 'a Demon Lord'].join('  →  ');
    const names = s.followers.map((f) => f.name).join(', ') || 'none';
    this.overlay = ui.overlay(`
      <div class="end">
        <div class="poem">
          <h2>${TITLE}</h2>
          <div class="by">the song of the slime</div>
          ${lines.map((l) => `<p class="pl">${l}</p>`).join('')}
        </div>
        <div class="final">
          <h1>TRUE DEMON LORD</h1>
          <p class="chainline">${chain}</p>
          <p>Total mana gathered: ${s.stats.lifetimeMana} · Named: ${names}</p>
          <p class="again">Press R to play again</p>
        </div>
        <div class="skip">Space: skip</div>
      </div>`);
    ui.clearVoice();
    ui.showHud(false);
    ui.cinema(true);
    music.play('end');
    ui.fade(false, 2200);
    void this.read(lines);
  }

  private wait(ms: number): Promise<void> { return new Promise((res) => this.clock.after(ms, res)); }

  private async read(lines: string[]): Promise<void> {
    const q = (sel: string): HTMLElement[] => Array.from(this.overlay.querySelectorAll<HTMLElement>(sel));
    await this.wait(2200);
    if (!this.live) return;
    q('.poem h2, .poem .by').forEach((e) => e.classList.add('on'));
    await speak(TITLE, 'poem_title');
    const ps = q('.poem p.pl');
    for (let i = 0; i < lines.length; i++) {
      if (!this.live) return;
      ps[i].classList.add('on');
      await speak(lines[i], lines[i] === poem('Pip')[i] ? `poem_${i + 1}` : undefined); // poem_3 was recorded with Pip
    }
    await this.wait(1800);
    this.skip();
  }

  /** Straight to the title card. */
  skip(): void {
    if (this.done) return;
    this.live = false;
    hush();
    this.overlay.querySelector('.poem')?.classList.add('gone');
    this.overlay.querySelector('.skip')?.remove();
    this.clock.after(900, () => { this.overlay.classList.add('final-on'); this.done = true; this.cardAt = this.t; });
  }

  update(realMs: number): void {
    this.clock.update(realMs);
    tickModels(realMs / 1000);
    this.t += realMs;
    const t = this.t;
    if (this.hero) {
      this.holder.updateMatrixWorld(true);
      this.hero.update(realMs, t, 0, 'fly');
    }
    this.slime?.update(realMs, t, 0, 0);
    this.holder.position.y = 44 + Math.sin(t * 0.0012) * 3;
    const p = this.motes.geometry.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < p.count; i++) {
      let y = p.getY(i) + realMs * 0.018 * (0.5 + (i % 5) * 0.2);
      if (y > 420) y = 0;
      p.setY(i, y);
    }
    p.needsUpdate = true;
    // One long dolly: from wide and low behind the followers, in to the Demon Lord, then up.
    const k = Math.min(1, t / 34000);
    const e = k < 0.5 ? 2 * k * k : 1 - ((-2 * k + 2) ** 2) / 2;
    const c = this.r.camera;
    const card = this.done ? Math.min(1, (t - this.cardAt) / 4000) : 0;
    const side = (1 - card) * (110 - e * 40);
    c.position.set(Math.sin(e * 0.7 - 0.35) * (420 - e * 210) - side, 34 + e * 52 + card * 30, Math.cos(e * 0.7 - 0.35) * (420 - e * 210) + card * 90);
    c.lookAt(-side, 70 + e * 8 + card * 55, -10);
  }

  dispose(): void {
    this.live = false;
    hush();
    this.ui.cinema(false);
    this.r.scene.remove(this.root);
    this.overlay.remove();
  }
}
