/**
 * Field names, read from Chrome's own accessibility tree (CDP Accessibility.getFullAXTree):
 * a control inside a Field is named by the label text alone. Chrome used to add the text of a
 * button that shares the <label> ("Password Show the password", "Name Save") and the error.
 * The kit's controls get the name from the server's HTML; a control the kit does not draw gets
 * it once the page hydrates.
 */
import { expect, test, type Page } from "@playwright/test";

interface AXValue { value?: unknown }
interface AXNode {
  ignored: boolean;
  role?: AXValue;
  name?: AXValue;
  description?: AXValue;
}

async function axTree(page: Page) {
  const cdp = await page.context().newCDPSession(page);
  const { nodes } = (await cdp.send("Accessibility.getFullAXTree")) as { nodes: AXNode[] };
  await cdp.detach();
  return nodes
    .filter((n) => !n.ignored)
    .map((n) => ({
      role: String(n.role?.value ?? ""),
      name: String(n.name?.value ?? ""),
      description: String(n.description?.value ?? ""),
    }));
}

const KIT = [
  { role: "textbox", name: "Password" },
  { role: "textbox", name: "Name", description: "Visible to the team. Name is required." },
  { role: "combobox", name: "Role", description: "Who can edit." },
  { role: "textbox", name: "Notes", description: "Too short." },
  { role: "checkbox", name: "Alerts" },
];

function controls(tree: Awaited<ReturnType<typeof axTree>>) {
  return tree.filter((n) => ["textbox", "combobox", "checkbox"].includes(n.role));
}

test("with JavaScript: every control is named by its label alone", async ({ page }) => {
  await page.goto("/field-names");
  await page.waitForLoadState("networkidle");
  const tree = await axTree(page);
  const found = controls(tree);
  for (const want of KIT) expect(found).toContainEqual(expect.objectContaining(want));
  expect(found).toContainEqual(expect.objectContaining({ role: "textbox", name: "Raw" }));
  // The buttons keep their own names.
  expect(tree).toContainEqual(expect.objectContaining({ role: "button", name: "Show the password" }));
  expect(tree).toContainEqual(expect.objectContaining({ role: "button", name: "Save" }));
  // Clicking the label still reaches the control.
  const label = (text: string) => page.locator(".ta-field-label", { hasText: text });
  await label("Name").click();
  await expect(page.getByRole("textbox", { name: "Name", exact: true })).toBeFocused();
  await label("Password").click();
  await expect(page.getByRole("textbox", { name: "Password", exact: true })).toBeFocused();
  await label("Notes").click();
  await expect(page.getByRole("textbox", { name: "Notes", exact: true })).toBeFocused();
});

test.describe("without JavaScript", () => {
  test.use({ javaScriptEnabled: false });
  test("the server's HTML already names the kit's controls by their label alone", async ({ page }) => {
    await page.goto("/field-names");
    // Names only: the hint and the error join the description when the page hydrates.
    const found = controls(await axTree(page));
    for (const { role, name } of KIT) expect(found).toContainEqual(expect.objectContaining({ role, name }));
  });
});
