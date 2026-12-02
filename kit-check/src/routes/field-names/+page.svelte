<!--
  Field's accessible names, measured in Chrome's accessibility tree (tests/field-names.spec.ts):
  the control is named by the label text alone, never by a button, a hint or an error that sits
  inside the same Field, also in the server's HTML before hydration.
-->
<script lang="ts">
  import { Button, Checkbox, Field, Input, PasswordInput, Select, Textarea } from "tallao";
</script>

<h1>Field names</h1>
<Field label="Password" required><PasswordInput toggleLabel="Show the password" /></Field>
<Field label="Name" hint="Visible to the team." error="Name is required.">
  <div style="display: flex; gap: 0.5rem"><Input /><Button>Save</Button></div>
</Field>
<Field label="Role" hint="Who can edit."><Select options={[{ value: "a", label: "Admin" }, { value: "b", label: "Editor" }]} /></Field>
<Field label="Notes" error="Too short."><Textarea /></Field>
<Field label="Alerts"><Checkbox /></Field>
<Field label="Raw">
  <input data-testid="raw" />
  <button type="button">Clear</button>
</Field>
