/**
 * The effects and interaction components in Chromium: the canvas pieces paint after hydration and
 * hold still under reduced motion, HoldToConfirm acts only after the hold, SlideToConfirm by
 * keyboard, RadialMenu fans out and picks, HoverCard opens on focus, and nothing warns.
 */
import { expect, test, type Page } from "@playwright/test";

const CANVASES = ["globe", "orb", "particles", "ascii", "metaballs"];

/** How many pixels of the canvas inside [data-canvas=name] are not transparent, and a hash. */
async function paint(page: Page, name: string) {
  return page.evaluate((n) => {
    const c = document.querySelector(`[data-canvas="${n}"] canvas`) as HTMLCanvasElement | null;
    if (!c || !c.width) return { lit: 0, hash: 0 };
    const d = c.getContext("2d")!.getImageData(0, 0, c.width, c.height).data;
    let lit = 0;
    let hash = 0;
    for (let i = 3; i < d.length; i += 4) {
      if (d[i] > 8) lit++;
      hash = (hash * 31 + d[i] + d[i - 1]) | 0;
    }
    return { lit, hash };
  }, name);
}

/** Waits until the page has hydrated: every canvas effect has started (data-live). */
async function ready(page: Page) {
  await page.goto("/effects");
  await page.waitForFunction(() => document.querySelectorAll("[data-canvas] [data-live]").length >= 5, null, { timeout: 60_000 });
  await page.waitForTimeout(600);
}

function watchConsole(page: Page) {
  const problems: string[] = [];
  page.on("console", (m) => {
    if (m.type() === "error" || /hydration|mismatch/i.test(m.text())) problems.push(m.text());
  });
  page.on("pageerror", (e) => problems.push(e.message));
  return problems;
}

test("the canvas effects paint, and nothing warns", async ({ page }) => {
  const problems = watchConsole(page);
  await ready(page);
  for (const name of CANVASES) {
    const p = await paint(page, name);
    expect(p.lit, `${name} painted pixels`).toBeGreaterThan(50);
  }
  // Ambient motion runs at the full level: the orb changes between two moments.
  const a = await paint(page, "orb");
  await page.waitForTimeout(300);
  const b = await paint(page, "orb");
  expect(a.hash).not.toBe(b.hash);
  await page.screenshot({ path: "test-results/effects.png", fullPage: true });
  expect(problems).toEqual([]);
});

test("under reduced motion the canvases hold still", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await ready(page);
  for (const name of CANVASES) {
    const a = await paint(page, name);
    await page.waitForTimeout(250);
    const b = await paint(page, name);
    expect(a.lit, `${name} still draws a frame`).toBeGreaterThan(50);
    expect(b.hash, `${name} holds still`).toBe(a.hash);
  }
});

test("HoldToConfirm acts only after the hold; SlideToConfirm by keyboard", async ({ page }) => {
  await ready(page);
  const hold = page.getByRole("button", { name: "Delete command" });
  await hold.click();
  await expect(page.getByTestId("held")).toHaveText("0");
  await hold.focus();
  await page.keyboard.down("Space");
  await page.waitForTimeout(800);
  await page.keyboard.up("Space");
  await expect(page.getByTestId("held")).toHaveText("1");

  const slider = page.getByRole("slider", { name: /slide to confirm/i });
  await slider.focus();
  await page.keyboard.press("End");
  await expect(page.getByTestId("slid")).toHaveText("1");
});

test("RadialMenu fans out and picks by keyboard; HoverCard opens on focus", async ({ page }) => {
  await ready(page);
  await page.getByRole("button", { name: "Member actions" }).click();
  const items = page.getByRole("menuitem");
  await expect(items).toHaveCount(3);
  await page.keyboard.press("ArrowRight");
  await page.keyboard.press("Enter");
  await expect(page.getByTestId("picked")).not.toHaveText("");

  await page.getByRole("button", { name: "vortex" }).focus();
  await expect(page.getByText("Level 12 · 3,400 coins")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByText("Level 12 · 3,400 coins")).toBeHidden();
});
