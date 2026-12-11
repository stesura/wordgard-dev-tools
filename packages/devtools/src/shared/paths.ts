import type { Node as DocNode, Plot, Pos } from "wordgard/doc";
import type { Path } from "../protocol/document.ts";

// Loaded with the serialisers, on the first panel request. Nodes by their path: the child indices
// from the document down.

// The document's content starts at 0, a plot's after its opening token.
export const contentStart = (path: Path, from: number) => (path.length ? from + 1 : 0);

/** The node at `path`, with the position before it. */
export const locate = (doc: Plot.Doc, path: Path): { node: DocNode; from: number } | null => {
  let node: DocNode = doc;
  let from = 0;
  for (const [depth, index] of path.entries()) {
    if (!node.isPlot) return null;
    const child: DocNode | undefined = node.content[index];
    if (!child) return null;
    const start = contentStart(path.slice(0, depth), from);
    from = node.content.slice(0, index).reduce((pos, c) => pos + c.length, start);
    node = child;
  }
  return { node, from };
};

/** `locate`, or an error naming the path. */
export const nodeAtPath = (doc: Plot.Doc, path: Path) => {
  const found = locate(doc, path);
  if (!found) throw new Error(`No node at path [${path.join(", ")}]`);
  return found;
};

/** The path of the node starting at `pos`. */
export const pathFrom = (doc: Plot.Doc, pos: number): Path => [
  ...pathAt(doc, pos),
  doc.resolve(pos).index,
];

/** The innermost node holding `pos`: its plot, or the text leaf it falls in. */
export const pathAt = (doc: Plot.Doc, pos: number): Path => {
  const resolved = doc.resolve(pos);
  const path: number[] = [];
  let plot = resolved.parent;
  while (plot.parent) {
    path.unshift(plot.index);
    plot = plot.parent;
  }
  if (resolved.inText) path.push(resolved.index);
  return path;
};

/** `pathAt`, or null for a position outside the document (a stale set's). */
export const pathIn = (doc: Plot.Doc, pos: number): Path | null => {
  if (!Number.isInteger(pos) || pos < 0 || pos > doc.length) return null;
  try {
    return pathAt(doc, pos);
  } catch {
    return null;
  }
};

export const plotPath = (plot: Pos.Plot) => {
  const path: number[] = [];
  for (let p = plot; p.parent; p = p.parent) path.unshift(p.index);
  return path;
};
