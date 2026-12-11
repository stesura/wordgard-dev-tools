// The selection, and positions resolved: for the Selection tab and the bottom bar.

import type { MarkPreview, Path, TreeNode } from "./document.ts";

export type SelectionInfo = {
  anchor: number;
  head: number;
  from: number;
  to: number;
  empty: boolean;
  /** `GardSelection.toJSON`, which names the selection type. */
  json: unknown;
  /** Innermost node holding the head: its plot, or its text leaf. */
  headPath: Path;
  anchorPath: Path;
  /** A node selection's node; null for other selections. */
  nodePath: Path | null;
  /** A cell selection's cells; null for other selections. */
  cells: CellsInfo | null;
  /** What typed text gets: `state.sel.activeMarks`. */
  activeMarks: MarkPreview[];
  /** They're the cursor's own (`GardSelection.Text.marks`), not those around it. */
  storedMarks: boolean;
};

/** `CellSelection` (`wordgard/table`): the rectangle between two cells of a table. */
export type CellsInfo = {
  /** The position directly in front of the anchor cell, and that cell. */
  anchorCell: number;
  anchorCellPath: Path;
  /** The position directly in front of the head cell, and that cell. */
  headCell: number;
  headCellPath: Path;
  /** Every selected cell, in document order. */
  paths: Path[];
};

/** `doc.resolve(pos)`, its nodes as tree nodes. */
export type ResolvedPos = {
  pos: number;
  /** Plots around it, not counting the document. */
  depth: number;
  /** The plot it points into. */
  parent: TreeNode;
  /** Into the parent's content; the text node's when `inText`. */
  index: number;
  /** The offset into the text node it falls in, or 0. */
  inText: number;
  /** The whole nodes either side: in a text node, that node both times. */
  nodeBefore: TreeNode | null;
  nodeAfter: TreeNode | null;
  /** In a text node: its text before and after the position, truncated. */
  textBefore: string | null;
  textAfter: string | null;
  textblock: TreeNode | null;
  /** At the very start or end of its parent's content (never inside a text node). */
  atStart: boolean;
  atEnd: boolean;
  /** Inline marks active at the position. */
  marks: MarkPreview[];
};

/** A slice's token: a plot opened or closed, or a whole node. */
export type SliceToken =
  | { kind: "open"; name: string }
  | { kind: "close" }
  | { kind: "node"; name: string; text: string | null; marks: string[] };

/** `selection.toSlice(doc)`: what copying the selection takes. */
export type SliceInfo = {
  length: number;
  /** `textContent()`, truncated. */
  text: string;
  /** The first tokens, up to a limit. */
  tokens: SliceToken[];
  /** Tokens past the limit. */
  more: number;
  /** The plots around it, innermost first. */
  context: string[];
  /** The tokens' JSON, or null for a slice too large to send. */
  json: unknown;
};

/** The selection, resolved: for the Selection tab. */
export type SelectionDetail = {
  anchor: ResolvedPos;
  head: ResolvedPos;
  slice: SliceInfo;
  /** One, or several for a multi-range selection. */
  ranges: { from: number; to: number }[];
  /** What content typed here gets: a cursor's stored marks, or the marks around it. */
  activeMarks: MarkPreview[];
};
