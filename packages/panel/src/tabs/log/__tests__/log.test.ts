import { afterEach, expect, it, vi } from "vitest";
import { userEvent } from "vitest/browser";
import { Leaf } from "wordgard/doc";
import { Transaction } from "wordgard/state";
import { inPageTransport, type Transport } from "../../../index.ts";
import { settled, shadow, tab, until } from "../../../__tests__/helpers.ts";
import {
  button,
  list,
  rows,
  pane,
  recordingTransport,
  setup,
  type,
  record,
  menuItem,
  openMenu,
  cleanup,
} from "./log-fixture.ts";

afterEach(cleanup);

it("records transactions while recording, with their timing", async () => {
  const editor = await setup();
  type(editor, "a");
  (await until(() => button("Record"))).click();
  await until(() => button("Pause"));
  type(editor, "b");
  editor.dispatch({ selection: { anchor: 2 } });
  await until(() => rows().length == 2);
  const [first, second] = rows();
  expect(first?.textContent).toContain("input.type");
  expect(first?.textContent).toContain("doc");
  expect(second?.textContent).toContain("sel");
  // The flush's timing comes in after the rows.
  await until(() => rows()[0]?.querySelector("[data-flush]"));

  button("Pause")?.click();
  await until(() => button("Record"));
  type(editor, "c");
  await settled();
  expect(rows()).toHaveLength(2);
});

it("shows an entry's changes, selection and annotations", async () => {
  const editor = await setup();
  (await until(() => button("Record"))).click();
  await until(() => button("Pause"));
  // "Title" 1–6: replaces "it".
  editor.dispatch({
    changes: { from: 2, to: 4, insert: [Leaf.text("XY")] },
    selection: { anchor: 4 },
    userEvent: "input",
  });
  (await until(() => rows()[0])).click();
  const shown = await until(() => pane()?.querySelector("[data-range]"));
  expect(shown.textContent).toContain("2–4 → 2–4");
  expect(shown.textContent).toContain("it");
  expect(shown.textContent).toContain("XY");
  expect(pane()?.textContent).toContain("userEvent");
  expect(pane()?.textContent).toContain('"anchor": 4');
});

it("loads only the rows it lacks, and clears", async () => {
  const { transport, sent } = recordingTransport();
  const editor = await setup(transport);
  (await until(() => button("Record"))).click();
  await until(() => button("Pause"));
  type(editor, "a");
  editor.flush();
  await until(() => rows().length == 1 && rows()[0]?.querySelector("[data-flush]"));
  sent.length = 0;
  type(editor, "b");
  await until(() => rows().length == 2);
  const logs = sent.filter((r) => r.type == "log");
  expect(logs.length).toBeGreaterThan(0);
  expect(logs.every((r) => (r.from ?? 0) >= 1)).toBe(true);

  button("Clear")?.click();
  await until(() => rows().length == 0);
  type(editor, "c");
  await until(() => rows().length == 1);
  expect(rows()[0]?.textContent?.startsWith("2")).toBe(true);
});

it("copies the log as a repro from the keyboard, and says so until closed", async () => {
  const editor = await setup();
  const copied: string[] = [];
  vi.spyOn(navigator.clipboard, "writeText").mockImplementation(async (text) => {
    copied.push(text);
  });
  expect(button("Copy as repro")?.disabled).toBe(true);
  (await until(() => button("Record"))).click();
  await until(() => button("Pause"));
  type(editor, "a");
  const copyButton = await until(
    () => !button("Copy as repro")?.disabled && button("Copy as repro")
  );
  copyButton.focus();
  await userEvent.keyboard("{Enter}");
  await until(() => copied.length == 1);
  expect(copied[0]).toMatch(/^\/\/ Wordgard repro: 1 transaction recorded/);
  expect(copied[0]).toContain('"userEvent":"input.type"');
  const status = await until(() => shadow().querySelector("[role='status']"));
  expect(status.textContent).toContain("Copied a Node script replaying the log");
  shadow().querySelector<HTMLElement>("[aria-label='Close the message']")?.click();
  await until(() => !shadow().querySelector("[role='status']"));
  expect(shadow().activeElement).toBe(list());
});

it("shows why a repro couldn't be copied", async () => {
  const inner = inPageTransport();
  const transport: Transport = {
    send: (request) =>
      request.type == "repro" ? Promise.reject(new Error("no luck")) : inner.send(request),
    onPush: (listener) => inner.onPush(listener),
  };
  const editor = await setup(transport);
  (await until(() => button("Record"))).click();
  await until(() => button("Pause"));
  type(editor, "a");
  (await until(() => !button("Copy as repro")?.disabled && button("Copy as repro"))).click();
  const alert = await until(() =>
    [...shadow().querySelectorAll("[role='alert']")].find((element) =>
      element.textContent?.includes("Couldn't copy a repro: no luck")
    )
  );
  expect(alert).toBeTruthy();
});

it("doesn't load while another tab is shown", async () => {
  const { transport, sent } = recordingTransport();
  const editor = await setup(transport);
  (await until(() => button("Record"))).click();
  await until(() => button("Pause"));
  (await until(() => tab("State"))).click();
  sent.length = 0;
  type(editor, "a");
  await settled();
  expect(sent.filter((r) => r.type == "log")).toEqual([]);
  (await until(() => tab("Log"))).click();
  await until(() => rows().length == 1);
});

it("shows a red dot on its tab while recording, seen from any tab", async () => {
  await setup();
  const dot = () => tab("Log")?.querySelector("[data-slot='icon']");
  expect(dot()).toBeFalsy();
  (await until(() => button("Record"))).click();
  await until(() => dot());
  expect(tab("Log")?.textContent).toContain("(recording)");
  (await until(() => tab("State"))).click();
  expect(dot()).toBeTruthy();
  (await until(() => tab("Log"))).click();
  (await until(() => button("Pause"))).click();
  await until(() => !dot());
});

it("starts over when the editor reconnects with a new log", async () => {
  const editor = await setup();
  (await until(() => button("Record"))).click();
  await until(() => button("Pause"));
  type(editor, "a");
  await until(() => rows().length == 1);
  // Same instance, same id: the page dropped its log.
  editor.dom.remove();
  document.body.append(editor.dom);
  await until(() => button("Record") && rows().length == 0);
});

it("logs a transaction or copies it as JSON or text from a row's menu", async () => {
  const editor = await setup();
  await record();
  type(editor, "a");
  const row = await until(() => rows()[0]);
  const logged: unknown[][] = [];
  vi.spyOn(console, "log").mockImplementation((...args: unknown[]) => {
    logged.push(args);
  });
  const copied: string[] = [];
  vi.spyOn(navigator.clipboard, "writeText").mockImplementation(async (text) => {
    copied.push(text);
  });
  await openMenu(row);
  // The menu selects its row.
  await until(() => row.getAttribute("aria-selected") == "true");
  (await until(() => menuItem("Log to console"))).click();
  await until(() =>
    logged.some(
      (args) => args[0] == "[wordgard-devtools] transaction #0" && args[1] instanceof Transaction
    )
  );
  await openMenu(row);
  (await until(() => menuItem("Copy as JSON"))).click();
  await until(() =>
    copied.some((text) => text.startsWith("{") && JSON.parse(text).userEvent == "input.type")
  );
  await openMenu(row);
  (await until(() => menuItem("Copy as text"))).click();
  await until(() =>
    copied.some((text) => text.startsWith("#0\t") && text.includes("\tinput.type\t"))
  );
});

it("logs or copies each part of an entry from its menu", async () => {
  const editor = await setup();
  await record();
  type(editor, "a");
  (await until(() => rows()[0])).click();
  const part = (title: string) =>
    pane()?.querySelector<HTMLElement>(`section[aria-label^='${title}']`);
  const logged: unknown[][] = [];
  vi.spyOn(console, "log").mockImplementation((...args: unknown[]) => {
    logged.push(args);
  });
  const copied: string[] = [];
  vi.spyOn(navigator.clipboard, "writeText").mockImplementation(async (text) => {
    copied.push(text);
  });
  await openMenu(await until(() => part("Changes")));
  (await until(() => menuItem("Log to console"))).click();
  await until(() =>
    logged.some((args) => args[0] == "[wordgard-devtools] transaction #0, changes")
  );
  await openMenu(await until(() => part("Selection")));
  (await until(() => menuItem("Copy as JSON"))).click();
  await until(() => copied.some((text) => "before" in JSON.parse(text)));
  await openMenu(await until(() => part("Transaction")));
  (await until(() => menuItem("Log to console"))).click();
  await until(() =>
    logged.some(
      (args) => args[0] == "[wordgard-devtools] transaction #0" && args[1] instanceof Transaction
    )
  );
});
