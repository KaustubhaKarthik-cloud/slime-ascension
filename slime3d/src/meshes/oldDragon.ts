/**
 * The Old Dragon asleep on a rock pillar. The model is a static mesh, so its life is added here:
 * slow breathing, eyes that open, a head that lifts when it wakes and speaks, nostril smoke.
 * Model space: length 1 along x with the head at +x, belly at y = 0.
 */
import * as THREE from 'three';
import { sourceOf } from '../render/models';
import { bake } from '../render/bake';

const LENGTH = 390;
export const PILLAR_H = 52;

type Emit = (x: number, y: number, z: number, vx: number, vy: number, vz: number, color: number, ms: number, size: number) => void;

export interface OldDragon {
  root: THREE.Group;
  /** How far from the pillar's centre the snout reaches. */
  reach: number;
  /** open: 0 asleep .. 1 awake. */
  update(dt: number, timeMs: number, open: number): void;
  speak(): void;
}

const uniforms = { uBreath: { value: 0 }, uLift: { value: 0 } };

/** Breathing swell in the torso, and a neck bend that raises the head. Same maths as `bend`. */
function alive<T extends THREE.Material>(m: T): T {
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uBreath = uniforms.uBreath;
    sh.uniforms.uLift = uniforms.uLift;
    sh.vertexShader = 'uniform float uBreath;\nuniform float uLift;\n' + sh.vertexShader.replace('#include <begin_vertex>',
      `#include <begin_vertex>
      {
        float torso = (1.0 - smoothstep(0.12, 0.3, abs(position.x - 0.02))) * smoothstep(0.03, 0.09, position.y);
        transformed.y += torso * uBreath * (position.y - 0.03) * 0.09;
        transformed.z += torso * uBreath * position.z * 0.035;
        float w = smoothstep(0.23, 0.37, position.x) * max(smoothstep(0.045, 0.085, position.y), smoothstep(0.33, 0.38, position.x));
        float a = uLift * w;
        vec2 d = transformed.xy - vec2(0.24, 0.075);
        transformed.xy = vec2(0.24, 0.075) + vec2(d.x * cos(a) - d.y * sin(a), d.x * sin(a) + d.y * cos(a));
      }`);
  };
  m.customProgramCacheKey = () => 'oldDragon';
  return m;
}

/** Where a point on the head ends up once the neck is bent. */
function bend(p: THREE.Vector3): THREE.Vector3 {
  const a = uniforms.uLift.value;
  const dx = p.x - 0.24, dy = p.y - 0.075;
  return new THREE.Vector3(0.24 + dx * Math.cos(a) - dy * Math.sin(a), 0.075 + dx * Math.sin(a) + dy * Math.cos(a), p.z);
}

/** An almond-shaped glowing eye laid onto the skin along a closed eyelid. */
function eye(body: THREE.Mesh, side: 1 | -1, from: [number, number], to: [number, number]): THREE.Mesh | null {
  const ray = new THREE.Raycaster();
  const dir = new THREE.Vector3(0, 0, -side);
  const hit = (x: number, y: number): THREE.Vector3 | null => {
    ray.set(new THREE.Vector3(x, y, side * 0.6), dir);
    const h = ray.intersectObject(body, false)[0];
    return h ? h.point.clone().addScaledVector(dir, -0.0035) : null;
  };
  const N = 10;
  const pos: number[] = [], uv: number[] = [], idx: number[] = [];
  for (let i = 0; i <= N; i++) {
    const t = i / N;
    const x = from[0] + (to[0] - from[0]) * t;
    const y = from[1] + (to[1] - from[1]) * t - Math.sin(Math.PI * t) * 0.004;
    const h = 0.0085 * Math.sin(Math.PI * t) + 0.0008;
    const points = [hit(x, y - h * 0.7), hit(x, y), hit(x, y + h)];
    if (points.some((p) => !p)) return null;
    for (let k = 0; k < 3; k++) {
      pos.push(points[k]!.x, points[k]!.y, points[k]!.z);
      uv.push(t, k / 2);
    }
    if (i < N) {
      for (let k = 0; k < 2; k++) {
        const a = i * 3 + k, b = a + 3;
        idx.push(a, b, a + 1, b, b + 1, a + 1);
      }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  // Gold iris with a dark slit pupil, painted by UV.
  const cv = document.createElement('canvas');
  cv.width = 64;
  cv.height = 32;
  const c = cv.getContext('2d')!;
  const grad = c.createRadialGradient(32, 16, 2, 32, 16, 34);
  grad.addColorStop(0, '#fff3a8');
  grad.addColorStop(0.5, '#ffb411');
  grad.addColorStop(1, '#a33a00');
  c.fillStyle = grad;
  c.fillRect(0, 0, 64, 32);
  c.fillStyle = '#140600';
  c.beginPath();
  c.ellipse(32, 16, 3.5, 14, 0, 0, Math.PI * 2);
  c.fill();
  const map = new THREE.CanvasTexture(cv);
  map.colorSpace = THREE.SRGBColorSpace;
  const mat = alive(new THREE.MeshBasicMaterial({ map, transparent: true, side: THREE.DoubleSide, toneMapped: false }));
  mat.color.setScalar(1.9);
  return new THREE.Mesh(g, mat);
}

function rockPillar(): THREE.Group {
  const g = new THREE.Group();
  const stone = new THREE.MeshStandardMaterial({ color: 0x57505e, roughness: 0.95, flatShading: true });
  const rough = (geo: THREE.BufferGeometry, k: number, keepTop: number): THREE.BufferGeometry => {
    const p = geo.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
      const n = Math.sin(x * 0.071 + y * 0.13) + Math.sin(z * 0.083 - y * 0.09) + Math.sin((x + z) * 0.033);
      const s = 1 + (n / 3) * k * (y > keepTop ? 0.25 : 1);
      p.setXYZ(i, x * s, y, z * s);
    }
    geo.computeVertexNormals();
    return geo;
  };
  // A flat-topped column, wider at the foot.
  const column = new THREE.Mesh(rough(new THREE.CylinderGeometry(150, 190, PILLAR_H, 22, 5).translate(0, PILLAR_H / 2, 0), 0.16, PILLAR_H - 4), stone);
  column.scale.z = 0.72;
  column.castShadow = true;
  column.receiveShadow = true;
  g.add(column);
  const rubble = new THREE.DodecahedronGeometry(1, 0);
  const crystal = new THREE.OctahedronGeometry(1, 0);
  const cyan = new THREE.MeshBasicMaterial({ color: new THREE.Color(0x58d8ff).multiplyScalar(1.5), toneMapped: false });
  const amber = new THREE.MeshBasicMaterial({ color: new THREE.Color(0xffa63a).multiplyScalar(1.5), toneMapped: false });
  for (let i = 0; i < 26; i++) {
    const a = i * 2.39996;
    const rx = 185 + (i % 4) * 14, rz = rx * 0.72;
    const rock = new THREE.Mesh(rubble, stone);
    const s = 9 + (i % 5) * 5;
    rock.position.set(Math.cos(a) * rx, s * 0.35, Math.sin(a) * rz);
    rock.scale.set(s, s * 0.7, s);
    rock.rotation.set(i, i * 2, 0);
    g.add(rock);
    if (i % 3 === 0) {
      const shard = new THREE.Mesh(crystal, i % 2 ? cyan : amber);
      shard.position.set(Math.cos(a) * (rx - 14), 16, Math.sin(a) * (rz - 10));
      shard.scale.set(4, 18 + (i % 4) * 5, 4);
      shard.rotation.z = Math.sin(i) * 0.35;
      g.add(shard);
    }
  }
  bake(g, new Set([column]));
  return g;
}

/** facing: the direction (x, z) the head should point. */
export function oldDragon(facingX: number, facingZ: number, emit: Emit): OldDragon {
  const root = new THREE.Group();
  root.add(rockPillar());
  const src = sourceOf('oldDragon');
  const beast = new THREE.Group();
  beast.position.y = PILLAR_H - 1.5;
  beast.rotation.y = Math.atan2(-facingZ, facingX);
  beast.scale.setScalar(LENGTH);
  root.add(beast);

  const eyes: THREE.Mesh[] = [];
  let body: THREE.Mesh | null = null;
  src?.scene.traverse((o) => { if (!body && (o as THREE.Mesh).isMesh) body = o as THREE.Mesh; });
  if (body) {
    const source = body as THREE.Mesh;
    const skin = alive((source.material as THREE.MeshStandardMaterial).clone());
    skin.color.setHex(0xe0d4d0); // a touch weathered
    const mesh = new THREE.Mesh(source.geometry, skin);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    // Culled like anything else; the bounds are padded for the lifting head.
    source.geometry.computeBoundingSphere();
    source.geometry.boundingSphere!.radius *= 1.15;
    beast.add(mesh);
    // Find the lids on the unscaled mesh, so the eyes are in the same space as the skin.
    const probe = new THREE.Mesh(source.geometry, new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }));
    probe.updateMatrixWorld();
    for (const e of [eye(probe, 1, [0.372, 0.142], [0.421, 0.134]), eye(probe, -1, [0.416, 0.145], [0.44, 0.129])]) {
      if (!e) continue;
      e.visible = false;
      eyes.push(e);
      beast.add(e);
    }
  }

  // The warm glow of something alive in a cold cave.
  const lamp = new THREE.PointLight(0xffa860, 260, 700, 1);
  lamp.position.set(facingX * 110, PILLAR_H + 150, facingZ * 110);
  root.add(lamp);

  const nostril = new THREE.Vector3(0.482, 0.102, -0.025);
  const tmp = new THREE.Vector3();
  let speakMs = 0;
  let lift = 0;
  let puffMs = 0;
  const reach = LENGTH * 0.5;
  return {
    root,
    reach,
    speak: () => { speakMs = 4200; },
    update(dt, timeMs, open) {
      speakMs = Math.max(0, speakMs - dt);
      const talking = speakMs > 0 ? 1 : 0;
      // Slow breaths asleep, quicker once stirred.
      const breath = Math.sin(timeMs * (0.0014 + open * 0.0006));
      uniforms.uBreath.value = breath;
      lift += (open * 0.07 + talking * 0.17 - lift) * Math.min(1, dt * 0.0022);
      uniforms.uLift.value = lift + talking * Math.sin(timeMs * 0.012) * 0.012;
      const lids = THREE.MathUtils.smoothstep(open, 0.45, 0.95);
      const blink = timeMs % 4300 < 140 ? 0.1 : 1;
      for (const e of eyes) {
        e.visible = lids > 0.02;
        (e.material as THREE.MeshBasicMaterial).opacity = lids * blink;
      }
      lamp.intensity = 260 + open * 110 + breath * 24;
      // Smoke curls from the nostril on every out-breath.
      puffMs -= dt;
      if (puffMs <= 0 && breath < -0.6) {
        puffMs = 900;
        beast.updateMatrixWorld();
        tmp.copy(bend(nostril)).applyMatrix4(beast.matrixWorld);
        for (let i = 0; i < 4; i++) {
          emit(tmp.x, tmp.y, tmp.z, facingX * (18 + i * 6) + (i - 1.5) * 4, 10 + i * 5, facingZ * (18 + i * 6) + (1.5 - i) * 4, 0x8c8a96, 1500 + i * 200, 2.6 + i * 0.5);
        }
      }
    },
  };
}
