import { expect, it } from "vitest";
import { sortRows } from "../sort.ts";

const rows = [
  { index: 0, v: "b" },
  { index: 1, v: null },
  { index: 2, v: "a" },
  { index: 3, v: "b" },
];
const order = (descending: boolean) =>
  sortRows(rows, (row) => row.v, descending).map((row) => row.index);

it("puts rows without a value last either way, ties in index order", () => {
  expect(order(false)).toEqual([2, 0, 3, 1]);
  expect(order(true)).toEqual([0, 3, 2, 1]);
});

it("compares numbers as numbers", () => {
  const numbers = [9, 10, 1].map((v, index) => ({ index, v }));
  expect(sortRows(numbers, (row) => row.v, false).map((row) => row.v)).toEqual([1, 9, 10]);
});
