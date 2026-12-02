/**
 * tallao — sound
 *
 * Small interface sounds synthesised with the Web Audio API: no audio files, nothing to load.
 * Each sound is a recipe of a few oscillators or a burst of noise under a short envelope.
 *
 *   import { play, sound, setSoundEnabled, soundEnabled, setVolume } from "tallao/sound";
 *
 *   setSoundEnabled(true);                       // off by default: let the person turn it on
 *   play("success");                             // or play("tick", { volume: 0.4 })
 *   <button {@attach sound("click")}>Save</button>   // plays on pointer or key activation
 *   <Switch checked={soundEnabled()} onchange={setSoundEnabled} />   // soundEnabled() is reactive
 *
 * Sounds: tick, click, toggleOn, toggleOff, success, error, notify, open, close, hover, type,
 * whoosh (`SOUND_NAMES`).
 *
 * Rules it keeps:
 * - Off until `setSoundEnabled(true)`. Sound is never the only cue for anything: every sound
 *   goes with something that shows.
 * - The AudioContext is created lazily, on the first `play()` after the page has had a user
 *   gesture (`navigator.userActivation`, where the browser has it); before that, `play()` does
 *   nothing, so no autoplay warning and no suspended context. A suspended context is resumed.
 * - SSR-safe: nothing touches `window`, `navigator` or `AudioContext` on import or on the server.
 * - Reduced motion is a visual setting, so by default it does not silence anything. With
 *   `setRespectReducedMotion(true)` (or `play(name, { respectReducedMotion: true })`) a motion
 *   level of "reduce" (the system setting or `data-tallao-motion="reduce"`) mutes the sounds too,
 *   for apps that treat it as "fewer effects".
 * - Volume: `setVolume(0–1)` is the master volume (0.5 by default); a `volume` given to `play()`
 *   multiplies it.
 */
import type { Attachment } from "svelte/attachments";

import { prefersReducedMotion } from "$lib/motion";

import { settings } from "./settings.svelte";

export const SOUND_NAMES = ["tick", "click", "toggleOn", "toggleOff", "success", "error", "notify", "open", "close", "hover", "type", "whoosh"] as const;

export type SoundName = (typeof SOUND_NAMES)[number];

export interface PlayOptions {
  /** 0–1, multiplied by the master volume (1 by default). */
  volume?: number;
  /** Stay silent under a motion level of "reduce" for this call (overrides the setting). */
  respectReducedMotion?: boolean;
}

type Wave = "sine" | "square" | "sawtooth" | "triangle";

interface Voice {
  ctx: AudioContext;
  out: AudioNode;
  t: number;
}

let context: AudioContext | null = null;
let noiseBuffer: AudioBuffer | null = null;

/** A tone: an oscillator gliding from `from` to `to` Hz under an attack / decay envelope. */
function tone({ ctx, out, t }: Voice, wave: Wave, from: number, to: number, start: number, attack: number, decay: number, peak: number) {
  const at = t + start;
  const osc = ctx.createOscillator();
  const env = ctx.createGain();
  osc.type = wave;
  osc.frequency.setValueAtTime(from, at);
  if (to !== from) osc.frequency.exponentialRampToValueAtTime(to, at + attack + decay);
  env.gain.setValueAtTime(0.0001, at);
  env.gain.linearRampToValueAtTime(peak, at + attack);
  env.gain.exponentialRampToValueAtTime(0.0001, at + attack + decay);
  osc.connect(env);
  env.connect(out);
  osc.start(at);
  osc.stop(at + attack + decay + 0.02);
}

/** A burst of white noise through a filter that can sweep from `from` to `to` Hz. */
function noise({ ctx, out, t }: Voice, filter: BiquadFilterType, from: number, to: number, start: number, attack: number, decay: number, peak: number, q = 1) {
  if (!noiseBuffer) {
    const length = Math.floor(ctx.sampleRate * 0.5);
    noiseBuffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = noiseBuffer.getChannelData(0);
    for (let i = 0; i < length; i++) data[i] = Math.random() * 2 - 1;
  }
  const at = t + start;
  const src = ctx.createBufferSource();
  src.buffer = noiseBuffer;
  const band = ctx.createBiquadFilter();
  band.type = filter;
  band.Q.value = q;
  band.frequency.setValueAtTime(from, at);
  if (to !== from) band.frequency.exponentialRampToValueAtTime(to, at + attack + decay);
  const env = ctx.createGain();
  env.gain.setValueAtTime(0.0001, at);
  env.gain.linearRampToValueAtTime(peak, at + attack);
  env.gain.exponentialRampToValueAtTime(0.0001, at + attack + decay);
  src.connect(band);
  band.connect(env);
  env.connect(out);
  src.start(at);
  src.stop(at + attack + decay + 0.02);
}

/** The recipes. Each one is short (under half a second) and quiet; the master gain scales it. */
const RECIPES: Record<SoundName, (v: Voice) => void> = {
  // A dry, high blip: a step on a wheel, a slider notch.
  tick: (v) => tone(v, "triangle", 1900, 1700, 0, 0.002, 0.03, 0.22),
  // A button press: a short square thump plus a crisp transient.
  click: (v) => {
    tone(v, "square", 720, 380, 0, 0.002, 0.045, 0.12);
    noise(v, "highpass", 2400, 2400, 0, 0.001, 0.018, 0.18);
  },
  // Switches: a rising and a falling glide.
  toggleOn: (v) => tone(v, "sine", 520, 860, 0, 0.004, 0.09, 0.3),
  toggleOff: (v) => tone(v, "sine", 860, 500, 0, 0.004, 0.09, 0.26),
  // Two bright notes going up a fifth.
  success: (v) => {
    tone(v, "triangle", 660, 660, 0, 0.006, 0.14, 0.28);
    tone(v, "triangle", 990, 990, 0.09, 0.006, 0.22, 0.28);
  },
  // Two low buzzy pulses, the second lower.
  error: (v) => {
    tone(v, "sawtooth", 196, 180, 0, 0.005, 0.11, 0.14);
    tone(v, "sawtooth", 165, 150, 0.13, 0.005, 0.16, 0.14);
  },
  // A soft bell: a fundamental and an inharmonic partial with a long tail.
  notify: (v) => {
    tone(v, "sine", 880, 880, 0, 0.004, 0.45, 0.24);
    tone(v, "sine", 2380, 2380, 0, 0.002, 0.2, 0.06);
    tone(v, "sine", 1320, 1320, 0.07, 0.004, 0.35, 0.14);
  },
  // Panels: a sweep with a breath of filtered air.
  open: (v) => {
    tone(v, "sine", 320, 640, 0, 0.01, 0.12, 0.18);
    noise(v, "bandpass", 900, 2600, 0, 0.02, 0.1, 0.06, 1.4);
  },
  close: (v) => {
    tone(v, "sine", 640, 300, 0, 0.01, 0.11, 0.16);
    noise(v, "bandpass", 2600, 900, 0, 0.015, 0.09, 0.05, 1.4);
  },
  // Barely there.
  hover: (v) => tone(v, "sine", 1250, 1250, 0, 0.003, 0.02, 0.06),
  // A key: a tiny band of noise, a little different each time.
  type: (v) => {
    const f = 2600 + Math.random() * 900;
    noise(v, "bandpass", f, f, 0, 0.001, 0.025, 0.2, 3);
  },
  // A swept band of noise: something passing by.
  whoosh: (v) => noise(v, "bandpass", 380, 2800, 0, 0.12, 0.22, 0.22, 0.9),
};

function audioContextClass(): typeof AudioContext | undefined {
  if (typeof window === "undefined") return undefined;
  const w = window as unknown as { AudioContext?: typeof AudioContext; webkitAudioContext?: typeof AudioContext };
  return w.AudioContext ?? w.webkitAudioContext;
}

/** Whether the page has had a user gesture, where the browser can tell. */
function hadGesture(): boolean {
  const activation = (navigator as Navigator & { userActivation?: { hasBeenActive: boolean } }).userActivation;
  return activation ? activation.hasBeenActive : true;
}

/** Plays a named sound. Does nothing while sound is off, on the server, or before a user gesture. */
export function play(name: SoundName, options: PlayOptions = {}): void {
  if (!settings.enabled || typeof window === "undefined") return;
  const recipe = RECIPES[name];
  if (!recipe) return;
  if ((options.respectReducedMotion ?? settings.respectReducedMotion) && prefersReducedMotion()) return;
  const level = Math.max(0, Math.min(1, settings.volume * (options.volume ?? 1)));
  if (level === 0) return;
  if (!context) {
    const Ctor = audioContextClass();
    if (!Ctor || !hadGesture()) return;
    try {
      context = new Ctor();
    } catch {
      return;
    }
  }
  const ctx = context;
  if (ctx.state === "suspended") void ctx.resume?.().catch(() => {});
  const master = ctx.createGain();
  master.gain.value = level;
  master.connect(ctx.destination);
  recipe({ ctx, out: master, t: ctx.currentTime + 0.005 });
}

/** Turns the sounds on or off (off by default). */
export function setSoundEnabled(on: boolean): void {
  settings.enabled = on;
}

/** Whether sounds are on. Reactive: read it in markup, `$derived` or `$effect`. */
export function soundEnabled(): boolean {
  return settings.enabled;
}

/** The master volume, 0–1 (0.5 by default). */
export function setVolume(volume: number): void {
  settings.volume = Math.max(0, Math.min(1, Number.isFinite(volume) ? volume : 0));
}

/** The master volume. Reactive. */
export function soundVolume(): number {
  return settings.volume;
}

/** Whether a motion level of "reduce" also mutes the sounds (false by default). */
export function setRespectReducedMotion(on: boolean): void {
  settings.respectReducedMotion = on;
}

/**
 * The settings as one reactive object: `soundSettings.enabled`, `soundSettings.volume` and
 * `soundSettings.respectReducedMotion`, readable and writable (`bind:checked={soundSettings.enabled}`).
 */
export { settings as soundSettings };

/**
 * An attachment that plays a sound when the element is activated: a pointer press, or Enter or
 * Space on it (the keys that activate a button).
 *
 *   <button {@attach sound("click")}>Save</button>
 */
export function sound(name: SoundName, options: PlayOptions = {}): Attachment {
  return (node) => {
    const onpointerdown = (event: Event) => {
      if ((event as PointerEvent).button > 0) return;
      play(name, options);
    };
    const onkeydown = (event: Event) => {
      const e = event as KeyboardEvent;
      if (e.repeat || (e.key !== "Enter" && e.key !== " ")) return;
      play(name, options);
    };
    node.addEventListener("pointerdown", onpointerdown);
    node.addEventListener("keydown", onkeydown);
    return () => {
      node.removeEventListener("pointerdown", onpointerdown);
      node.removeEventListener("keydown", onkeydown);
    };
  };
}

/** Closes the AudioContext (it is created again on the next `play()`). For tests and teardown. */
export function closeSound(): void {
  void context?.close?.().catch(() => {});
  context = null;
  noiseBuffer = null;
}
