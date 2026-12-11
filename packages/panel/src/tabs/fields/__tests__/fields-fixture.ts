import { expect, vi } from "vitest";
import { userEvent } from "vitest/browser";
import { Wordgard } from "wordgard/editor";
import { history } from "wordgard/history";
import { basicSchema } from "wordgard/schema";
import { RangeSet } from "wordgard/set";
import { GardState, Transaction } from "wordgard/state";
import { wordgardDevtools } from "@stesura/wordgard-dev-tools";
import { mountDevtools, type MountedDevtools } from "../../../index.ts";
import { shadow, tab, until } from "../../../__tests__/helpers.ts";

export const live: { wg: Wordgard | null; mounted: MountedDevtools | null } = {
  wg: null,
  mounted: null,
};

// By its name, without the Log tab's "(recording)" for screen readers.
export const button = (text: string) =>
  [...shadow().querySelectorAll<HTMLButtonElement>("button")].find(
    (element) => element.textContent?.trim() == text
  );

export const row = (name: string) =>
  shadow().querySelector<HTMLElement>(`[aria-label='State fields'] [data-field='${name}']`);

export const pane = () => shadow().querySelector<HTMLElement>("[aria-label='Field']");

const editorId = () => [...(window.__WORDGARD_DEVTOOLS__?.editors.values() ?? [])][0]?.id ?? 0;

/** Waits until the page tracks the editor's field changes (the panel no longer shows it). */
const isTracking = async () => {
  const reply = await window.__WORDGARD_DEVTOOLS__?.agent?.request({
    type: "fields",
    id: editorId(),
  });
  return Boolean(reply?.ok && reply.value.tracking);
};

export const tracking = (on = true) => until(async () => (await isTracking()) == on);

export const bump = Transaction.Effect.define<number>();

export const counter = GardState.Field.define<number>({
  create: () => 0,
  update: (value, tr) => tr.effects.reduce((v, e) => (e.is(bump) ? v + e.value : v), value),
});

export const setup = async () => {
  const editor = Wordgard.create({
    parent: document.body,
    doc: "<p>Hi</p>",
    config: [
      basicSchema(),
      history(),
      counter,
      wordgardDevtools({ name: "f", fields: { counter } }),
    ],
  });
  live.wg = editor;
  localStorage.setItem(
    "wordgard-devtools:dock",
    JSON.stringify({ side: "bottom", size: 640, collapsed: false })
  );
  live.mounted = mountDevtools();
  await live.mounted.ready;
  (await until(() => tab("Fields"))).click();
  await until(() => row("counter"));
  return editor;
};

// A comment field that forgets to map its set.
type Note = RangeSet.Value & { text: string };

const note = (text: string): Note => ({
  text,
  inclusiveStart: false,
  inclusiveEnd: false,
  eq: (other) => "text" in other && other.text == text,
});

export const notes = GardState.Field.define<RangeSet<Note>>({
  create: () => RangeSet.create([[note("hi"), 1, 3]]),
  update: (set) => set,
});

export const list = () => shadow().querySelector<HTMLElement>("[aria-label='State fields']");

export const active = () => shadow().activeElement;

export const selectedField = () =>
  list()?.querySelector("[aria-selected='true']")?.getAttribute("data-field");

export const historyTree = () =>
  pane()?.querySelector<HTMLElement>("[role='tree'][aria-label='History']");

export const changes = () => [
  ...(historyTree()?.querySelectorAll<HTMLElement>("[role='treeitem']") ?? []),
];

export const spyLog = () => {
  const logged: unknown[][] = [];
  vi.spyOn(console, "log").mockImplementation((...args: unknown[]) => {
    logged.push(args);
  });
  return logged;
};

// Down from the selected field (the list focused) until it's `name`'s.
export const selectByKeys = async (name: string) => {
  for (let i = 0; i < 10 && selectedField() != name; i++) await userEvent.keyboard("{ArrowDown}");
  expect(selectedField()).toBe(name);
};

export const record = async () => {
  (await until(() => tab("Log"))).click();
  (await until(() => button("Record"))).click();
  await until(() => button("Pause"));
  (await until(() => tab("Fields"))).click();
};

export const cleanup = () => {
  live.mounted?.unmount();
  live.mounted = null;
  live.wg?.dom.remove();
  live.wg = null;
  localStorage.clear();
  vi.restoreAllMocks();
};
