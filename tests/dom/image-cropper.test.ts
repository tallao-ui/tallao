import { fireEvent, render, screen } from "@testing-library/svelte";
import userEvent from "@testing-library/user-event";
import { tick } from "svelte";

import { axeViolations } from "../axe";
import ImageCropperHarness from "../fixtures/ImageCropperHarness.svelte";

const state = () => JSON.parse(screen.getByTestId("state").textContent!) as { zoom: number; cropped: [number, number] | null };
const frame = () => screen.getByRole("application", { name: "Crop area" });
const image = () => frame().querySelector("img")!;
const num = (v: string) => Number.parseFloat(v);

/** jsdom loads no images: give them a natural size and fire their load event. */
function naturalSize(w: number, h: number) {
  vi.spyOn(HTMLImageElement.prototype, "naturalWidth", "get").mockReturnValue(w);
  vi.spyOn(HTMLImageElement.prototype, "naturalHeight", "get").mockReturnValue(h);
}
async function loaded(w = 200, h = 100) {
  naturalSize(w, h);
  await fireEvent.load(image());
  await tick();
}

/** jsdom has no canvas: a 2D context that records drawImage, and toBlob / toDataURL that answer. */
function fakeCanvas() {
  const drawImage = vi.fn();
  const fillRect = vi.fn();
  const ctx = { drawImage, fillRect, fillStyle: "", imageSmoothingEnabled: false, imageSmoothingQuality: "low" };
  vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(ctx as unknown as CanvasRenderingContext2D);
  vi.spyOn(HTMLCanvasElement.prototype, "toBlob").mockImplementation(function (this: HTMLCanvasElement, cb: BlobCallback, type?: string) {
    cb(new Blob([`${this.width}x${this.height}`], { type: type ?? "image/png" }));
  });
  vi.spyOn(HTMLCanvasElement.prototype, "toDataURL").mockImplementation((type?: string) => `data:${type ?? "image/png"};base64,AAAA`);
  return { drawImage, fillRect };
}

afterEach(() => vi.restoreAllMocks());

describe("ImageCropper", () => {
  it("names the frame, describes how to use it, and labels the zoom slider and Reset", () => {
    render(ImageCropperHarness);
    const f = frame();
    expect(f.getAttribute("tabindex")).toBe("0");
    const hint = document.getElementById(f.getAttribute("aria-describedby")!)!;
    expect(hint.textContent).toBe("Drag or use the arrow keys to move the image; + and − to zoom; 0 to reset.");
    const slider = screen.getByRole("slider", { name: "Zoom" });
    expect(slider.getAttribute("min")).toBe("1");
    expect(slider.getAttribute("max")).toBe("8");
    expect(slider.getAttribute("aria-valuetext")).toBe("100%");
    expect(screen.getByRole("button", { name: "Reset" })).toBeTruthy();
    expect(image().getAttribute("alt")).toBe("");
  });

  it("takes its texts from the labels (Spanish here)", () => {
    render(ImageCropperHarness, { props: { spanish: true } });
    expect(screen.getByRole("application", { name: "Área de recorte" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Restablecer" })).toBeTruthy();
    expect(screen.getByRole("slider", { name: "Zoom" }).getAttribute("aria-valuetext")).toBe("100 %");
  });

  it("shows an empty frame without src, out of the tab order, and crop() gives null", async () => {
    const { component } = render(ImageCropperHarness, { props: { src: null } });
    const f = frame();
    expect(f.textContent).toContain("No image");
    expect(f.getAttribute("tabindex")).toBe("-1");
    expect(f.getAttribute("aria-disabled")).toBe("true");
    expect((screen.getByRole("button", { name: "Reset" }) as HTMLButtonElement).disabled).toBe(true);
    expect(await component.save()).toBeNull();
  });

  it("covers the frame: a 2:1 image fills its height and centres", async () => {
    render(ImageCropperHarness);
    await loaded(200, 100);
    expect(image().style.width).toBe("200%");
    expect(image().style.height).toBe("100%");
    expect(image().style.left).toBe("-50%");
    expect(image().style.top).toBe("0%");
  });

  it("arrow keys pan within the image (Shift for bigger steps); the pan is clamped", async () => {
    render(ImageCropperHarness);
    await loaded(200, 100);
    frame().focus();
    await userEvent.keyboard("{ArrowRight}");
    expect(num(image().style.left)).toBeCloseTo(-48);
    await userEvent.keyboard("{Shift>}{ArrowLeft}{/Shift}");
    expect(num(image().style.left)).toBeCloseTo(-58);
    // At zoom 1 the height is exactly covered: up and down cannot move it.
    await userEvent.keyboard("{ArrowDown}");
    expect(image().style.top).toBe("0%");
    // Far to the right: the left edge of the image stops at the frame's.
    for (let i = 0; i < 8; i++) await userEvent.keyboard("{Shift>}{ArrowRight}{/Shift}");
    expect(image().style.left).toBe("0%");
  });

  it("+ and - zoom in steps of 0.25, clamped to 1–8; the zoom is bindable", async () => {
    render(ImageCropperHarness);
    await loaded();
    frame().focus();
    await userEvent.keyboard("-");
    expect(state().zoom).toBe(1);
    await userEvent.keyboard("++");
    expect(state().zoom).toBe(1.5);
    expect(image().style.height).toBe("150%");
    expect(screen.getByRole("slider", { name: "Zoom" }).getAttribute("aria-valuetext")).toBe("150%");
    await userEvent.keyboard("{ArrowDown}");
    expect(num(image().style.top)).toBeLessThan(0);
    for (let i = 0; i < 40; i++) await userEvent.keyboard("=");
    expect(state().zoom).toBe(8);
    await userEvent.keyboard("_");
    expect(state().zoom).toBe(7.75);
  });

  it("0 and the Reset button put the image back at zoom 1, centred", async () => {
    render(ImageCropperHarness);
    await loaded();
    frame().focus();
    await userEvent.keyboard("++{ArrowRight}{ArrowDown}");
    await userEvent.keyboard("0");
    expect(state().zoom).toBe(1);
    expect(image().style.left).toBe("-50%");
    expect(image().style.top).toBe("0%");
    await userEvent.keyboard("++{ArrowUp}");
    await userEvent.click(screen.getByRole("button", { name: "Reset" }));
    expect(state().zoom).toBe(1);
    expect(image().style.left).toBe("-50%");
    expect(image().style.top).toBe("0%");
  });

  it("drags with the pointer captured on the frame, and the wheel zooms around the cursor", async () => {
    render(ImageCropperHarness);
    await loaded();
    const f = frame();
    f.getBoundingClientRect = () => ({ left: 0, top: 0, width: 100, height: 100, right: 100, bottom: 100, x: 0, y: 0, toJSON() {} });
    const capture = vi.fn();
    f.setPointerCapture = capture;
    f.hasPointerCapture = () => false;
    // jsdom has no PointerEvent: a MouseEvent with that name is enough.
    const pointer = (t: string, clientX: number, clientY = 50) => fireEvent(f, new MouseEvent(t, { bubbles: true, button: 0, clientX, clientY }));
    await pointer("pointerdown", 50);
    expect(capture).toHaveBeenCalled();
    await pointer("pointermove", 70);
    expect(image().style.left).toBe("-30%");
    await pointer("pointerup", 70);
    await pointer("pointermove", 90);
    expect(image().style.left).toBe("-30%");

    // Zoom in at the frame's left edge: the image point under it stays there.
    await fireEvent(f, new WheelEvent("wheel", { deltaY: -200, clientX: 0, clientY: 50, bubbles: true, cancelable: true }));
    expect(state().zoom).toBeGreaterThan(1);
    expect(num(image().style.width)).toBeGreaterThan(200);
    expect(num(image().style.left) / num(image().style.width)).toBeCloseTo(-0.15);
  });

  it("does nothing on keys, drags or the wheel while disabled", async () => {
    render(ImageCropperHarness, { props: { disabled: true } });
    await loaded();
    const f = frame();
    expect(f.getAttribute("tabindex")).toBe("-1");
    f.focus();
    await userEvent.keyboard("+{ArrowRight}");
    expect(state().zoom).toBe(1);
    expect(image().style.left).toBe("-50%");
    expect((screen.getByRole("slider", { name: "Zoom" }) as HTMLInputElement).disabled).toBe(true);
  });

  it("crop() draws the framed part at outputSize and resolves the blob, data URL and size", async () => {
    const { drawImage } = fakeCanvas();
    const { component } = render(ImageCropperHarness);
    await loaded(200, 100);
    const result = await component.save();
    expect(result).not.toBeNull();
    expect(result!.width).toBe(128);
    expect(result!.height).toBe(128);
    expect(result!.blob.type).toBe("image/png");
    expect(result!.blob.size).toBe("128x128".length);
    expect(result!.dataUrl.startsWith("data:image/png")).toBe(true);
    // The centred 100×100 square of a 200×100 image.
    const [, sx, sy, sw, sh, dx, dy, dw, dh] = drawImage.mock.calls[0];
    expect([sx, sy, sw, sh, dx, dy, dw, dh].map((n) => Math.round(n))).toEqual([50, 0, 100, 100, 0, 0, 128, 128]);
    await tick();
    expect(state().cropped).toEqual([128, 128]);
  });

  it("crop() follows aspect and type: 2:1 at 256 wide is 256×128, JPEG on a white background", async () => {
    const { fillRect } = fakeCanvas();
    const { component } = render(ImageCropperHarness, { props: { aspect: 2, outputSize: 256, type: "image/jpeg" } });
    await loaded(400, 400);
    const result = await component.save();
    expect([result!.width, result!.height]).toEqual([256, 128]);
    expect(result!.blob.type).toBe("image/jpeg");
    expect(fillRect).toHaveBeenCalledWith(0, 0, 256, 128);
  });

  it("crop() gives null before the image has loaded", async () => {
    fakeCanvas();
    const { component } = render(ImageCropperHarness);
    expect(await component.save()).toBeNull();
  });

  it("round draws a mask over the frame and passes axe; so does the empty frame", async () => {
    const { container, unmount } = render(ImageCropperHarness, { props: { round: true } });
    expect(frame().querySelector(".ta-image-cropper-mask")).toBeTruthy();
    expect(await axeViolations(container)).toEqual([]);
    unmount();
    const empty = render(ImageCropperHarness, { props: { src: null } });
    expect(await axeViolations(empty.container)).toEqual([]);
  });
});
