// Wordgard's point and range sets, compared from one state to the next.

import type { Path } from "./document.ts";

/**
 * How a Wordgard point or range set changed from one state to the next. `same`: the same set,
 * nothing it holds moved; `moved`: the same set kept across a change that moved or removed what it
 * holds (not mapped); `updated`: a new set sharing values (by identity) with the old; `recreated`:
 * sharing none.
 */
export type SetVerdict = {
  kind: "point" | "range";
  verdict: "same" | "moved" | "updated" | "recreated";
  /** Counted by position. */
  kept: number;
  added: number;
  dropped: number;
  /** A set too large to walk whole: counts stopped at the limit. */
  partial: boolean;
  /**
   * Where the two differ for the editor (its own comparison, over what the changes left
   * untouched), in the new document, capped; null when the values can't be compared.
   */
  changed: { count: number; ranges: { from: number; to: number }[] } | null;
};

/** A set's entry: a point has `from == to` and a side. */
export type SetEntry = {
  from: number;
  to: number;
  side: number | null;
  value: string | null;
  /**
   * The node it falls in; null outside the document, or when its document isn't the current one.
   */
  path: Path | null;
};

export type SetChangeDetail = SetVerdict & { addedEntries: SetEntry[]; droppedEntries: SetEntry[] };
