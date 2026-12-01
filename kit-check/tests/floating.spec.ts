/**
 * Floating layers enter and leave: sampled every frame in Chromium. On open, the first frames are
 * still fading in (@starting-style); on close, the layer has left :popover-open but stays painted
 * (display and overlay transition with allow-discrete) while it fades, then it goes.
 */
import { expect, test, type Locator, type Page } from "@playwright/test";

interface Frame { t: number; connected: boolean; open: boolean; display: string; opacity: number }

/** Runs `act` in the page and samples `selector` every frame for `ms`. */
async function sample(page: Page, selector: string, act: () => Promise<void>, ms = 400): Promise<Frame[]> {
  await page.evaluate(([sel, dur]) => {
    const frames: unknown[] = [];
    (window as unknown as { __frames: unknown[] }).__frames = frames;
    const start = performance.now();
    let el: Element | null = null;
    const tick = () => {
      el = document.querySelector(sel as string) ?? el;
      if (el) {
        const cs = getComputedStyle(el);
        frames.push({
          t: Math.round(performance.now() - start),
          connected: el.isConnected,
          open: el.matches(":popover-open"),
          display: cs.display,
          opacity: Number(cs.opacity),
        });
      }
      if (performance.now() - start < (dur as number)) requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  }, [selector, ms] as const);
  await act();
  await page.waitForTimeout(ms + 100);
  return page.evaluate(() => (window as unknown as { __frames: Frame[] }).__frames);
}

// A toast is not a popover itself (its region is), so for it `open` is not part of the check.
const entering = (frames: Frame[], popover: boolean) =>
  frames.some((f) => (f.open || !popover) && f.opacity > 0 && f.opacity < 1) && frames.at(-1)!.opacity === 1;
const leaving = (frames: Frame[], popover: boolean) =>
  frames.some((f) => f.connected && (!f.open || !popover) && f.display !== "none" && f.opacity > 0 && f.opacity < 1);

async function check(page: Page, selector: string, open: () => Promise<void>, close: () => Promise<void>, popover = true) {
  const enter = await sample(page, selector, open);
  expect(entering(enter, popover), `${selector} fades in: ${JSON.stringify(enter.slice(0, 4))}`).toBe(true);
  const exit = await sample(page, selector, close);
  expect(leaving(exit, popover), `${selector} stays painted while it fades out: ${JSON.stringify(exit.slice(0, 6))}`).toBe(true);
  const end = exit.at(-1)!;
  expect(!end.connected || end.display === "none").toBe(true);
}

test.beforeEach(async ({ page }) => {
  await page.goto("/floating");
  await page.waitForLoadState("networkidle");
});

test("DropdownMenu", async ({ page }) => {
  const trigger: Locator = page.getByRole("button", { name: "Actions" });
  await check(page, ".ta-menu", () => trigger.click(), () => page.keyboard.press("Escape"));
});

test("Popover", async ({ page }) => {
  await check(page, ".ta-popover", () => page.getByRole("button", { name: "Filters" }).click(), () => page.keyboard.press("Escape"));
});

test("Tooltip", async ({ page }) => {
  const copy = page.getByRole("button", { name: "Copy" });
  await check(page, ".ta-tooltip", () => copy.focus(), () => page.keyboard.press("Escape"));
});

test("ContextMenu", async ({ page }) => {
  await check(page, ".ta-menu", () => page.getByTestId("target").click({ button: "right" }), () => page.keyboard.press("Escape"));
});

test("Combobox list", async ({ page }) => {
  const field = page.getByRole("combobox", { name: "Country" });
  await check(page, ".ta-combobox-list", () => field.click(), () => page.keyboard.press("Escape"));
});

test("DatePicker panel", async ({ page }) => {
  await check(page, ".ta-datepicker-panel", () => page.getByRole("button", { name: "Choose date" }).click(), () => page.keyboard.press("Escape"));
});

test("Toast: enters, and leaves when dismissed", async ({ page }) => {
  await check(page, ".ta-toast", () => page.getByRole("button", { name: "Toast" }).click(), () => page.locator(".ta-toast").getByRole("button").last().click(), false);
});

test.describe("reduced motion", () => {
  test("a menu does not move: no transform on the way in", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.getByRole("button", { name: "Actions" }).click();
    const transform = await page.locator(".ta-menu").evaluate((el) => getComputedStyle(el).transform);
    expect(transform).toBe("none");
    await expect(page.locator(".ta-menu")).toHaveCSS("opacity", "1");
  });
});
