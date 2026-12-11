import { afterEach, expect, it, vi } from "vitest";
import { userEvent } from "vitest/browser";
import { Leaf } from "wordgard/doc";
import { GardSelection } from "wordgard/state";
import { settled, shadow, tab, until } from "../../../__tests__/helpers.ts";
import {
  box,
  pane,
  panels,
  counting,
  setup,
  showStructure,
  structureButton,
  cleanup,
} from "./structure-fixture.ts";

afterEach(cleanup);

it("draws the document as nested boxes with positions", async () => {
  await setup();
  await showStructure();
  expect(box("0")?.textContent).toMatch(/^Heading.*0–7/);
  expect(box("0.0")?.textContent).toBe('"Title"1–6');
  expect(box("1")?.textContent).toContain("7–19");
  expect(box("1.1")?.textContent).toBe('"bold"Strong14–18');
  expect(box("")?.textContent).toMatch(/^Doc0–25/);
});

it("follows the document", async () => {
  const editor = await setup();
  await showStructure();
  editor.dispatch({ changes: { from: 8, insert: [Leaf.text("New ")] } });
  await until(() => box("1.0")?.textContent == '"New Alpha "8–18');
  expect(box("2")?.textContent).toContain("23–29");
});

it("outlines a clicked box's node in the page and shows it, not a hovered one", async () => {
  await setup();
  const strong = await showStructure();
  await userEvent.hover(strong);
  await settled();
  expect(document.querySelector("[data-wordgard-devtools-overlay]")).toBeNull();
  strong.click();
  await until(
    () => document.querySelector("[data-wordgard-devtools-overlay]")?.textContent == "Text"
  );
  await until(() => pane()?.textContent?.includes('text"bold"'));
  expect(strong.getAttribute("aria-selected")).toBe("true");
  expect(getComputedStyle(strong).boxShadow).not.toBe("none");
  // Gone with the tab.
  (await until(() => tab("State"))).click();
  await until(() => !document.querySelector("[data-wordgard-devtools-overlay]"));
});

it("marks the boxes holding the selection", async () => {
  const editor = await setup();
  await showStructure();
  editor.dispatch({ selection: { anchor: 16 } });
  await until(() => box("1.1")?.dataset.selection == "innermost");
  expect(box("1")?.dataset.selection).toBe("holds");
  expect(box("0")?.dataset.selection).toBeUndefined();
  expect(box("")?.dataset.selection).toBeUndefined();
});

it("shows a pick in the Structure, whichever tab is open, outlined in the page", async () => {
  const editor = await setup();
  (await until(() => tab("State"))).click();
  (
    await until(() => shadow().querySelector<HTMLElement>("[aria-label='Pick a node in the page']"))
  ).click();
  const strong = editor.contentDOM.querySelector("strong");
  if (!strong) throw new Error("No strong element");
  await userEvent.click(strong);
  await until(() => tab("Structure")?.getAttribute("aria-selected") == "true");
  await until(() => box("1.1")?.getAttribute("aria-selected") == "true");
  await until(() => pane()?.textContent?.includes('text"bold"'));
  // The picker's outline went with the click: the selected node's stays.
  await settled();
  expect(document.querySelector("[data-wordgard-devtools-overlay]")?.textContent).toBe("Text");
});

it("gives a box's chevron a 24px target", async () => {
  await setup();
  const chevron = await until(() =>
    box("1")?.querySelector<HTMLButtonElement>("button[aria-label='Collapse']")
  );
  // The target: a 24 × 24 pseudo-element around the 14px icon.
  const target = getComputedStyle(chevron, "::before");
  expect([target.position, target.width, target.height]).toEqual(["absolute", "24px", "24px"]);
  // A box clips what overflows it (content-visibility): the header holds the whole target.
  const icon = chevron.getBoundingClientRect();
  const header = chevron.parentElement?.getBoundingClientRect();
  const middle = icon.top + icon.height / 2;
  expect(header && header.top <= middle - 12 + 0.5 && header.bottom >= middle + 12 - 0.5).toBe(
    true
  );
});

it("keeps its collapsed boxes across tab switches", async () => {
  await setup();
  box("1")?.querySelector<HTMLButtonElement>("button[aria-label='Collapse']")?.click();
  await until(() => !box("1.0"));
  (await until(() => tab("State"))).click();
  (await until(() => tab("Structure"))).click();
  await until(() => box("1"));
  expect(box("1.0")).toBeNull();
  expect(box("1")?.getAttribute("aria-expanded")).toBe("false");
});

it("loads the structure only while its tab is shown", async () => {
  const { transport, counts } = counting();
  const editor = await setup(transport);
  const loaded = counts.structure;
  (await until(() => tab("State"))).click();
  editor.dispatch({ changes: { from: 1, insert: [Leaf.text("A ")] } });
  await settled();
  expect(counts.structure).toBe(loaded);
  await showStructure();
  await until(() => box("0")?.textContent?.includes("0–9"));
  expect(counts.structure).toBe(loaded + 1);
});

it("collapses and expands boxes, by their chevron and with the arrow keys", async () => {
  await setup();
  await showStructure();
  const paragraph = await until(() => box("1"));
  expect(paragraph.getAttribute("aria-expanded")).toBe("true");
  paragraph.querySelector<HTMLButtonElement>("button[aria-label='Collapse']")?.click();
  await until(() => !box("1.0"));
  expect(box("1")?.getAttribute("aria-expanded")).toBe("false");
  // Right opens it again; Left closes it.
  box("1")?.click();
  await userEvent.keyboard("{ArrowRight}");
  await until(() => box("1.0"));
  await userEvent.keyboard("{ArrowLeft}");
  await until(() => !box("1.0"));
  // A reveal opens the boxes on the way.
  await userEvent.keyboard("{ArrowRight}");
  await until(() => box("1.0"));
});

it("lets the browser skip off-screen boxes, tints marks and edges text chips", async () => {
  await setup();
  await showStructure();
  const paragraph = await until(() => box("1"));
  expect(getComputedStyle(paragraph).contentVisibility).toBe("auto");
  const strong = await until(() => box("1.1"));
  const mark = [...strong.querySelectorAll<HTMLElement>("[data-slot='badge']")].find(
    (b) => b.textContent == "Strong"
  );
  expect(mark?.style.getPropertyValue("--hue")).not.toBe("");
  expect(getComputedStyle(strong).borderLeftWidth).toBe("2px");
});

it("expands and collapses every box at once", async () => {
  await setup();
  await showStructure();
  structureButton("Collapse all")?.click();
  // Every box closed but the document: its blocks show, their content doesn't.
  await until(() => !box("1.1"));
  expect(box("1")?.getAttribute("aria-expanded")).toBe("false");
  expect(box("")?.getAttribute("aria-expanded")).toBe("true");
  structureButton("Expand all")?.click();
  await until(() => box("1.1"));
});

it("clears the selection and its outline", async () => {
  await setup();
  const strong = await showStructure();
  const clear = await until(() => structureButton("Clear the selection"));
  expect(clear.disabled).toBe(true);
  strong.click();
  await until(
    () => document.querySelector("[data-wordgard-devtools-overlay]")?.textContent == "Text"
  );
  expect(clear.disabled).toBe(false);
  clear.click();
  await until(() => !document.querySelector("[data-wordgard-devtools-overlay]"));
  expect(strong.getAttribute("aria-selected")).not.toBe("true");
  expect(clear.disabled).toBe(true);
  // Escape in the tree too.
  await userEvent.click(strong);
  await until(() => document.querySelector("[data-wordgard-devtools-overlay]"));
  await userEvent.keyboard("{Escape}");
  await until(() => !document.querySelector("[data-wordgard-devtools-overlay]"));
  expect(clear.disabled).toBe(true);
});

it("marks the nodes the selection is in", async () => {
  const editor = await setup();
  await showStructure();
  // From "Title" (3) to "bold" (16), backwards.
  editor.dispatch({ selection: { anchor: 16, head: 3 } });
  await until(() => box("0.0")?.dataset.selection == "innermost");
  expect(box("1.1")?.dataset.selection).toBe("innermost");
  expect(box("0")?.dataset.selection).toBe("holds");
  editor.dispatch({ selection: { anchor: 9 } });
  await until(() => box("1.0")?.dataset.selection == "innermost");
  expect(box("0.0")?.dataset.selection).toBeUndefined();
});

it("marks a node selection on the node itself", async () => {
  const editor = await setup();
  await showStructure();
  const heading = editor.state.doc.content[0];
  if (!heading) throw new Error("No heading");
  editor.dispatch({ selection: GardSelection.node(0, heading) });
  await until(() => box("0")?.dataset.selection == "innermost");
  // Not the document holding it.
  expect(box("")?.dataset.selection).toBeUndefined();
});

it("shows what changed while paused once resumed", async () => {
  const editor = await setup();
  await showStructure();
  (
    await until(() => shadow().querySelector<HTMLElement>("[aria-label='Pause the devtool']"))
  ).click();
  await until(() => shadow().textContent?.includes("The devtool is paused"));
  editor.dispatch({ changes: { from: 8, insert: [Leaf.text("Later ")] } });
  editor.flush();
  (
    await until(() => shadow().querySelector<HTMLElement>("[aria-label='Resume the devtool']"))
  ).click();
  await until(() => box("1.0")?.textContent?.includes("Later Alpha"));
});

it("links the node's type and marks to the Schema, and copies its JSON", async () => {
  await setup();
  const strong = await showStructure();
  const link = (name: string) =>
    [...(pane()?.querySelectorAll<HTMLButtonElement>("button") ?? [])].find(
      (button) => button.textContent == name
    );
  const copied: string[] = [];
  vi.spyOn(navigator.clipboard, "writeText").mockImplementation(async (text) => {
    copied.push(text);
  });
  strong.click();
  (
    await until(() =>
      pane()?.querySelector<HTMLButtonElement>('[aria-label="Copy the node\'s JSON"]')
    )
  ).click();
  await until(() =>
    copied.some((text) => text.includes('"type": "Text"') && text.includes('"Strong"'))
  );
  const logged: unknown[][] = [];
  vi.spyOn(console, "log").mockImplementation((...args: unknown[]) => {
    logged.push(args);
  });
  (
    await until(() =>
      pane()?.querySelector<HTMLButtonElement>(`[aria-label="Log the node's JSON to the console"]`)
    )
  ).click();
  await until(() =>
    logged.some(
      (args) =>
        args[0] == "[wordgard-devtools] Text at range 14–18" &&
        JSON.stringify(args[1]).includes("Strong")
    )
  );
  (await until(() => link("Strong"))).click();
  await until(() => tab("Schema")?.getAttribute("aria-selected") == "true");
  await until(() => shadow().querySelector("[data-type='mark-Strong'][aria-current='true']"));
  (await until(() => tab("Structure"))).click();
  (await until(() => link("Text"))).click();
  await until(() => shadow().querySelector("[data-type='node-Text'][aria-current='true']"));
});

it("logs and copies the pane's values from their context menu", async () => {
  await setup();
  const strong = await showStructure();
  strong.click();
  const row = (part: string) => pane()?.querySelector<HTMLElement>(`[data-part='${part}']`);
  const item = (text: string) =>
    [...shadow().querySelectorAll<HTMLElement>("[role='menuitem']")].find(
      (element) => element.textContent?.trim() == text
    );
  const rightClick = (element: HTMLElement) => {
    const rect = element.getBoundingClientRect();
    element.dispatchEvent(
      new MouseEvent("contextmenu", {
        bubbles: true,
        cancelable: true,
        clientX: rect.left + 4,
        clientY: rect.top + 4,
        button: 2,
      })
    );
  };
  const logged: unknown[][] = [];
  vi.spyOn(console, "log").mockImplementation((...args: unknown[]) => {
    logged.push(args);
  });
  const copied: string[] = [];
  vi.spyOn(navigator.clipboard, "writeText").mockImplementation(async (text) => {
    copied.push(text);
  });
  rightClick(await until(() => row("mark:0")));
  (await until(() => item("Log to console"))).click();
  await until(() =>
    logged.some((args) => args[0] == "[wordgard-devtools] Text at range 14–18, mark Strong")
  );
  rightClick(await until(() => row("text")));
  (await until(() => item("Copy value"))).click();
  await until(() => copied.includes('"bold"'));
  rightClick(await until(() => row("json")));
  (await until(() => item("Copy JSON"))).click();
  await until(() => copied.some((text) => text.includes('"Strong"')));
});

it("closes the node pane, and opens it from its toggle or a double-click on a node", async () => {
  await setup();
  await showStructure();
  const toggle = await until(() =>
    [...shadow().querySelectorAll<HTMLButtonElement>("button")].find((b) => b.textContent == "Node")
  );
  // Open by default: pressed, with a check.
  expect(toggle.getAttribute("aria-pressed")).toBe("true");
  expect(toggle.querySelector("svg")).not.toBeNull();
  // The decorations' split's content (closed: no pane), the document's, the node's.
  expect(panels()).toBe(3);

  pane()?.querySelector<HTMLButtonElement>("[aria-label='Close the node']")?.click();
  await until(() => !pane());
  expect(panels()).toBe(2);
  expect(toggle.getAttribute("aria-pressed")).toBe("false");
  expect(toggle.querySelector("svg")).toBeNull();
  expect(shadow().activeElement).toBe(toggle);
  // The tree stays, with its selection.
  box("1")?.click();
  await until(() => box("1")?.getAttribute("aria-selected") == "true");

  // A double-click on a node opens it.
  box("1.1")?.dispatchEvent(new MouseEvent("dblclick", { bubbles: true }));
  await until(() => pane());
  expect(panels()).toBe(3);
  expect(toggle.getAttribute("aria-pressed")).toBe("true");

  // Escape in it closes it; its toggle opens it again.
  pane()?.querySelector<HTMLButtonElement>("[aria-label='Close the node']")?.focus();
  // The first Escape closes the button's tooltip (focus shows it).
  await userEvent.keyboard("{Escape}");
  await userEvent.keyboard("{Escape}");
  await until(() => !pane());
  toggle.click();
  await until(() => pane());
});
