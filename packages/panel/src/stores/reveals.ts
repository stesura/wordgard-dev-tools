import type { Path } from "@stesura/wordgard-dev-tools";
import type { ColourKind } from "#lib/colours.ts";
import type { Tab } from "../tabs/tabs.ts";

/**
 * Links between tabs: a `show*` switches to a tab and leaves what to show there, for that tab to
 * take once, for its editor, with the matching `take*`.
 */
export type Reveals = {
  /**
   * A node to reveal in an editor's Structure (a pick): taken once, by that editor's Structure
   * tab.
   */
  takeReveal: (id: number) => Path | null;
  /**
   * Shows a node type's card in the Schema tab, or a mark type's (taken once with
   * `takeTypeReveal`).
   */
  showType: (id: number, name: string, kind?: ColourKind) => void;
  takeTypeReveal: (id: number) => { kind: ColourKind; name: string } | null;
  /** Shows a node in the Structure tab; with `decorations`, its decorations shown too. */
  showNode: (id: number, path: Path, options?: { decorations?: boolean }) => void;
  /** The reveal waiting for this editor's Structure asks for its decorations: taken once. */
  takeDecorationsReveal: (id: number) => boolean;
  /**
   * Shows the Fields tab with a field selected, by its index (taken once with `takeFieldReveal`).
   */
  showField: (id: number, index: number) => void;
  takeFieldReveal: (id: number) => number | null;
  /** Shows the Extensions tab, which takes focus (taken once with `takeExtensionsReveal`). */
  showExtensions: (id: number) => void;
  takeExtensionsReveal: (id: number) => boolean;
  /** Shows the Log tab with an entry selected (taken once with `takeLogReveal`). */
  showLogEntry: (id: number, index: number) => void;
  takeLogReveal: (id: number) => number | null;
  /** Shows the element drawing a node in the DOM tab (taken once with `takeDomReveal`). */
  showDom: (id: number, path: Path) => void;
  takeDomReveal: (id: number) => Path | null;
  /**
   * A reveal is waiting: the Structure takes it with `takeReveal`, the Log with `takeLogReveal`,
   * the Schema with `takeTypeReveal`, the DOM tab with `takeDomReveal`.
   */
  onReveal: (listener: () => void) => () => void;
};

/**
 * `aim` leaves a node for the Structure without switching tabs or telling listeners, and `notify`
 * tells them: a pick selects its editor between the two.
 */
export const createReveals = (showTab: (tab: Tab) => void) => {
  const listeners = new Set<() => void>();
  let node: { id: number; path: Path } | null = null;
  let decorations: number | null = null;
  let field: { id: number; index: number } | null = null;
  let extensions: number | null = null;
  let logEntry: { id: number; index: number } | null = null;
  let type: { id: number; kind: ColourKind; name: string } | null = null;
  let dom: { id: number; path: Path } | null = null;

  const notify = () => {
    for (const listener of listeners) listener();
  };
  const aim = (id: number, path: Path, withDecorations = false) => {
    node = { id, path };
    decorations = withDecorations ? id : null;
  };
  const show = (tab: Tab) => {
    showTab(tab);
    notify();
  };

  const api: Reveals = {
    takeReveal: (id) => {
      if (node?.id != id) return null;
      const { path } = node;
      node = null;
      return path;
    },
    showType: (id, name, kind = "node") => {
      type = { id, kind, name };
      show("schema");
    },
    takeDecorationsReveal: (id) => {
      if (decorations != id) return false;
      decorations = null;
      return true;
    },
    takeTypeReveal: (id) => {
      if (type?.id != id) return null;
      const { kind, name } = type;
      type = null;
      return { kind, name };
    },
    showNode: (id, path, { decorations = false } = {}) => {
      aim(id, path, decorations);
      show("structure");
    },
    showField: (id, index) => {
      field = { id, index };
      show("fields");
    },
    takeFieldReveal: (id) => {
      if (field?.id != id) return null;
      const { index } = field;
      field = null;
      return index;
    },
    showExtensions: (id) => {
      extensions = id;
      show("extensions");
    },
    takeExtensionsReveal: (id) => {
      if (extensions != id) return false;
      extensions = null;
      return true;
    },
    showLogEntry: (id, index) => {
      logEntry = { id, index };
      show("log");
    },
    takeLogReveal: (id) => {
      if (logEntry?.id != id) return null;
      const { index } = logEntry;
      logEntry = null;
      return index;
    },
    showDom: (id, path) => {
      dom = { id, path };
      show("dom");
    },
    takeDomReveal: (id) => {
      if (dom?.id != id) return null;
      const { path } = dom;
      dom = null;
      return path;
    },
    onReveal: (listener) => {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
  };
  return { api, aim, notify };
};
