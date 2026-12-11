import type { GardState, Transaction } from "wordgard/state";
import type { EntryPart, LogEntryDetail, LogRow, LogSlice } from "../protocol/log.ts";
import type { Push } from "../protocol/messages.ts";
import type { Entry, Registry } from "../page/registry.ts";
import { flushDecorations, logFlushDecorations, summaryOf } from "./flushes.ts";
import { detail, isFocusChange, row, type Item, type Log } from "./entries.ts";
import { time } from "./timing.ts";

// Loaded with the serialisers, on the first panel request.

export const LOG_SIZE = 500;
/** Flushes whose decorations one `log` request works out; the rest come back "pending". */
export const FLUSHES_PER_REQUEST = 100;

/** A flush's held rows, and the held row before them. */
const flushItems = (log: Log, flush: number) => {
  const at = log.items.findIndex((item) => item.flush == flush);
  if (at < 0) return null;
  const items: Item[] = [];
  for (let i = at; i < log.items.length; i++) {
    const item = log.items[i];
    if (item?.flush == flush) items.push(item);
  }
  return { items, before: log.items[at - 1] ?? null };
};

/** A flush's verdicts, cached; null when the log holds none of its rows. */
const verdictsOf = (log: Log, flush: number) => {
  const found = flushItems(log, flush);
  const first = found?.items[0];
  if (!found || !first) return null;
  const before = found.before?.index ?? null;
  const cached = log.flushVerdicts.get(flush);
  if (cached && cached.first == first.index && cached.before == before) return cached.value;
  const value = flushDecorations(flush, found.items, found.before?.tr ?? null);
  log.flushVerdicts.set(flush, { first: first.index, before, value });
  return value;
};

/** Unset ones are left as they were. */
export type RecordOptions = { size?: number; selectPointer?: boolean; focusChanges?: boolean };

export type Recorder = {
  /** From every copy's transaction listener. */
  recorded: (entry: Entry, transactions: readonly Transaction[]) => void;
  record: (entry: Entry, on: boolean, options?: RecordOptions) => void;
  clear: (entry: Entry) => void;
  /** With `decorations`, rows carry their flush's `decorationSummary`. */
  slice: (entry: Entry, from: number, to: number, decorations?: boolean) => LogSlice;
  detail: (entry: Entry, index: number) => LogEntryDetail;
  /** Logs a transaction, or one of its parts, in the page's console. */
  log: (entry: Entry, index: number, part?: EntryPart) => void;
  /** A transaction's index, while the log holds it. */
  indexOf: (entry: Entry, tr: Transaction) => number | null;
  /** The transaction at an index, while the log holds it. */
  transaction: (entry: Entry, index: number) => Transaction;
  /** The transactions the log holds, oldest first. */
  transactions: (entry: Entry) => { index: number; tr: Transaction }[];
  /** Drops the logs of editors that left the registry (a disconnect), restoring their methods. */
  prune: () => void;
};

export const createRecorder = (registry: Registry, push: (message: Push) => void): Recorder => {
  const logs = new Map<Entry, Log>();

  const logOf = (entry: Entry) => {
    let log = logs.get(entry);
    if (!log) {
      log = {
        items: [],
        selectPointer: true,
        focusChanges: true,
        end: 0,
        size: LOG_SIZE,
        unflushed: [],
        dispatched: null,
        flushes: 0,
        timer: null,
        scheduled: false,
        seen: new WeakSet(),
        flushVerdicts: new Map(),
      };
      logs.set(entry, log);
    }
    return log;
  };

  // One push per task: a dispatch and its appended transactions, or a flush.
  const changed = (entry: Entry, log: Log) => {
    if (log.scheduled || !entry.attached) return;
    log.scheduled = true;
    queueMicrotask(() => {
      log.scheduled = false;
      if (logs.get(entry) == log && entry.attached)
        push({ type: "logChanged", id: entry.id, end: log.end });
    });
  };

  const trim = (log: Log) => {
    if (log.items.length <= log.size) return;
    log.items.splice(0, log.items.length - log.size);
    const oldest = log.items[0]?.flush;
    for (const flush of log.flushVerdicts.keys())
      if (oldest == null || flush < oldest) log.flushVerdicts.delete(flush);
  };

  // With decorations: each row's flush summary, newest flushes worked out first, a limited number
  // per request.
  const rowsOf = (log: Log, from: number, to: number, decorations: boolean) => {
    const items = log.items.filter((item) => item.index >= from && item.index < to);
    if (!decorations) return items.map(row);
    const flushes = [...new Set(items.map((item) => item.flush))].filter((f) => f != null);
    const summaries = new Map<number, LogRow["decorationSummary"]>();
    let budget = FLUSHES_PER_REQUEST;
    for (const flush of flushes.sort((a, b) => b - a)) {
      const known = log.flushVerdicts.has(flush);
      if (!known && budget-- <= 0) {
        summaries.set(flush, "pending");
        continue;
      }
      const verdicts = verdictsOf(log, flush);
      summaries.set(flush, verdicts ? summaryOf(verdicts) : null);
    }
    return items.map((item): LogRow => ({
      ...row(item),
      decorationSummary: item.flush == null ? null : (summaries.get(item.flush) ?? null),
    }));
  };

  const currentFrom = (log: Log, doc: GardState["doc"]) => {
    let found: number | null = null;
    for (let i = log.items.length - 1; i >= 0; i--) {
      const item = log.items[i];
      if (item?.tr.state.doc !== doc) break;
      found = item.index;
    }
    return found;
  };

  const held = (entry: Entry, index: number) => {
    const item = logs.get(entry)?.items.find((i) => i.index == index);
    if (!item) throw new Error(`Transaction ${index} is no longer in the log`);
    return item;
  };

  return {
    recorded: (entry, transactions) => {
      if (!entry.recording) return;
      const log = logOf(entry);
      for (const tr of transactions) {
        if (log.seen.has(tr)) continue;
        log.seen.add(tr);
        if (!log.selectPointer && tr.isUserEvent("select.pointer")) continue;
        if (!log.focusChanges && isFocusChange(tr)) continue;
        const item: Item = {
          index: log.end++,
          tr,
          dispatchMs: null,
          flushMs: null,
          flush: null,
          agentFlush: false,
        };
        log.items.push(item);
        // Limitation: a flush forced earlier in this dispatch (a listener ordered before ours
        // reading layout) already drew it; it is credited to the next flush.
        log.unflushed.push(item);
        log.dispatched?.push(item);
      }
      trim(log);
      changed(entry, log);
    },
    record: (entry, on, { size, selectPointer, focusChanges } = {}) => {
      const log = logOf(entry);
      if (selectPointer != null) log.selectPointer = selectPointer;
      if (focusChanges != null) log.focusChanges = focusChanges;
      if (size != null) {
        if (!Number.isInteger(size) || size < 1) throw new Error(`Invalid log size ${size}`);
        log.size = size;
        trim(log);
      }
      entry.recording = on;
      if (!on) log.timer?.pause();
      else if (log.timer) log.timer.resume();
      else log.timer = time(entry.wg, log, () => changed(entry, log));
      changed(entry, log);
    },
    clear: (entry) => {
      const log = logs.get(entry);
      if (!log) return;
      log.items = [];
      log.unflushed = [];
      log.flushVerdicts.clear();
      changed(entry, log);
    },
    slice: (entry, from, to, decorations = false) => {
      const log = logs.get(entry);
      if (!log)
        return {
          start: 0,
          end: 0,
          pending: 0,
          recording: entry.recording,
          size: LOG_SIZE,
          rows: [],
          currentFrom: null,
        };
      return {
        start: log.items[0]?.index ?? log.end,
        end: log.end,
        pending: log.unflushed[0]?.index ?? log.end,
        recording: entry.recording,
        size: log.size,
        rows: rowsOf(log, from, to, decorations),
        currentFrom: currentFrom(log, entry.wg.state.doc),
      };
    },
    detail: (entry, index) => {
      const item = held(entry, index);
      const log = logs.get(entry);
      return detail(item, log && item.flush != null ? verdictsOf(log, item.flush) : null);
    },
    log: (entry, index, part = "transaction") => {
      const { tr, flush } = held(entry, index);
      if (part == "decorations") {
        const log = logs.get(entry);
        const found = log && flush != null ? flushItems(log, flush) : null;
        if (flush == null || !found) throw new Error(`Transaction ${index} isn't drawn yet`);
        logFlushDecorations(flush, found.items);
        return;
      }
      const values = {
        transaction: () => tr,
        changes: () => tr.changes,
        selection: () => ({
          set: tr.selection,
          before: tr.startState.selection,
          after: tr.newSelection,
        }),
        effects: () => tr.effects,
        annotations: () => tr.annotations,
      } satisfies Record<Exclude<typeof part, "decorations">, () => unknown>;
      // Anything else (an older panel's part): the transaction.
      const value = Object.hasOwn(values, part) ? values[part]() : tr;
      console.log(
        `[wordgard-devtools] transaction #${index}${part == "transaction" ? "" : `, ${part}`}`,
        value
      );
    },
    indexOf: (entry, tr) => logs.get(entry)?.items.find((item) => item.tr == tr)?.index ?? null,
    transaction: (entry, index) => held(entry, index).tr,
    transactions: (entry) => (logs.get(entry)?.items ?? []).map(({ index, tr }) => ({ index, tr })),
    prune: () => {
      for (const [entry, log] of logs) {
        if (registry.editors.get(entry.wg) == entry) continue;
        log.timer?.stop();
        logs.delete(entry);
        entry.recording = false;
      }
    },
  };
};
