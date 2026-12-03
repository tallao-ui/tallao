<!-- ColorPicker, EmojiPicker, TemplateTextarea and PasswordStrength: used by the dom tests. -->
<script lang="ts">
  import { ColorPicker, EmojiPicker, Field, PasswordStrength, TemplateTextarea, type EmojiItem } from "$lib/components";

  let {
    onselect,
    oninsert,
    password = "",
  }: {
    onselect?: (emoji: EmojiItem) => void;
    oninsert?: (name: string) => void;
    password?: string;
  } = $props();

  let color = $state("#ff0000");
  let template = $state("");
  let recent = $state<string[]>([]);
</script>

<form data-testid="form">
  <Field label="Accent" hint="Used for buttons">
    <ColorPicker bind:value={color} name="accent" alpha swatches={["#00ff00", { value: "#0000ff", label: "Blue" }]} />
  </Field>
  <span data-testid="color">{color}</span>
  <button type="button" data-testid="set-color" onclick={() => (color = "#808080")}>Set grey</button>

  <ColorPicker value="#22d3ee" inline={false} ariaLabel="Embed color" />

  <Field label="Welcome message">
    <TemplateTextarea
      bind:value={template}
      name="welcome"
      variables={[
        { name: "user", description: "Who joined", example: "Ana" },
        { name: "server", description: "The community" },
        { name: "count", description: "Members now", example: "120" },
      ]}
      oninsert={(v) => oninsert?.(v.name)}
    />
  </Field>
  <span data-testid="template">{template}</span>
</form>

<EmojiPicker
  bind:recent
  {onselect}
  columns={4}
  custom={[{ id: "kit", name: "kit logo", url: "data:image/gif;base64,R0lGODlhAQABAAAAACw=" }]}
/>
<span data-testid="recent">{recent.join(",")}</span>

<PasswordStrength id="strength" value={password} userInputs={["ana.lopez@example.com"]} />
