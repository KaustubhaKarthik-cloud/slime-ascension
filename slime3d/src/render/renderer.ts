import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';

/** Dark-fantasy grade in display space: contrast, split toning (cool shadows, warm highlights), vignette. */
const GRADE = {
  uniforms: { tDiffuse: { value: null }, uVignette: { value: 0.42 }, uSat: { value: 0.9 }, uContrast: { value: 1.12 } },
  vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
  fragmentShader: `
    uniform sampler2D tDiffuse; uniform float uVignette; uniform float uSat; uniform float uContrast; varying vec2 vUv;
    void main() {
      vec4 t = texture2D(tDiffuse, vUv);
      vec3 c = t.rgb;
      if (any(isnan(c)) || any(isinf(c))) c = vec3(0.0);
      float l = dot(c, vec3(0.299, 0.587, 0.114));
      c = mix(vec3(l), c, uSat);
      c = (c - 0.5) * uContrast + 0.5;
      c += mix(vec3(-0.012, 0.0, 0.035), vec3(0.04, 0.018, -0.025), smoothstep(0.15, 0.85, l));
      vec2 d = vUv - 0.5;
      c *= 1.0 - uVignette * smoothstep(0.25, 0.85, length(d * vec2(1.15, 1.0)));
      gl_FragColor = vec4(clamp(c, 0.0, 1.0), t.a);
    }`,
};

/**
 * The camera IS the theme: the tiny slime gets a close, low third-person arm, so the world
 * towers over you. Every evolution pulls the arm out: the world shrinks as you grow.
 * dist = arm length, lift = pivot height above the body.
 */
export const STAGE_CAMERA: Record<number, { dist: number; lift: number }> = {
  0: { dist: 55, lift: 14 },     // opening close-up
  1: { dist: 120, lift: 22 },
  2: { dist: 150, lift: 30 },
  3: { dist: 140, lift: 42 },    // humanoid
  4: { dist: 175, lift: 55 },
  5: { dist: 1100, lift: 380 },  // ending pull-out over the town
};

export class Renderer {
  readonly gl: THREE.WebGLRenderer;
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.PerspectiveCamera(60, 1.5, 2, 30000);
  /** Tweened by evolution. */
  readonly rig = { dist: STAGE_CAMERA[1].dist, lift: STAGE_CAMERA[1].lift };
  private composer: EffectComposer;
  private bloom: UnrealBloomPass;
  /** Trauma 0..1: shake = trauma^2, decays in real time (game-feel skill). */
  private trauma = 0;
  private shakeT = 0;
  private lowQuality = false;
  private slowFor = 0;

  constructor(parent: HTMLElement) {
    this.gl = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    this.gl.setPixelRatio(Math.min(1, window.devicePixelRatio));
    this.gl.shadowMap.enabled = true;
    this.gl.shadowMap.type = THREE.PCFShadowMap;
    this.gl.toneMapping = THREE.ACESFilmicToneMapping;
    this.gl.toneMappingExposure = 1.2;
    parent.appendChild(this.gl.domElement);
    // HalfFloat target keeps HDR values above 1 for selective bloom (threejs-aaa-vfx-builder law 1).
    const rt = new THREE.WebGLRenderTarget(960, 640, { type: THREE.HalfFloatType, samples: 2 });
    this.composer = new EffectComposer(this.gl, rt);
    this.composer.addPass(new RenderPass(this.scene, this.camera));
    this.bloom = new UnrealBloomPass(new THREE.Vector2(480, 320), 0.42, 0.3, 1.05);
    this.composer.addPass(this.bloom);
    this.composer.addPass(new OutputPass());
    this.composer.addPass(new ShaderPass(GRADE));
    window.addEventListener('resize', () => this.resize());
    this.resize();
  }

  resize(): void {
    const w = window.innerWidth;
    const h = window.innerHeight;
    this.gl.setSize(w, h);
    this.composer.setPixelRatio(this.gl.getPixelRatio());
    this.composer.setSize(w, h);
    this.bloom.resolution.set(w / 2, h / 2); // half-res bloom
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
  }

  /** Hits add trauma, they never reset it. small 0.15, medium 0.4, large 0.85. */
  addTrauma(amount: number): void {
    this.trauma = Math.min(1, this.trauma + amount);
  }

  /** Trauma shake on top of wherever the camera controller put the camera. */
  shake(realMs: number): void {
    if (this.trauma <= 0) return;
    // Summed sines at unrelated rates: smooth shake, never per-frame random buzz.
    this.trauma = Math.max(0, this.trauma - 1.4 * realMs / 1000);
    const k = this.trauma * this.trauma;
    this.shakeT += realMs * 0.03;
    const c = this.camera;
    c.position.x += 5 * k * Math.sin(this.shakeT * 1.7);
    c.position.y += 4 * k * Math.sin(this.shakeT * 2.3);
    c.rotateZ(0.02 * k * Math.sin(this.shakeT * 1.1));
  }

  setQuality(q: 'low' | 'high'): void {
    this.lowQuality = q === 'low';
    this.gl.shadowMap.enabled = q === 'high';
    this.gl.setPixelRatio(q === 'high' ? Math.min(1, window.devicePixelRatio) : 0.85);
    this.resize();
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
        this.gl.setPixelRatio(0.85);
        this.resize();
      }
    }
    if (this.lowQuality) this.gl.render(this.scene, this.camera);
    else this.composer.render();
  }
}
