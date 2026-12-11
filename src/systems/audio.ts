/** WebAudio synth bleeps. No audio files. Audio is polish: every call fails silently. */
let ctx: AudioContext | null = null;

function tone(freq: number, to: number, ms: number, type: OscillatorType, vol: number, delayMs = 0): void {
  try {
    ctx ??= new AudioContext();
    if (ctx.state === 'suspended') void ctx.resume();
    const t = ctx.currentTime + delayMs / 1000;
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = type;
    o.frequency.setValueAtTime(freq, t);
    o.frequency.exponentialRampToValueAtTime(to, t + ms / 1000);
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + ms / 1000);
    o.connect(g).connect(ctx.destination);
    o.start(t);
    o.stop(t + ms / 1000 + 0.02);
  } catch {
    // no audio device: stay silent
  }
}

export const sfx = {
  gulp: () => tone(500, 120, 180, 'sine', 0.25),
  cast: () => tone(700, 300, 90, 'triangle', 0.12),
  hit: () => tone(180, 80, 80, 'square', 0.08),
  hurt: () => tone(240, 90, 160, 'sawtooth', 0.12),
  name: () => { tone(660, 660, 120, 'sine', 0.18); tone(990, 990, 200, 'sine', 0.15, 110); },
  evolve: () => { [330, 440, 550, 660, 880].forEach((f, i) => tone(f, f * 1.01, 260, 'triangle', 0.16, i * 110)); },
  pop: () => tone(900, 200, 250, 'sine', 0.2),
  voice: () => tone(1200, 1100, 20, 'square', 0.02),
};
