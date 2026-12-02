import { fireEvent, render, screen } from "@testing-library/svelte";
import { tick } from "svelte";
import userEvent from "@testing-library/user-event";

import FieldError from "../fixtures/FieldError.svelte";
import FieldRequired from "../fixtures/FieldRequired.svelte";
import FieldHint from "../fixtures/FieldHint.svelte";
import FieldNames from "../fixtures/FieldNames.svelte";

describe("Field", () => {
  it("an error marks its control invalid and describes it, and both go when it is fixed", async () => {
    render(FieldError);
    const input = screen.getByRole("textbox", { name: /Member id/ });
    expect(input.getAttribute("aria-invalid")).toBe("true");
    const id = input.getAttribute("aria-describedby");
    expect(id).toBeTruthy();
    expect(document.getElementById(id!)?.textContent).toBe("A Discord id is 15 to 20 digits.");

    await userEvent.click(screen.getByRole("button", { name: "Fix it" }));
    expect(input.hasAttribute("aria-invalid")).toBe(false);
    expect(input.hasAttribute("aria-describedby")).toBe(false);
  });

  it("required reaches the control as aria-required (the asterisk is hidden from screen readers)", async () => {
    render(FieldRequired);
    expect(screen.getByRole("textbox", { name: /Server name/ }).getAttribute("aria-required")).toBe("true");
    expect(screen.getByRole("combobox", { name: /Channel/ }).getAttribute("aria-required")).toBe("true");
    const nick = screen.getByRole("textbox", { name: /Nickname/ });
    expect(nick.getAttribute("aria-required")).toBe("true");
    await userEvent.click(screen.getByRole("button", { name: "Make optional" }));
    expect(nick.hasAttribute("aria-required")).toBe(false);
  });
});

describe("Field hint", () => {
  it("describes the control without joining its name, and keeps the error's id alongside", async () => {
    const { getByRole } = render(FieldHint);
    const input = getByRole("textbox", { name: "Budget" });
    const hintId = input.getAttribute("aria-describedby")!;
    expect(document.getElementById(hintId)?.textContent).toBe("Empty: no budget.");
    await fireEvent.click(getByRole("button", { name: "Toggle error" }));
    const ids = input.getAttribute("aria-describedby")!.split(" ");
    expect(ids).toHaveLength(2);
    expect(ids[0]).toBe(hintId);
    await fireEvent.click(getByRole("button", { name: "Toggle error" }));
    expect(input.getAttribute("aria-describedby")).toBe(hintId);
  });
});

/** The text the control's aria-labelledby points at, without what is hidden from screen readers. */
function labelledByText(el: Element) {
  return (el.getAttribute("aria-labelledby") ?? "")
    .split(/\s+/)
    .filter(Boolean)
    .map((id) => {
      const copy = document.getElementById(id)!.cloneNode(true) as HTMLElement;
      copy.querySelectorAll("[aria-hidden=true]").forEach((n) => n.remove());
      return copy.textContent!.trim();
    })
    .join(" ");
}

describe("Field names", () => {
  // A wrapping <label> lends the control all of its text: Chrome named the field
  // "Password Show the password" and "Name Save". The label text alone names it now.
  it("names each control by the label text alone, never by a button, hint or error beside it", async () => {
    const { getByRole, getByTestId, container } = render(FieldNames);
    // A password field has no ARIA role, so its name is read from its aria-labelledby.
    expect(labelledByText(container.querySelector("input[type=password]")!)).toBe("Password");
    const name = getByRole("textbox", { name: "Name" });
    expect(getByRole("combobox", { name: "Role" })).toBeTruthy();
    expect(getByRole("textbox", { name: "Notes" })).toBeTruthy();
    expect(getByRole("checkbox", { name: "Alerts" })).toBeTruthy();
    expect(getByRole("spinbutton", { name: "Seats" })).toBeTruthy();
    expect(getByRole("searchbox", { name: "Find" })).toBeTruthy();
    // The buttons keep their own names.
    expect(getByRole("button", { name: "Show the password" })).toBeTruthy();
    expect(getByRole("button", { name: "Save" })).toBeTruthy();
    // The hint and the error describe the control.
    const described = name.getAttribute("aria-describedby")!.split(" ").map((id) => document.getElementById(id)?.textContent);
    expect(described).toEqual(["Visible to the team.", "Name is required."]);
    // The label text is what names it: its id, not a copy.
    const labelId = name.getAttribute("aria-labelledby")!;
    expect(document.getElementById(labelId)?.textContent?.trim()).toBe("Name");
    // A control the kit does not draw gets it once mounted.
    await tick();
    expect(getByTestId("raw").getAttribute("aria-labelledby")).toBeTruthy();
    expect(getByRole("textbox", { name: "Raw" })).toBe(getByTestId("raw"));
  });

  it("leaves a control that names itself alone", () => {
    const { getByRole, getByText } = render(FieldNames);
    expect(getByRole("textbox", { name: "Custom name" }).hasAttribute("aria-labelledby")).toBe(false);
    const digest = getByText("Weekly digest").closest("label")!.querySelector("input")!;
    expect(digest.hasAttribute("aria-labelledby")).toBe(false);
  });
});
