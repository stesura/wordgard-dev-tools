import { expect, it } from "vitest";
import type { ExtensionNode, ExtensionsInfo } from "@stesura/wordgard-dev-tools";
import {
  ancestorsOf,
  facetsIdOf,
  facetsTree,
  folders,
  linesOf,
  nodeAt,
  pathOfId,
  search,
  shownIdOf,
  treeRow,
} from "../extension-tree.ts";

const node = (
  label: string,
  children: ExtensionNode[] = [],
  value: string | null = null
): ExtensionNode => ({
  kind: "group",
  label,
  prec: "default",
  value,
  duplicate: false,
  field: null,
  source: null,
  facet: null,
  order: null,
  children,
  more: 0,
});

const root = node("configuration", [
  node("highest", [node("field #1"), { ...node("facet #1", [], '"x"'), kind: "facet" }]),
  node("Feature", [node("facet #2")], "holds facet #2"),
  node("facet #3"),
]);

it("lists the rows shown, skipping what's collapsed", () => {
  expect(linesOf(root, new Set()).map((l) => [l.id, l.depth, l.node.label])).toEqual([
    ["0", 0, "highest"],
    ["0.0", 1, "field #1"],
    ["0.1", 1, "facet #1"],
    ["1", 0, "Feature"],
    ["1.0", 1, "facet #2"],
    ["2", 0, "facet #3"],
  ]);
  const closed = linesOf(root, new Set(["0", "2"]));
  expect(closed.map((l) => l.id)).toEqual(["0", "1", "1.0", "2"]);
  // A leaf is never collapsed.
  expect(closed.find((l) => l.id == "2")?.collapsed).toBe(false);
  expect(closed[0]?.collapsed).toBe(true);
});

it("finds folders, nodes, matches and ancestors", () => {
  expect(folders(root)).toEqual(["0", "1"]);
  expect(nodeAt(root, "1.0")?.label).toBe("facet #2");
  expect(nodeAt(root, "")?.label).toBe("configuration");
  expect(nodeAt(root, "5.1")).toBeUndefined();
  expect(search(root, "FACET")).toEqual(["0.1", "1.0", "2"]);
  expect(search(root, '"x"')).toEqual(["0.1"]);
  // An array's value names what it holds: its own row matches, not the array.
  expect(search(root, "holds")).toEqual([]);
  // From a focused row: its rows, by their ids in the whole tree.
  expect(search(nodeAt(root, "0") ?? root, "facet", "0")).toEqual(["0.1"]);
  expect(folders(nodeAt(root, "1") ?? root, "1")).toEqual([]);
  expect(linesOf(nodeAt(root, "0") ?? root, new Set(), "0").map((l) => [l.id, l.depth])).toEqual([
    ["0.0", 0],
    ["0.1", 0],
  ]);
  expect(ancestorsOf("1.0.2")).toEqual(["1", "1.0"]);
  expect(pathOfId("1.0")).toEqual([1, 0]);
  expect(pathOfId("")).toEqual([]);
});

it("regroups the rows by facet, each row standing for the tree's", () => {
  const info: ExtensionsInfo = {
    root,
    count: 6,
    capped: false,
    facets: [
      {
        label: "Wordgard.updateListener",
        wordgard: "Wordgard.updateListener",
        values: [
          { path: [1, 0], prec: "high", value: "ƒ b", from: "Feature" },
          { path: [0, 1], prec: "default", value: "ƒ a", from: "" },
        ],
        reordered: true,
      },
    ],
  };
  const tree = facetsTree(info);
  expect(facetsTree(info)).toBe(tree);
  expect(linesOf(tree.root, new Set()).map((l) => [l.id, l.node.label, l.node.value])).toEqual([
    ["0", "Wordgard.updateListener", "2 values"],
    ["0.0", "#1", "ƒ b · in Feature"],
    ["0.1", "#2", "ƒ a"],
  ]);
  expect(tree.real.get("0")).toBe("1.0");
  expect(tree.real.get("0.1")).toBe("0.1");
  expect(facetsIdOf(tree, "0.1")).toBe("0.1");
  expect(facetsIdOf(tree, "1.0")).toBe("0.0");
  expect(facetsIdOf(tree, "2")).toBeNull();

  // From a shown row to the tree's, and back.
  expect(treeRow(info, true, "0.0")).toEqual({ id: "1.0", node: nodeAt(root, "1.0") });
  expect(treeRow(info, false, "0.0")).toEqual({ id: "0.0", node: nodeAt(root, "0.0") });
  expect(treeRow(info, false, "9")).toBeNull();
  expect(treeRow(info, true, null)).toBeNull();
  expect(shownIdOf(info, true, "1.0")).toBe("0.0");
  expect(shownIdOf(info, true, "2")).toBeNull();
  expect(shownIdOf(info, false, "2")).toBe("2");
});
