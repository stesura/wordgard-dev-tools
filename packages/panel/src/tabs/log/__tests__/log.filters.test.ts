import { afterEach, expect, it } from "vitest";
import { userEvent } from "vitest/browser";
import { Wordgard } from "wordgard/editor";
import { shadow, until } from "../../../__tests__/helpers.ts";
import {
  button,
  rows,
  pane,
  setup,
  type,
  note,
  record,
  order,
  cleanup,
  live,
} from "./log-fixture.ts";

afterEach(cleanup);

it("disables the filters while there are no transactions", async () => {
  const editor = await setup();
  const bar = await until(() =>
    shadow().querySelector<HTMLElement>("[role='group'][aria-label='Filters']")
  );
  // The guide's button stays enabled.
  const filters = () =>
    bar.querySelectorAll<HTMLButtonElement>("button:not([aria-label='About the filters'])");
  expect([...filters()].every((b) => b.disabled || b.hasAttribute("data-disabled"))).toBe(true);
  await record();
  type(editor, "a");
  await until(() => rows().length == 1);
  await until(() => [...filters()].every((b) => !b.disabled));
});

it("counts every annotation in the table, as the entry does", async () => {
  const editor = await setup();
  await record();
  type(editor, "a");
  const row = await until(() => rows()[0]);
  // The time stamp and the user event.
  expect(row.children[5]?.textContent).toBe("2");
  row.click();
  await until(() => pane()?.textContent?.includes("Annotations (2)"));
});

it("filters by user event, what changed and annotation", async () => {
  const editor = await setup();
  await record();
  type(editor, "a");
  editor.dispatch({ selection: { anchor: 2 }, userEvent: "select.pointer" });
  editor.dispatch({ selection: { anchor: 1 }, annotations: note.of("n") });
  await until(() => rows().length == 3);

  // What changed: every flag on at first; one switched off hides the rows that only have it.
  const changed = () => [
    ...shadow().querySelectorAll<HTMLButtonElement>("[aria-label='Filter by what changed'] button"),
  ];
  expect(changed().map((b) => b.textContent)).toEqual(["doc", "sel", "focus", "app"]);
  expect(changed().map((b) => b.getAttribute("aria-pressed"))).toEqual([
    "true",
    "true",
    "true",
    "true",
  ]);
  changed()
    .find((b) => b.textContent == "sel")
    ?.click();
  await until(() => order().join() == "0");
  changed()
    .find((b) => b.textContent == "sel")
    ?.click();
  changed()
    .find((b) => b.textContent == "doc")
    ?.click();
  await until(() => order().join() == "1,2");

  // A custom annotation, listed by its number.
  const annotation = await until(() =>
    [
      ...shadow().querySelectorAll<HTMLButtonElement>("[aria-label='Filter by annotation'] button"),
    ].find((b) => b.textContent?.startsWith("annotation #"))
  );
  annotation.click();
  await until(() => order().join() == "2");
  expect(shadow().textContent).toContain("1 of 3 transactions");
  button("Clear filters")?.click();
  await until(() => rows().length == 3);

  // User events: a checkbox each, all ticked at first.
  const trigger = await until(() =>
    shadow().querySelector<HTMLElement>("[aria-label='Filter by user event']")
  );
  expect(trigger.textContent).toContain("all");
  trigger.click();
  // Base UI's checkboxes: role="checkbox", aria-checked "true", "false" or "mixed".
  const box = (text: string) =>
    [...shadow().querySelectorAll("label")]
      .find((l) => l.textContent == text)
      ?.querySelector<HTMLElement>("[role='checkbox']");
  const all = await until(() => box("All"));
  expect(
    [...shadow().querySelectorAll("[aria-label='User events'] label")].map((l) => l.textContent)
  ).toEqual(["input.type", "select.pointer", "none"]);
  (await until(() => box("input.type"))).click();
  await until(() => order().join() == "1,2");
  expect(all.getAttribute("aria-checked")).toBe("mixed");
  expect(trigger.textContent).toContain("2 of 3");
  // Some unticked: All ticks them all.
  all.click();
  await until(() => rows().length == 3);
  expect(all.getAttribute("aria-checked")).toBe("true");
  // All ticked: All unticks them all.
  all.click();
  await until(() => rows().length == 0);
  expect(trigger.textContent).toContain("none");
  (await until(() => box("select.pointer"))).click();
  await until(() => order().join() == "1");
  expect(trigger.textContent).toContain("select.pointer");
});

it("sorts by a column, ascending then descending", async () => {
  const editor = await setup();
  await record();
  type(editor, "a");
  editor.dispatch({ selection: { anchor: 2 }, annotations: note.of("n") });
  editor.dispatch({ selection: { anchor: 1 } });
  await until(() => rows().length == 3);
  const sortBy = (label: string) =>
    shadow().querySelector<HTMLButtonElement>(`[aria-label='Sort by ${label}']`);
  sortBy("index")?.click();
  await until(() => order().join() == "2,1,0");
  sortBy("annotations")?.click();
  // Ascending, ties in log order: 2 has only the time stamp.
  await until(() => order().join() == "2,0,1");
  sortBy("annotations")?.click();
  await until(() => order().join() == "0,1,2");
});

it("sorts by user event (none last either way) and by what changed", async () => {
  const editor = await setup();
  await record();
  type(editor, "a");
  editor.dispatch({ selection: { anchor: 1 }, userEvent: "delete" });
  editor.dispatch({ selection: { anchor: 2 } });
  await until(() => rows().length == 3);
  const sortBy = (label: string) =>
    shadow().querySelector<HTMLButtonElement>(`[aria-label='Sort by ${label}']`);
  sortBy("user event")?.click();
  await until(() => order().join() == "1,0,2");
  sortBy("user event")?.click();
  await until(() => order().join() == "0,1,2");
  // Ascending: selection only, then document and selection.
  sortBy("changed")?.click();
  await until(() => order().join() == "1,2,0");
});

it("skips select.pointer transactions when its box is unticked, and remembers it", async () => {
  const editor = await setup();
  await record();
  const box = await until(() =>
    [...shadow().querySelectorAll("label")]
      .find((l) => l.textContent?.includes("record select.pointer"))
      ?.querySelector<HTMLElement>("[role='checkbox']")
  );
  expect(box.getAttribute("aria-checked")).toBe("true");
  box.click();
  await until(() => localStorage.getItem("wordgard-devtools:log-select-pointer") == "false");
  editor.dispatch({ selection: { anchor: 2 }, userEvent: "select.pointer" });
  type(editor, "a");
  await until(() => rows().length == 1);
  expect(rows()[0]?.textContent).toContain("input.type");
});

it("flags focus changes, and hides them with their filter", async () => {
  const editor = await setup();
  await record();
  editor.dispatch({ annotations: Wordgard.isFocusChange.of(false) });
  type(editor, "a");
  await until(() => rows().length == 2);
  expect(rows()[0]?.textContent).toContain("focus");
  [...shadow().querySelectorAll<HTMLButtonElement>("[aria-label='Filter by what changed'] button")]
    .find((b) => b.textContent == "focus")
    ?.click();
  await until(() => order().join() == "1");
});

it("skips focus changes when its box is unticked, and remembers it", async () => {
  const editor = await setup();
  await record();
  const box = await until(() =>
    [...shadow().querySelectorAll("label")]
      .find((l) => l.textContent?.includes("record focus"))
      ?.querySelector<HTMLElement>("[role='checkbox']")
  );
  expect(box.getAttribute("aria-checked")).toBe("true");
  box.click();
  await until(() => localStorage.getItem("wordgard-devtools:log-focus-changes") == "false");
  editor.dispatch({ annotations: Wordgard.isFocusChange.of(false) });
  type(editor, "a");
  await until(() => rows().length == 1);
  expect(rows()[0]?.textContent).toContain("input.type");
});

it("reads the saved select.pointer setting back, and records with it", async () => {
  localStorage.setItem("wordgard-devtools:log-select-pointer", "false");
  const editor = await setup();
  const box = await until(() =>
    [...shadow().querySelectorAll("label")]
      .find((l) => l.textContent?.includes("record select.pointer"))
      ?.querySelector<HTMLElement>("[role='checkbox']")
  );
  expect(box.getAttribute("aria-checked")).toBe("false");
  await record();
  editor.dispatch({ selection: { anchor: 2 }, userEvent: "select.pointer" });
  type(editor, "a");
  await until(() => rows().length == 1);
  expect(rows()[0]?.textContent).toContain("input.type");
});

it("shows the what-changed toggles' tooltips", async () => {
  const editor = await setup();
  await record();
  type(editor, "a");
  await until(() => rows().length == 1);
  const doc = await until(() =>
    [
      ...shadow().querySelectorAll<HTMLButtonElement>(
        "[aria-label='Filter by what changed'] button"
      ),
    ].find((b) => b.textContent == "doc")
  );
  await userEvent.hover(doc);
  await until(() =>
    [...shadow().querySelectorAll("[data-slot='tooltip-content']")].some((t) =>
      t.textContent?.startsWith("Changed the document")
    )
  );
});

it("saves the filters, but not unnamed annotations, and reads them back", async () => {
  const editor = await setup();
  await record();
  type(editor, "a");
  editor.dispatch({ selection: { anchor: 1 }, annotations: note.of("n") });
  await until(() => rows().length == 2);
  const changed = (name: string) =>
    [
      ...shadow().querySelectorAll<HTMLButtonElement>(
        "[aria-label='Filter by what changed'] button"
      ),
    ].find((b) => b.textContent == name);
  const annotation = (start: string) =>
    [
      ...shadow().querySelectorAll<HTMLButtonElement>("[aria-label='Filter by annotation'] button"),
    ].find((b) => b.textContent?.startsWith(start));
  changed("sel")?.click();
  annotation("userEvent")?.click();
  annotation("annotation #")?.click();
  await until(() => annotation("annotation #")?.getAttribute("aria-pressed") == "true");
  expect(JSON.parse(localStorage.getItem("wordgard-devtools:log-filters") ?? "null")).toEqual({
    events: [],
    hidden: ["sel"],
    annotations: ["userEvent"],
  });
  live.mounted?.unmount();
  live.wg?.dom.remove();

  localStorage.setItem(
    "wordgard-devtools:log-filters",
    JSON.stringify({ events: ["input.type"], hidden: ["doc", "bogus"], annotations: ["remote"] })
  );
  const again = await setup();
  // Saved, though no row has it yet: listed, pressed, so it can be switched off.
  await until(() => annotation("remote")?.getAttribute("aria-pressed") == "true");
  expect(changed("doc")?.getAttribute("aria-pressed")).toBe("false");
  expect(changed("sel")?.getAttribute("aria-pressed")).toBe("true");
  // input.type unticked: a typed row is hidden.
  await record();
  type(again, "b");
  await until(() => shadow().textContent?.includes("No transactions match the filters"));
});
