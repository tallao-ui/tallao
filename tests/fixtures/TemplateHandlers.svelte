<!-- TemplateTextarea with no binding: the consumer listens through its own handlers. -->
<script lang="ts">
  import { TemplateTextarea } from "$lib/components";

  let {
    oninput,
    onkeydown,
    onclick,
    onblur,
  }: {
    oninput?: (e: Event) => void;
    onkeydown?: (e: KeyboardEvent) => void;
    onclick?: (e: MouseEvent) => void;
    onblur?: (e: FocusEvent) => void;
  } = $props();
</script>

<TemplateTextarea
  aria-label="Message"
  variables={[{ name: "user" }, { name: "server" }]}
  {oninput}
  {onkeydown}
  {onclick}
  {onblur}
/>
