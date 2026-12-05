<!-- Tooltips in a group, a stacked Toaster, a Skeleton that reveals its content, AvatarGroup proximity. -->
<script lang="ts">
  import { AvatarGroup, Button, Skeleton, Toaster, Tooltip } from "$lib/components";

  let { loading = true, visibleToasts = 2 }: { loading?: boolean; visibleToasts?: number } = $props();
</script>

<Tooltip text="Bold" delay={400}>
  {#snippet trigger(props)}<Button {...props}>B</Button>{/snippet}
</Tooltip>
<Tooltip text="Italic" delay={400}>
  {#snippet trigger(props)}<Button {...props}>I</Button>{/snippet}
</Tooltip>
<Tooltip text="Underline" delay={400} skipDelay={0}>
  {#snippet trigger(props)}<Button {...props}>U</Button>{/snippet}
</Tooltip>

<Skeleton {loading} height="2rem">
  <p>Ana Ruiz</p>
</Skeleton>

<AvatarGroup proximity avatars={[{ name: "Ana Ruiz" }, { name: "Bo Chen" }, { name: "Cy Diaz" }]} />

<Toaster stacked {visibleToasts} />
