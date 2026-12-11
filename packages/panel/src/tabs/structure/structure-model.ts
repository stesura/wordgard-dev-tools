import { atom } from "nanostores";
import { createNodeMenuAnchor } from "#components/node-menu";
import { scrollInto } from "#lib/dom.ts";
import { createOutline } from "#lib/outline.ts";
import { ROOT, ancestorIds, dataPath, itemId } from "#lib/paths.ts";
import { createPane } from "#stores/pane.ts";
import { createTreeState } from "#stores/tree-state.ts";
import type { Transport } from "../../transport.ts";
import { createDecorationsSource } from "./decorations-source.ts";
import { createStructureSource } from "./structure-source.ts";

/**
 * What the Structure tab keeps for one editor: its sources, its tree's state, its panes.
 * Destructure it: `ref={model.nodeButton}` makes the React Compiler take the model for a ref.
 */
export const createStructureModel = (transport: Transport, editorId: number) => {
  const source = createStructureSource(transport, editorId);
  const decorationsSource = createDecorationsSource(transport, editorId);
  // The selected node (shown in the pane), and the item holding the tree's tab stop. Selection
  // follows focus; Escape clears the selection, not the focus. Closing a box that holds either
  // moves it to the box.
  const selectedNode = atom<string | null>(null);
  const tabStop = atom(ROOT);
  const tree = createTreeState(ancestorIds, [selectedNode, tabStop]);
  // A clicked box's node is outlined in the page until another is clicked, or the tab or editor
  // changes.
  const outline = createOutline(transport, editorId);
  // The node pane: on by default.
  const node = createPane("wordgard-devtools:structure-node-pane", true);
  // Decorations: off by default (nothing is asked of the page). Closing the pane turns them off.
  const decorations = createPane(
    "wordgard-devtools:structure-decorations",
    false,
    () => void decorationsSource.load()
  );

  const focusItem = (element: Element | null) => {
    const path = dataPath(element);
    if (!element || !path || !(element instanceof HTMLElement)) return;
    selectedNode.set(itemId(path));
    tabStop.set(itemId(path));
    element.focus({ preventScroll: true });
    // Found from the item, not the scroller ref: the context menu's anchor, built during render,
    // holds this function, and the React Compiler rejects refs reached from render.
    const scroller = element.closest("[role='tree']");
    if (scroller instanceof HTMLElement) scrollInto(scroller, element);
  };

  return {
    // A click or a key: the node is selected, focused and outlined in the page.
    select: (element: Element | null) => {
      focusItem(element);
      const path = dataPath(element);
      if (path) outline.show(path);
    },
    clear: () => {
      selectedNode.set(null);
      outline.hide();
    },
    source,
    decorationsSource,
    selectedNode,
    tabStop,
    tree,
    outline,
    nodePane: node.pane,
    nodeButton: node.button,
    decorationsPane: decorations.pane,
    decorationsButton: decorations.button,
    // The box a context menu opens on takes focus.
    menu: createNodeMenuAnchor((row) => focusItem(row)),
  };
};
