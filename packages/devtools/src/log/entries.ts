// The log's records, and the rows and details the panel gets of them.
import * as wordgardEditor from "wordgard/editor";
import type { GardState, Transaction } from "wordgard/state";
import * as wordgardState from "wordgard/state";
import type {
  ChangedRange,
  FlushDecorations,
  LogEntryDetail,
  LogRow,
  NamedValue,
} from "../protocol/log.ts";
import { effectTypeOf } from "../shared/internals.ts";
import { toSafe } from "../shared/values.ts";

export type Item = {
  index: number;
  tr: Transaction;
  dispatchMs: number | null;
  flushMs: number | null;
  flush: number | null;
  agentFlush: boolean;
};

export type Log = {
  items: Item[];
  /** Records `select.pointer` transactions. */
  selectPointer: boolean;
  /** Records focus changes (`Wordgard.isFocusChange`). */
  focusChanges: boolean;
  end: number;
  size: number;
  /** Recorded, not drawn yet: the next flush times them. */
  unflushed: Item[];
  /** Recorded during the outermost open `dispatch` call. */
  dispatched: Item[] | null;
  flushes: number;
  timer: Timer | null;
  scheduled: boolean;
  /** Two copies of the package on one editor both deliver each transaction. */
  seen: WeakSet<Transaction>;
  /**
   * Each flush's decoration verdicts, not its sets (too large to keep): worked out once, from its
   * first held row and the row before it, which trimming can change.
   */
  flushVerdicts: Map<number, { first: number; before: number | null; value: FlushDecorations }>;
};

export type Timer = {
  /**
   * Stops timing dispatches; the flush wrapper stays until the transactions waiting for it are
   * drawn.
   */
  pause: () => void;
  resume: () => void;
  /** Restores both now (the editor disconnected). */
  stop: () => void;
};

export const isFocusChange = (tr: Transaction) =>
  tr.annotations.some((a) => a.type == wordgardEditor.Wordgard.isFocusChange);

// Unnamed annotation types are numbered as first seen, page-wide.
const customNames = new WeakMap<object, string>();
let customCount = 0;
/** Its debug name (`Annotation.define(name)`); the focus change's is "focus", as the Log's flag. */
export const annotationName = (type: Transaction.Annotation.Type<unknown>) => {
  if (type == wordgardEditor.Wordgard.isFocusChange) return "focus";
  if (type.name) return type.name;
  let name = customNames.get(type);
  if (!name) customNames.set(type, (name = `annotation #${++customCount}`));
  return name;
};

/** Its debug name (`Effect.define({name})`), or "effect". */
const effectName = (effect: Transaction.Effect<unknown>) => effectTypeOf(effect)?.name ?? "effect";

export const row = ({ index, tr, dispatchMs, flushMs, flush, agentFlush }: Item): LogRow => ({
  index,
  time: tr.annotation(wordgardState.Transaction.time) ?? 0,
  userEvent: tr.annotation(wordgardState.Transaction.userEvent) ?? null,
  appended: tr.annotation(wordgardState.Transaction.appended) ?? false,
  docChanged: tr.docChanged,
  selectionSet: tr.selection != null,
  effects: tr.effects.length,
  annotations: tr.annotations.map((a) => annotationName(a.type)),
  dispatchMs,
  flushMs,
  flush,
  agentFlush,
});

const tokens = (doc: GardState["doc"], from: number, to: number) =>
  doc.slice(from, to).map((token) => toSafe(token.toJSON(), 64));

export const detail = (item: Item, decorations: FlushDecorations | null): LogEntryDetail => {
  const { tr } = item;
  const before = tr.startState.doc;
  const after = tr.state.doc;
  const ranges: ChangedRange[] = [];
  tr.changes.iterChangedRanges((fromA, toA, fromB, toB) => {
    ranges.push({
      fromA,
      toA,
      fromB,
      toB,
      before: tokens(before, fromA, toA),
      after: tokens(after, fromB, toB),
      beforeText: before.textContent({ from: fromA, to: toA, blockSeparator: "\n" }),
      afterText: after.textContent({ from: fromB, to: toB, blockSeparator: "\n" }),
    });
  });
  return {
    ...row(item),
    // An inserted node's param may be anything: only plain data crosses postMessage.
    changes: toSafe(tr.changes.toJSON(), 64),
    ranges,
    selection: {
      set: tr.selection ? toSafe(tr.selection.toJSON(tr.state)) : null,
      before: toSafe(tr.startState.selection.toJSON(tr.startState)),
      after: toSafe(tr.newSelection.toJSON(tr.state)),
    },
    effectValues: tr.effects.map((effect): NamedValue => ({
      type: effectName(effect),
      value: toSafe(effect.value),
    })),
    annotationValues: tr.annotations.map((a): NamedValue => ({
      type: annotationName(a.type),
      value: toSafe(a.value),
    })),
    scrollIntoView: tr.scrollIntoView,
    reconfigured: tr.reconfigured,
    decorations,
  };
};
