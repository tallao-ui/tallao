import { render, screen, within } from "@testing-library/svelte";
import userEvent from "@testing-library/user-event";

import { es, setDefaultLabels, en } from "$lib/i18n";
import { axeViolations } from "../axe";
import Shop from "../fixtures/Shop.svelte";

const state = () => JSON.parse(screen.getByTestId("state").textContent!);
const words = (el: Element) => el.textContent!.replace(/\s+/g, " ").trim();

afterEach(() => setDefaultLabels(en));

it("the storefront components have no axe violations", async () => {
  const { container } = render(Shop);
  expect(await axeViolations(container)).toEqual([]);
});

describe("Price", () => {
  it("formats the amount and says what the struck one means", () => {
    render(Shop);
    expect(words(screen.getByTestId("plain"))).toBe("$49.90");
    const sale = screen.getByTestId("sale");
    expect(words(sale)).toMatch(/49[.,]90.*Before.*59[.,]90/);
    expect(sale.querySelector("s")!.textContent).toMatch(/59/);
    expect(words(screen.getByTestId("from"))).toBe("From $20.00");
  });

  it("does not show a previous price that is not higher", () => {
    render(Shop);
    expect(screen.getByTestId("not-lower").querySelector("s")).toBeNull();
  });
});

describe("SwatchPicker", () => {
  it("is a radio group named by its legend, with every colour in words", () => {
    render(Shop);
    const group = screen.getByRole("group", { name: "Color" });
    expect(within(group).getAllByRole("radio").map((r) => r.closest("label")!.textContent!.trim())).toEqual(["Black", "Sand, Sold out", "Blue"]);
    expect(screen.getByRole("radio", { name: "Black" })).toHaveProperty("checked", true);
  });

  it("a sold out colour can be chosen, a disabled one cannot, and it submits", async () => {
    render(Shop);
    await userEvent.click(screen.getByRole("radio", { name: "Sand, Sold out" }));
    expect(state().color).toBe("sand");
    expect(new FormData(screen.getByTestId<HTMLFormElement>("form")).get("color")).toBe("sand");
    await userEvent.click(screen.getByRole("radio", { name: "Blue" }));
    expect(state().color).toBe("sand");
  });
});

describe("MediaGallery", () => {
  it("is a tablist of thumbnails over one panel with the chosen photo", async () => {
    render(Shop);
    const tabs = screen.getAllByRole("tab");
    expect(tabs.map((t) => t.tabIndex)).toEqual([0, -1, -1]);
    await userEvent.click(screen.getByRole("tab", { name: "Side" }));
    expect(screen.getByRole("tabpanel", { name: "Side" }).querySelector("img")!.getAttribute("src")).toBe("/side.png");
    expect(state().index).toBe(1);
  });

  it("arrows, Home and End move and choose, wrapping at the ends", async () => {
    render(Shop);
    screen.getByRole("tab", { name: "Front" }).focus();
    await userEvent.keyboard("{ArrowUp}");
    expect(document.activeElement).toBe(screen.getByRole("tab", { name: "Back" }));
    await userEvent.keyboard("{ArrowRight}");
    expect(state().index).toBe(0);
    await userEvent.keyboard("{End}");
    expect(state().index).toBe(2);
    await userEvent.keyboard("{Home}");
    expect(state().index).toBe(0);
  });

  it("falls back inside a shorter list, and one photo has no rail", async () => {
    render(Shop);
    await userEvent.click(screen.getByRole("tab", { name: "Back" }));
    await userEvent.click(screen.getByRole("button", { name: "One photo" }));
    expect(screen.queryByRole("tablist")).toBeNull();
    expect(within(screen.getByRole("group", { name: "Photos of Mini X" })).getByRole("img", { name: "Front" })).toBeTruthy();
  });
});

describe("ProductCard", () => {
  it("is one link named by the product, inside a heading of the given level", () => {
    render(Shop);
    const link = screen.getByRole("link", { name: "Mini X" });
    expect(link.getAttribute("href")).toBe("/products/mini-x");
    expect(link.closest("h3")).toBeTruthy();
    expect(screen.getByRole("link", { name: "Mini Y" }).closest("h2")).toBeTruthy();
    expect(within(link.closest("article")!).getAllByRole("link")).toHaveLength(1);
    expect(screen.getByRole("button", { name: "Add Mini X" })).toBeTruthy();
  });

  it("sold out is said in words and wins over the badge", () => {
    render(Shop);
    const card = screen.getByRole("link", { name: "Mini Y" }).closest("article")!;
    expect(words(card)).toContain("Sold out");
    expect(words(card)).not.toContain("New");
  });
});

describe("CartLine", () => {
  it("names its controls after the product and shows the line total", async () => {
    render(Shop);
    const line = document.querySelector(".ta-cartline")!;
    expect(words(line)).toContain("$20.00");
    expect(words(line)).toContain("$10.00 each");
    expect(screen.getByRole("spinbutton", { name: "Quantity of Mini X, Black" })).toBeTruthy();
  });

  it("the steps stay between 1 and max, and removing is its own action", async () => {
    render(Shop);
    const line = within(document.querySelector<HTMLElement>(".ta-cartline")!);
    await userEvent.click(line.getByRole("button", { name: "Increase" }));
    expect(state().quantity).toBe(3);
    expect(line.getByRole("button", { name: "Increase" })).toHaveProperty("disabled", true);
    await userEvent.click(line.getByRole("button", { name: "Decrease" }));
    await userEvent.click(line.getByRole("button", { name: "Decrease" }));
    expect(state().quantity).toBe(1);
    expect(line.getByRole("button", { name: "Decrease" })).toHaveProperty("disabled", true);
    await userEvent.click(line.getByRole("button", { name: "Remove Mini X, Black" }));
    expect(state().removed).toBe(true);
  });

  it("speaks Spanish with the kit's labels", () => {
    setDefaultLabels(es);
    render(Shop);
    expect(screen.getByRole("button", { name: "Quitar Mini X, Black" })).toBeTruthy();
    expect(words(document.body)).toContain("Agotado");
  });
});
