import { afterEach, expect, it, vi } from "vitest";
import { Wordgard } from "wordgard/editor";
import { GardState } from "wordgard/state";
import { attachDevtools, wordgardDevtools } from "../../index.ts";
import { editor, registry } from "../../__tests__/helpers.ts";

const field = GardState.Field.define({ name: "count", create: () => 0, update: (n: number) => n });
const opened: ReturnType<typeof editor>[] = [];
const open = (...args: Parameters<typeof editor>) => {
  const wg = editor(...args);
  opened.push(wg);
  return wg;
};

afterEach(() => {
  for (const wg of opened.splice(0)) wg.dom.remove();
});

it("registers the editors on the page that don't have the plugin", async () => {
  const bare = open(field);
  const own = open(wordgardDevtools({ name: "own" }));
  const undoable = bare.state.doc;

  expect(attachDevtools(document, { fields: { count: field } })).toEqual([bare]);
  // Before the plugin connects, too.
  expect(attachDevtools()).toEqual([]);
  await vi.waitFor(() => expect(registry().editors.has(bare)).toBe(true));
  expect(registry().editors.get(bare)?.fields).toEqual({ count: field });
  expect(registry().editors.get(own)?.name).toBe("own");
  // Configuration only: the document and undo history are left alone.
  expect(bare.state.doc).toBe(undoable);

  expect(attachDevtools()).toEqual([]);
  bare.dom.remove();
  expect(registry().editors.has(bare)).toBe(false);
});

it("looks only under the given root", async () => {
  const box = document.createElement("div");
  document.body.append(box);
  const outside = open();
  const inside = open();
  box.append(inside.dom);
  expect(attachDevtools(box)).toEqual([inside]);
  await vi.waitFor(() => expect(registry().editors.has(inside)).toBe(true));
  expect(registry().editors.has(outside)).toBe(false);
  box.remove();
});

it("says so, and attaches nothing, on a Wordgard without findFromDOM", () => {
  const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
  const findFromDOM = Reflect.get(Wordgard, "findFromDOM");
  Reflect.set(Wordgard, "findFromDOM", undefined);
  try {
    open();
    expect(attachDevtools()).toEqual([]);
    expect(warn).toHaveBeenCalledWith(expect.stringContaining("needs a Wordgard"));
  } finally {
    Reflect.set(Wordgard, "findFromDOM", findFromDOM);
    warn.mockRestore();
  }
});

it("attaches nothing when disabled", () => {
  const wg = open();
  expect(attachDevtools(document, { enabled: false })).toEqual([]);
  expect(window.__WORDGARD_DEVTOOLS__?.editors.has(wg) ?? false).toBe(false);
});
