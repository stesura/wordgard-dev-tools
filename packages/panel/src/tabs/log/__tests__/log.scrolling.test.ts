import { afterEach, expect, it } from "vitest";
import { page, userEvent } from "vitest/browser";
import { ROW } from "../log-rows.tsx";
import { settled, shadow, until } from "../../../__tests__/helpers.ts";
import {
  rows,
  setup,
  type,
  record,
  drawnRow,
  newestDrawn,
  oldestDrawn,
  inView,
  followed,
  recordMany,
  slowly,
  valueOf,
  cleanup,
} from "./log-fixture.ts";

afterEach(cleanup);

it("follows new rows while scrolled to the bottom, and stays put once scrolled up", async () => {
  const editor = await setup();
  const scroller = await recordMany(editor, 80);
  await followed(scroller);
  const newest = newestDrawn();

  const scrolled = new Promise((resolve) =>
    scroller.addEventListener("scroll", resolve, { once: true })
  );
  scroller.scrollTop = 0;
  await scrolled;
  for (let n = 0; n < 5; n++) type(editor, "y");
  await until(() => scroller.scrollHeight >= 86 * ROW);
  await settled();
  expect(scroller.scrollTop).toBe(0);
  const oldest = drawnRow(oldestDrawn());
  expect(oldest && inView(oldest, scroller)).toBe(true);
  expect(drawnRow(newest + 5)).toBeNull();
});

it("scrolls the row the keyboard selects into view, below the header", async () => {
  const editor = await setup();
  const scroller = await recordMany(editor, 80);
  await followed(scroller);
  const newest = newestDrawn();
  scroller.scrollTop = 0;
  await until(() => drawnRow(newest) == null);
  const oldest = oldestDrawn();
  await userEvent.click(await until(() => drawnRow(oldest)));
  await userEvent.keyboard("{End}");
  const last = await until(() => drawnRow(newest));
  await until(() => last.getAttribute("aria-selected") == "true" && inView(last, scroller));
  await userEvent.keyboard("{Home}");
  const first = await until(() => drawnRow(oldest));
  await until(() => first.getAttribute("aria-selected") == "true" && inView(first, scroller));
  expect(scroller.scrollTop).toBe(0);
});

it("marks a slow timing by more than its colour: a sign, bold, and read as slow", async () => {
  const editor = await setup();
  await record();
  type(editor, "a");
  editor.flush();
  slowly(() => {
    type(editor, "b");
    editor.flush();
  });
  await until(() => rows().length == 2 && rows()[1]?.querySelector("[data-flush]"));
  const [fast, slow] = rows();
  if (!fast || !slow) throw new Error("No rows");
  const [dispatch, flush] = [...slow.children].slice(-2);
  if (!(dispatch instanceof HTMLElement) || !(flush instanceof HTMLElement))
    throw new Error("No timings");
  for (const cell of [dispatch, flush]) {
    expect(cell.querySelector("svg[aria-hidden='true']")).not.toBeNull();
    expect(cell.textContent).toContain(", slow");
    const value = cell.querySelector<HTMLElement>(".font-semibold");
    expect(value && getComputedStyle(value).fontWeight).toBe("600");
  }
  // Its name replaces its content.
  expect(flush.getAttribute("aria-label")).toMatch(/^\d+\.\d ms, slow, Flush #\d+$/);
  expect(fast.querySelector("svg")).toBeNull();
  expect(fast.textContent).not.toContain("slow");
  expect(fast.querySelector("[data-flush]")?.getAttribute("aria-label")).not.toContain("slow");

  slow.click();
  const shown = await until(() => valueOf("flush")?.querySelector("svg") && valueOf("dispatch"));
  for (const value of [shown, valueOf("flush")]) {
    expect(value?.querySelector("svg[aria-hidden='true']")).not.toBeNull();
    expect(value?.textContent).toMatch(/\d ms, slow/);
  }
  fast.click();
  await until(() => !valueOf("dispatch")?.textContent?.includes("slow"));
  expect(valueOf("flush")?.querySelector("svg")).toBeNull();
});

it("marks the selected bar in the timeline below it, not by its shade alone", async () => {
  const editor = await setup();
  await record();
  type(editor, "a");
  type(editor, "b");
  await until(() => rows().length == 2);
  const markers = () =>
    [...shadow().querySelectorAll("[data-selected-marker]")].map((marker) =>
      marker.parentElement?.getAttribute("data-bar")
    );
  expect(markers()).toEqual([]);
  rows()[1]?.click();
  await until(() => markers().length == 1);
  expect(markers()).toEqual([rows()[1]?.getAttribute("data-index")]);
  const marker = shadow().querySelector("[data-selected-marker]");
  // A border, which forced colours keep.
  expect(marker && getComputedStyle(marker).borderTopWidth).toBe("2px");
});

it("wraps its toolbar when narrow: the recording settings under the rest, the count unbroken", async () => {
  const { innerWidth: width, innerHeight: height } = window;
  await setup();
  const record = await until(() =>
    [...shadow().querySelectorAll("button")].find((b) => b.textContent?.trim() == "Record")
  );
  const strip = record.parentElement;
  const find = (text: string) =>
    until(() =>
      [...(strip?.querySelectorAll("button, label, span") ?? [])].find(
        (element) => element.textContent?.trim() == text
      )
    );
  const count = await until(() => strip?.querySelector("[aria-live]"));
  const decorations = await find("Decorations");
  const focus = await find("record focus");
  const rect = (element: Element) => element.getBoundingClientRect();
  try {
    await page.viewport(1100, height);
    await until(() => rect(focus).top < rect(record).bottom);
    await page.viewport(560, height);
    await until(() => rect(focus).top >= rect(record).bottom);
    expect(rect(decorations).top).toBeLessThan(rect(record).bottom);
    // On one line, and at the right of its own.
    expect(rect(count).height).toBeLessThan(20);
    expect(Math.round(rect(focus).right)).toBeGreaterThan(
      Math.round(rect(strip ?? focus).right) - 40
    );
    await page.viewport(340, height);
    expect(rect(count).height).toBeLessThan(20);
  } finally {
    await page.viewport(width, height);
  }
});
