import { vi } from "vitest";
import { Decoration, Wordgard } from "wordgard/editor";
import { basicSchema } from "wordgard/schema";
import { GardState } from "wordgard/state";
import { wordgardDevtools } from "@stesura/wordgard-dev-tools";
import { mountDevtools, type MountedDevtools } from "../../../index.ts";
import { shadow, tab, until } from "../../../__tests__/helpers.ts";

let wg: Wordgard | null = null;

let mounted: MountedDevtools | null = null;

export const tree = () =>
  shadow().querySelector<HTMLElement>("[role='tree'][aria-label='Extensions']");

/** A row by its label: its text starts with it (an array's value may name others). */
export const row = (text: string) =>
  [...(tree()?.querySelectorAll<HTMLElement>("[data-extension]") ?? [])].find((element) =>
    element.textContent?.startsWith(text)
  );

/** A top-level row whose text starts with `text`: by facet, a facet's heading, not a value. */
export const heading = (text: string) =>
  [...(tree()?.querySelectorAll<HTMLElement>("[data-extension][aria-level='1']") ?? [])].find(
    (element) => element.textContent?.startsWith(text)
  );

export const pane = () => shadow().querySelector<HTMLElement>("[aria-label='Extension']");

export const count = GardState.Field.define<number>({ create: () => 1, update: (v) => v });

export const slot = GardState.Compartment.define();

/** A facet a precedence reorders: its first value, at low, goes last. */
export const steps = GardState.Facet.define<string>({ name: "steps" });

const marks = () => Decoration.Point.set([[Decoration.Point.attributes({ class: "mark" }), 0]]);

export const setup = async () => {
  const editor = Wordgard.create({
    parent: document.body,
    doc: "<p>Alpha</p>",
    // First: the tree draws only the rows in view.
    config: [
      count,
      slot.of(GardState.readOnly.of(false)),
      Decoration.Point.source.of(marks),
      basicSchema(),
      GardState.prec.low(steps.of("e")),
      ["a", "b", "c", "d"].map((step) => steps.of(step)),
      wordgardDevtools({ name: "x", fields: { count } }),
    ],
  });
  wg = editor;
  localStorage.setItem(
    "wordgard-devtools:dock",
    JSON.stringify({ side: "bottom", size: 640, collapsed: false })
  );
  mounted = mountDevtools();
  await mounted.ready;
  (await until(() => tab("Extensions"))).click();
  await until(() => row("count"));
  return editor;
};

export const keysButton = () =>
  shadow().querySelector<HTMLButtonElement>("button[aria-label='Key bindings']");

export const keysPane = () =>
  shadow().querySelector<HTMLElement>("aside[aria-label='Key bindings']");

export const cleanup = () => {
  mounted?.unmount();
  mounted = null;
  wg?.dom.remove();
  wg = null;
  localStorage.clear();
  vi.restoreAllMocks();
};
