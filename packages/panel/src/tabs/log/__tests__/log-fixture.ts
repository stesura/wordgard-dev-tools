import { vi } from "vitest";
import { Leaf } from "wordgard/doc";
import { Wordgard } from "wordgard/editor";
import { Transaction } from "wordgard/state";
import { basicSchema } from "wordgard/schema";
import { wordgardDevtools, type RequestType } from "@stesura/wordgard-dev-tools";
import {
  inPageTransport,
  mountDevtools,
  type MountedDevtools,
  type Transport,
} from "../../../index.ts";
// The rows' height, and the sticky column header's.
import { ROW } from "../log-rows.tsx";
import { shadow, tab, until } from "../../../__tests__/helpers.ts";

export const live: { wg: Wordgard | null; mounted: MountedDevtools | null } = {
  wg: null,
  mounted: null,
};

export const doc = "<h1>Title</h1><p>Alpha</p>";

// By its name, without the Log tab's "(recording)" for screen readers.
export const button = (text: string) =>
  [...shadow().querySelectorAll<HTMLButtonElement>("button")].find(
    (element) => element.textContent?.trim() == text
  );

export const list = () =>
  shadow().querySelector<HTMLElement>("[role='listbox'][aria-label='Transactions']");

export const rows = () => [...(list()?.querySelectorAll<HTMLElement>("[role='option']") ?? [])];

export const pane = () => shadow().querySelector<HTMLElement>("[aria-label='Transaction']");

/** The in-page transport, keeping the requests sent: their type, and `from` for `log`. */
export const recordingTransport = () => {
  const inner = inPageTransport();
  const sent: { type: RequestType; from?: number }[] = [];
  const transport: Transport = {
    send: (request) => {
      sent.push({ type: request.type, from: "from" in request ? request.from : undefined });
      return inner.send(request);
    },
    onPush: (listener) => inner.onPush(listener),
  };
  return { transport, sent };
};

export const setup = async (transport?: Transport) => {
  const editor = Wordgard.create({
    parent: document.body,
    doc,
    config: [basicSchema(), wordgardDevtools({ name: "l" })],
  });
  live.wg = editor;
  // Tall enough for the list above the entry pane.
  localStorage.setItem(
    "wordgard-devtools:dock",
    JSON.stringify({ side: "bottom", size: 640, collapsed: false })
  );
  live.mounted = mountDevtools({ transport });
  await live.mounted.ready;
  (await until(() => tab("Log"))).click();
  await until(() => shadow().textContent?.includes("Not recording"));
  return editor;
};

export const type = (editor: Wordgard, text: string) =>
  editor.dispatch({ changes: { from: 1, insert: [Leaf.text(text)] }, userEvent: "input.type" });

export const note = Transaction.Annotation.define<string>();

export const record = async () => {
  (await until(() => button("Record"))).click();
  await until(() => button("Pause"));
};

/** The rows' indices, in the order shown. */
export const order = () => rows().map((row) => Number(row.getAttribute("data-index")));

export const menuItem = (text: string) =>
  [...shadow().querySelectorAll<HTMLElement>("[role='menuitem']")].find(
    (element) => element.textContent?.trim() == text
  );

export const openMenu = async (element: HTMLElement) => {
  await until(() => !shadow().querySelector("[role='menu']"));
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

// The Log's scroller: the list and its sticky column header scroll in it.
const logScroller = () => {
  let element = list()?.parentElement ?? null;
  while (element && getComputedStyle(element).overflowY != "auto") element = element.parentElement;
  return element;
};

export const drawnRow = (index: number) =>
  list()?.querySelector<HTMLElement>(`[data-index='${index}']`) ?? null;

// Row indices count across the page's whole log, and the log may hold more than the test's rows.
const drawnIndices = () =>
  [...(list()?.querySelectorAll("[data-index]") ?? [])].map((row) =>
    Number(row.getAttribute("data-index"))
  );

export const newestDrawn = () => Math.max(...drawnIndices());

export const oldestDrawn = () => Math.min(...drawnIndices());

// Below the sticky header and above the scroller's bottom.
export const inView = (row: HTMLElement, scroller: HTMLElement) => {
  const shown = row.getBoundingClientRect();
  const view = scroller.getBoundingClientRect();
  return shown.top >= view.top + ROW - 0.5 && shown.bottom <= view.bottom + 0.5;
};

// Following scrolls to the bottom; its scroll event comes a frame later.
export const followed = async (scroller: HTMLElement) => {
  await until(
    () => Math.abs(scroller.scrollTop + scroller.clientHeight - scroller.scrollHeight) <= 1
  );
  for (let n = 0; n < 2; n++) await new Promise((resolve) => requestAnimationFrame(resolve));
};

export const recordMany = async (editor: Wordgard, count: number) => {
  (await until(() => button("Record"))).click();
  await until(() => button("Pause"));
  for (let n = 0; n < count; n++) type(editor, "x");
  const scroller = await until(logScroller);
  await until(() => scroller.scrollHeight >= (count + 1) * ROW);
  return scroller;
};

/** Runs `run` with every clock reading 20 ms on from the last: what it times is slow. */
export const slowly = (run: () => void) => {
  let now = performance.now();
  const clock = vi.spyOn(performance, "now").mockImplementation(() => (now += 20));
  try {
    run();
  } finally {
    clock.mockRestore();
  }
};

export const valueOf = (label: string) =>
  [...(pane()?.querySelectorAll<HTMLElement>("[data-value]") ?? [])].find(
    (value) => value.previousElementSibling?.textContent == label
  );

export const cleanup = () => {
  live.mounted?.unmount();
  live.mounted = null;
  live.wg?.dom.remove();
  live.wg = null;
  localStorage.clear();
};
