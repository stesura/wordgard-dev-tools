import { asSet, walkSet, type TypedSet } from "./sets.ts";
import { wordgardObject } from "./wordgard-objects.ts";

// Loaded with the serialisers, on the first panel request. Values made safe to send: structured-
// cloneable, with depth, cycle and size limits.

export const PREVIEW_LENGTH = 80;
const DEPTH = 6;
/** Nodes longer than this (in positions) don't send their JSON. */
export const JSON_LIMIT = 10_000;

export const truncate = (text: string, max = PREVIEW_LENGTH) =>
  text.length > max ? text.slice(0, max - 1) + "…" : text;

const hasToJSON = (value: object): value is { toJSON: () => unknown } =>
  "toJSON" in value && typeof value.toJSON == "function";

const tryToJSON = (value: {
  toJSON: () => unknown;
}): { ok: true; value: unknown } | { ok: false } => {
  try {
    return { ok: true, value: value.toJSON() };
  } catch {
    return { ok: false };
  }
};

/** Entries a serialised Wordgard set holds; the rest are counted. */
const SET_ENTRIES = 200;

/**
 * A Wordgard set as its entries, not its chunks: points as [pos, side, value], ranges as
 * [from, to, value].
 */
const safeSet = (set: TypedSet, entries: number, inner: (value: unknown) => unknown) => {
  const { items, total, exact } = walkSet(set, entries);
  const out: Record<string, unknown> = {
    [set.kind == "point" ? "[PointSet]" : "[RangeSet]"]: items.map((item) =>
      set.kind == "point"
        ? [item.from, item.side, inner(item.value)]
        : [item.from, item.to, inner(item.value)]
    ),
  };
  // `exact: false`: at least that many more.
  if (total > items.length) Object.assign(out, { more: total - items.length, exact });
  return out;
};

/** Values a copy may visit; below zero after, it was cut. */
export type Budget = { left: number };

/** A set's entries kept, the rest counted; a budget of values, past which the rest is cut. */
export type Limits = { setEntries?: number; budget?: Budget };

/**
 * A structured-cloneable copy of a value, with depth and cycle limits; with a budget, past it the
 * rest is "[Cut]".
 */
export const toSafe = (
  value: unknown,
  depth = DEPTH,
  seen = new Set<object>(),
  limits: Limits = {}
): unknown => {
  const { setEntries = SET_ENTRIES, budget } = limits;
  if (budget && budget.left-- <= 0) return "[Cut]";
  if (typeof value == "bigint") return `${value}n`;
  if (typeof value == "symbol") return value.toString();
  if (typeof value == "function") return `[Function ${value.name || "anonymous"}]`;
  if (typeof value != "object" || value == null) return value;
  if (seen.has(value)) return "[Circular]";
  const named = wordgardObject(value);
  if (named) return named;
  // `Node` is undefined outside a browser (a repro script in Node).
  if (typeof Node != "undefined" && value instanceof Node) return `[${value.nodeName}]`;
  if (value instanceof Error) return { name: value.name, message: value.message };
  if (ArrayBuffer.isView(value)) return `[${value.constructor.name}(${value.byteLength} bytes)]`;
  if (depth <= 0) return Array.isArray(value) ? `[Array(${value.length})]` : "[Object]";
  seen.add(value);
  try {
    const inner = (v: unknown) => toSafe(v, depth - 1, seen, limits);
    if (Array.isArray(value)) return value.map(inner);
    if (value instanceof Map) return { "[Map]": [...value].map(inner) };
    if (value instanceof Set) return { "[Set]": [...value].map(inner) };
    const set = asSet(value);
    if (set) return safeSet(set, setEntries, inner);
    // Wordgard nodes and marks, dates. Some toJSON methods need arguments (a state): then the
    // object's own properties.
    if (hasToJSON(value)) {
      const json = tryToJSON(value);
      if (json.ok) return toSafe(json.value, depth, seen, limits);
    }
    const out: Record<string, unknown> = {};
    for (const [key, v] of Object.entries(value)) out[key] = inner(v);
    return out;
  } finally {
    seen.delete(value);
  }
};

export const preview = (value: unknown): string | null => {
  if (value == null) return null;
  const set = asSet(value);
  if (set) {
    const { total, exact } = walkSet(set, 0, 2000);
    return `${set.kind == "point" ? "PointSet" : "RangeSet"}(${total}${exact ? "" : "+"})`;
  }
  return truncate(JSON.stringify(toSafe(value, 3, undefined, { setEntries: 5 })) ?? String(value));
};
