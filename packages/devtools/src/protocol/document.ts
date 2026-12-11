// Nodes of the document, as the panel's tabs show them.

/** Child indices from the document down to a node. `[]` is the document. */
export type Path = readonly number[];

export type TreeNode = {
  path: Path;
  name: string;
  /** Position before the node (0 for the document). */
  from: number;
  /** Position after the node. */
  to: number;
  childCount: number;
  marks: { name: string; preview: string | null }[];
  paramPreview: string | null;
  /** A text leaf's text, or a textblock's, truncated. */
  textPreview: string | null;
};

/** The whole document, nested: for the Structure tab. */
export type StructureNode = TreeNode & {
  children: StructureNode[];
  /** A text leaf's full text (its preview is truncated): for searching. */
  text?: string;
};

export type NodeDetail = TreeNode & {
  param: unknown;
  markValues: { name: string; value: unknown }[];
  /** A text leaf's full text. */
  text: string | null;
  /** `node.toJSON()`, or null for a node too large to send (the document, usually). */
  json: unknown;
};

/** One of a node's values, as the node pane lists them: logged live (its type, param, mark). */
export type NodePart = "type" | "path" | "range" | "param" | "text" | { mark: number };

export type MarkPreview = { name: string; preview: string | null };
