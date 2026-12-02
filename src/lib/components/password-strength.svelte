<!--
  tallao — PasswordStrength
  A meter of how hard a password is to guess, for under a password field:

    <Field label="Password"><PasswordInput bind:value={pw} aria-describedby="pw-strength" /></Field>
    <PasswordStrength id="pw-strength" value={pw} userInputs={[email]} />

  - Scores 0–4 with the kit's own estimate (`estimatePassword`, exported): the length and the
    character classes give a rough entropy; repeated runs ("aaa"), sequences ("abc", "321",
    "qwerty") count less; a small list of the most common passwords (also with digits or
    symbols added at the end) and the person's own `userInputs` (name, email) cap the score.
    It is an estimate for guidance, not a guarantee.
  - `role="meter"` named "Password strength", with the verdict as `aria-valuetext` ("Weak").
    The verdict is also written next to the bar, and the bar fills a segment per point: never
    colour alone.
  - Up to `maxHints` short hints say what would help ("Add a number"). It is not a live region:
    point the field's `aria-describedby` at this component's `id` so the verdict is read with it.
  - No controls of its own. Same HTML on the server.
-->
<script lang="ts" module>
  /** Why a password scores low. */
  export type PasswordReason =
    | "common"
    | "personal"
    | "short"
    | "repeat"
    | "sequence"
    | "case"
    | "number"
    | "symbol"
    | "longer";

  export interface PasswordEstimate {
    /** 0 (very weak) to 4 (strong). */
    score: 0 | 1 | 2 | 3 | 4;
    /** Rough entropy in bits, after the penalties. */
    bits: number;
    /** What would help, most important first (empty for a strong password). */
    reasons: PasswordReason[];
  }

  // A small list of the passwords seen most often in leaks; lower case.
  const COMMON = new Set(
    (
      "123456 123456789 12345678 12345 1234567 1234567890 111111 000000 123123 654321 666666 121212 112233 " +
      "password password1 passw0rd qwerty qwerty123 qwertyuiop asdfgh asdfghjkl zxcvbnm 1q2w3e4r 1qaz2wsx " +
      "abc123 abcd1234 iloveyou letmein welcome welcome1 admin admin123 root login master hello monkey dragon " +
      "football baseball soccer superman batman princess sunshine shadow michael jennifer jordan charlie " +
      "freedom whatever trustno1 starwars computer internet secret test test123 guest changeme default " +
      "contraseña contrasena hola123 qazwsx 987654321 696969 pokemon minecraft"
    ).split(" ")
  );

  const ROWS = ["qwertyuiop", "asdfghjkl", "zxcvbnm", "1234567890"];

  /** The kit's estimate of how hard `value` is to guess. */
  export function estimatePassword(value: string, { minLength = 8, userInputs = [] }: { minLength?: number; userInputs?: string[] } = {}): PasswordEstimate {
    if (!value) return { score: 0, bits: 0, reasons: [] };
    const chars = [...value];
    const lower = value.toLowerCase();
    const reasons: PasswordReason[] = [];

    const common = COMMON.has(lower) || COMMON.has(lower.replace(/[\d\W_]+$/u, "")) || COMMON.has(lower.replace(/^[\d\W_]+/u, ""));
    if (common) reasons.push("common");
    const personal = userInputs
      .flatMap((u) => u.toLowerCase().split(/[\s@._-]+/))
      .some((part) => part.length >= 3 && lower.includes(part));
    if (personal) reasons.push("personal");
    if (chars.length < minLength) reasons.push("short");

    // Runs: a character that repeats the one before, or continues a step of ±1, adds little.
    let repeat = false;
    let sequence = false;
    let weak = 0;
    for (let i = 2; i < chars.length; i++) {
      const [a, b, c] = [chars[i - 2], chars[i - 1], chars[i]].map((ch) => ch.toLowerCase().codePointAt(0)!);
      if (a === b && b === c) {
        repeat = true;
        weak++;
      } else if (b - a === c - b && Math.abs(c - b) === 1) {
        sequence = true;
        weak++;
      }
    }
    for (const row of ROWS) {
      for (let i = 0; i + 4 <= row.length; i++) {
        const piece = row.slice(i, i + 4);
        if (lower.includes(piece) || lower.includes([...piece].reverse().join(""))) {
          sequence = true;
          weak += 2;
        }
      }
    }
    if (repeat) reasons.push("repeat");
    if (sequence) reasons.push("sequence");

    const hasLower = /\p{Ll}/u.test(value);
    const hasUpper = /\p{Lu}/u.test(value);
    const hasDigit = /\d/.test(value);
    const hasSymbol = /[^\p{L}\d]/u.test(value);
    const hasOther = /[^\x00-\x7f]/.test(value);
    if (!(hasLower && hasUpper)) reasons.push("case");
    if (!hasDigit) reasons.push("number");
    if (!hasSymbol) reasons.push("symbol");

    const pool = (hasLower ? 26 : 0) + (hasUpper ? 26 : 0) + (hasDigit ? 10 : 0) + (hasSymbol ? 33 : 0) + (hasOther ? 100 : 0);
    const length = Math.max(1, chars.length - Math.min(weak, chars.length - 1) * 0.75);
    const bits = Math.round(length * Math.log2(Math.max(pool, 2)));

    let score: PasswordEstimate["score"] = bits < 28 ? 0 : bits < 36 ? 1 : bits < 60 ? 2 : bits < 80 ? 3 : 4;
    if (common) score = 0;
    else if ((personal || chars.length < minLength) && score > 1) score = 1;
    if (score < 4 && chars.length < 14) reasons.push("longer");
    return { score, bits, reasons: score === 4 ? [] : reasons };
  }
</script>

<script lang="ts">
  import { useLabels } from "$lib/i18n";
  import { cn } from "$lib/utils";

  interface Props {
    /** The password to rate. */
    value?: string;
    /** Below this length the score is at most 1 and a hint asks for more (default 8). */
    minLength?: number;
    /** Words of the person's own (name, email) that should not be in the password. */
    userInputs?: string[];
    /** Show the hints (default true). */
    hints?: boolean;
    /** How many hints at most (default 3). */
    maxHints?: number;
    /** Visible name of the meter; by default "Password strength". */
    label?: string;
    class?: string;
    /** Any other attribute goes to the root (an `id` to point a field's aria-describedby at). */
    [key: string]: unknown;
  }

  const L = useLabels();
  const {
    value = "",
    minLength = 8,
    userInputs = [],
    hints = true,
    maxHints = 3,
    label = L.passwordStrength,
    class: className = "",
    ...rest
  }: Props = $props();

  const uid = $props.id();
  const labelId = `${uid}-label`;

  const estimate = $derived(estimatePassword(value, { minLength, userInputs }));
  const words = $derived([L.strengthVeryWeak, L.strengthWeak, L.strengthFair, L.strengthGood, L.strengthStrong]);
  const verdict = $derived(value ? words[estimate.score] : L.strengthEmpty);
  const tone = $derived(!value ? "empty" : estimate.score <= 1 ? "low" : estimate.score === 2 ? "mid" : "high");
  // A typed password always fills at least one segment, so "very weak" is not an empty bar.
  const filled = $derived(value ? Math.max(1, estimate.score) : 0);

  const HINTS: Record<PasswordReason, () => string> = {
    common: () => L.passwordCommon,
    personal: () => L.passwordPersonal,
    short: () => L.passwordTooShort.replace("{n}", String(minLength)),
    repeat: () => L.passwordRepeats,
    sequence: () => L.passwordSequence,
    case: () => L.passwordMixCase,
    number: () => L.passwordAddNumber,
    symbol: () => L.passwordAddSymbol,
    longer: () => L.passwordLonger,
  };
  const shown = $derived(hints && value ? estimate.reasons.slice(0, maxHints).map((r) => ({ key: r, text: HINTS[r]() })) : []);
</script>

<div class={cn("ta-strength", `ta-strength--${tone}`, className)} {...rest}>
  <div class="ta-strength-header">
    <span class="ta-strength-label" id={labelId}>{label}</span>
    <span class="ta-strength-verdict">{verdict}</span>
  </div>
  <div
    class="ta-strength-meter"
    role="meter"
    aria-labelledby={labelId}
    aria-valuemin={0}
    aria-valuemax={4}
    aria-valuenow={estimate.score}
    aria-valuetext={verdict}
  >
    {#each [1, 2, 3, 4] as n (n)}
      <span class="ta-strength-segment" class:ta-strength-segment--on={n <= filled}></span>
    {/each}
  </div>
  {#if shown.length}
    <ul class="ta-strength-hints">
      {#each shown as hint (hint.key)}<li>{hint.text}</li>{/each}
    </ul>
  {/if}
</div>

<style>
  .ta-strength {
    --ta-strength-color: var(--ta-text-dim);
    display: flex;
    flex-direction: column;
    gap: 0.375rem;
    min-width: 0;
  }
  .ta-strength--low {
    --ta-strength-color: var(--ta-danger);
  }
  .ta-strength--mid {
    --ta-strength-color: var(--ta-warning);
  }
  .ta-strength--high {
    --ta-strength-color: var(--ta-success);
  }

  .ta-strength-header {
    display: flex;
    align-items: baseline;
    justify-content: space-between;
    gap: 0.75rem;
    font-size: var(--ta-text-xs, 0.75rem);
  }
  .ta-strength-label {
    color: rgb(var(--ta-text-dim));
  }
  .ta-strength-verdict {
    font-weight: var(--ta-weight-strong, 600);
    color: rgb(var(--ta-text));
  }

  .ta-strength-meter {
    display: grid;
    grid-template-columns: repeat(4, 1fr);
    gap: 0.25rem;
  }
  .ta-strength-segment {
    height: 0.3125rem;
    border-radius: 999px;
    background: rgb(var(--ta-elevated));
    transition: background-color var(--ta-duration-base, 180ms) var(--ta-ease-out, ease-out);
  }
  .ta-strength-segment--on {
    background: rgb(var(--ta-strength-color));
    box-shadow: 0 0 8px rgb(var(--ta-strength-color) / 0.45);
  }

  .ta-strength-hints {
    display: grid;
    gap: 0.125rem;
    margin: 0;
    padding-left: 1rem;
    font-size: var(--ta-text-xs, 0.75rem);
    color: rgb(var(--ta-text-dim));
  }

  @media (prefers-reduced-motion: reduce) {
    .ta-strength-segment {
      transition: none;
    }
  }
</style>
