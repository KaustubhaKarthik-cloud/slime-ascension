/**
 * The open world heightfield. Sim (x, y) maps to world (x, z); ground(x, y) gives world height.
 * Gameplay regions are carved into the noise: a cliff-walled crater (the Sealed Cave), a ramp
 * corridor out of it, a flat village clearing, a raised highland plateau, a lake, and a
 * mountain rim at the world edge.
 */
export const WORLD_SIZE = 7500;

/** Sealed Cave crater floor (zone 1 bounds, translated, widened east for the dragon). */
export const CRATER = { x: 740, y: 4440, w: 1460, h: 920 };
/** The rock gate in the crater's north wall and where its corridor climbs out. */
export const GATE = { x: 1790, y: 4440 };
const CORRIDOR_END = { x: 1700, y: 3760 };
export const VILLAGE_C = { x: 1800, y: 3300 };
export const VILLAGE_H = 24;
export const HIGHLANDS = { x: 2050, y: 2600, w: 550, h: 520 };
export const FOREST = { x: 1000, y: 2600, w: 1600, h: 1200 };
export const LAKE = { x: 3900, y: 4300, r: 520 };
export const WATER_Y = -6;

function hash(ix: number, iz: number): number {
  let h = Math.imul(ix, 374761393) + Math.imul(iz, 668265263);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

function vnoise(x: number, z: number): number {
  const ix = Math.floor(x);
  const iz = Math.floor(z);
  const fx = x - ix;
  const fz = z - iz;
  const sx = fx * fx * (3 - 2 * fx);
  const sz = fz * fz * (3 - 2 * fz);
  const a = hash(ix, iz);
  const b = hash(ix + 1, iz);
  const c = hash(ix, iz + 1);
  const d = hash(ix + 1, iz + 1);
  return a + (b - a) * sx + (c - a) * sz + (a - b - c + d) * sx * sz;
}

export function fbm(x: number, z: number, oct = 4): number {
  let s = 0;
  let amp = 0.5;
  let f = 1;
  for (let i = 0; i < oct; i++) {
    s += vnoise(x * f, z * f) * amp;
    f *= 2.03;
    amp *= 0.5;
  }
  return s / 0.9375; // ~0..1
}

const smooth = (a: number, b: number, x: number): number => {
  const t = Math.max(0, Math.min(1, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

function rectDist(x: number, z: number, r: { x: number; y: number; w: number; h: number }): number {
  const dx = Math.max(r.x - x, 0, x - (r.x + r.w));
  const dz = Math.max(r.y - z, 0, z - (r.y + r.h));
  return Math.hypot(dx, dz);
}

function segDist(x: number, z: number, ax: number, az: number, bx: number, bz: number): { d: number; t: number } {
  const vx = bx - ax;
  const vz = bz - az;
  const t = Math.max(0, Math.min(1, ((x - ax) * vx + (z - az) * vz) / (vx * vx + vz * vz)));
  return { d: Math.hypot(x - (ax + vx * t), z - (az + vz * t)), t };
}

/** Grid resolution of the visible terrain mesh. */
export const GRID = 300; // 25 units per cell
const CELL = WORLD_SIZE / GRID;
let H: Float32Array | null = null;

function bake(): Float32Array {
  const h = new Float32Array((GRID + 1) * (GRID + 1));
  for (let iz = 0; iz <= GRID; iz++) for (let ix = 0; ix <= GRID; ix++) h[iz * (GRID + 1) + ix] = rawGround(ix * CELL, iz * CELL);
  return h;
}

/** Height of a grid vertex (used to build the terrain mesh). */
export function gridHeight(ix: number, iz: number): number {
  H ??= bake();
  return H[iz * (GRID + 1) + ix];
}

/**
 * World height at sim point (x, y), exactly on the visible terrain mesh (same triangles as
 * THREE.PlaneGeometry), so nothing floats above or sinks into the ground.
 */
export function ground(x: number, z: number): number {
  H ??= bake();
  const gx = Math.max(0, Math.min(GRID - 1e-6, x / CELL));
  const gz = Math.max(0, Math.min(GRID - 1e-6, z / CELL));
  const ix = Math.floor(gx);
  const iz = Math.floor(gz);
  const fx = gx - ix;
  const fz = gz - iz;
  const W = GRID + 1;
  const a = H[iz * W + ix];
  const b = H[(iz + 1) * W + ix];
  const c = H[(iz + 1) * W + ix + 1];
  const d = H[iz * W + ix + 1];
  // PlaneGeometry splits each cell along the b-d diagonal: triangles (a, b, d) and (b, c, d).
  if (fx + fz <= 1) return a + (d - a) * fx + (b - a) * fz;
  return c + (b - c) * (1 - fx) + (d - c) * (1 - fz);
}

/** Margin the cave roof extends past the crater floor into its walls. */
export const ROOF_PAD = 110;

/**
 * The mountain the Sealed Cave sits under: extra height above the crater rim, peaking over the
 * cave's middle and fading to nothing before the village and forest.
 */
export function mountain(x: number, z: number): number {
  const r = Math.hypot((x - (CRATER.x + CRATER.w / 2)) / 1300, (z - (CRATER.y + CRATER.h / 2)) / 1040);
  if (r >= 1) return 0;
  const ridge = 1 - Math.abs(fbm(x * 0.0028 + 2, z * 0.0028 + 31, 3) * 2 - 1);
  const rough = fbm(x * 0.006 + 5, z * 0.006 + 9, 4) - 0.5;
  return 720 * (1 - r) ** 1.3 * (0.5 + 0.55 * ridge + rough * 0.6);
}

/** The mountain's surface over the cave (what you stand on from above). Infinity outside the cave. */
export function roofTop(x: number, z: number): number {
  const r = caveRoof(x, z);
  return r === Infinity ? Infinity : Math.max(300, r + 8) + mountain(x, z);
}

/**
 * Height of the Sealed Cave's rock roof above (x, z), or Infinity outside the cave.
 * Domed: higher in the middle, lumpy, sealed into the crater walls at the edges.
 */
export function caveRoof(x: number, z: number): number {
  if (x < CRATER.x - ROOF_PAD || x > CRATER.x + CRATER.w + ROOF_PAD || z < CRATER.y - ROOF_PAD || z > CRATER.y + CRATER.h + ROOF_PAD) return Infinity;
  const u = Math.min(1, Math.max(0, (x - CRATER.x) / CRATER.w));
  const v = Math.min(1, Math.max(0, (z - CRATER.y) / CRATER.h));
  const dome = Math.sin(Math.PI * u) * Math.sin(Math.PI * v);
  return 215 + 95 * dome + (fbm(x * 0.006 + 11, z * 0.006 + 4, 3) - 0.5) * 70;
}

/** Inside the crater's footprint (the Sealed Cave's floor area). */
export function inCrater(x: number, z: number): boolean {
  return x > CRATER.x && x < CRATER.x + CRATER.w && z > CRATER.y && z < CRATER.y + CRATER.h;
}

/**
 * Standing on top of the Sealed Cave (flew over the crater) rather than inside it. The roof is
 * a floor from above and a ceiling from below, so everything that means "in the cave" must ask.
 */
export function aboveCave(x: number, z: number, h: number): boolean {
  return h >= caveRoof(x, z) - 4; // Infinity outside the roof: never
}

/** caveDepth for someone at height h: 0 on the roof, outside the cave. */
export function caveDepthAt(x: number, z: number, h: number): number {
  const r = caveRoof(x, z);
  if (h >= r - 4) return 0;
  // Past the roof's edge the cave only reaches out through the gate (floor level, h < 10):
  // up on the crater rim it is daylight.
  return r === Infinity ? caveDepth(x, z) * (1 - smooth(60, 160, h)) : caveDepth(x, z);
}

/** 0 outside, 1 deep inside the cave (blends lighting at the mouth). */
export function caveDepth(x: number, z: number): number {
  return 1 - smooth(0, 160, rectDist(x, z, CRATER));
}

/** The analytic heightfield the mesh is sampled from. */
function rawGround(x: number, z: number): number {
  const dc = rectDist(x, z, CRATER);
  if (dc === 0) return (fbm(x * 0.02, z * 0.02, 2) - 0.5) * 3; // crater floor
  const base = fbm(x * 0.0009 + 3.1, z * 0.0009 + 7.7);
  let h = 18 + base * 170 + (fbm(x * 0.006, z * 0.006, 2) - 0.5) * 10;
  // Mountain rim at the edge of the world.
  const e = Math.min(x, z, WORLD_SIZE - x, WORLD_SIZE - z);
  if (e < 750) h += ((750 - e) / 750) ** 2 * 950;
  // The forest is gentle rolling ground.
  const fm = 1 - smooth(0, 380, rectDist(x, z, FOREST));
  h += (20 + base * 40 - h) * fm;
  // Highland plateau.
  h += 70 * (1 - smooth(0, 160, rectDist(x, z, HIGHLANDS)));
  // Crater: sheer inner wall, then a massif that fades into the hills.
  const wallIn = smooth(0, 60, dc);
  const cliff = 300 * (1 - smooth(200, 560, dc));
  h = Math.max(h, cliff + mountain(x, z)) * wallIn;
  // Corridor ramp out through the north wall (blocked by the gate until it opens).
  const s = segDist(x, z, GATE.x, GATE.y, CORRIDOR_END.x, CORRIDOR_END.y);
  const cm = 1 - smooth(45, 110, s.d);
  if (cm > 0) h += (s.t * 30 - h) * cm;
  // Village clearing.
  const dv = Math.hypot(x - VILLAGE_C.x, z - VILLAGE_C.y);
  h += (VILLAGE_H - h) * (1 - smooth(360, 620, dv));
  // Lake basin.
  const dl = Math.hypot(x - LAKE.x, z - LAKE.y);
  if (dl < 700) h += (-40 - h) * (1 - smooth(320, 700, dl));
  return h;
}

/** Steepness at a point, 0 = flat. */
export function slope(x: number, z: number): number {
  const e = 6;
  const dx = ground(x + e, z) - ground(x - e, z);
  const dz = ground(x, z + e) - ground(x, z - e);
  return Math.hypot(dx, dz) / (2 * e);
}
