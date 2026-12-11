import type { Path, StructureNode } from "@stesura/wordgard-dev-tools";
import type { KeyboardEvent } from "react";
import { dataPath, itemId, pathOf } from "#lib/paths.ts";

/**
 * The ids of the nodes matching a search, in document order: text leaves by their text, others by
 * name or param.
 */
export const search = (doc: StructureNode, query: string) => {
  const needle = query.toLowerCase();
  const found: string[] = [];
  const walk = (node: StructureNode) => {
    const haystack = node.text ?? `${node.name} ${node.paramPreview ?? ""}`;
    if (node.path.length && haystack.toLowerCase().includes(needle)) found.push(itemId(node.path));
    node.children.forEach(walk);
  };
  walk(doc);
  return found;
};

/**
 * The boxes that hold content: what "collapse all" closes. A textblock's content is chips, not
 * boxes.
 */
export const folders = (node: StructureNode, out: string[] = []) => {
  if (!node.children.length) return out;
  out.push(itemId(node.path));
  if (node.textPreview == null) for (const child of node.children) folders(child, out);
  return out;
};

export const itemOf = (target: EventTarget) =>
  target instanceof Element ? target.closest("[data-path]") : null;

/**
 * The item standing for `id`: itself, or its nearest ancestor still in the document and not in a
 * closed box.
 */
export const shownItem = (doc: StructureNode, id: string, collapsed: ReadonlySet<string>) => {
  let node = doc;
  for (const index of pathOf(id)) {
    const child = node.children[index];
    if (!child || collapsed.has(itemId(node.path))) break;
    node = child;
  }
  return itemId(node.path);
};

/** Whether focus is nowhere to be seen: on the body, in a closing menu, or in a hidden tab. */
export const focusLost = (element: Element) => {
  let active = element.ownerDocument.activeElement;
  while (active?.shadowRoot?.activeElement) active = active.shadowRoot.activeElement;
  return (
    !active ||
    active == element.ownerDocument.body ||
    active.closest("[role='menu']") != null ||
    !active.checkVisibility()
  );
};

export type TreeKeyActions = {
  /** A node is selected: Escape clears it. */
  selected: boolean;
  clear: () => void;
  /** Enter: as a double-click. */
  scrollIntoView: (path: Path) => void;
  toggle: (id: string) => void;
  select: (item: Element) => void;
};

/**
 * A tree's keys (WAI-ARIA): Up and Down walk the items shown, in document order; Right opens a
 * closed box or goes to its first child; Left closes an open one or goes to the parent; Home and
 * End jump to the ends. Enter scrolls the node into view in the editor; Escape clears the
 * selection.
 */
export const onTreeKey = (event: KeyboardEvent, actions: TreeKeyActions) => {
  if (event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey) return;
  if (event.key == "Escape" && actions.selected) {
    event.preventDefault();
    actions.clear();
    return;
  }
  const item = itemOf(event.target);
  const path = dataPath(item);
  if (!item || !path) return;
  if (event.key == "Enter") {
    event.preventDefault();
    actions.scrollIntoView(path);
    return;
  }
  const expanded = item.getAttribute("aria-expanded");
  if (
    (event.key == "ArrowRight" && expanded == "false") ||
    (event.key == "ArrowLeft" && expanded == "true")
  ) {
    event.preventDefault();
    actions.toggle(itemId(path));
    return;
  }
  // The items shown: a closed box's content isn't rendered.
  const items = [...event.currentTarget.querySelectorAll("[role='treeitem']")];
  const at = items.indexOf(item);
  const targets: Partial<Record<string, Element | null>> = {
    ArrowDown: items[at + 1],
    ArrowUp: items[at - 1],
    Home: items[0],
    End: items.at(-1),
    ArrowRight: item.querySelector("[role='treeitem']"),
    ArrowLeft: item.parentElement?.closest("[role='treeitem']"),
  };
  if (!(event.key in targets)) return;
  // Also at an end: the arrows don't scroll the tree.
  event.preventDefault();
  const target = targets[event.key];
  if (target) actions.select(target);
};
