// The state's schema: node types, mark types and groups.

export type SchemaParam = {
  /** The spec's `defaultParam` (undefined when none). */
  default: unknown;
  /** The spec's `validate`: its string form, "function", or null. */
  validate: string | null;
};

/**
 * What applies to a type, as Wordgard resolved it (public API only: overrides themselves are
 * internal). `notes` says, per key, why a value isn't the spec's: "default" (the spec doesn't set
 * it), "override" (it differs from the spec's), "schema" (worked out from the whole schema).
 */
export type EffectiveSpec = {
  value: Record<string, unknown>;
  /** "decoration": added by the editor's tag decorations, not the type. */
  notes: Record<string, "default" | "override" | "schema" | "decoration">;
};

/**
 * What the editor's tag decorations (`Decoration.Tag.*`) do to a node type. Functions of the tag
 * are evaluated on the first node of the type in the document, at `at`, and never without one.
 */
export type TagDecorations = {
  /** `Decoration.Tag.shape`: the shape drawn instead of the type's. */
  shape: string | null;
  wrappers: string[];
  /** "before: ⟨widget …⟩" */
  widgets: string[];
  /** 'name="value"', with " on img" for a target. */
  attributes: string[];
  /** The node they were evaluated on; null when the document has none of the type. */
  at: number | null;
  /** What the app's functions threw. */
  errors: string[];
};

export type SchemaNodeType = {
  name: string;
  kind: "plot" | "leaf";
  inline: boolean;
  /**
   * Groups it matches (Wordgard's own by name, others numbered), besides the ones its kind
   * implies.
   */
  groups: string[];
  roles: string[];
  /**
   * As the spec says it (`block: …`, `inline: …`; an override may change it, `holds` is what
   * applies). Null for leaves.
   */
  content: string | null;
  /** The node types it may hold (`schema.canContain`). */
  holds: string[];
  /** The mark types allowed on it. */
  marks: string[];
  param: SchemaParam;
  flags: string[];
  /** Its DOM shape, briefly: `<p>`, a structure's HTML, … */
  shape: string;
  /** Its spec as JSON: groups, roles and queries by name, functions as `ƒ name(params)`. */
  spec: unknown;
  effective: EffectiveSpec;
  /** Null when no tag decoration applies to it. */
  decorations: TagDecorations | null;
  /** Drawn as an atom (`state.isAtom`): a shape decoration can change it. */
  atom: boolean;
};

export type SchemaMarkType = {
  name: string;
  /**
   * As the spec says it (an override may change it, `targets` is what applies), or null when it
   * has none.
   */
  target: string | null;
  /** The node types it may go on (`schema.markAllowed`). */
  targets: string[];
  rank: number | null;
  param: SchemaParam;
  flags: string[];
  shape: string;
  /** Its spec as JSON, as a node type's. */
  spec: unknown;
  effective: EffectiveSpec;
  /** The shape a `Decoration.Mark.shape` draws it with instead, or null. */
  decoration: string | null;
};

/** A node group: the node types in it, and where the schema names it. */
export type SchemaGroup = {
  /** Wordgard's own by name, a schema's numbered (groups have no names). */
  name: string;
  /** One of Wordgard's own groups, not the schema's. */
  builtIn: boolean;
  /**
   * Every type is in it or not by its kind or inline flag (Block, Inline, Leaf, Plot, All): types
   * don't list it.
   */
  implied: boolean;
  members: string[];
  /** Node types whose content spec names it. */
  inContentOf: string[];
  /** Mark types whose target spec names it. */
  inTargetOf: string[];
};

export type SchemaInfo = {
  /** The document type's name. */
  doc: string;
  lineBreak: string | null;
  nodes: SchemaNodeType[];
  marks: SchemaMarkType[];
  groups: SchemaGroup[];
};
