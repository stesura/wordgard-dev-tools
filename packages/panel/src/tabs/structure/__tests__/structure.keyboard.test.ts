import { afterEach, expect, it } from "vitest";
import { userEvent } from "vitest/browser";
import { Wordgard } from "wordgard/editor";
import { basicSchema } from "wordgard/schema";
import { wordgardDevtools } from "@stesura/wordgard-dev-tools";
import { shadow, tab, until } from "../../../__tests__/helpers.ts";
import {
  box,
  pane,
  counting,
  setup,
  showStructure,
  searchBox,
  overlay,
  tabStops,
  menuItem,
  focusedAt,
  structureButton,
  cleanup,
} from "./structure-fixture.ts";

afterEach(cleanup);

it("searches text, names and params, and steps through the matches", async () => {
  await setup();
  await showStructure();
  const input = await until(() => searchBox());
  await userEvent.click(input);
  await userEvent.keyboard("bol");
  await until(() => box("1.1")?.className.includes("bg-yellow-500/40"));
  expect(input.closest("div")?.textContent).toContain("1/1");
  await until(() => pane()?.textContent?.includes('text"bold"'));
  await userEvent.clear(input);
  await userEvent.keyboard("paragraph");
  await until(() => input.closest("div")?.textContent?.includes("1/2"));
  await userEvent.keyboard("{Enter}");
  await until(() => input.closest("div")?.textContent?.includes("2/2"));
  expect(box("2")?.firstElementChild?.className).toContain("bg-yellow-500/40");
  await userEvent.keyboard("{Shift>}{Enter}{/Shift}");
  await until(() => input.closest("div")?.textContent?.includes("1/2"));
});

it("walks the boxes with the arrow keys", async () => {
  await setup();
  await showStructure();
  // The header: the box's middle is its chips.
  await userEvent.click(await until(() => box("1")?.firstElementChild));
  await until(() => box("1")?.getAttribute("aria-selected") == "true");
  await userEvent.keyboard("{ArrowDown}");
  await until(() => box("1.0")?.getAttribute("aria-selected") == "true");
  expect(shadow().activeElement).toBe(box("1.0"));
  await userEvent.keyboard("{End}");
  await until(() => box("2.0")?.getAttribute("aria-selected") == "true");
});

it("walks the tree with its keys, selecting and outlining as it goes", async () => {
  await setup();
  await userEvent.click(await showStructure());
  await focusedAt("1.1");
  // Left from a chip: to its paragraph, outlined in the page and shown in the pane.
  await userEvent.keyboard("{ArrowLeft}");
  await focusedAt("1");
  await until(() => overlay() == "Paragraph");
  await until(() => pane()?.textContent?.includes("Paragraph"));
  // Left closes an open box; from a closed one, to its parent.
  await userEvent.keyboard("{ArrowLeft}");
  await until(() => box("1")?.getAttribute("aria-expanded") == "false");
  expect(shadow().activeElement).toBe(box("1"));
  await userEvent.keyboard("{ArrowLeft}");
  await focusedAt("");
  // Right in an open box: to its first child. On a leaf: nothing.
  await userEvent.keyboard("{ArrowRight}");
  await focusedAt("0");
  await userEvent.keyboard("{ArrowRight}");
  await focusedAt("0.0");
  await userEvent.keyboard("{ArrowRight}");
  await focusedAt("0.0");
  // Down skips a closed box's content; Right opens it.
  await userEvent.keyboard("{ArrowDown}");
  await focusedAt("1");
  await userEvent.keyboard("{ArrowRight}");
  await until(() => box("1")?.getAttribute("aria-expanded") == "true");
  await userEvent.keyboard("{ArrowDown}");
  await focusedAt("1.0");
  await until(() => overlay() == "Text");
  // The ends, and nothing past them.
  await userEvent.keyboard("{End}");
  await focusedAt("2.0");
  await userEvent.keyboard("{ArrowDown}");
  await focusedAt("2.0");
  await userEvent.keyboard("{Home}");
  await focusedAt("");
  await userEvent.keyboard("{ArrowUp}");
  await focusedAt("");
});

it("keeps focus where it is on Escape, and opens the menu on it from the keyboard", async () => {
  await setup();
  await userEvent.click(await showStructure());
  await until(() => overlay() == "Text");
  await userEvent.keyboard("{Escape}");
  await until(() => !overlay());
  expect(box("1.1")?.getAttribute("aria-selected")).toBe("false");
  expect(shadow().activeElement).toBe(box("1.1"));
  expect(tabStops()).toEqual([box("1.1")]);
  // On from there.
  await userEvent.keyboard("{ArrowUp}");
  await focusedAt("1.0");
  await userEvent.keyboard("{Shift>}{F10}{/Shift}");
  await until(() => menuItem("Show Text type in Schema"));
  await userEvent.keyboard("{Escape}");
  await until(() => !menuItem("Show Text type in Schema") && shadow().activeElement == box("1.0"));
});

it("scrolls the focused node into view in the editor on Enter", async () => {
  const { transport, counts } = counting();
  await setup(transport);
  await userEvent.click(await showStructure());
  await userEvent.keyboard("{Enter}");
  await until(() => counts.scrollIntoView == 1);
});

it("keeps the tab stop and focus out of closed boxes", async () => {
  await setup();
  await userEvent.click(await showStructure());
  // Collapse all: the selection and the tab stop go to the block holding them.
  const collapseAll = await until(() => structureButton("Collapse all"));
  await userEvent.click(collapseAll);
  await until(() => !box("1.1"));
  expect(box("1")?.getAttribute("aria-selected")).toBe("true");
  expect(tabStops()).toEqual([box("1")]);
  await userEvent.tab();
  expect(shadow().activeElement).toBe(box("1"));
  (await until(() => structureButton("Expand all"))).click();
  // A chevron: for the mouse only, out of the item's name. Closing the box holding focus moves
  // focus to the box.
  await userEvent.click(await until(() => box("1.1")));
  const chevron = await until(() => box("1")?.querySelector("button"));
  expect(chevron.getAttribute("aria-hidden")).toBe("true");
  await userEvent.click(chevron);
  await until(() => box("1")?.getAttribute("aria-expanded") == "false");
  await focusedAt("1");
});

it("takes focus with a Show in Structure from another tab's menu", async () => {
  await setup();
  (await until(() => tab("DOM"))).click();
  const line = await until(() =>
    shadow().querySelector<HTMLElement>("[aria-label='DOM'] [data-dom='1']")
  );
  await userEvent.click(line);
  await userEvent.keyboard("{Shift>}{F10}{/Shift}");
  await until(() => menuItem("Show Paragraph in Structure"));
  await userEvent.keyboard("{ArrowDown}{Enter}");
  await until(() => tab("Structure")?.getAttribute("aria-selected") == "true");
  await focusedAt("1");
});

it("scrolls a double-clicked node into view in the editor", async () => {
  const { transport, counts } = counting();
  await setup(transport);
  const strong = await showStructure();
  await userEvent.dblClick(strong);
  await until(() => counts.scrollIntoView == 1);
});

it("reveals a pick in another editor once its structure has loaded", async () => {
  await setup();
  await showStructure();
  const other = Wordgard.create({
    parent: document.body,
    doc: "<p>One</p><p>Two <em>three</em></p>",
    config: [basicSchema(), wordgardDevtools({ name: "other" })],
  });
  try {
    (
      await until(() =>
        shadow().querySelector<HTMLElement>("[aria-label='Pick a node in the page']")
      )
    ).click();
    const em = other.contentDOM.querySelector("em");
    if (!em) throw new Error("No em element");
    await userEvent.click(em);
    await until(
      () =>
        box("1.1")?.getAttribute("aria-selected") == "true" &&
        box("1.1")?.textContent?.includes("three")
    );
  } finally {
    other.dom.remove();
  }
});
