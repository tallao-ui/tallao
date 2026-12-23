<!-- Reads a context the page set: a card mounted inside the editor must still see it. -->
<script lang="ts">
  import { getContext } from "svelte";

  const app = getContext<string | undefined>("app");
</script>

<span data-testid="card-context">{app ?? "no context"}</span>
