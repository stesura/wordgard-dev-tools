import type { PanelStore } from "#stores/panel-store.ts";
import { whileShown } from "#stores/while-shown.ts";
import { nodeAt, shownIdOf } from "./extension-tree.ts";
import type { ExtensionsModel } from "./extensions-model.ts";

/**
 * The tree and the key bindings reload on each reconfigure; the selected row's values on each
 * state change. Shown from the Log, the tree takes focus. Returns the stop function.
 */
export const watchExtensions = (
  element: HTMLElement,
  store: PanelStore,
  editorId: number,
  model: ExtensionsModel
) => {
  const { source, selection, byFacet, focus, keysPane, keymapSource, rowOf, loadSelected, select } =
    model;
  const stopTree = whileShown(store, {
    tab: "extensions",
    editorId,
    on: "config",
    load: () => {
      // By facet, the selection is a facet's place in a sorted list, which a reconfigure can
      // shift: it follows its row in the tree instead.
      const id = selection.get();
      const real = byFacet.get() ? rowOf(id)?.id : undefined;
      void source.tree.load().then(() => {
        const loaded = source.tree.state.get().value;
        // A focus whose row is gone, or holds nothing now, ends: it won't come back on its own.
        const focused = focus.get();
        if (loaded && focused != null && !nodeAt(loaded.root, focused)?.children.length)
          focus.set(null);
        if (real == null || !loaded || !byFacet.get() || selection.get() != id) return;
        select(shownIdOf(loaded, true, real));
      });
      if (keysPane.open.get()) void keymapSource.load();
    },
    reconnect: true,
    onReveal: () => {
      if (!store.takeExtensionsReveal(editorId)) return;
      requestAnimationFrame(() => element.querySelector<HTMLElement>("[role='tree']")?.focus());
    },
  });
  const stopRow = whileShown(store, {
    tab: "extensions",
    editorId,
    on: "state",
    load: () => {
      if (selection.get() == null) return;
      void source.tree.ready().then(loadSelected);
    },
  });
  return () => {
    stopTree();
    stopRow();
  };
};
