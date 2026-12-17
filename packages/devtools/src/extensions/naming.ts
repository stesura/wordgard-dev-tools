// How the Extensions tab names what it lists: Wordgard's exported facets by their qualified names,
// the app's unnamed ones numbered.
import * as wordgardCommand from "wordgard/command";
import * as wordgardEditor from "wordgard/editor";
import * as wordgardState from "wordgard/state";
import { PRECEDENCES, type Precedence } from "../protocol/extensions.ts";

const isObject = (value: unknown): value is object => typeof value == "object" && value != null;

let known: Map<unknown, string> | null = null;
/** The facets Wordgard exports, by their qualified names: clearer than their debug names. */
export const knownFacets = () => {
  if (known) return known;
  const { Wordgard, Decoration, KeyBinding, Panel, Tooltip } = wordgardEditor;
  const { GardState, Transaction } = wordgardState;
  const { Menu } = wordgardCommand;
  const entries: [unknown, string][] = [
    [Wordgard.editable, "Wordgard.editable"],
    [Wordgard.contentAttributes, "Wordgard.contentAttributes"],
    [Wordgard.editorAttributes, "Wordgard.editorAttributes"],
    [Wordgard.styleModule, "Wordgard.styleModule"],
    [Wordgard.scrollHandler, "Wordgard.scrollHandler"],
    [Wordgard.transactionListener, "Wordgard.transactionListener"],
    [Wordgard.updateListener, "Wordgard.updateListener"],
    [Wordgard.cspNonce, "Wordgard.cspNonce"],
    [Wordgard.coveredMargins, "Wordgard.coveredMargins"],
    [Wordgard.clipboardOutputFilter, "Wordgard.clipboardOutputFilter"],
    [Wordgard.clipboardOutputHTMLFilter, "Wordgard.clipboardOutputHTMLFilter"],
    [Wordgard.clipboardTextSerializer, "Wordgard.clipboardTextSerializer"],
    [Wordgard.clipboardOutputTextFilter, "Wordgard.clipboardOutputTextFilter"],
    [Wordgard.clipboardInputFilter, "Wordgard.clipboardInputFilter"],
    [Wordgard.clipboardInputHTMLFilter, "Wordgard.clipboardInputHTMLFilter"],
    [Wordgard.clipboardTextParser, "Wordgard.clipboardTextParser"],
    [Wordgard.clipboardInputTextFilter, "Wordgard.clipboardInputTextFilter"],
    [Wordgard.pasteHandler, "Wordgard.pasteHandler"],
    [Wordgard.dropHandler, "Wordgard.dropHandler"],
    [Wordgard.exceptionSink, "Wordgard.exceptionSink"],
    [Wordgard.cursorBlinkRate, "Wordgard.cursorBlinkRate"],
    [Wordgard.mouseSelectionStyle, "Wordgard.mouseSelectionStyle"],
    [Wordgard.dragMovesSelection, "Wordgard.dragMovesSelection"],
    [Wordgard.colorScheme, "Wordgard.colorScheme"],
    [Decoration.Point.source, "Decoration.Point.source"],
    [Decoration.Range.source, "Decoration.Range.source"],
    [KeyBinding.source, "KeyBinding.source"],
    [KeyBinding.useDefaultKeymap, "KeyBinding.useDefaultKeymap"],
    [Panel.show, "Panel.show"],
    [Tooltip.show, "Tooltip.show"],
    [GardState.readOnly, "GardState.readOnly"],
    [GardState.parseRule, "GardState.parseRule"],
    [GardState.isAtom, "GardState.isAtom"],
    [GardState.schemaElement, "GardState.schemaElement"],
    [GardState.textLTR, "GardState.textLTR"],
    [GardState.textblockLTR, "GardState.textblockLTR"],
    [GardState.visualCursorMotion, "GardState.visualCursorMotion"],
    [Transaction.extender, "Transaction.extender"],
    [Transaction.appender, "Transaction.appender"],
    [Menu.Item.source, "Menu.Item.source"],
  ];
  return (known = new Map(entries));
};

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
