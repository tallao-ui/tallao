<!--
  tallao — EmojiPicker
  An inline panel to pick an emoji: a search field, category tabs and a grid.

    <EmojiPicker onselect={(e) => insert(e.char ?? `:${e.name}:`)} custom={serverEmoji} />

  - About 300 common Unicode emoji, written for the kit with short English names; search
    matches every word typed against the name. `custom` adds the app's own (id, name, image
    url) in a "Custom" tab, and they are searched too.
  - Recently used: the last picks (`maxRecent`, 16) are kept in memory for the page's lifetime
    and shared by every picker; `recent` (bindable, a list of ids) lets an app persist them.
  - Category tabs follow the WAI-ARIA APG tabs pattern (automatic activation; arrows, Home,
    End). The grid follows the APG grid pattern with a roving tabindex: one Tab stop, arrows
    move between cells, Home/End to the ends of a row, Ctrl+Home/End to the first and last
    emoji, Enter or Space picks. From the search field, ArrowDown goes into the grid and Enter
    picks the first result; a status line says how many results there are.
  - Each emoji is a button named by its name (the picture is hidden from screen readers).
  - It is a panel, not a popover: put it in the kit's Popover or a Sheet, or pass `trigger`
    and it opens in a Popover itself (the trigger snippet takes the props, as Popover's does).
  - Same HTML on the server; the search and keyboard need hydration.
-->
<script lang="ts" module>
  /** An emoji: a Unicode one (`char`, and `id` is the character) or a custom one (`url`). */
  export interface EmojiItem {
    id: string;
    name: string;
    char?: string;
    url?: string;
  }

  /** A custom emoji of the app (an image). */
  export interface CustomEmoji {
    id: string;
    name: string;
    url: string;
  }

  type CategoryKey = "smileys" | "people" | "nature" | "food" | "activities" | "travel" | "objects" | "symbols";

  // "char name|char name|…" per category: compact, and easy to read and extend.
  const DATA: Record<CategoryKey, string> = {
    smileys:
      "😀 grinning face|😃 grinning face with big eyes|😄 grinning face with smiling eyes|😁 beaming face|😆 laughing|😅 sweat smile|🤣 rolling on the floor laughing|😂 tears of joy|🙂 slightly smiling face|🙃 upside-down face|😉 winking face|😊 smiling face with smiling eyes|😇 smiling face with halo|🥰 smiling face with hearts|😍 heart eyes|🤩 star-struck|😘 face blowing a kiss|😋 yum|😛 tongue out|😜 winking face with tongue|🤪 zany face|🤑 money-mouth face|🤗 hugging face|🤔 thinking face|🤐 zipper-mouth face|😐 neutral face|😑 expressionless face|😶 face without mouth|😏 smirking face|😒 unamused face|🙄 rolling eyes|😬 grimacing face|😌 relieved face|😔 pensive face|😴 sleeping face|🤒 face with thermometer|🤯 exploding head|🥳 partying face|😎 smiling face with sunglasses|🤓 nerd face|😕 confused face|😟 worried face|😮 face with open mouth|😲 astonished face|🥺 pleading face|😢 crying face|😭 loudly crying face|😱 screaming in fear|😤 face with steam|😡 pouting face|🤬 cursing face|💀 skull|💩 pile of poo|🤡 clown face|👻 ghost|👽 alien|🤖 robot|😺 grinning cat|❤️ red heart|🧡 orange heart|💛 yellow heart|💚 green heart|💙 blue heart|💜 purple heart|🖤 black heart|💔 broken heart|💯 hundred points|💥 collision|💫 dizzy|💬 speech balloon|💤 sleep zzz",
    people:
      "👋 waving hand|🤚 raised back of hand|✋ raised hand|👌 ok hand|✌️ victory hand|🤞 crossed fingers|🤟 love-you gesture|🤘 sign of the horns|👈 pointing left|👉 pointing right|👆 pointing up|👇 pointing down|👍 thumbs up|👎 thumbs down|✊ raised fist|👊 oncoming fist|👏 clapping hands|🙌 raising hands|🙏 folded hands|💪 flexed biceps|👀 eyes|🧠 brain|👶 baby|🧒 child|🧑 person|👩 woman|👨 man|🧓 older person|🙋 person raising hand|🤷 person shrugging|🤦 person facepalming|🙇 person bowing|💃 woman dancing|🕺 man dancing|🧑‍💻 technologist|🥷 ninja|🧙 mage|🦸 superhero",
    nature:
      "🐶 dog|🐱 cat|🐭 mouse|🐰 rabbit|🦊 fox|🐻 bear|🐼 panda|🐨 koala|🐯 tiger|🦁 lion|🐮 cow|🐷 pig|🐸 frog|🐵 monkey|🐔 chicken|🐧 penguin|🐦 bird|🦉 owl|🦄 unicorn|🐝 honeybee|🦋 butterfly|🐢 turtle|🐍 snake|🐙 octopus|🐬 dolphin|🐳 whale|🦈 shark|🐉 dragon|🌵 cactus|🌲 evergreen tree|🌴 palm tree|🍀 four leaf clover|🍁 maple leaf|🌸 cherry blossom|🌹 rose|🌻 sunflower|🌞 sun with face|🌙 crescent moon|⭐ star|🌈 rainbow|🔥 fire|💧 droplet|❄️ snowflake|⚡ high voltage lightning|🌊 water wave",
    food:
      "🍎 red apple|🍊 tangerine orange|🍋 lemon|🍌 banana|🍉 watermelon|🍇 grapes|🍓 strawberry|🍒 cherries|🍑 peach|🥑 avocado|🍅 tomato|🌶️ hot pepper|🥕 carrot|🌽 ear of corn|🍞 bread|🧀 cheese|🍔 hamburger|🍟 french fries|🍕 pizza|🌭 hot dog|🌮 taco|🍣 sushi|🍜 steaming bowl noodles|🍩 doughnut|🍪 cookie|🎂 birthday cake|🍰 shortcake|🍫 chocolate bar|🍿 popcorn|☕ hot beverage coffee|🍵 teacup|🧋 bubble tea|🍺 beer mug|🍷 wine glass|🥤 cup with straw",
    activities:
      "⚽ soccer ball|🏀 basketball|🏈 american football|⚾ baseball|🎾 tennis|🏐 volleyball|🎱 pool 8 ball|🏓 ping pong|🥊 boxing glove|🎮 video game controller|🕹️ joystick|🎲 game die|♟️ chess pawn|🧩 puzzle piece|🎯 bullseye|🎳 bowling|🏆 trophy|🥇 first place medal|🥈 second place medal|🥉 third place medal|🏅 sports medal|🎉 party popper|🎊 confetti ball|🎈 balloon|🎁 wrapped gift|🎄 christmas tree|🎃 jack-o-lantern|🎨 artist palette|🎬 clapper board|🎤 microphone|🎧 headphones|🎸 guitar|🎹 musical keyboard|🎵 musical note",
    travel:
      "🚗 automobile car|🚕 taxi|🚌 bus|🏎️ racing car|🚓 police car|🚑 ambulance|🚒 fire engine|🚲 bicycle|🛴 kick scooter|🚀 rocket|✈️ airplane|🚁 helicopter|⛵ sailboat|🚢 ship|🚂 locomotive train|🗺️ world map|🌍 globe europe africa|🌎 globe americas|🏔️ snow-capped mountain|🏖️ beach with umbrella|🏝️ desert island|🏠 house|🏢 office building|🏰 castle|🗼 tokyo tower|🗽 statue of liberty|🎡 ferris wheel|🌃 night with stars|⛺ tent|🌋 volcano",
    objects:
      "⌚ watch|📱 mobile phone|💻 laptop|⌨️ keyboard|🖥️ desktop computer|🖱️ computer mouse|💾 floppy disk save|📷 camera|🎥 movie camera|📺 television|🔋 battery|🔌 electric plug|💡 light bulb idea|🔦 flashlight|📚 books|📖 open book|📝 memo note|✏️ pencil|📌 pushpin|📎 paperclip|📅 calendar|📈 chart increasing|📉 chart decreasing|📊 bar chart|🔒 locked|🔓 unlocked|🔑 key|🔨 hammer|🛠️ hammer and wrench tools|⚙️ gear settings|🧪 test tube|🔭 telescope|💊 pill|🛒 shopping cart|💰 money bag|💎 gem stone|📦 package|✉️ envelope|📢 loudspeaker announcement|🔔 bell notification",
    symbols:
      "✅ check mark button|☑️ check box with check|✔️ check mark|❌ cross mark|❎ cross mark button|➕ plus|➖ minus|❓ question mark|❗ exclamation mark|⚠️ warning|🚫 prohibited|⛔ no entry|🔴 red circle|🟠 orange circle|🟡 yellow circle|🟢 green circle|🔵 blue circle|🟣 purple circle|⚫ black circle|⚪ white circle|🔺 red triangle pointed up|🔻 red triangle pointed down|⬆️ up arrow|⬇️ down arrow|⬅️ left arrow|➡️ right arrow|🔄 counterclockwise arrows|🔁 repeat|▶️ play|⏸️ pause|⏹️ stop|⏺️ record|🔇 muted speaker|🔊 speaker high volume|♻️ recycling|✨ sparkles|🆕 new button|🆗 ok button|🆒 cool button|🆙 up button|ℹ️ information|💲 dollar sign|#️⃣ keycap number sign|🏳️ white flag|🏁 chequered flag|🚩 triangular flag",
  };

  const ICONS: Record<CategoryKey, string> = {
    smileys: "😀",
    people: "👋",
    nature: "🐶",
    food: "🍔",
    activities: "🎮",
    travel: "🚀",
    objects: "💡",
    symbols: "✅",
  };

  /** The built-in emoji, per category. */
  export const EMOJI: Record<CategoryKey, EmojiItem[]> = Object.fromEntries(
    (Object.keys(DATA) as CategoryKey[]).map((key) => [
      key,
      DATA[key].split("|").map((entry) => {
        const at = entry.indexOf(" ");
        const char = entry.slice(0, at);
        return { id: char, char, name: entry.slice(at + 1) };
      }),
    ])
  ) as Record<CategoryKey, EmojiItem[]>;

  const BY_ID = new Map(Object.values(EMOJI).flat().map((e) => [e.id, e]));

  /** Recent picks for the page's lifetime, shared by every picker (only written in the browser). */
  let memory: string[] = [];
</script>

<script lang="ts">
  import { tick } from "svelte";

  import { useLabels } from "$lib/i18n";
  import { cn } from "$lib/utils";

  import Popover, { type TriggerProps } from "./popover.svelte";

  interface Props {
    /** The app's own emoji (images), shown in a "Custom" tab and searched with the rest. */
    custom?: CustomEmoji[];
    /** Ids of the recently used emoji, newest first (bindable); in memory by default. */
    recent?: string[];
    /** How many recent emoji are kept (default 16). */
    maxRecent?: number;
    /** Cells per row (default 8). */
    columns?: number;
    /** An emoji was picked. */
    onselect?: (emoji: EmojiItem) => void;
    /** A trigger to open the picker in a Popover (it gets the props, like Popover's). */
    trigger?: import("svelte").Snippet<[TriggerProps]>;
    /** Whether that Popover is open (bindable). */
    open?: boolean;
    /** Close the Popover after a pick (default true). */
    closeOnSelect?: boolean;
    /** Accessible name of the picker; by default "Emoji picker". */
    ariaLabel?: string;
    searchLabel?: string;
    class?: string;
  }

  const L = useLabels();
  let {
    custom = [],
    recent = $bindable(memory.slice()),
    maxRecent = 16,
    columns = 8,
    onselect,
    trigger,
    open = $bindable(false),
    closeOnSelect = true,
    ariaLabel,
    searchLabel = L.emojiSearch,
    class: className = "",
  }: Props = $props();

  const uid = $props.id();
  const NAMES: Record<CategoryKey, keyof typeof L> = {
    smileys: "emojiSmileys",
    people: "emojiPeople",
    nature: "emojiNature",
    food: "emojiFood",
    activities: "emojiActivities",
    travel: "emojiTravel",
    objects: "emojiObjects",
    symbols: "emojiSymbols",
  };

  const customItems = $derived<EmojiItem[]>(custom.map((c) => ({ id: c.id, name: c.name, url: c.url })));
  const lookup = (id: string) => BY_ID.get(id) ?? customItems.find((c) => c.id === id);

  const categories = $derived.by(() => {
    const list: { key: string; label: string; icon?: string; image?: string; items: EmojiItem[] }[] = [];
    const recentItems = recent.map(lookup).filter((e): e is EmojiItem => !!e);
    if (recentItems.length) list.push({ key: "recent", label: L.emojiRecent, icon: "🕘", items: recentItems });
    if (customItems.length) list.push({ key: "custom", label: L.emojiCustom, image: customItems[0].url, items: customItems });
    for (const key of Object.keys(EMOJI) as CategoryKey[]) {
      list.push({ key, label: L[NAMES[key]] as string, icon: ICONS[key], items: EMOJI[key] });
    }
    return list;
  });

  let chosen = $state<string | null>(null);
  const current = $derived(categories.find((c) => c.key === chosen) ?? categories[0]);

  let query = $state("");
  const searching = $derived(query.trim().length > 0);
  const results = $derived.by(() => {
    const words = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
    if (!words.length) return [];
    const all = [...customItems, ...Object.values(EMOJI).flat()];
    return all.filter((e) => words.every((w) => e.name.toLowerCase().includes(w)));
  });
  const items = $derived(searching ? results : current.items);
  const rows = $derived.by(() => {
    const out: { item: EmojiItem; index: number }[][] = [];
    items.forEach((item, index) => {
      if (index % columns === 0) out.push([]);
      out[out.length - 1].push({ item, index });
    });
    return out;
  });

  let active = $state(0);
  const cell = $derived(Math.min(active, Math.max(items.length - 1, 0)));

  let gridEl = $state<HTMLElement>();
  let tabsEl = $state<HTMLElement>();

  async function focusCell(i: number) {
    active = i;
    await tick();
    gridEl?.querySelector<HTMLElement>(`[data-cell="${i}"]`)?.focus();
  }

  function pick(item: EmojiItem) {
    recent = [item.id, ...recent.filter((id) => id !== item.id)].slice(0, maxRecent);
    memory = recent;
    onselect?.(item);
    if (trigger && closeOnSelect) open = false;
  }

  function gridKey(e: KeyboardEvent) {
    const last = items.length - 1;
    if (last < 0) return;
    let next = cell;
    const col = cell % columns;
    switch (e.key) {
      case "ArrowRight": next = Math.min(cell + 1, last); break;
      case "ArrowLeft": next = Math.max(cell - 1, 0); break;
      case "ArrowDown": next = cell + columns <= last ? cell + columns : cell; break;
      case "ArrowUp": next = cell - columns >= 0 ? cell - columns : cell; break;
      case "Home": next = e.ctrlKey ? 0 : cell - col; break;
      case "End": next = e.ctrlKey ? last : Math.min(cell - col + columns - 1, last); break;
      default: return;
    }
    e.preventDefault();
    void focusCell(next);
  }

  function select(key: string) {
    chosen = key;
    query = "";
    active = 0;
  }

  async function tabKey(e: KeyboardEvent) {
    const keys = categories.map((c) => c.key);
    const at = searching ? -1 : keys.indexOf(current.key);
    let next: number;
    switch (e.key) {
      case "ArrowRight": next = (at + 1) % keys.length; break;
      case "ArrowLeft": next = (at - 1 + keys.length) % keys.length; break;
      case "Home": next = 0; break;
      case "End": next = keys.length - 1; break;
      default: return;
    }
    e.preventDefault();
    select(keys[next]);
    await tick();
    tabsEl?.querySelector<HTMLElement>(`[data-tab="${keys[next]}"]`)?.focus();
  }

  function searchKey(e: KeyboardEvent) {
    if (e.key === "ArrowDown" && items.length) {
      e.preventDefault();
      void focusCell(cell);
    } else if (e.key === "Enter" && searching && results.length) {
      e.preventDefault();
      pick(results[0]);
    }
  }

  const status = $derived(
    !searching ? "" : results.length === 0 ? L.emojiNone : L.emojiResults.replace("{n}", String(results.length))
  );
  const tabId = (key: string) => `${uid}-tab-${key}`;
  const panelId = `${uid}-panel`;
</script>

{#snippet body()}
  <div class={cn("ta-emoji", className)} role="group" aria-label={ariaLabel ?? L.emojiPicker}>
    <input
      class="ta-emoji-search"
      type="search"
      autocomplete="off"
      placeholder={searchLabel}
      aria-label={searchLabel}
      aria-controls={panelId}
      bind:value={query}
      oninput={() => (active = 0)}
      onkeydown={searchKey}
    />

    <div class="ta-emoji-tabs" role="tablist" aria-label={L.emojiCategories} bind:this={tabsEl}>
      {#each categories as c (c.key)}
        {@const selected = !searching && c.key === current.key}
        <button
          type="button"
          role="tab"
          id={tabId(c.key)}
          data-tab={c.key}
          class="ta-emoji-tab"
          aria-selected={selected}
          aria-controls={selected ? panelId : undefined}
          aria-label={c.label}
          title={c.label}
          tabindex={selected || (searching && c.key === categories[0].key) ? 0 : -1}
          onclick={() => select(c.key)}
          onkeydown={tabKey}
        >
          {#if c.image}<img src={c.image} alt="" width="20" height="20" />{:else}<span aria-hidden="true">{c.icon}</span>{/if}
        </button>
      {/each}
    </div>

    <div
      id={panelId}
      class="ta-emoji-panel"
      role={searching ? undefined : "tabpanel"}
      aria-labelledby={searching ? undefined : tabId(current.key)}
    >
      <p class="ta-emoji-heading" aria-hidden="true">{searching ? L.emojiSearchResults : current.label}</p>
      {#if items.length}
        <!-- The grid is not a Tab stop itself: one cell's button is (roving tabindex), and the keys bubble up here. -->
        <!-- svelte-ignore a11y_interactive_supports_focus -->
        <div
          class="ta-emoji-grid"
          role="grid"
          aria-label={searching ? L.emojiSearchResults : current.label}
          style:--ta-emoji-columns={columns}
          bind:this={gridEl}
          onkeydown={gridKey}
        >
          {#each rows as row, r (r)}
            <div class="ta-emoji-row" role="row">
              {#each row as { item, index } (item.id)}
                <div role="gridcell" class="ta-emoji-cell">
                  <button
                    type="button"
                    class="ta-emoji-item"
                    data-cell={index}
                    tabindex={index === cell ? 0 : -1}
                    aria-label={item.name}
                    title={item.name}
                    onclick={() => pick(item)}
                    onfocus={() => (active = index)}
                  >
                    {#if item.url}<img src={item.url} alt="" width="24" height="24" loading="lazy" />{:else}<span aria-hidden="true">{item.char}</span>{/if}
                  </button>
                </div>
              {/each}
            </div>
          {/each}
        </div>
      {/if}
      <p class="ta-emoji-status" role="status">{status}</p>
    </div>
  </div>
{/snippet}

{#if trigger}
  <Popover bind:open {trigger} ariaLabel={ariaLabel ?? L.emojiPicker} class="ta-emoji-popover">
    {@render body()}
  </Popover>
{:else}
  {@render body()}
{/if}

<style>
  .ta-emoji {
    --ta-emoji-cell: 2.25rem;
    display: flex;
    flex-direction: column;
    gap: 0.5rem;
    width: max-content;
    max-width: 100%;
    padding: 0.5rem;
    color: rgb(var(--ta-text));
    background: rgb(var(--ta-surface) / 0.85);
    border: 1px solid rgb(var(--ta-border));
    border-radius: var(--ta-radius-lg);
  }
  :global(.ta-emoji-popover) .ta-emoji {
    padding: 0;
    background: none;
    border: none;
  }

  .ta-emoji-search {
    width: 100%;
    padding: 0.375rem 0.625rem;
    font: inherit;
    font-size: 0.875rem;
    color: rgb(var(--ta-text));
    background: rgb(var(--ta-bg));
    border: 1px solid rgb(var(--ta-border));
    border-radius: var(--ta-radius);
    outline: none;
    transition: border-color var(--ta-duration-fast, 120ms) var(--ta-ease-out, ease-out);
  }
  .ta-emoji-search::placeholder {
    color: rgb(var(--ta-text-dim));
  }
  .ta-emoji-search:focus {
    border-color: rgb(var(--ta-accent) / 0.5);
    box-shadow: 0 0 0 2px rgb(var(--ta-accent) / 0.15);
  }

  .ta-emoji-tabs {
    display: flex;
    gap: 0.125rem;
    overflow-x: auto;
    border-bottom: 1px solid rgb(var(--ta-border));
    scrollbar-width: none;
  }
  .ta-emoji-tab {
    position: relative;
    display: grid;
    place-items: center;
    flex: none;
    width: 2rem;
    height: 2rem;
    padding: 0;
    font-size: 1.125rem;
    background: none;
    border: none;
    border-radius: var(--ta-radius-sm) var(--ta-radius-sm) 0 0;
    cursor: pointer;
    opacity: 0.6;
    transition: opacity var(--ta-duration-fast, 120ms) var(--ta-ease-out, ease-out), background-color var(--ta-duration-fast, 120ms) var(--ta-ease-out, ease-out);
  }
  .ta-emoji-tab img {
    width: 1.25rem;
    height: 1.25rem;
    object-fit: contain;
  }
  .ta-emoji-tab:hover {
    opacity: 1;
    background: rgb(var(--ta-elevated));
  }
  /* The current tab: full opacity and an underline bar, not only a tint. */
  .ta-emoji-tab[aria-selected="true"] {
    opacity: 1;
    box-shadow: inset 0 -2px 0 rgb(var(--ta-accent));
  }
  .ta-emoji-tab:focus-visible,
  .ta-emoji-item:focus-visible {
    outline: 2px solid rgb(var(--ta-accent) / 0.7);
    outline-offset: -2px;
  }

  .ta-emoji-panel {
    display: flex;
    flex-direction: column;
    gap: 0.25rem;
  }
  .ta-emoji-heading {
    margin: 0;
    font-size: var(--ta-text-xs, 0.75rem);
    font-weight: var(--ta-weight-strong, 600);
    color: rgb(var(--ta-text-dim));
  }
  .ta-emoji-grid {
    display: flex;
    flex-direction: column;
    max-height: calc(var(--ta-emoji-cell) * 6.5);
    overflow-y: auto;
    overscroll-behavior: contain;
  }
  .ta-emoji-row {
    display: grid;
    grid-template-columns: repeat(var(--ta-emoji-columns), var(--ta-emoji-cell));
  }
  .ta-emoji-cell {
    display: grid;
  }
  .ta-emoji-item {
    display: grid;
    place-items: center;
    width: var(--ta-emoji-cell);
    height: var(--ta-emoji-cell);
    padding: 0;
    font-size: 1.375rem;
    line-height: 1;
    background: none;
    border: none;
    border-radius: var(--ta-radius-sm);
    cursor: pointer;
    transition: background-color var(--ta-duration-fast, 120ms) var(--ta-ease-out, ease-out), transform var(--ta-duration-fast, 120ms) var(--ta-ease-out, ease-out);
  }
  .ta-emoji-item img {
    width: 1.5rem;
    height: 1.5rem;
    object-fit: contain;
  }
  .ta-emoji-item:hover,
  .ta-emoji-item:focus-visible {
    background: rgb(var(--ta-accent) / 0.16);
    transform: scale(1.12);
  }
  .ta-emoji-status {
    margin: 0;
    min-height: 1rem;
    font-size: var(--ta-text-xs, 0.75rem);
    color: rgb(var(--ta-text-dim));
  }

  @media (prefers-reduced-motion: reduce) {
    .ta-emoji-search,
    .ta-emoji-tab,
    .ta-emoji-item {
      transition: none;
    }
    .ta-emoji-item:hover,
    .ta-emoji-item:focus-visible {
      transform: none;
    }
  }

  /* Touch: cells and tabs grow to 44px, the field to 44px with 16px text. */
  @media (pointer: coarse) {
    .ta-emoji {
      --ta-emoji-cell: 2.75rem;
    }
    .ta-emoji-tab {
      width: 2.75rem;
      height: 2.75rem;
    }
    .ta-emoji-item {
      min-width: 2.75rem;
      min-height: 2.75rem;
    }
    .ta-emoji-search {
      min-height: 2.75rem;
      font-size: 1rem;
    }
  }
</style>
