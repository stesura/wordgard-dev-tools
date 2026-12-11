// The wire protocol between the panel and the page agent. Everything in protocol/ is
// structured-cloneable: it crosses `postMessage` in the extension.

import type { NodeDetail, NodePart, Path, StructureNode } from "./document.ts";
import type { ResolvedPos, SelectionDetail, SelectionInfo } from "./selection.ts";
import type { EntryPart, LogEntryDetail, LogSlice } from "./log.ts";
import type { SchemaInfo } from "./schema.ts";
import type { FieldChangeDetail, FieldDetail, FieldsInfo } from "./fields.ts";
import type { DecorationsInfo } from "./decorations.ts";
import type { ExtensionDetail, ExtensionsInfo, KeymapInfo } from "./extensions.ts";
import type { EditorStatus, ViewInfo } from "./view.ts";

export const PROTOCOL = 4;
export const SOURCE = "wordgard-devtools";

export type EditorInfo = {
  id: number;
  name: string;
  attached: boolean;
  recording: boolean;
  /** The frame it lives in, when not the top one. Set by the extension's transport. */
  frame?: string;
};

export type AgentInfo = { version: string; protocol: number };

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
