import { expect, vi } from "vitest";
import { Decoration, Widget, Wordgard } from "wordgard/editor";
import { basicSchema } from "wordgard/schema";
import { wordgardDevtools } from "@stesura/wordgard-dev-tools";
import {
  inPageTransport,
  mountDevtools,
  type MountedDevtools,
  type Transport,
} from "../../../index.ts";
import { shadow, tab, until } from "../../../__tests__/helpers.ts";

export const live: { wg: Wordgard | null; mounted: MountedDevtools | null } = {
  wg: null,
  mounted: null,
};

// Heading 0–7 ("Title" 1–6), Paragraph 7–19 ("Alpha " 8–14, "bold" 14–18), Paragraph 19–25.
export const doc = "<h1>Title</h1><p>Alpha <strong>bold</strong></p><p>Beta</p>";

export const structure = () =>
  shadow().querySelector<HTMLElement>("[aria-label='Document structure']");

export const box = (path: string) =>
  structure()?.querySelector<HTMLElement>(`[data-path='${path}']`);

export const pane = () =>
  shadow().querySelector<HTMLElement>(
    "[data-slot='tabs-content']:not([hidden]) [aria-label='Node']"
  );

/**
 * The Structure's resizable panels: a closed pane takes its panel with it, not only its content.
 */
export const panels = () =>
  structure()?.closest("[role='tabpanel']")?.querySelectorAll("[data-slot='resizable-panel']")
    .length ?? 0;

export const decorationsPane = () =>
  shadow().querySelector<HTMLElement>(
    "[data-slot='tabs-content']:not([hidden]) aside[aria-label='Decorations']"
  );

/** The in-page transport, counting `structure` and `scrollIntoView` requests. */
export const counting = () => {
  const inner = inPageTransport();
  const counts = { structure: 0, scrollIntoView: 0 };
  const transport: Transport = {
    send: (request) => {
      if (request.type == "structure") counts.structure++;
      if (request.type == "scrollIntoView") counts.scrollIntoView++;
      return inner.send(request);
    },
    onPush: (listener) => inner.onPush(listener),
  };
  return { transport, counts };
};

export const setup = async (transport?: Transport) => {
  const editor = Wordgard.create({
    parent: document.body,
    doc,
    config: [basicSchema(), wordgardDevtools({ name: "s" })],
  });
  live.wg = editor;
  live.mounted = mountDevtools({ transport });
  await live.mounted.ready;
  await until(() => box("1"));
  return editor;
};

export const showStructure = async () => {
  (await until(() => tab("Structure"))).click();
  return until(() => box("1.1"));
};

export const searchBox = () =>
  shadow().querySelector<HTMLInputElement>("[aria-label='Search the structure']");

export const overlay = () =>
  document.querySelector("[data-wordgard-devtools-overlay]")?.textContent;

export const tabStops = () => [...(structure()?.querySelectorAll("[tabindex='0']") ?? [])];

export const menuItem = (text: string) =>
  [...shadow().querySelectorAll<HTMLElement>("[role='menuitem']")].find(
    (element) => element.textContent?.trim() == text
  );

/** The item at `path` is focused and selected, and the tree's one tab stop. */
export const focusedAt = async (path: string) => {
  await until(
    () => shadow().activeElement == box(path) && box(path)?.getAttribute("aria-selected") == "true"
  );
  expect(tabStops()).toEqual([box(path)]);
};

// In the Structure tab's panel: the State has buttons of the same names.
export const structureButton = (label: string) =>
  structure()
    ?.closest("[role='tabpanel']")
    ?.querySelector<HTMLButtonElement>(`[aria-label='${label}']`);

export const marker = Widget.define<string>({ render: (value) => document.createTextNode(value) });

export const highlights = () =>
  Decoration.Point.set([
    // In "Title", at offset 2.
    [Decoration.Point.widget(marker.of("in text")), 3],
    [Decoration.Point.attributes({ class: "para" }), 7],
    // Between the paragraphs.
    [Decoration.Point.widget(marker.of("between")), 19],
  ]);

export const cleanup = () => {
  live.mounted?.unmount();
  live.mounted = null;
  live.wg?.dom.remove();
  live.wg = null;
  localStorage.clear();
  vi.restoreAllMocks();
};
