// The configuration's extensions, and the keymap they build.

import type { Path } from "./document.ts";

export type Precedence = "highest" | "high" | "default" | "low" | "lowest";
/** Wordgard's precedences, highest first (its `Prec` numbers them 0 to 4). */
export const PRECEDENCES: readonly Precedence[] = ["highest", "high", "default", "low", "lowest"];

export type ExtensionKind =
  | "configuration"
  | "group"
  | "precedence"
  | "compartment"
  | "field"
  | "derived field"
  | "facet"
  | "object"
  | "unknown";

/** One extension of the editor's configuration, nested as the app wrote it. */
export type ExtensionNode = {
  kind: ExtensionKind;
  /** "compartment #1", a field's name, a facet's name or "facet #n", an object's class name… */
  label: string;
  /** The precedence it applies at. */
  prec: Precedence;
  /** A static facet value's preview, or "computed"; a compartment's or a facet's note. */
  value: string | null;
  /** Wordgard drops it: the same extension is kept at this precedence or higher elsewhere. */
  duplicate: boolean;
  /** A field's index in the Fields tab. */
  field: number | null;
  /** A static decoration source's index, as the `decorations` request numbers sources. */
  source: number | null;
  /**
   * The first row providing a facet Wordgard exports or the app names: its resolved value is in
   * `extension`.
   */
  facet: string | null;
  /** A kept facet value's place among its facet's: `ExtensionsInfo.facets[facet].values[index]`. */
  order: { facet: number; index: number; of: number } | null;
  children: ExtensionNode[];
  /** Children left out past the size cap. */
  more: number;
};

/** A facet value, in the order Wordgard gives the facet its values. */
export type FacetValue = {
  /** Its row in the tree, by child indices. */
  path: Path;
  prec: Precedence;
  /** Its row's value. */
  value: string | null;
  /** The rows holding it, outermost first, unnamed arrays left out: "high › compartment #1". */
  from: string;
};

/**
 * A facet and its values, by precedence, then in configuration order. `wordgard`: its name when
 * Wordgard exports it (the label may be the app's).
 */
export type FacetOrder = { label: string; wordgard: string | null; values: FacetValue[] };

export type ExtensionsInfo = {
  root: ExtensionNode;
  /** Rows sent. */
  count: number;
  /** Some were left out (see each node's `more`). */
  capped: boolean;
  /** The facets with values in the tree: named ones by name, then numbered ones by number. */
  facets: FacetOrder[];
};

/** A row's values in the current state. */
export type ExtensionDetail = {
  /** A known facet's value (`state.facet`), on its first row. */
  resolved: string | null;
  /** A derived field's value; a field's. */
  value: string | null;
};

/** A key binding, as Wordgard's keymap holds it. */
export type KeyBindingInfo = {
  /** Its place in the keymap: `logKeyBinding`'s. */
  index: number;
  /** As the spec says it: this platform's own key when the spec has one, else `key`. */
  key: string | null;
  /** `Mod-` spelled out for this platform. */
  platformKey: string | null;
  char: string | null;
  /** An `any` handler: called for every key. */
  any: boolean;
  /** Its command's name ("anonymous" without one); a bound command's parameter. */
  command: string | null;
  param: string | null;
  /** The command for `Shift-` plus its key. */
  shift: string | null;
  shiftParam: string | null;
  description: string | null;
  shiftDescription: string | null;
  group: string | null;
  allowDefault: boolean;
  /** From Wordgard's default keymap, after the configuration's own. */
  fromDefault: boolean;
};

/** The bindings in order: for a key, the first whose command returns true wins. */
export type KeymapInfo = {
  /** "other": a platform Wordgard doesn't tell, where only `key` applies. */
  platform: "mac" | "win" | "linux" | "other";
  bindings: KeyBindingInfo[];
};
