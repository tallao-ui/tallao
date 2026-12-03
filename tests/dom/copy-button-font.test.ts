import { render, screen } from "@testing-library/svelte";

import CopyButton from "../../src/lib/components/copy-button.svelte";

describe("CopyButton", () => {
  it("shows the copied text in monospace, and a label in the UI's own font", () => {
    render(CopyButton, { text: "https://example.test/inbox" });
    expect(screen.getByRole("button").classList.contains("ta-copy--mono")).toBe(true);
  });

  it("a label is words, not data: no monospace unless asked", () => {
    const { unmount } = render(CopyButton, { text: "https://example.test/inbox", label: "Copy link" });
    expect(screen.getByRole("button").classList.contains("ta-copy--mono")).toBe(false);
    unmount();
    render(CopyButton, { text: "abc123", label: "abc…", mono: true });
    expect(screen.getByRole("button").classList.contains("ta-copy--mono")).toBe(true);
  });
});
