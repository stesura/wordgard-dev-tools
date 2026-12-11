import type { Mark, Node } from "wordgard/doc";
import * as wordgardDoc from "wordgard/doc";
import * as wordgardEditor from "wordgard/editor";
import type { GardState } from "wordgard/state";
import { renderElt, selectorText } from "./decorations.ts";
import { tagFacetsOf, type TagFacets } from "../shared/internals.ts";
import type { TagDecorations } from "../protocol/schema.ts";
import type { TypeDecorations } from "../schema/schema.ts";
import { preview } from "../shared/values.ts";

// Loaded with the serialisers, on the first panel request. Tag decorations live in private facets
// (see internals.ts); their functions of a tag are called only with a real node's tag.

const PLACES = ["before", "after", "start", "end"];

const isObject = (value: unknown): value is object => typeof value == "object" && value != null;

const isWidget = (value: unknown): value is wordgardEditor.Widget =>
  typeof wordgardEditor.Widget == "function" && value instanceof wordgardEditor.Widget;

/** The facets, from providers the public factories build on this schema's types. */
export const tagFacets = (state: GardState): TagFacets => {
  const { Decoration, Widget } = wordgardEditor;
  const { Elt } = wordgardDoc;
  const [node] = state.schema.nodes;
  const [mark] = state.schema.marks;
  const widget = () => Widget.define({ render: () => document.createElement("span") }).of(null);
  return tagFacetsOf({
    shape: () => node && Decoration.Tag.shape(node, () => widget()),
    wrapper: () => node && Decoration.Tag.wrapper(node, Elt.mk("span", [0])),
    widget: () => node && Decoration.Tag.widget(node, "before", widget()),
    attribute: () => node && Decoration.Tag.attribute(node, "x", ""),
    markShape: () => mark && Decoration.Mark.shape(mark, { element: "span" }),
  });
};

/** A facet's value, guarded: an unknown facet or a throwing combine reads as nothing. */
const read = (state: GardState, facet: GardState.Facet<unknown, unknown> | null): unknown => {
  if (!facet) return undefined;
  try {
    return state.facet(facet.reader);
  } catch {
    return undefined;
  }
};

const entries = (value: unknown): object[] => (Array.isArray(value) ? value.filter(isObject) : []);

const shapeText = (shape: unknown) =>
  isWidget(shape) ? `⟨widget ${preview(shape.value) ?? ""}⟩`.replace(" ⟩", "⟩") : renderElt(shape);

/** Calls an app's function of a tag, guarded. */
const evaluate = (fn: (tag: Node.Tag) => unknown, tag: Node.Tag) => {
  try {
    return { value: fn(tag), error: null };
  } catch (e) {
    return { value: undefined, error: e instanceof Error ? e.message : String(e) };
  }
};

const isTagFunction = (value: unknown): value is (tag: Node.Tag) => unknown =>
  typeof value == "function";

/**
 * Each node type's tag decorations, as they're read. Functions of the tag are evaluated on the
 * first node of the type.
 */
const createCollector = (state: GardState) => {
  const { doc } = state;
  // Walked once, when a function needs it.
  let firsts: Map<Node.Type, { tag: Node.Tag; pos: number }> | null = null;
  const firstOf = (type: Node.Type) => {
    if (!firsts) {
      const found = new Map<Node.Type, { tag: Node.Tag; pos: number }>([
        [doc.type, { tag: doc.tag, pos: 0 }],
      ]);
      doc.iterate((node: Node, pos: number) => {
        if (!found.has(node.type)) found.set(node.type, { tag: node.tag, pos });
      });
      firsts = found;
    }
    return firsts.get(type);
  };
  const nodes = new Map<Node.Type, TagDecorations>();
  const of = (type: Node.Type) => {
    let found = nodes.get(type);
    if (!found) {
      found = { shape: null, wrappers: [], widgets: [], attributes: [], at: null, errors: [] };
      nodes.set(type, found);
    }
    return found;
  };
  /**
   * A function of the tag's result, as text; never called without a real node of the type.
   * Wordgard wraps a constant as `() => value`: no tag needed.
   */
  const evaluated = (
    type: Node.Type,
    value: unknown,
    text: (result: unknown) => string
  ): string => {
    if (!isTagFunction(value)) return text(value);
    if (value.length == 0) {
      const constant = evaluate(() => Reflect.apply(value, undefined, []), doc.tag);
      if (constant.error == null) return text(constant.value);
      of(type).errors.push(constant.error);
      return "function (it threw)";
    }
    const first = firstOf(type);
    if (!first) return "function (no node of this type to evaluate it on)";
    of(type).at = first.pos;
    const { value: result, error } = evaluate(value, first.tag);
    if (error != null) {
      of(type).errors.push(error);
      return "function (it threw)";
    }
    return text(result);
  };
  // The schema's own types, by identity.
  const nodeType = (value: unknown) => state.schema.nodes.find((t) => t === value) ?? null;
  return { nodes, of, evaluated, nodeType };
};

type Collector = ReturnType<typeof createCollector>;

const wrapperText = (entry: object) => {
  const target = "target" in entry ? selectorText(entry.target) : null;
  const elt = "elt" in entry ? renderElt(entry.elt) : "?";
  return target ? `${elt} around ${target}` : elt;
};

const widgetText = (c: Collector, type: Node.Type, entry: object) => {
  const place =
    "place" in entry && typeof entry.place == "number" ? (PLACES[entry.place] ?? "?") : "?";
  const widget = "widget" in entry ? entry.widget : undefined;
  return `${place}: ${c.evaluated(type, widget, shapeText)}`;
};

const attributeText = (c: Collector, type: Node.Type, entry: object) => {
  const name = "attr" in entry ? String(entry.attr) : "?";
  const target = "target" in entry ? selectorText(entry.target) : null;
  const value = c.evaluated(type, "value" in entry ? entry.value : undefined, (v) =>
    JSON.stringify(String(v))
  );
  return `${name}=${value}${target ? ` on ${target}` : ""}`;
};

/** The mark types whose shape a decoration overrides, with the shape. */
const markShapes = (state: GardState, value: unknown) => {
  const marks = new Map<Mark.Type, { shape: object }>();
  if (value instanceof Map)
    for (const [key, modified] of value) {
      const type = state.schema.marks.find((t) => t === key);
      const spec = isObject(modified) && "spec" in modified ? modified.spec : null;
      if (type && isObject(spec) && "shape" in spec && isObject(spec.shape))
        marks.set(type, { shape: spec.shape });
    }
  return marks;
};

/** What the editor's tag decorations do to each node type, and which mark shapes they override. */
export const typeDecorations = (state: GardState): TypeDecorations => {
  const facets = tagFacets(state);
  const c = createCollector(state);
  const shapes = read(state, facets.shape);
  if (shapes instanceof Map)
    for (const [key, fn] of shapes) {
      const type = c.nodeType(key);
      if (type) c.of(type).shape = c.evaluated(type, fn, shapeText);
    }
  // A list facet's entries, each on its node type.
  const each = (
    facet: GardState.Facet<unknown, unknown> | null,
    add: (type: Node.Type, entry: object) => void
  ) => {
    for (const entry of entries(read(state, facet))) {
      const type = "type" in entry ? c.nodeType(entry.type) : null;
      if (type) add(type, entry);
    }
  };
  each(facets.wrapper, (type, entry) => c.of(type).wrappers.push(wrapperText(entry)));
  each(facets.widget, (type, entry) => c.of(type).widgets.push(widgetText(c, type, entry)));
  each(facets.attribute, (type, entry) =>
    c.of(type).attributes.push(attributeText(c, type, entry))
  );
  return { nodes: c.nodes, marks: markShapes(state, read(state, facets.markShape)) };
};
