// The wire protocol between the panel and the page agent. Everything here is
// structured-cloneable: it crosses `postMessage` in the extension.

export const PROTOCOL = 4;
export const SOURCE = "wordgard-devtools";

/** Child indices from the document down to a node. `[]` is the document. */
export type Path = readonly number[];

export type TreeNode = {
  path: Path;
  name: string;
  /** Position before the node (0 for the document). */
  from: number;
  /** Position after the node. */
  to: number;
  childCount: number;
  marks: { name: string; preview: string | null }[];
  paramPreview: string | null;
  /** A text leaf's text, or a textblock's, truncated. */
  textPreview: string | null;
};

/** The whole document, nested: for the Structure tab. */
export type StructureNode = TreeNode & {
  children: StructureNode[];
  /** A text leaf's full text (its preview is truncated): for searching. */
  text?: string;
};

export type NodeDetail = TreeNode & {
  param: unknown;
  markValues: { name: string; value: unknown }[];
  /** A text leaf's full text. */
  text: string | null;
  /** `node.toJSON()`, or null for a node too large to send (the document, usually). */
  json: unknown;
};

/** One of a node's values, as the node pane lists them: logged live (its type, param, mark). */
export type NodePart = "type" | "path" | "range" | "param" | "text" | { mark: number };

export type SelectionInfo = {
  anchor: number;
  head: number;
  from: number;
  to: number;
  empty: boolean;
  /** `GardSelection.toJSON`, which names the selection type. */
  json: unknown;
  /** Innermost node holding the head: its plot, or its text leaf. */
  headPath: Path;
  anchorPath: Path;
  /** A node selection's node; null for other selections. */
  nodePath: Path | null;
  /** A cell selection's cells; null for other selections. */
  cells: CellsInfo | null;
  /** What typed text gets: `state.sel.activeMarks`. */
  activeMarks: MarkPreview[];
  /** They're the cursor's own (`GardSelection.Text.marks`), not those around it. */
  storedMarks: boolean;
};

/** `CellSelection` (`wordgard/table`): the rectangle between two cells of a table. */
export type CellsInfo = {
  /** The position directly in front of the anchor cell, and that cell. */
  anchorCell: number;
  anchorCellPath: Path;
  /** The position directly in front of the head cell, and that cell. */
  headCell: number;
  headCellPath: Path;
  /** Every selected cell, in document order. */
  paths: Path[];
};

export type MarkPreview = { name: string; preview: string | null };

/** `doc.resolve(pos)`, its nodes as tree nodes. */
export type ResolvedPos = {
  pos: number;
  /** Plots around it, not counting the document. */
  depth: number;
  /** The plot it points into. */
  parent: TreeNode;
  /** Into the parent's content; the text node's when `inText`. */
  index: number;
  /** The offset into the text node it falls in, or 0. */
  inText: number;
  /** The whole nodes either side: in a text node, that node both times. */
  nodeBefore: TreeNode | null;
  nodeAfter: TreeNode | null;
  /** In a text node: its text before and after the position, truncated. */
  textBefore: string | null;
  textAfter: string | null;
  textblock: TreeNode | null;
  /** At the very start or end of its parent's content (never inside a text node). */
  atStart: boolean;
  atEnd: boolean;
  /** Inline marks active at the position. */
  marks: MarkPreview[];
};

/** A slice's token: a plot opened or closed, or a whole node. */
export type SliceToken =
  | { kind: "open"; name: string }
  | { kind: "close" }
  | { kind: "node"; name: string; text: string | null; marks: string[] };

/** `selection.toSlice(doc)`: what copying the selection takes. */
export type SliceInfo = {
  length: number;
  /** `textContent()`, truncated. */
  text: string;
  /** The first tokens, up to a limit. */
  tokens: SliceToken[];
  /** Tokens past the limit. */
  more: number;
  /** The plots around it, innermost first. */
  context: string[];
  /** The tokens' JSON, or null for a slice too large to send. */
  json: unknown;
};

/** The selection, resolved: for the Selection tab. */
export type SelectionDetail = {
  anchor: ResolvedPos;
  head: ResolvedPos;
  slice: SliceInfo;
  /** One, or several for a multi-range selection. */
  ranges: { from: number; to: number }[];
  /** What content typed here gets: a cursor's stored marks, or the marks around it. */
  activeMarks: MarkPreview[];
};

export type EditorInfo = {
  id: number;
  name: string;
  attached: boolean;
  recording: boolean;
  /** The frame it lives in, when not the top one. Set by the extension's transport. */
  frame?: string;
};

export type AgentInfo = { version: string; protocol: number };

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

/**
 * How a Wordgard point or range set changed from one state to the next. `same`: the same set,
 * nothing it holds moved; `moved`: the same set kept across a change that moved or removed what it
 * holds (not mapped); `updated`: a new set sharing values (by identity) with the old; `recreated`:
 * sharing none.
 */
export type SetVerdict = {
  kind: "point" | "range";
  verdict: "same" | "moved" | "updated" | "recreated";
  /** Counted by position. */
  kept: number;
  added: number;
  dropped: number;
  /** A set too large to walk whole: counts stopped at the limit. */
  partial: boolean;
  /**
   * Where the two differ for the editor (its own comparison, over what the changes left
   * untouched), in the new document, capped; null when the values can't be compared.
   */
  changed: { count: number; ranges: { from: number; to: number }[] } | null;
};

/** A set's entry: a point has `from == to` and a side. */
export type SetEntry = {
  from: number;
  to: number;
  side: number | null;
  value: string | null;
  /**
   * The node it falls in; null outside the document, or when its document isn't the current one.
   */
  path: Path | null;
};

export type SetChangeDetail = SetVerdict & { addedEntries: SetEntry[]; droppedEntries: SetEntry[] };

export type FieldChange = {
  /** Identifies the change in its field's history, for `fieldChange` and `logField`. */
  seq: number;
  /** The transaction's `Transaction.time`. */
  time: number;
  /** Its index in the transaction log, when it is there. */
  log: number | null;
  /** The value it set, truncated. */
  preview: string | null;
  /** When the field holds a set before and after. */
  set: SetVerdict | null;
};

/** The value a change set; with what it added and dropped, for a set. */
export type FieldChangeDetail = { value: unknown; set: SetChangeDetail | null };

/**
 * A decoration source: one of `Decoration.Point.source`'s or `Decoration.Range.source`'s
 * functions.
 */
export type DecorationSource = {
  /** Point sources first, then range sources. */
  index: number;
  kind: "point" | "range";
  /** Its function's name, when it has one (a named const, in a dev build). */
  name: string | null;
  /** Wordgard's own (the node selection's). */
  builtIn: boolean;
  /** Its decorations: counted up to a bound when `exact` is false. */
  count: number;
  exact: boolean;
  /** It threw. */
  error: string | null;
};

export type DecorationKind =
  | "widget"
  | "attributes"
  | "shape"
  | "wrapper"
  | "range attribute"
  | "range wrapper"
  | "decoration";

/** Part of a text leaf: `from` and `to` are offsets into its text. */
export type TextPart = { path: Path; from: number; to: number };

export type DecorationInfo = {
  source: number;
  /** Its place in its source's set, for `logDecoration`. */
  index: number;
  kind: DecorationKind;
  from: number;
  /** A point's `to` is its `from`. */
  to: number;
  /** A point's side: "before", "after", or the number. */
  side: string | null;
  /** What it adds, as label and value. */
  details: [string, string][];
  /** The node holding its position (a range's start); null outside the document. */
  at: Path | null;
  /**
   * The nodes it applies to, as Wordgard draws them: a point's node starting at it; a range's
   * nodes starting in it, and text leaves it overlaps, that its scope and query admit (capped).
   * None for a widget.
   */
  paths: Path[];
  /** A range's text leaves (also in `paths`): the part it decorates, as offsets into the text. */
  parts: TextPart[];
  /** A widget inside a text leaf: the offset into its text. */
  offset: number | null;
  /** Why it applies to no node, or less than it seems. */
  note: string | null;
};

export type DecorationsInfo = {
  sources: DecorationSource[];
  /** In source order, each source's in set order; capped in all. */
  decorations: DecorationInfo[];
};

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

export type FieldInfo = {
  /** Its place among the state's fields (in extension order). */
  index: number;
  /** From `wordgardDevtools({fields})`, else "field #n". */
  name: string;
  named: boolean;
  preview: string | null;
  /** Changes seen while watched or recorded (the last ones kept). */
  changes: number;
  last: FieldChange | null;
};

export type FieldsInfo = {
  /** Changes are being tracked: the Fields tab is shown or the log records. */
  tracking: boolean;
  fields: FieldInfo[];
};

export type FieldDetail = FieldInfo & {
  value: unknown;
  /** Oldest first. */
  history: FieldChange[];
};

/** A DOM node of the editor's content, mapped back to the document where it draws a node. */
export type ViewNode = {
  kind: "element" | "text";
  /** Elements: the tag, lower-case. */
  tag: string | null;
  /** Elements: the attributes, values truncated. */
  attrs: [string, string][];
  /** Text: its text, truncated. */
  text: string | null;
  /** The document node this element draws. */
  node: { name: string; path: Path; from: number; to: number } | null;
  /** Text: the position before it. */
  pos: number | null;
  /** Uneditable and drawing no node: a widget, decoration or React chrome. */
  chrome: boolean;
  children: ViewNode[];
};

/** The editor's view: where it lives, whether it's drawn, editable, focused, composing. */
export type EditorStatus = {
  connected: boolean;
  editable: boolean;
  focusable: boolean;
  focused: boolean;
  composing: boolean;
  compositionStarted: boolean | null;
  root: "document" | "shadow root";
};

export type ViewInfo = {
  status: EditorStatus;
  /** The content element (`contentDOM`). */
  dom: ViewNode;
};

type Empty = Record<never, never>;

export type Requests = {
  listEditors: Empty;
  /** Attach the panel to an editor, or detach it with `null`. */
  select: { id: number | null };
  /** `GardState.toJSON`: the document and the selection, plus the named fields that serialise. */
  stateJSON: { id: number };
  /**
   * Replaces the editor's document and selection with a state's JSON (`stateJSON`'s), after
   * checking it against the schema; one transaction, so it can be undone. Fields aren't restored.
   */
  replaceState: { id: number; json: unknown };
  node: { id: number; path: Path };
  structure: { id: number };
  /** The state's schema: node and mark types. */
  schema: { id: number };
  /** The editor's view: its status and its content's DOM. */
  view: { id: number };
  /** The view's status alone (`view` without its DOM), for the panel's bottom bar. */
  status: { id: number };
  /** Logs the editor (the `Wordgard` instance) in the page's console. */
  logEditor: { id: number };
  /** Logs the DOM element drawing a node, or its nearest ancestor's, in the page's console. */
  logNodeDOM: { id: number; path: Path };
  /**
   * Outlines (in the page) or logs (in the page's console: the node, or its outer HTML) a DOM node
   * of `view`, by its child indices.
   */
  viewElement: { id: number; path: readonly number[]; action: "outline" | "log" | "logHTML" };
  /** A DOM node of `view`'s outer HTML (a text node's text). */
  viewHTML: { id: number; path: readonly number[] };
  selection: { id: number };
  selectionDetail: { id: number };
  decorations: { id: number };
  /** The source's function, or (with `index`) one of its decorations, live. */
  logDecoration: { id: number; source: number; index?: number };
  /** The configuration's extensions, as a tree. */
  extensions: { id: number };
  /** A row of `extensions`' values in the current state, by its child indices. */
  extension: { id: number; path: Path };
  /** Logs a row's extension live in the page's console; with `resolved`, its facet's value. */
  logExtension: { id: number; path: Path; resolved?: boolean };
  /** The editor's key bindings. */
  keymap: { id: number };
  /** Logs a binding's command (with `shift`, its shifted one) live in the page's console. */
  logKeyBinding: { id: number; index: number; shift?: boolean };
  /** Resolves any position in the document. */
  resolve: { id: number; pos: number };
  /** Logs `doc.resolve(pos)` in the page's console. */
  logPos: { id: number; pos: number };
  /** Logs the selection's slice in the page's console. */
  logSlice: { id: number };
  fields: { id: number };
  field: { id: number; index: number };
  /** The value a change in a field's history set, as `field`'s `value` is. */
  fieldChange: { id: number; index: number; seq: number };
  /**
   * Logs a field's live value in the page's console; with `seq`, the value that change set; with
   * `history`, every change in its history, newest first.
   */
  logField: { id: number; index: number; seq?: number; history?: boolean };
  /** Forgets the changes seen to a field, or to every field without `index`. */
  clearFieldHistory: { id: number; index?: number };
  /**
   * The fields whose name or value (its JSON, as `field` sends it) holds `query`, ignoring case.
   */
  findFields: { id: number; query: string };
  /** Logs a node or mark type in the page's console, or with `json` its spec as the Schema tab shows
   * it; a group, its data. */
  logType: { id: number; kind: "node" | "mark" | "group"; name: string; json?: boolean };
  /**
   * Tracks the fields' changes while the panel shows them (the log's recording tracks them too).
   */
  watchFields: { id: number; on: boolean };
  /** Starts or pauses the log; `size` sets the ring buffer's (500 by default). */
  record: {
    id: number;
    on: boolean;
    size?: number;
    /** Records `select.pointer` transactions (a pointer selecting); true by default. */
    selectPointer?: boolean;
    /**
     * Records focus changes (`Wordgard.isFocusChange`: the editor gaining or losing focus); true
     * by default.
     */
    focusChanges?: boolean;
  };
  clear: { id: number };
  /**
   * Rows with `from <= index < to`, of those still held; with `decorations`, their flushes'
   * `decorationSummary` (a limited number of flushes worked out per request).
   */
  log: { id: number; from: number; to: number; decorations?: boolean };
  entry: { id: number; index: number };
  /**
   * Logs a transaction in the log (by default), or one of its parts, live in the page's console.
   */
  logEntry: { id: number; index: number; part?: EntryPart };
  /** Outlines the node in the page; `path: null` hides the outline (any `id`). */
  highlight: { id: number; path: Path | null };
  pick: { on: boolean };
  /** Scrolls the node into view in the page (its editor and the page around). */
  scrollIntoView: { id: number; path: Path };
  /**
   * Logs the node itself in the page's console, its `toJSON()` with `json`, or with `part` one of
   * its values.
   */
  logNode: { id: number; path: Path; json?: boolean; part?: NodePart };
  /** Logs a value of `stateJSON` in the page's console, by its keys: the live state, selection or
   * named field where it is one of those (unless `json`), its JSON otherwise. */
  logState: { id: number; keys: readonly string[]; json?: boolean };
  setConsole: { id: number; index?: number };
  /** A Node script replaying the transactions the log holds on plain Wordgard (plan, feature 6). */
  repro: { id: number };
};

export type Results = {
  listEditors: {
    /** Null when no frame has a usable agent. */
    agent: AgentInfo | null;
    editors: EditorInfo[];
    /** Problems with some frames (a protocol mismatch), for the panel to show. */
    notices?: string[];
  };
  select: null;
  stateJSON: unknown;
  /** `exact`: the editor's document came out as the JSON's (an appender may change it). */
  replaceState: { exact: boolean };
  node: NodeDetail;
  structure: StructureNode;
  schema: SchemaInfo;
  view: ViewInfo;
  status: EditorStatus;
  viewElement: null;
  viewHTML: string;
  selection: SelectionInfo;
  selectionDetail: SelectionDetail;
  decorations: DecorationsInfo;
  logDecoration: null;
  extensions: ExtensionsInfo;
  extension: ExtensionDetail;
  logExtension: null;
  keymap: KeymapInfo;
  logKeyBinding: null;
  resolve: ResolvedPos;
  logPos: null;
  logSlice: null;
  logEditor: null;
  logNodeDOM: null;
  fields: FieldsInfo;
  field: FieldDetail;
  fieldChange: FieldChangeDetail;
  logField: null;
  clearFieldHistory: null;
  findFields: number[];
  logType: null;
  watchFields: null;
  record: null;
  clear: null;
  log: LogSlice;
  entry: LogEntryDetail;
  logEntry: null;
  highlight: null;
  pick: null;
  scrollIntoView: null;
  logNode: null;
  logState: null;
  setConsole: null;
  repro: string;
};

export type RequestType = keyof Requests;

export type Request<K extends RequestType = RequestType> = {
  [P in K]: { type: P } & Requests[P];
}[K];

export type Reply<K extends RequestType = RequestType> =
  { ok: true; value: Results[K] } | { ok: false; error: string };

export type Push =
  | { type: "editorsChanged" }
  | {
      type: "stateChanged";
      id: number;
      docChanged: boolean;
      selectionSet: boolean;
      reconfigured: boolean;
    }
  | { type: "picked"; id: number; path: Path }
  /** Picking ended without a pick (Escape in the page). */
  | { type: "pickCancelled" }
  /** Rows were appended, timed or cleared (coalesced per task), for attached editors. */
  | { type: "logChanged"; id: number; end: number };

export type Message =
  | { source: typeof SOURCE; v: number; kind: "request"; id: number; request: Request }
  | { source: typeof SOURCE; v: number; kind: "reply"; id: number; reply: Reply }
  | { source: typeof SOURCE; v: number; kind: "push"; push: Push }
  /** From the agent, when created and when pinged: lets a bridge find it. */
  | { source: typeof SOURCE; v: number; kind: "announce"; agent: AgentInfo }
  | { source: typeof SOURCE; v: number; kind: "ping" }
  /** The extension's panel went away: stop pushing over postMessage, detach editors. */
  | { source: typeof SOURCE; v: number; kind: "detach" };

export const mismatch = (agent: number, panel: number) =>
  `Page agent speaks protocol ${agent}, panel expects ${panel}`;

/** Keys as a JS accessor (`.doc.content[0]`): the State tab's paths, copied or logged. */
export const accessor = (keys: readonly string[]) =>
  keys
    .map((key) =>
      /^\d+$/.test(key)
        ? `[${key}]`
        : /^[A-Za-z_$][\w$]*$/.test(key)
          ? `.${key}`
          : `[${JSON.stringify(key)}]`
    )
    .join("");
