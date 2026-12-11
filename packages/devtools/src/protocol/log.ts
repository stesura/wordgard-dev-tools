// The transaction log, and what each flush did to the decoration sources.

import type { Path } from "./document.ts";
import type { SetVerdict } from "./sets.ts";

/** An update over this many ms (a frame's budget) is flagged slow. */
export const SLOW_MS = 16;

/** A transaction in the log, shallow. */
export type LogRow = {
  /**
   * Counts up from the first transaction recorded on this editor; never reused, `clear` included.
   */
  index: number;
  /** `Transaction.time`. */
  time: number;
  userEvent: string | null;
  /** Added by a transaction appender. */
  appended: boolean;
  docChanged: boolean;
  selectionSet: boolean;
  effects: number;
  /**
   * Its annotations' types, the time stamp included: Wordgard's own by name, others "annotation
   * #n".
   */
  annotations: string[];
  /** The `dispatch` call that produced it, nested dispatches included. Null when untimed. */
  dispatchMs: number | null;
  /**
   * The flush that drew it, shared with the rest of that flush's transactions. Null until drawn.
   */
  flushMs: number | null;
  /** Which flush: the rows sharing it share this number. */
  flush: number | null;
  /** That flush was forced by the panel's own reads (an outline, a pick), not the app. */
  agentFlush: boolean;
  /**
   * With `log {decorations: true}`: what the flush did to the decoration sources, shared by its
   * rows; "pending" when not worked out yet (ask again), null when not drawn yet.
   */
  decorationSummary?: DecorationSummary | "pending" | null;
};

/** A flush's decoration sources, counted by verdict. */
export type DecorationSummary = {
  /** New sets the editor can't tell from the old ones mapped (Wordgard's node selection aside). */
  wasted: number;
  updated: number;
  recreated: number;
  /** The same non-empty set, kept across a change that moved what it holds. */
  notMapped: number;
};

/** What one flush did to a decoration source's set. */
export type FlushSource = {
  /** Its index in the flush's last state (its first state's, when removed): `logDecoration`'s. */
  index: number;
  kind: "point" | "range";
  name: string | null;
  /** Wordgard's own (the node selection's). */
  builtIn: boolean;
  /**
   * In both states by function; `slot`: a new function in the same place (a re-run extension);
   * `added`, `removed`: in one state only.
   */
  match: "same" | "slot" | "added" | "removed";
  /** Null when it was added or removed, threw, or returned no set. */
  set: SetVerdict | null;
  /**
   * Where the editor redraws because of it (`set.changed`'s ranges), with the node holding each in
   * the last state.
   */
  changed: { from: number; to: number; path: Path | null }[];
  /** A new set the editor can't tell from the old one mapped: rebuilt for nothing. */
  wasted: boolean;
  /**
   * Calling it on the last state, for a new set: measured when asked, not when the editor ran it.
   */
  ms: number | null;
  error: string | null;
};

/**
 * What a flush did to the decoration sources: from its first row's start state to its last row's
 * state.
 */
export type FlushDecorations = {
  flush: number;
  /** Its recorded rows. */
  rows: number[];
  /**
   * Something unrecorded came before its first row: the editor may have drawn another state last.
   */
  gapBefore: boolean;
  /** Why there are no verdicts (its transactions don't chain: one between them wasn't recorded). */
  error: string | null;
  sources: FlushSource[];
};

export type LogSlice = {
  /** The oldest index still held. */
  start: number;
  /** The next index to be recorded. */
  end: number;
  /** Rows from this index on may still change (their flush hasn't come). */
  pending: number;
  recording: boolean;
  /** The ring buffer's size. */
  size: number;
  rows: LogRow[];
  /**
   * The held rows from this index on leave the editor's current document (the same object): their
   * positions are today's. Null when the newest doesn't.
   */
  currentFrom: number | null;
};

/** Values serialised with `toSafe`, named when the type is one of Wordgard's own. */
export type NamedValue = { type: string; value: unknown };

export type ChangedRange = {
  /** In the document before. */
  fromA: number;
  toA: number;
  /** In the document after. */
  fromB: number;
  toB: number;
  /** The tokens' JSON. */
  before: unknown[];
  after: unknown[];
  beforeText: string;
  afterText: string;
};

/** A transaction in the log, or one of its parts, to log live. */
export type EntryPart =
  | "transaction"
  | "changes"
  | "selection"
  | "effects"
  | "annotations"
  /** Each decoration source's sets before and after the entry's flush. */
  | "decorations";

export type LogEntryDetail = LogRow & {
  /** `changes.toJSON()`. */
  changes: unknown;
  ranges: ChangedRange[];
  /** Selections' JSON: the one the transaction set (null when mapped), before and after. */
  selection: { set: unknown; before: unknown; after: unknown };
  effectValues: NamedValue[];
  annotationValues: NamedValue[];
  scrollIntoView: boolean;
  reconfigured: boolean;
  /** For the entry's flush; null until drawn. */
  decorations: FlushDecorations | null;
};
