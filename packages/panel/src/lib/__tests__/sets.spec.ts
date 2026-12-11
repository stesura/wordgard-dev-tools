import { expect, it } from "vitest";
import { toggled, without } from "../sets.ts";

it("adds a value, or removes it if it was there", () => {
  expect([...toggled(new Set(["a"]), "a")]).toEqual([]);
  expect([...toggled(new Set(["a"]), "b")]).toEqual(["a", "b"]);
});

it("removes values, keeping the set when it held none", () => {
  const set = new Set(["a", "b", "c"]);
  expect([...without(set, ["a", "c", "x"])]).toEqual(["b"]);
  expect(without(set, ["x"])).toBe(set);
});
