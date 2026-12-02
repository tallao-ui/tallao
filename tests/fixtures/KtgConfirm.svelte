<script lang="ts">
  import AvatarGroup from "$lib/components/avatar-group.svelte";
  import HoldToConfirm from "$lib/components/hold-to-confirm.svelte";
  import HoverCard from "$lib/components/hover-card.svelte";
  import InlineConfirm from "$lib/components/inline-confirm.svelte";
  import RadialMenu from "$lib/components/radial-menu.svelte";
  import SlideToConfirm from "$lib/components/slide-to-confirm.svelte";
  import { untrack } from "svelte";

  import { setLabels, es } from "$lib/i18n";

  const props: { spanish?: boolean; holdDuration?: number; resetAfter?: number } = $props();
  const holdDuration = $derived(props.holdDuration ?? 1500);
  const resetAfter = $derived(props.resetAfter);
  // Labels are set once, at mount.
  if (untrack(() => props.spanish)) setLabels(es);

  let log = $state<string[]>([]);
  const note = (s: string) => (log = [...log, s]);
</script>

<main>
  <HoldToConfirm tone="danger" duration={holdDuration} onconfirm={() => note("held")}>
    {#snippet icon()}<span>!</span>{/snippet}
    Delete server
  </HoldToConfirm>

  <SlideToConfirm label="Slide to publish" {resetAfter} onconfirm={() => note("slid")} />
  <SlideToConfirm label="Slide off" disabled />

  <InlineConfirm tone="danger" onconfirm={() => note("inline-yes")} oncancel={() => note("inline-no")}>Remove</InlineConfirm>

  <RadialMenu
    label="Quick actions"
    items={[
      { icon: "plus", label: "New", onselect: () => note("new") },
      { icon: "copy", label: "Duplicate", onselect: () => note("duplicate") },
      { icon: "trash", label: "Archive", onselect: () => note("archive") },
    ]}
  />

  <HoverCard delay={300} closeDelay={100} ariaLabel="Profile of Ana">
    {#snippet trigger(props)}<a {...props} href="#ana">@ana</a>{/snippet}
    <p>Ana Ruiz, moderator</p>
    <a href="#ana-profile">Profile</a>
  </HoverCard>

  <AvatarGroup
    max={3}
    total={12}
    avatars={[{ name: "Ana Ruiz" }, { name: "Bo Chen" }, { name: "Cleo Diaz" }, { name: "Dan Eko" }]}
  />
  <AvatarGroup ariaLabel="Reviewers" tooltip size="sm" avatars={[{ name: "Eve Fox" }, { name: "Gil Ho" }]} />

  <button type="button">Outside</button>
  <output data-testid="log">{log.join(",")}</output>
</main>
