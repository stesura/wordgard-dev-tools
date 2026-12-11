// How the Extensions tab names what it lists: Wordgard's exported facets by their qualified names,
// the app's unnamed ones numbered.
import * as wordgardCommand from "wordgard/command";
import * as wordgardEditor from "wordgard/editor";
import * as wordgardState from "wordgard/state";
import { PRECEDENCES, type Precedence } from "../protocol/extensions.ts";

const isObject = (value: unknown): value is object => typeof value == "object" && value != null;

/** A value of a namespace by its path, or undefined: a Wordgard without it isn't an error. */
export const read = (from: unknown, keys: string[]): unknown =>
  keys.reduce<unknown>(
    (value, key) =>
      isObject(value) || typeof value == "function" ? Reflect.get(value, key) : undefined,
    from
  );

const KNOWN: [unknown, string][] = [
  ...[
    "editable",
    "contentAttributes",
    "editorAttributes",
    "styleModule",
    "scrollHandler",
    "transactionListener",
    "updateListener",
    "cspNonce",
    "coveredMargins",
    "clipboardOutputFilter",
    "clipboardOutputHTMLFilter",
    "clipboardTextSerializer",
    "clipboardOutputTextFilter",
    "clipboardInputFilter",
    "clipboardInputHTMLFilter",
    "clipboardTextParser",
    "clipboardInputTextFilter",
    "pasteHandler",
    "dropHandler",
    "exceptionSink",
    "cursorBlinkRate",
    "mouseSelectionStyle",
    "dragMovesSelection",
    "colorScheme",
  ].map((name): [unknown, string] => [wordgardEditor, `Wordgard.${name}`]),
  [wordgardEditor, "Decoration.Point.source"],
  [wordgardEditor, "Decoration.Range.source"],
  [wordgardEditor, "KeyBinding.source"],
  [wordgardEditor, "KeyBinding.useDefaultKeymap"],
  [wordgardEditor, "Panel.show"],
  [wordgardEditor, "Tooltip.show"],
  [wordgardState, "GardState.readOnly"],
  [wordgardState, "GardState.isAtom"],
  [wordgardState, "GardState.schemaElement"],
  [wordgardState, "GardState.textLTR"],
  [wordgardState, "GardState.textblockLTR"],
  [wordgardState, "GardState.visualCursorMotion"],
  [wordgardState, "Transaction.extender"],
  [wordgardState, "Transaction.appender"],
  [wordgardCommand, "Menu.source"],
];

let known: Map<unknown, string> | null = null;
/** The facets Wordgard exports, by their qualified names: clearer than their debug names. */
export const knownFacets = () =>
  (known ??= new Map(
    KNOWN.map(([from, name]): [unknown, string] => [read(from, name.split(".")), name]).filter(
      ([facet]) => facet != null
    )
  ));

// Unnamed ones are numbered as first seen, page-wide: the same facet or compartment keeps its
// number across reloads.
const numbered = () => {
  const numbers = new WeakMap<object, number>();
  let count = 0;
  return (value: object) => {
    let n = numbers.get(value);
    if (n == null) numbers.set(value, (n = ++count));
    return n;
  };
};
export const facetNumber = numbered();
export const compartmentNumber = numbered();
export const derivedNumber = numbered();

export const precedence = (prec: number): Precedence => PRECEDENCES[prec] ?? "default";

export const className = (ext: object) => {
  const name = ext.constructor?.name;
  return name && name != "Object" ? name : null;
};

/** `{name, extension}`: a plain object's own name. A class's `name` may mean anything else. */
export const ownName = (ext: unknown) => {
  if (!isObject(ext) || Array.isArray(ext)) return null;
  const proto: unknown = Object.getPrototypeOf(ext);
  if (proto !== Object.prototype && proto !== null) return null;
  return "extension" in ext && ext.extension && "name" in ext && typeof ext.name == "string"
    ? ext.name || null
    : null;
};
