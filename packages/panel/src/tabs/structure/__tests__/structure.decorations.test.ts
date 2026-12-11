import { afterEach, expect, it } from "vitest";
import { userEvent } from "vitest/browser";
import { Decoration, Wordgard } from "wordgard/editor";
import { GardSelection } from "wordgard/state";
import { basicSchema } from "wordgard/schema";
import { wordgardDevtools } from "@stesura/wordgard-dev-tools";
import { inPageTransport, mountDevtools, type Transport } from "../../../index.ts";
import { settled, shadow, tab, until } from "../../../__tests__/helpers.ts";
import {
  doc,
  structure,
  box,
  panels,
  decorationsPane,
  setup,
  showStructure,
  marker,
  highlights,
  cleanup,
  live,
} from "./structure-fixture.ts";

afterEach(cleanup);

it("shows decorations when asked, and follows the selection", async () => {
  const inner = inPageTransport();
  let asked = 0;
  const transport: Transport = {
    send: (request) => {
      if (request.type == "decorations") asked++;
      return inner.send(request);
    },
    onPush: (listener) => inner.onPush(listener),
  };
  const editor = Wordgard.create({
    parent: document.body,
    doc,
    config: [
      basicSchema(),
      Decoration.Point.source.of(highlights),
      wordgardDevtools({ name: "d" }),
    ],
  });
  live.wg = editor;
  live.mounted = mountDevtools({ transport });
  await live.mounted.ready;
  await showStructure();
  expect(asked).toBe(0);
  expect(structure()?.querySelector("[data-widget]")).toBeNull();

  const toggle = await until(() =>
    [...shadow().querySelectorAll<HTMLButtonElement>("button")].find(
      (b) => b.textContent == "Decorations"
    )
  );
  toggle.click();
  await until(() => shadow().querySelector("[aria-label^='3 decorations, from 2 sources']"));
  expect(toggle.getAttribute("aria-pressed")).toBe("true");
  expect(box("0.0")?.querySelector("[data-widget='3']")).not.toBeNull();
  // Read as "widget" where it sits: the glyph is hidden.
  expect(box("0.0")?.textContent).toContain('"Ti◆widgettle"');
  // Between the paragraphs: in the document's content, not in either paragraph.
  const between = structure()?.querySelector("[data-widget='19']");
  expect(between?.closest("[data-path]")?.getAttribute("data-path")).toBe("");
  const badge = box("1")?.firstElementChild?.querySelector("[data-decorations]");
  expect(badge?.querySelector("[aria-hidden='true']")?.textContent).toBe("◇ 1");
  expect(badge?.querySelector(".sr-only")?.textContent).toBe("1 decoration");

  box("1")?.click();
  const section = await until(() => decorationsPane()?.querySelector("section"));
  expect(section.textContent).toContain("attributes");
  expect(section.textContent).toContain('class="para"');

  // A selection-only change: the node selection's own decoration appears.
  const paragraph = editor.state.doc.nodeAt(19);
  if (!paragraph) throw new Error("No paragraph");
  editor.dispatch({ selection: GardSelection.node(19, paragraph) });
  await until(() => box("2")?.firstElementChild?.querySelector("[data-decorations]"));

  // Off: nothing more is asked.
  toggle.click();
  await until(() => !structure()?.querySelector("[data-widget]"));
  const before = asked;
  editor.dispatch({ selection: { anchor: 2 } });
  await settled();
  expect(asked).toBe(before);
});

it("shows a widget in an empty node, and the document's own decorations in the pane", async () => {
  // An empty paragraph 0–2, "<p>Hi</p>" 2–6.
  const placeholder = () =>
    Decoration.Point.set([
      [Decoration.Point.widget(marker.of("empty")), 1],
      [Decoration.Point.attributes({ class: "end" }), 6],
    ]);
  live.wg = Wordgard.create({
    parent: document.body,
    doc: "<p></p><p>Hi</p>",
    config: [
      basicSchema(),
      Decoration.Point.source.of(placeholder),
      wordgardDevtools({ name: "e" }),
    ],
  });
  localStorage.setItem("wordgard-devtools:structure-decorations", "true");
  live.mounted = mountDevtools();
  await live.mounted.ready;
  (await until(() => tab("Structure"))).click();
  await until(() => box("0")?.querySelector("[data-widget='1']"));
  const section = await until(() => decorationsPane()?.querySelector("section"));
  expect(section.getAttribute("aria-label")).toBe("On the document");
  expect(section.textContent).toContain("applies to no node");
});

it("marks the part of a text a range decorates, lists every decoration, and steps through them", async () => {
  // "Alpha " 8–14 and "Beta" 20–24: "ph" and "eta".
  const ranges = () =>
    Decoration.Range.set([
      [Decoration.Range.wrapper("mark", {}), 10, 12],
      [Decoration.Range.attribute("data-r", "1"), 21, 24],
    ]);
  live.wg = Wordgard.create({
    parent: document.body,
    doc,
    config: [basicSchema(), Decoration.Range.source.of(ranges), wordgardDevtools({ name: "r" })],
  });
  localStorage.setItem("wordgard-devtools:structure-decorations", "true");
  live.mounted = mountDevtools();
  await live.mounted.ready;
  (await until(() => tab("Structure"))).click();

  // On the text it covers in part: a badge, and its characters marked.
  const alpha = await until(() => box("1.0")?.querySelector("[data-decorated]") && box("1.0"));
  expect(alpha.querySelector("[data-decorated]")?.textContent).toBe("ph");
  expect(alpha.querySelector("[data-decorations]")).not.toBeNull();
  expect(box("2.0")?.querySelector("[data-decorated]")?.textContent).toBe("eta");

  // Stepping: from no selection, the first; on to the next; around.
  const selectedPath = () =>
    structure()?.querySelector("[aria-selected='true']")?.getAttribute("data-path");
  const step = (label: string) =>
    shadow().querySelector<HTMLButtonElement>(`[aria-label='${label}']`)?.click();
  step("Next node with decorations");
  await until(() => selectedPath() == "1.0");
  expect(shadow().textContent).toContain("1/2");
  step("Next node with decorations");
  await until(() => selectedPath() == "2.0");
  step("Next node with decorations");
  await until(() => selectedPath() == "1.0");
  step("Previous node with decorations");
  await until(() => selectedPath() == "2.0");

  // The list: by source, each decoration a way to its node.
  shadow().querySelector<HTMLButtonElement>("[aria-label^='2 decorations, from']")?.click();
  const list = await until(() =>
    shadow().querySelector<HTMLElement>("[data-slot='popover-content']")
  );
  // Numbered across kinds: the node selection's point source is #1.
  expect(list.textContent).toContain("Range source #2 (ranges)");
  const row = [...list.querySelectorAll("button")].find((b) =>
    b.textContent?.startsWith("range wrapper10–12")
  );
  expect(row?.textContent).toContain("on Text");
  row?.click();
  await until(() => selectedPath() == "1.0");
  await until(() => !shadow().querySelector("[data-slot='popover-content']"));
});

it("marks a decorated part within a long text's preview", async () => {
  // One text of 250 characters, 1–251: a range in its preview, another past it.
  const long = "x".repeat(10) + "HIT" + "y".repeat(237);
  const ranges = () =>
    Decoration.Range.set([
      [Decoration.Range.wrapper("mark", {}), 11, 14],
      [Decoration.Range.wrapper("mark", {}), 200, 210],
    ]);
  live.wg = Wordgard.create({
    parent: document.body,
    doc: `<p>${long}</p>`,
    config: [basicSchema(), Decoration.Range.source.of(ranges), wordgardDevtools({ name: "l" })],
  });
  localStorage.setItem("wordgard-devtools:structure-decorations", "true");
  live.mounted = mountDevtools();
  await live.mounted.ready;
  (await until(() => tab("Structure"))).click();
  const text = await until(() => box("0.0")?.querySelector("[data-decorated]") && box("0.0"));
  expect([...text.querySelectorAll("[data-decorated]")].map((e) => e.textContent)).toEqual(["HIT"]);
  expect(text.textContent).toContain('y…"');
});

it("says in the badge's and the widget's tooltips that they are decorations", async () => {
  const ranges = () => Decoration.Range.set([[Decoration.Range.attribute("data-r", "1"), 10, 12]]);
  live.wg = Wordgard.create({
    parent: document.body,
    doc,
    config: [
      basicSchema(),
      Decoration.Point.source.of(highlights),
      Decoration.Range.source.of(ranges),
      wordgardDevtools({ name: "t" }),
    ],
  });
  localStorage.setItem("wordgard-devtools:structure-decorations", "true");
  live.mounted = mountDevtools();
  await live.mounted.ready;
  (await until(() => tab("Structure"))).click();
  const tooltip = async (target: Element) => {
    await userEvent.hover(target);
    return (await until(() => shadow().querySelector("[data-slot='tooltip-content']"))).textContent;
  };
  const badge = await until(() => box("1.0")?.querySelector("[data-decorations]"));
  expect(await tooltip(badge)).toMatch(/^Decoration on this node/);
  await userEvent.unhover(badge);
  await until(() => !shadow().querySelector("[data-slot='tooltip-content']"));
  const widget = await until(() => structure()?.querySelector("[data-widget='3']"));
  expect(await tooltip(widget)).toMatch(/^Widget decoration at 3/);
});

it("shows the decorations in their own panel, closed with its button or Escape, which turns them off", async () => {
  await setup();
  await showStructure();
  const toggle = await until(() =>
    [...shadow().querySelectorAll<HTMLButtonElement>("button")].find(
      (b) => b.textContent == "Decorations"
    )
  );
  // Each panel has its bar with a label.
  const tabPanel = toggle.closest("[role='tabpanel']");
  const headings = () => [...(tabPanel?.querySelectorAll("h3") ?? [])].map((h) => h.textContent);
  expect(headings()).toEqual(["Structure", "Node"]);
  expect(toggle.querySelector("svg")).toBeNull();

  toggle.click();
  await until(() => decorationsPane());
  expect(toggle.getAttribute("aria-pressed")).toBe("true");
  // The decorations' split: its content (the document's and the node's split) and its pane.
  expect(panels()).toBe(4);
  // On: a check, besides the gradient.
  expect(toggle.querySelector("svg")).not.toBeNull();
  expect(getComputedStyle(toggle).backgroundImage).toContain("linear-gradient");
  expect(headings()).toContain("Decorations");

  decorationsPane()
    ?.querySelector<HTMLButtonElement>("[aria-label='Close the decorations']")
    ?.click();
  await until(() => !decorationsPane());
  expect(toggle.getAttribute("aria-pressed")).toBe("false");
  expect(shadow().activeElement).toBe(toggle);
  expect(panels()).toBe(3);

  toggle.click();
  const opened = await until(() => decorationsPane());
  opened.querySelector<HTMLButtonElement>("[aria-label='Close the decorations']")?.focus();
  // The first Escape closes the button's tooltip (focus shows it), the next the panel.
  await userEvent.keyboard("{Escape}");
  await userEvent.keyboard("{Escape}");
  await until(() => !decorationsPane());
  expect(toggle.getAttribute("aria-pressed")).toBe("false");
});
