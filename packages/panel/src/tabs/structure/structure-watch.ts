import type { Path } from "@stesura/wordgard-dev-tools";
import type { createOutline } from "#lib/outline.ts";
import { scrollInto, whenRendered } from "#lib/dom.ts";
import type { PanelStore } from "#stores/panel-store.ts";
import { whileShown } from "#stores/while-shown.ts";
import { focusLost } from "./structure-tree.ts";

type Loadable = { load: () => Promise<unknown> };
type Outline = ReturnType<typeof createOutline>;

/**
 * Loads while the tab is shown: on showing (when the document changed meanwhile) and on each
 * document change; the decorations, while their pane is open, on every state change (a source can
 * follow the selection). Takes a reveal while shown. Returns the stop function.
 */
export const watchStructure = ({
  store,
  editorId,
  source,
  decorations,
  decorationsShown,
  showDecorations,
  outline,
  reveal,
}: {
  store: PanelStore;
  editorId: number;
  source: Loadable;
  decorations: Loadable;
  decorationsShown: () => boolean;
  showDecorations: () => void;
  outline: Outline;
  reveal: (path: Path) => void;
}) => {
  const stop = whileShown(store, {
    tab: "structure",
    editorId,
    on: "doc",
    load: () => void source.load(),
    onHide: outline.hide,
    onReveal: () => {
      // From the Log: what a flush changed, with the decorations shown.
      if (store.takeDecorationsReveal(editorId) && !decorationsShown()) showDecorations();
      const path = store.takeReveal(editorId);
      if (path) reveal(path);
    },
  });
  const stopDecorations = whileShown(store, {
    tab: "structure",
    editorId,
    on: "state",
    load: () => {
      if (decorationsShown()) void decorations.load();
    },
  });
  return () => {
    outline.hide();
    stop();
    stopDecorations();
  };
};

/**
 * Scrolls to a node's box once rendered. Takes focus only when it's lost (a "Show in Structure"
 * from another tab's menu), not from the page or the search box.
 */
export const scrollToBox = async (container: () => HTMLElement | null, path: Path) => {
  const element = await whenRendered(() =>
    container()?.querySelector(`[data-path='${path.join(".")}']`)
  );
  const scroller = container();
  if (!scroller || !element) return;
  scrollInto(scroller, element);
  if (element instanceof HTMLElement && focusLost(element)) element.focus({ preventScroll: true });
};
