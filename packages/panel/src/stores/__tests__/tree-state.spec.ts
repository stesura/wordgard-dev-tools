import { atom } from "nanostores";
import { expect, it } from "vitest";
import { createTreeState } from "../tree-state.ts";

// Dotted ids: "0.1" is in "0".
const ancestorsOf = (id: string) => {
  const parts = id.split(".");
  return parts.slice(0, -1).map((_, i) => parts.slice(0, i + 1).join("."));
};

const setup = () => {
  const selected = atom<string | null>(null);
  const focused = atom<string | null>(null);
  return { selected, focused, tree: createTreeState(ancestorsOf, [selected, focused]) };
};

it("closing an item moves the cursors inside it onto it, and leaves the others", () => {
  const { selected, focused, tree } = setup();
  selected.set("0.1.2");
  focused.set("1.0");
  tree.toggle("0.1");
  expect(tree.collapsed.get()).toEqual(new Set(["0.1"]));
  expect(selected.get()).toBe("0.1");
  expect(focused.get()).toBe("1.0");
  // Opening moves nothing.
  tree.toggle("0.1");
  expect(tree.collapsed.get()).toEqual(new Set());
  expect(selected.get()).toBe("0.1");
});

it("closing the item a cursor is on, or a sibling's, leaves it", () => {
  const { selected, tree } = setup();
  selected.set("0.1");
  tree.toggle("0.1");
  tree.toggle("0.10");
  expect(selected.get()).toBe("0.1");
});

it("collapsing all moves each cursor to its outermost closed ancestor", () => {
  const { selected, focused, tree } = setup();
  selected.set("0.1.2");
  focused.set("2");
  tree.collapseAll(["0", "0.1", "1"]);
  expect(selected.get()).toBe("0");
  expect(focused.get()).toBe("2");
  tree.expandAll();
  expect(tree.collapsed.get()).toEqual(new Set());
});

it("opens the items holding an id", () => {
  const { tree } = setup();
  tree.collapseAll(["0", "0.1", "1"]);
  const next = tree.openTo("0.1.2");
  expect(next).toEqual(new Set(["1"]));
  expect(tree.collapsed.get()).toBe(next);
});
