// The editor's view and its content's DOM.

import type { Path } from "./document.ts";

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
