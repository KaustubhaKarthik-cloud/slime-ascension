/**
 * Spoken narration: the team's recorded clips in public/voice/<id>.mp3, one voice throughout.
 * Unrecorded lines are text only. Every line waits a minimum reading time, so pacing holds
 * whether or not it has a clip.
 */
import { volume } from './audio';
import { LINES } from '../data/lines';

// Recorded clips, named like slime-voice-lines.txt: intro_N, poem_title, poem_N, <LINES key>_<N>.
const RECORDED = [
  'intro_1', 'intro_2', 'intro_3', 'intro_4', 'poem_title',
  'poem_1', 'poem_2', 'poem_3', 'poem_4', 'poem_5', 'poem_6',
  'zone1_intro_1', 'zone1_intro_4', 'zone2_intro_1', 'zone2_intro_4',
  'zone3_intro_1', 'zone3_intro_2', 'zone3_intro_3', 'zone3_intro_4',
  'evolution_named_1', 'evolution_seed_1', 'evolution_lord_1', 'dragon_1', 'dragon_2',
  'gulp_tooStrong_1', 'need_mana_1', 'follower_cap_1', 'zone2_partB_1',
  'wave_clear_1', 'wave3_1', 'death_generic_1',
];
const clips = new Map<string, HTMLAudioElement>();
const byText = new Map<string, string>();
if (typeof Audio !== 'undefined') {
  for (const id of RECORDED) {
    const a = new Audio(`${import.meta.env.BASE_URL}voice/${id}.mp3`);
    a.preload = 'auto';
    clips.set(id, a);
  }
  for (const [key, list] of Object.entries(LINES) as [string, readonly string[]][]) {
    list.forEach((text, i) => { if (clips.has(`${key}_${i + 1}`)) byText.set(text, `${key}_${i + 1}`); });
  }
}
let playing: HTMLAudioElement | null = null;

/** Reading time for a line, ms. */
export const readMs = (text: string): number => Math.max(1800, text.length * 58);

/**
 * Speak one line; resolves when it has been spoken and read (never before readMs, never hangs).
 * `id` names a recorded clip; without it, a line from LINES finds its clip by its text.
 */
export function speak(text: string, id?: string): Promise<void> {
  const start = performance.now();
  const min = readMs(text);
  const clip = clips.get(id ?? byText.get(text) ?? '');
  return new Promise((resolve) => {
    let done = false;
    const finish = (): void => {
      if (done) return;
      const wait = min - (performance.now() - start);
      if (wait > 0) { setTimeout(finish, wait); return; }
      done = true;
      resolve();
    };
    setTimeout(() => { if (!done) { done = true; resolve(); } }, Math.max(min, 15000)); // a clip that never ends
    if (!clip || volume() <= 0.01) { setTimeout(finish, min); return; }
    hush();
    playing = clip;
    clip.currentTime = 0;
    clip.volume = Math.min(1, volume() * 1.1);
    clip.onended = finish;
    clip.onerror = finish;
    clip.play().catch(finish);
  });
}

/** Stop whatever is being said. */
export function hush(): void {
  const a = playing;
  playing = null;
  if (a) { a.pause(); a.onended?.(new Event('ended')); a.onended = null; }
}

/** True while a line is still being spoken. */
export const speaking = (): boolean => !!playing && !playing.paused;
