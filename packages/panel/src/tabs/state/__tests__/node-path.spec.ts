import { expect, it } from "vitest";
import { nodePathOf } from "../node-path.ts";

it("finds a node object's path in the document from its keys", () => {
  expect(nodePathOf(["doc", "content", "1", "content", "0"])).toEqual([1, 0]);
  expect(nodePathOf(["doc"])).toEqual([]);
  expect(nodePathOf(["selection"])).toBeNull();
  expect(nodePathOf(["doc", "marks", "0"])).toBeNull();
});
