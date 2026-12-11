import { expect, it } from "vitest";
import { listMove, treeKey } from "../tree.ts";

type L = { id: string; collapsed: boolean; parent: string | null; folder: boolean };
// a (a.1, a.2), b (closed)
const lines: L[] = [
  { id: "a", collapsed: false, parent: null, folder: true },
  { id: "a.1", collapsed: false, parent: "a", folder: false },
  { id: "a.2", collapsed: false, parent: "a", folder: false },
  { id: "b", collapsed: true, parent: null, folder: true },
];

const press = (key: string, focused: string | null) => {
  const done: string[] = [];
  let prevented = false;
  treeKey({ key, preventDefault: () => (prevented = true) }, lines, focused, {
    folder: (line) => line.folder,
    parent: (line) => line.parent,
    toggle: (id) => done.push(`toggle ${id}`),
    focus: (line, position) => done.push(`focus ${line.id} ${position}`),
  });
  return { done, prevented };
};

it("moves, clamped to the lines", () => {
  expect(press("ArrowDown", "a").done).toEqual(["focus a.1 1"]);
  expect(press("ArrowDown", "b").done).toEqual(["focus b 3"]);
  expect(press("ArrowUp", "a").done).toEqual(["focus a 0"]);
  expect(press("End", "a").done).toEqual(["focus b 3"]);
  expect(press("Home", "b").done).toEqual(["focus a 0"]);
  // Nothing focused: Down goes to the first line.
  expect(press("ArrowDown", null).done).toEqual(["focus a 0"]);
});

it("opens or goes in on Right; closes or goes up on Left", () => {
  expect(press("ArrowRight", "b").done).toEqual(["toggle b"]);
  expect(press("ArrowRight", "a").done).toEqual(["focus a.1 1"]);
  expect(press("ArrowRight", "a.1")).toEqual({ done: [], prevented: false });
  expect(press("ArrowLeft", "a").done).toEqual(["toggle a"]);
  expect(press("ArrowLeft", "a.2").done).toEqual(["focus a 0"]);
  // A top line, closed: nowhere to go.
  expect(press("ArrowLeft", "b")).toEqual({ done: [], prevented: true });
});

it("prevents the default of a move", () => {
  expect(press("ArrowDown", "a").prevented).toBe(true);
});

it("does nothing on Left when the parent isn't shown", () => {
  const orphan: L = { id: "x.1", collapsed: false, parent: "x", folder: false };
  const done: string[] = [];
  treeKey({ key: "ArrowLeft", preventDefault: () => {} }, [...lines, orphan], "x.1", {
    folder: (line) => line.folder,
    parent: (line) => line.parent,
    toggle: (id) => done.push(`toggle ${id}`),
    focus: (line) => done.push(`focus ${line.id}`),
  });
  expect(done).toEqual([]);
});

it("leaves Right and Left with no line focused", () => {
  expect(press("ArrowRight", null)).toEqual({ done: [], prevented: false });
  expect(press("ArrowLeft", null)).toEqual({ done: [], prevented: false });
});

it("leaves other keys", () => {
  expect(press("Enter", "a")).toEqual({ done: [], prevented: false });
});

it("moves in a list, clamped on asking", () => {
  expect(listMove("ArrowDown", -1, 3)).toBe(0);
  expect(listMove("ArrowDown", 2, 3)).toBe(3);
  expect(listMove("ArrowDown", 2, 3, { clamped: true })).toBe(2);
  expect(listMove("ArrowUp", 0, 3)).toBe(-1);
  expect(listMove("ArrowUp", -1, 3, { clamped: true })).toBe(0);
  expect(listMove("Home", 2, 3)).toBe(0);
  expect(listMove("End", 0, 3)).toBe(2);
  expect(listMove("Enter", 0, 3)).toBeNull();
});
