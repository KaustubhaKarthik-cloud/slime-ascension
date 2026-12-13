/**
 * All audio is synthesized with WebAudio: no audio files (jam rule). Buses: sfx + music ->
 * compressor -> out. Audio is polish: every call fails silently without a device.
 */
let ctx: AudioContext | null = null;
let sfxBus: GainNode;
let musicBus: GainNode;
let noiseBuf: AudioBuffer;
let masterBus: GainNode | null = null;
let masterVol = 1;

/** Current master volume 0..1. */
export const volume = (): number => masterVol;

/** Settings: master volume 0..1. */
export function setVolume(v: number): void {
  masterVol = v;
  if (masterBus) masterBus.gain.value = v;
}

function ac(): AudioContext | null {
  try {
    if (!ctx) {
      ctx = new AudioContext();
      const comp = ctx.createDynamicsCompressor();
      comp.threshold.value = -14;
      comp.ratio.value = 4;
      masterBus = ctx.createGain();
      masterBus.gain.value = masterVol;
      masterBus.connect(ctx.destination);
      comp.connect(masterBus);
      sfxBus = ctx.createGain();
      sfxBus.gain.value = 0.9;
      sfxBus.connect(comp);
      musicBus = ctx.createGain();
      musicBus.gain.value = 0.32;
      musicBus.connect(comp);
      noiseBuf = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
      const d = noiseBuf.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    }
    if (ctx.state === 'suspended') void ctx.resume();
    return ctx;
  } catch {
    return null;
  }
}

/** Browsers need a gesture: unlock on the first key or click. */
export function unlockAudio(): void {
  const go = (): void => { ac(); };
  window.addEventListener('keydown', go, { once: true });
  window.addEventListener('pointerdown', go, { once: true });
}

function env(g: GainNode, t: number, vol: number, attack: number, ms: number): void {
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(vol, t + attack);
  g.gain.exponentialRampToValueAtTime(0.0001, t + ms / 1000);
}

function tone(freq: number, to: number, ms: number, type: OscillatorType, vol: number, delayMs = 0, bus?: AudioNode): void {
  const c = ac();
  if (!c) return;
  const t = c.currentTime + delayMs / 1000;
  const o = c.createOscillator();
  const g = c.createGain();
  o.type = type;
  o.frequency.setValueAtTime(freq, t);
  o.frequency.exponentialRampToValueAtTime(Math.max(1, to), t + ms / 1000);
  env(g, t, vol, 0.005, ms);
  o.connect(g).connect(bus ?? sfxBus);
  o.start(t);
  o.stop(t + ms / 1000 + 0.05);
}

/** Filtered noise with a frequency sweep: whooshes, crackles, cracks, rumbles. */
function noise(type: BiquadFilterType, freq: number, to: number, ms: number, vol: number, delayMs = 0, q = 1, attack = 0.005): void {
  const c = ac();
  if (!c) return;
  const t = c.currentTime + delayMs / 1000;
  const src = c.createBufferSource();
  src.buffer = noiseBuf;
  src.loop = true;
  const f = c.createBiquadFilter();
  f.type = type;
  f.Q.value = q;
  f.frequency.setValueAtTime(freq, t);
  f.frequency.exponentialRampToValueAtTime(Math.max(20, to), t + ms / 1000);
  const g = c.createGain();
  env(g, t, vol, attack, ms);
  src.connect(f).connect(g).connect(sfxBus);
  src.start(t, Math.random() * 0.5);
  src.stop(t + ms / 1000 + 0.05);
}

const rnd = (a: number, b: number): number => a + Math.random() * (b - a);
let lastOrb = 0;

export const sfx = {
  /** Wet swallow: pitch drop + bubbly blip. */
  gulp: () => { tone(520, 110, 220, 'sine', 0.3); tone(260, 700, 70, 'sine', 0.12, 160); noise('lowpass', 900, 200, 180, 0.12); },
  cast: () => tone(700, 300, 90, 'triangle', 0.12),
  /** Body bump: soft thud. */
  bump: () => { tone(150, 55, 160, 'sine', 0.35); noise('lowpass', 600, 120, 120, 0.2); },
  /** Water blade: airy slice that falls in pitch. */
  water: () => { noise('bandpass', 3200, 700, 320, 0.32, 0, 3, 0.01); tone(1200, 500, 160, 'sine', 0.08); },
  /** Sticky thread: quick zips. */
  thread: () => { for (let i = 0; i < 3; i++) tone(rnd(300, 420), rnd(1500, 2200), 70, 'sawtooth', 0.05, i * 45); },
  /** Fire breath: roaring crackle. */
  fire: () => {
    noise('lowpass', 1800, 400, 560, 0.4, 0, 0.7, 0.04);
    for (let i = 0; i < 7; i++) noise('highpass', 3000, 2000, 30, 0.12, rnd(0, 480));
  },
  /** Lightning: crack, then a rolling boom. */
  lightning: () => { noise('highpass', 5000, 1500, 120, 0.5); noise('lowpass', 300, 60, 900, 0.5, 60, 1, 0.02); tone(80, 40, 600, 'sine', 0.3, 60); },
  /** Big Gulp: rising suction, then a huge low boom. */
  bigGulpCharge: () => { noise('bandpass', 200, 2400, 1000, 0.35, 0, 2, 0.6); tone(60, 220, 1000, 'sawtooth', 0.08); },
  bigGulpBoom: () => { tone(110, 30, 1400, 'sine', 0.6); noise('lowpass', 900, 50, 1600, 0.5); [262, 330, 392, 523].forEach((f, i) => tone(f, f, 900, 'triangle', 0.08, 80 + i * 60)); },
  hit: () => { tone(rnd(170, 210), 70, 90, 'square', 0.08); noise('lowpass', 2000, 300, 60, 0.12); },
  hurt: () => { tone(260, 80, 200, 'sawtooth', 0.14); noise('bandpass', 800, 300, 150, 0.15); },
  name: () => { tone(660, 660, 140, 'sine', 0.18); tone(990, 990, 240, 'sine', 0.15, 110); tone(1320, 1320, 400, 'sine', 0.1, 220); },
  evolve: () => { [330, 440, 550, 660, 880, 1100].forEach((f, i) => tone(f, f * 1.01, 320, 'triangle', 0.15, i * 100)); noise('highpass', 4000, 8000, 900, 0.08, 300, 1, 0.3); },
  pop: () => { tone(900, 200, 250, 'sine', 0.22); for (let i = 0; i < 5; i++) tone(rnd(600, 1400), rnd(200, 400), 80, 'sine', 0.06, 40 + i * 35); },
  voice: () => tone(rnd(1100, 1300), 1100, 20, 'square', 0.015),
  /** Mana orb absorbed: tiny rising ping (throttled). */
  orb: () => {
    const now = performance.now();
    if (now - lastOrb < 45) return;
    lastOrb = now;
    tone(rnd(1400, 2000), rnd(2200, 2800), 60, 'sine', 0.05);
  },
  /** Slime footstep: little wet squish. */
  flap: () => { noise('bandpass', rnd(300, 420), 260, 220, 0.12); noise('lowpass', 200, 400, 300, 0.08); },
  jump: () => { tone(rnd(260, 300), 520, 140, 'sine', 0.06); },
  squish: () => { noise('lowpass', rnd(500, 700), 150, 90, 0.07); tone(rnd(140, 180), 90, 70, 'sine', 0.05); },
  /** Item pickup chime. */
  pickup: () => { tone(880, 880, 100, 'triangle', 0.12); tone(1320, 1320, 200, 'triangle', 0.1, 70); },
  /** Enemy wind-up hiss (telegraph). */
  windup: () => noise('bandpass', 400, 1400, 300, 0.06, 0, 4),
  /** Village piece rising: wooden knock. */
  build: () => { tone(rnd(200, 260), 120, 90, 'triangle', 0.12); noise('bandpass', 900, 400, 80, 0.08, 0, 3); },
  /** Wave start: two-note war horn. */
  horn: () => { tone(110, 112, 700, 'sawtooth', 0.12); tone(147, 149, 900, 'sawtooth', 0.12, 650); },
  kill: () => { noise('lowpass', 1200, 100, 260, 0.2); tone(400, 900, 180, 'sine', 0.06, 60); },
};

// ---- Generative ambient music: one mood per zone, all synth ----
type Mood = 'cave' | 'forest' | 'dusk' | 'end' | 'off';
const MOODS: Record<Exclude<Mood, 'off'>, { chords: number[][]; pad: OscillatorType; padVol: number; bpm: number; pluck: boolean; drum: boolean; drip: boolean }> = {
  cave: { chords: [[110, 131, 165], [98, 117, 147], [87, 110, 131], [98, 123, 147]], pad: 'sine', padVol: 0.16, bpm: 60, pluck: false, drum: false, drip: true },
  forest: { chords: [[131, 165, 196], [110, 131, 165], [147, 175, 220], [117, 147, 175]], pad: 'triangle', padVol: 0.1, bpm: 84, pluck: true, drum: false, drip: false },
  dusk: { chords: [[110, 131, 165], [104, 131, 156], [98, 117, 147], [104, 123, 156]], pad: 'sawtooth', padVol: 0.05, bpm: 96, pluck: true, drum: true, drip: false },
  end: { chords: [[131, 165, 196], [175, 220, 262], [147, 185, 220], [196, 247, 294]], pad: 'triangle', padVol: 0.12, bpm: 70, pluck: true, drum: false, drip: false },
};

let mood: Mood = 'off';
let timer = 0;
let step = 0;
let intensity = 0;

function tick(): void {
  if (mood === 'off') return;
  const m = MOODS[mood];
  const c = ac();
  const beatMs = 60000 / m.bpm;
  if (c && c.state === 'running') {
    const chord = m.chords[Math.floor(step / 8) % m.chords.length];
    if (step % 8 === 0) {
      // Pad: one long chord, lowpassed.
      for (const f of chord) {
        const t = c.currentTime;
        const o = c.createOscillator();
        const o2 = c.createOscillator();
        const lp = c.createBiquadFilter();
        const g = c.createGain();
        o.type = o2.type = m.pad;
        o.frequency.value = f;
        o2.frequency.value = f * 1.004;
        lp.type = 'lowpass';
        lp.frequency.value = 900;
        const dur = (beatMs * 8) / 1000;
        g.gain.setValueAtTime(0.0001, t);
        g.gain.linearRampToValueAtTime(m.padVol / 3, t + dur * 0.3);
        g.gain.linearRampToValueAtTime(0.0001, t + dur * 1.05);
        o.connect(lp); o2.connect(lp);
        lp.connect(g).connect(musicBus);
        o.start(t); o2.start(t);
        o.stop(t + dur * 1.1); o2.stop(t + dur * 1.1);
      }
    }
    if (m.pluck && (step % 2 === 0 || Math.random() < 0.3)) {
      const f = chord[Math.floor(Math.random() * 3)] * (Math.random() < 0.5 ? 2 : 4);
      tone(f, f, 500, 'triangle', 0.06, 0, musicBus);
    }
    if (m.drip && Math.random() < 0.18) tone(rnd(1800, 2600), rnd(900, 1200), 90, 'sine', 0.05, rnd(0, 300), musicBus);
    if (m.drum && (step % 2 === 0 || intensity > 0.5)) {
      tone(90, 40, 180, 'sine', 0.25 + intensity * 0.25, 0, musicBus);
      if (intensity > 0.5 && step % 2 === 1) noise('highpass', 6000, 4000, 50, 0.05);
    }
  }
  step++;
  timer = window.setTimeout(tick, beatMs / 2);
}

export const music = {
  play(next: Mood): void {
    if (next === mood) return;
    mood = next;
    window.clearTimeout(timer);
    step = 0;
    if (next !== 'off') timer = window.setTimeout(tick, 300);
  },
  /** 0..1: drives the finale drums while waves are alive. */
  setIntensity(k: number): void { intensity = k; },
};
