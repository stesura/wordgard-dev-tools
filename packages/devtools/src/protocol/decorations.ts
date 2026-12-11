// Decoration sources and their decorations.

import type { Path } from "./document.ts";

/**
 * A decoration source: one of `Decoration.Point.source`'s or `Decoration.Range.source`'s
 * functions.
 */
export type DecorationSource = {
  /** Point sources first, then range sources. */
  index: number;
  kind: "point" | "range";
  /** Its function's name, when it has one (a named const, in a dev build). */
  name: string | null;
  /** Wordgard's own (the node selection's). */
  builtIn: boolean;
  /** Its decorations: counted up to a bound when `exact` is false. */
  count: number;
  exact: boolean;
  /** It threw. */
  error: string | null;
};

export type DecorationKind =
  | "widget"
  | "attributes"
  | "shape"
  | "wrapper"
  | "range attribute"
  | "range wrapper"
  | "decoration";

/** Part of a text leaf: `from` and `to` are offsets into its text. */
export type TextPart = { path: Path; from: number; to: number };

export type DecorationInfo = {
  source: number;
  /** Its place in its source's set, for `logDecoration`. */
  index: number;
  kind: DecorationKind;
  from: number;
  /** A point's `to` is its `from`. */
  to: number;
  /** A point's side: "before", "after", or the number. */
  side: string | null;
  /** What it adds, as label and value. */
  details: [string, string][];
  /** The node holding its position (a range's start); null outside the document. */
  at: Path | null;
  /**
   * The nodes it applies to, as Wordgard draws them: a point's node starting at it; a range's
   * nodes starting in it, and text leaves it overlaps, that its scope and query admit (capped).
   * None for a widget.
   */
  paths: Path[];
  /** A range's text leaves (also in `paths`): the part it decorates, as offsets into the text. */
  parts: TextPart[];
  /** A widget inside a text leaf: the offset into its text. */
  offset: number | null;
  /** Why it applies to no node, or less than it seems. */
  note: string | null;
};

export type DecorationsInfo = {
  sources: DecorationSource[];
  /** In source order, each source's in set order; capped in all. */
  decorations: DecorationInfo[];
};
