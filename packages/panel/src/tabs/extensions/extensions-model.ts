import { atom } from "nanostores";
import { createMenuAnchor } from "#lib/menu-anchor.ts";
import { createPane } from "#stores/pane.ts";
import { persistentFlag } from "#stores/persistent.ts";
import { createTreeState } from "#stores/tree-state.ts";
import { fire, type Transport } from "../../transport.ts";
import type { ExtensionTarget } from "./extension-menu.tsx";
import { ancestorsOf, pathOfId, shownIdOf, treeRow } from "./extension-tree.ts";
import { createExtensionsSource } from "./extensions-source.ts";
import { createKeymapSource } from "./keymap-source.ts";

/**
 * What the Extensions tab keeps for one editor: sources, selection, panes, menus. Its functions
 * read the atoms, for events and loaders, not renders (the React Compiler would cache them there).
 * Destructure it: `ref={model.keysButton}` makes the compiler take the model for a ref.
 */
export const createExtensionsModel = (transport: Transport, editorId: number) => {
  const source = createExtensionsSource(transport, editorId);
  const keymapSource = createKeymapSource(transport, editorId);
  // An atom: read when the state changes, outside a render.
  const selection = atom<string | null>(null);
  // The key bindings' pane. Saved, shared by every editor's tab; read when the configuration
  // changes.
  const keys = createPane("wordgard-devtools:key-bindings", false, () => void keymapSource.load());
  // "By facet": the facets, each with its values in Wordgard's order. Saved, shared by every
  // editor.
  const byFacet = persistentFlag("wordgard-devtools:extensions-by-facet", false);
  // The selected extension's pane. Saved, shared by every editor's tab.
  const details = createPane("wordgard-devtools:extension-pane", true);

  const loaded = () => source.tree.state.get().value;
  // Selecting a shown row loads its tree row's values.
  const rowOf = (id: string | null) => {
    const info = loaded();
    return info ? treeRow(info, byFacet.get(), id) : null;
  };
  const loadSelected = () => {
    const row = rowOf(selection.get());
    void source.loadRow(row?.id ?? null, row?.node.source ?? null);
  };
  const select = (id: string | null) => {
    selection.set(id);
    loadSelected();
  };
  // By the row's id in the tree.
  const logExtension = (id: string, resolved: boolean) =>
    fire(transport, { type: "logExtension", id: editorId, path: pathOfId(id), resolved });

  // Closing a row that holds the selection selects it.
  const tree = createTreeState(ancestorsOf, [{ get: () => selection.get(), set: select }]);

  return {
    source,
    keymapSource,
    selection,
    byFacet,
    keysPane: keys.pane,
    keysButton: keys.button,
    detailsPane: details.pane,
    detailsButton: details.button,
    tree,
    rowOf,
    loadSelected,
    select,
    logExtension,
    // The tree's menu is on shown rows; the pane's, on the tree's.
    logShown: (id: string, resolved: boolean) => {
      const real = rowOf(id)?.id;
      if (real != null) logExtension(real, resolved);
    },
    logKeyBinding: (index: number, shift: boolean) =>
      fire(transport, { type: "logKeyBinding", id: editorId, index, shift }),
    // Rows open again on switching; the selected row follows when the other view has it.
    setByFacet: (on: boolean) => {
      const real = rowOf(selection.get())?.id;
      const info = loaded();
      byFacet.set(on);
      tree.expandAll();
      select(real == null || !info ? null : shownIdOf(info, on, real));
    },
    // The row a context menu opens on is selected.
    menu: createMenuAnchor<ExtensionTarget>(
      "[data-extension]",
      (row) => ({ id: row.getAttribute("data-extension") ?? "" }),
      (_, target) => select(target.id)
    ),
    // The pane's: the same items, on the extension it shows.
    paneMenu: createMenuAnchor<ExtensionTarget>(
      "[data-extension-detail]",
      (element) => ({ id: element.getAttribute("data-extension-detail") ?? "" }),
      () => {}
    ),
  };
};

export type ExtensionsModel = ReturnType<typeof createExtensionsModel>;
