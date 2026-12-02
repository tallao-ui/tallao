/**
 * tallao — sound settings: the reactive state behind `tallao/sound` (a `.svelte.ts` module so
 * the switch is a rune). Module state: on the server it is never read for playing, and it is off
 * until the app turns it on in the browser.
 */
class SoundSettings {
  /** Off by default: UI sound is opt-in for the person. */
  enabled = $state(false);
  /** Master volume, 0–1. */
  volume = $state(0.5);
  /** When true, `play()` stays silent while the motion level is "reduce". */
  respectReducedMotion = $state(false);
}

export const settings = new SoundSettings();
