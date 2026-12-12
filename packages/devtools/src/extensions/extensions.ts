import * as wordgardEditor from "wordgard/editor";
import * as wordgardState from "wordgard/state";
import type { GardState } from "wordgard/state";
import { sourcesOf } from "../decorations/decorations.ts";
import { fieldsOf } from "../fields/fields.ts";
import {
  DEFAULT,
  classify,
  compartmentOf,
  inside,
  isField,
  providerOf,
  type Provider,
} from "../shared/internals.ts";
import type { Path } from "../protocol/document.ts";
import {
  PRECEDENCES,
  type DetailValue,
  type ExtensionDetail,
  type ExtensionNode,
  type ExtensionsInfo,
  type FacetOrder,
  type FacetValue,
  type Precedence,
} from "../protocol/extensions.ts";
import type { Entry } from "../page/registry.ts";
import { preview, toSafe } from "../shared/values.ts";
import { tagFacets } from "../decorations/tags.ts";
import {
  className,
  compartmentNumber,
  derivedNumber,
  facetNumber,
  read,
  knownFacets,
  ownName,
  precedence,
} from "./naming.ts";

// Loaded with the serialisers, on the first panel request. The tree replays Wordgard's own walk
// of a configuration (`flatten` in wordgard/state): what it keeps, at which precedence.

/** Rows sent per request. */
export const EXTENSIONS = 5000;
/** What an unnamed array's summary lists before "+n more". */
const HOLDS = 4;
/**
 * A detail value past this, as JSON, isn't sent: `toSafe` bounds depth, not breadth. The panel
 * draws only the rows in view; the cost is the copy, sent on each state change while selected.
 */
const DETAIL_LIMIT = 1_000_000;
/** Levels a detail value keeps: the panel's tree opens them one at a time. */
const DETAIL_DEPTH = 12;
/** Values a detail copy visits before giving up: a broad value isn't copied whole to be refused. */
const DETAIL_VALUES = 100_000;

/** The app's names: `wordgardDevtools({fields, names})`. */
export type Labels = Pick<Entry, "fields" | "names">;

type Shape = {
  node: ExtensionNode;
  ext: unknown;
  facet: GardState.Facet<unknown, unknown> | null;
  field: GardState.Field<unknown> | GardState.Field.Derived<unknown> | null;
  /** Its label is the app's (by `names`, or an object's `name`). */
  named: boolean;
  children: Shape[];
};

/**
 * Which occurrence of each extension Wordgard keeps: its highest precedence, the first at that
 * precedence; a later, higher one removes an earlier one. Keyed by the occurrence's walk path.
 */
const keptOccurrences = (state: GardState) => {
  const kept = new Map<unknown, string>();
  const seen = new Map<unknown, number>();
  const inner = (ext: unknown, prec: number, at: string) => {
    const was = seen.get(ext);
    if (was != null && was <= prec) return;
    seen.set(ext, prec);
    kept.set(ext, at);
    const c = classify(ext);
    if (c.kind == "group") c.items.forEach((e, i) => inner(e, prec, `${at}.${i}`));
    else {
      const next = inside(c, state, prec);
      if (next) inner(next.content, next.prec, `${at}.${next.step}`);
    }
  };
  inner(state.config.base, DEFAULT, "r");
  return { kept, seen };
};

const build = (state: GardState, labels: Labels): { root: Shape; facets: FacetOrder[] } => {
  // The app's names, by identity: the first name given to a value.
  const named = new Map<unknown, string>();
  for (const [name, value] of Object.entries(labels.names ?? {}))
    if (!named.has(value)) named.set(value, name);
  const { kept, seen } = keptOccurrences(state);
  // Every prefix of a kept occurrence: a dropped one holding a kept one is walked.
  const holding = new Set<string>();
  for (const at of kept.values()) {
    const parts = at.split(".");
    for (let i = 1; i < parts.length; i++) holding.add(parts.slice(0, i).join("."));
  }
  const fields = fieldsOf(state);
  const sources = sourcesOf(state);
  const pointSource = read(wordgardEditor, ["Decoration", "Point", "source"]);
  const rangeSource = read(wordgardEditor, ["Decoration", "Range", "source"]);
  // Wordgard's private tag facets, named by the factories that provide them.
  const tagged = tagFacets(state);
  const facetNames = new Map(knownFacets());
  for (const [facet, name] of [
    [tagged.shape, "Decoration.Tag.shape"],
    [tagged.wrapper, "Decoration.Tag.wrapper"],
    [tagged.widget, "Decoration.Tag.widget"],
    [tagged.attribute, "Decoration.Tag.attribute"],
    [tagged.markShape, "Decoration.Mark.shape"],
  ] satisfies [unknown, string][])
    if (facet) facetNames.set(facet, name);
  /** The app's name, Wordgard's export, or the facet's debug name (`Facet.define({name})`). */
  const facetName = (facet: GardState.Facet<unknown, unknown>) =>
    named.get(facet) ?? facetNames.get(facet) ?? facet.name ?? null;
  const facetLabel = (facet: GardState.Facet<unknown, unknown>) =>
    facetName(facet) ?? `facet #${facetNumber(facet)}`;
  let count = 0;

  const shape = (
    ext: unknown,
    node: Omit<ExtensionNode, "children" | "more" | "duplicate" | "order">
  ): Shape => ({
    node: { ...node, duplicate: false, order: null, children: [], more: 0 },
    ext,
    facet: null,
    field: null,
    named: false,
    children: [],
  });

  const base = { value: null, field: null, source: null, facet: null };

  const add = (parent: Shape, ext: unknown, prec: number, where: string) => {
    if (count >= EXTENSIONS) {
      parent.node.more++;
      return;
    }
    const child = row(ext, prec, where);
    parent.children.push(child);
    parent.node.children.push(child.node);
  };

  /** The rows for some content: a kept, unnamed array's items, or the one row. */
  const contents = (parent: Shape, content: unknown, prec: number, at: string) => {
    if (Array.isArray(content) && kept.get(content) == at && ownLabel(content) == null)
      content.forEach((ext, i) => add(parent, ext, prec, `${at}.${i}`));
    else add(parent, content, prec, at);
  };

  const row = (ext: unknown, prec: number, at: string): Shape => {
    count++;
    const p = precedence(prec);
    if (kept.get(ext) != at) {
      const dropped = shape(ext, {
        ...base,
        kind: classify(ext).kind,
        label: labelOf(ext),
        prec: p,
        value: `duplicate: kept at ${precedence(seen.get(ext) ?? prec)} precedence`,
      });
      dropped.node.duplicate = true;
      dropped.named = ownLabel(ext) != null;
      // Only what it holds that Wordgard keeps from here: it says nothing of its own.
      if (holding.has(at)) children(dropped, ext, prec, at);
      return dropped;
    }
    // One item: shown in its parent's place, unless named.
    if (Array.isArray(ext) && ext.length == 1 && ownLabel(ext) == null)
      return row(ext[0], prec, `${at}.0`);
    const made = shape(ext, { ...base, kind: classify(ext).kind, label: labelOf(ext), prec: p });
    made.named = ownLabel(ext) != null;
    describe(made, ext);
    children(made, ext, prec, at);
    if (made.node.kind == "group" && !made.named) made.node.value = holds(made);
    return made;
  };

  /** The app's name for an extension: by `names` (itself, or its compartment), or its own. */
  const ownLabel = (ext: unknown): string | null => {
    const compartment = compartmentOf(ext);
    return (
      named.get(ext) ??
      (compartment ? named.get(compartment.compartment) : undefined) ??
      ownName(ext)
    );
  };

  const fieldName = (field: GardState.Field<unknown>) =>
    Object.entries(labels.fields ?? {}).find(([, f]) => f == field)?.[0];

  const labelOf = (ext: unknown): string => {
    const c = classify(ext);
    // `fields` first, as the Fields tab names a field.
    const own = (c.kind == "field" ? fieldName(c.field) : null) ?? ownLabel(ext);
    if (own != null) return own;
    switch (c.kind) {
      case "group":
        return `${c.items.length} extensions`;
      case "compartment":
        return c.compartment.name ?? `compartment #${compartmentNumber(c.compartment)}`;
      case "precedence":
        return precedence(c.prec);
      case "field":
        return c.field.name ?? `field #${fields.indexOf(c.field) + 1}`;
      case "derived field":
        return c.field.name ?? `derived field #${derivedNumber(c.field)}`;
      case "facet":
        return facetLabel(c.provider.facet);
      case "object":
        return className(c.object) ?? "extension object";
      case "unknown":
        return "unknown extension";
    }
  };

  /** A kept row's own values: a field's index, a facet's value and name, a source's index. */
  const describe = (made: Shape, ext: unknown) => {
    const { node } = made;
    const c = classify(ext);
    switch (c.kind) {
      // Named, an array or a precedence says what it is in its value.
      case "group":
        if (made.named) node.value = `${c.items.length} extensions`;
        break;
      case "precedence":
        if (made.named) node.value = `${precedence(c.prec)} precedence`;
        break;
      case "compartment":
        if ((c.compartment.get(state) ?? c.inner) !== c.inner) node.value = "reconfigured";
        break;
      case "field": {
        made.field = c.field;
        const index = fields.indexOf(c.field);
        node.field = index < 0 ? null : index;
        break;
      }
      case "derived field":
        made.field = c.field;
        break;
      case "facet":
        describeProvider(made, c.provider);
        break;
      case "object":
        break;
      case "unknown":
        node.value = preview(ext);
    }
  };

  /** A facet value's row: its value, its facet (and its name), a source's index. */
  const describeProvider = (made: Shape, provider: Provider) => {
    const { node } = made;
    node.value = provider.isStatic
      ? (preview(provider.value) ?? String(provider.value))
      : "computed";
    node.facet = facetName(provider.facet);
    made.facet = provider.facet;
    if (provider.isStatic && (provider.facet === pointSource || provider.facet === rangeSource)) {
      const kind = provider.facet === pointSource ? "point" : "range";
      const index = sources.findIndex((s) => s.kind == kind && s.fn === provider.value);
      node.source = index < 0 ? null : index;
    }
  };

  /**
   * What an unnamed array holds, for its row: its kept fields, facets' values, compartments and
   * named rows, by label and count. Arrays and precedences are looked into; the rest, not.
   */
  const holds = (group: Shape) => {
    const counts = new Map<string, number>();
    const walk = (shape: Shape) => {
      for (const child of shape.children) {
        const { kind, label, duplicate } = child.node;
        // A dropped row holds only what Wordgard keeps from there.
        if (duplicate) walk(child);
        else if ((kind == "group" || kind == "precedence") && !child.named) walk(child);
        else counts.set(label, (counts.get(label) ?? 0) + 1);
      }
    };
    walk(group);
    if (counts.size == 0) return null;
    const listed = [...counts]
      .slice(0, HOLDS)
      .map(([label, n]) => (n > 1 ? `${label} ×${n}` : label));
    const rest = counts.size - HOLDS;
    return `holds ${listed.join(", ")}${rest > 0 ? `, +${rest} more` : ""}`;
  };

  /** The rows inside: walked at the paths `keptOccurrences` recorded. */
  const children = (made: Shape, ext: unknown, prec: number, at: string) => {
    const c = classify(ext);
    if (c.kind == "group") c.items.forEach((e, i) => add(made, e, prec, `${at}.${i}`));
    else {
      const next = inside(c, state, prec);
      if (next) contents(made, next.content, next.prec, `${at}.${next.step}`);
    }
  };

  const root = shape(state.config.base, {
    ...base,
    kind: "configuration",
    label: "configuration",
    prec: "default",
  });
  contents(root, state.config.base, DEFAULT, "r");

  // Each facet's kept values, in tree order: Wordgard's walk order. `flatten` puts each in its
  // precedence's bucket in that order, then joins the buckets: the facet's input.
  const byFacet = new Map<
    GardState.Facet<unknown, unknown>,
    { label: string; wordgard: string | null; values: FacetValue[]; nodes: ExtensionNode[] }
  >();
  const walk = (parent: Shape, path: Path, from: string[]) =>
    parent.children.forEach((child, i) => {
      const at = [...path, i];
      const provider = child.node.duplicate ? null : providerOf(child.ext);
      if (provider) {
        let facet = byFacet.get(provider.facet);
        if (!facet)
          byFacet.set(
            provider.facet,
            (facet = {
              label: facetLabel(provider.facet),
              wordgard: facetNames.get(provider.facet) ?? null,
              values: [],
              nodes: [],
            })
          );
        facet.values.push({
          path: at,
          prec: child.node.prec,
          value: child.node.value,
          from: from.join(" › "),
        });
        facet.nodes.push(child.node);
      }
      const unnamedArray = child.node.kind == "group" && !child.named;
      walk(child, at, unnamedArray ? from : [...from, child.node.label]);
    });
  walk(root, [], []);
  const rank = (prec: Precedence) => PRECEDENCES.indexOf(prec);
  const numbered = (facet: GardState.Facet<unknown, unknown>) => facetName(facet) == null;
  const sorted = [...byFacet].toSorted(([a, x], [b, y]) =>
    numbered(a) != numbered(b)
      ? Number(numbered(a)) - Number(numbered(b))
      : numbered(a)
        ? facetNumber(a) - facetNumber(b)
        : x.label.localeCompare(y.label)
  );
  const facets = sorted.map(([, facet], index): FacetOrder => {
    const order = facet.values
      .map((value, i) => ({ value, node: facet.nodes[i] }))
      .toSorted((a, b) => rank(a.value.prec) - rank(b.value.prec));
    order.forEach(({ node }, i) => {
      if (node) node.order = { facet: index, index: i, of: order.length };
    });
    return {
      label: facet.label,
      wordgard: facet.wordgard,
      values: order.map(({ value }) => value),
      reordered: order.some(({ value }, i) => value !== facet.values[i]),
    };
  });
  return { root, facets };
};

type Cached = Labels & { shape: Shape; facets: FacetOrder[]; count: number };
const byConfig = new WeakMap<GardState.Configuration, Cached>();

const shapeOf = (state: GardState, labels: Labels): Cached => {
  const cached = byConfig.get(state.config);
  // The registry replaces either object when the app adds names.
  if (cached && cached.fields == labels.fields && cached.names == labels.names) return cached;
  const { root, facets } = build(state, labels);
  let count = 0;
  const countRows = (s: Shape) => {
    count++;
    s.children.forEach(countRows);
  };
  root.children.forEach(countRows);
  const made = { fields: labels.fields, names: labels.names, shape: root, facets, count };
  byConfig.set(state.config, made);
  return made;
};

/** The configuration's extensions, as a tree. Cached per configuration: its values are static. */
export const extensions = (state: GardState, labels: Labels = {}): ExtensionsInfo => {
  const { shape, facets, count } = shapeOf(state, labels);
  const capped = (s: Shape): boolean => s.node.more > 0 || s.children.some(capped);
  return { root: shape.node, count, capped: capped(shape), facets };
};

const at = (state: GardState, labels: Labels, path: Path) => {
  let found: Shape | undefined = shapeOf(state, labels).shape;
  for (const index of path) found = found?.children[index];
  if (!found) throw new Error("That extension is no longer there");
  return found;
};

const guarded = (read: () => unknown): DetailValue => {
  try {
    const budget = { left: DETAIL_VALUES };
    const value = toSafe(read(), DETAIL_DEPTH, undefined, { budget });
    if (budget.left < 0)
      return { error: `Too large to show (over ${DETAIL_VALUES} values): log it to the console.` };
    const size = JSON.stringify(value)?.length ?? 0;
    return size > DETAIL_LIMIT
      ? { error: `Too large to show (${size} characters as JSON): log it to the console.` }
      : { value };
  } catch (e) {
    return { error: e instanceof Error ? e.message : String(e) };
  }
};

/**
 * What a facet's order decides, now: for `schemaElement`, the block the document fills in, the
 * first node type that fits in it (a `defaultBlock` one first). Not when that's inline.
 */
const outcomeOf = (state: GardState, facet: GardState.Facet<unknown, unknown> | null) => {
  if (!facet || facet !== read(wordgardState, ["GardState", "schemaElement"])) return null;
  try {
    const tag = state.schema.defaultContentTag(state.doc.type);
    if (tag && !tag.type.isBlock) return null;
    return { label: "new block", value: tag ? tag.type.name : "none" };
  } catch {
    return null;
  }
};

/** A row's values in full: its own, its facet's now, a field's now. */
export const extensionDetail = (state: GardState, labels: Labels, path: Path): ExtensionDetail => {
  const { node, ext, facet, field } = at(state, labels, path);
  const provider = node.duplicate ? null : providerOf(ext);
  return {
    own: provider?.isStatic
      ? guarded(() => provider.value)
      : node.kind == "unknown"
        ? guarded(() => ext)
        : null,
    resolved: facet ? guarded(() => state.facet(facet.reader)) : null,
    value: field
      ? guarded(() => (isField(field) ? state.field(field, false) : state.field(field)))
      : null,
    outcome: outcomeOf(state, facet),
  };
};

/** Logs a row's extension, or its facet's value, live. */
export const logExtension = (state: GardState, labels: Labels, path: Path, resolved = false) => {
  const { node, ext, facet } = at(state, labels, path);
  if (resolved) {
    if (!facet) throw new Error(`${node.label} has no resolved value here`);
    console.log(
      `[wordgard-devtools] state.facet(${node.facet ?? node.label})`,
      state.facet(facet.reader)
    );
    return;
  }
  console.log(`[wordgard-devtools] ${node.label}`, ext);
};
