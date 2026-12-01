<!-- Field names: a control inside a Field is named by the label text alone (tests/dom/field.test.ts). -->
<script lang="ts">
  import { Button, Checkbox, Field, Input, NumberInput, PasswordInput, SearchInput, Select, Textarea } from "$lib/components";
</script>

<Field label="Password" required><PasswordInput toggleLabel="Show the password" /></Field>
<Field label="Name" hint="Visible to the team." error="Name is required.">
  <Input /><Button>Save</Button>
</Field>
<Field label="Role"><Select options={[{ value: "a", label: "Admin" }]} /></Field>
<Field label="Notes" error="Too short."><Textarea /></Field>
<Field label="Alerts"><Checkbox /></Field>
<Field label="Email me"><Checkbox label="Weekly digest" /></Field>
<Field label="Seats"><NumberInput stepper /></Field>
<Field label="Find"><SearchInput /></Field>
<Field label="Own name"><Input aria-label="Custom name" /></Field>
<Field label="Raw"><input data-testid="raw" /><button type="button">Clear</button></Field>
