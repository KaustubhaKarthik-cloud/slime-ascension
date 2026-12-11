import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';

/**
 * The camera IS the theme: at stage 1 it hugs the tiny slime, low and close, so the
 * cave towers over you. Every evolution pulls it back and up: the world shrinks as you grow.
 */
export const STAGE_CAMERA: Record<number, { height: number; back: number }> = {
  0: { height: 95, back: 150 },   // opening close-up: tiny slime, towering cave
  1: { height: 420, back: 290 },
  2: { height: 510, back: 340 },
  3: { height: 630, back: 400 },
  4: { height: 770, back: 470 },
  5: { height: 1300, back: 700 }, // ending pull-out over the town
};

export class Renderer {
  readonly gl: THREE.WebGLRenderer;
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.PerspectiveCamera(42, 1.5, 5, 6000);
  /** Tweened by evolution. */
  readonly rig = { height: STAGE_CAMERA[1].height, back: STAGE_CAMERA[1].back };
  readonly target = new THREE.Vector3();
  private composer: EffectComposer;
  private bloom: UnrealBloomPass;
  /** Trauma 0..1: shake = trauma^2, decays in real time (game-feel skill). */
  private trauma = 0;
  private shakeT = 0;
  private lowQuality = false;
  private slowFor = 0;

  constructor(parent: HTMLElement) {
    this.gl = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    this.gl.setPixelRatio(Math.min(1.5, window.devicePixelRatio));
    this.gl.shadowMap.enabled = true;
    this.gl.shadowMap.type = THREE.PCFSoftShadowMap;
    this.gl.toneMapping = THREE.ACESFilmicToneMapping;
    this.gl.toneMappingExposure = 1.2;
    parent.appendChild(this.gl.domElement);
    // HalfFloat target keeps HDR values above 1 for selective bloom (threejs-aaa-vfx-builder law 1).
    const rt = new THREE.WebGLRenderTarget(960, 640, { type: THREE.HalfFloatType, samples: 4 });
    this.composer = new EffectComposer(this.gl, rt);
    this.composer.addPass(new RenderPass(this.scene, this.camera));
    this.bloom = new UnrealBloomPass(new THREE.Vector2(480, 320), 0.42, 0.3, 1.05);
    this.composer.addPass(this.bloom);
    this.composer.addPass(new OutputPass());
    window.addEventListener('resize', () => this.resize());
    this.resize();
  }

  resize(): void {
    const w = window.innerWidth;
    const h = window.innerHeight;
    this.gl.setSize(w, h);
    this.composer.setSize(w, h);
    this.bloom.resolution.set(w / 2, h / 2); // half-res bloom
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
  }

  /** Hits add trauma, they never reset it. small 0.15, medium 0.4, large 0.85. */
  addTrauma(amount: number): void {
    this.trauma = Math.min(1, this.trauma + amount);
  }

  /** Smoothly follow a ground point (sim x, y -> world x, z). */
  follow(x: number, z: number, realMs: number, snap = false): void {
    const k = snap ? 1 : 1 - Math.exp(-realMs * 0.006);
    this.target.x += (x - this.target.x) * k;
    this.target.z += (z - this.target.z) * k;
    const c = this.camera;
    c.position.set(this.target.x, this.rig.height, this.target.z + this.rig.back);
    c.lookAt(this.target.x, 0, this.target.z);
    if (this.trauma > 0) {
      // Summed sines at unrelated rates: smooth shake, never per-frame random buzz.
      this.trauma = Math.max(0, this.trauma - 1.4 * realMs / 1000);
      const k = this.trauma * this.trauma;
      this.shakeT += realMs * 0.03;
      c.position.x += 9 * k * Math.sin(this.shakeT * 1.7);
      c.position.y += 6 * k * Math.sin(this.shakeT * 2.3);
      c.rotation.z += 0.03 * k * Math.sin(this.shakeT * 1.1);
    }
  }

  /** Project a world point to CSS pixels (for DOM labels and orbs). Reuses `out`. */
  private v = new THREE.Vector3();
  toScreen(x: number, y: number, z: number, out: { x: number; y: number; visible: boolean }): void {
    this.v.set(x, y, z).project(this.camera);
    out.visible = this.v.z < 1 && Math.abs(this.v.x) < 1.1 && Math.abs(this.v.y) < 1.1;
    out.x = (this.v.x * 0.5 + 0.5) * window.innerWidth;
    out.y = (-this.v.y * 0.5 + 0.5) * window.innerHeight;
  }

  render(realMs: number): void {
    // Automatic low-quality fallback: below ~40 FPS for 3 s drops bloom and shadows.
    if (!this.lowQuality) {
      this.slowFor = realMs > 25 ? this.slowFor + realMs : 0;
      if (this.slowFor > 3000) {
        this.lowQuality = true;
        this.gl.shadowMap.enabled = false;
        this.gl.setPixelRatio(1);
        this.resize();
      }
    }
    if (this.lowQuality) this.gl.render(this.scene, this.camera);
    else this.composer.render();
  }
}
