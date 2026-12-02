<!--
  Floating layers entering and leaving, sampled frame by frame in Chromium (tests/floating.spec.ts):
  each fades in from @starting-style and stays painted while it fades out after it closes.
-->
<script lang="ts">
  import { Button, Combobox, ContextMenu, DatePicker, DropdownMenu, MenuItem, Popover, Tooltip, toast } from "tallao";
</script>

<h1>Floating layers</h1>
<DropdownMenu label="Actions">
  {#snippet trigger(props)}<Button {...props}>Actions</Button>{/snippet}
  <MenuItem>Edit</MenuItem>
</DropdownMenu>
<Popover title="Filters">
  {#snippet trigger(props)}<Button {...props}>Filters</Button>{/snippet}
  <p>Inside</p>
</Popover>
<Tooltip text="Copies the link">
  {#snippet trigger(props)}<Button {...props}>Copy</Button>{/snippet}
</Tooltip>
<ContextMenu label="Row actions">
  {#snippet target(props)}<div {...props} data-testid="target" style="padding: 2rem; border: 1px dashed">Right-click</div>{/snippet}
  <MenuItem>Open</MenuItem>
</ContextMenu>
<Combobox ariaLabel="Country" options={[{ value: "es", label: "Spain" }, { value: "pe", label: "Peru" }]} />
<DatePicker ariaLabel="Date" />
<Button onclick={() => toast("Saved")}>Toast</Button>
