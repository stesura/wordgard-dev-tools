import { createOutline } from "#lib/outline.ts";
import { whileShown } from "#stores/while-shown.ts";
import { ExpandCollapse } from "#components/expand-collapse";
import { LoadError } from "#components/load-error";
import { Button } from "#components/ui/button";
import { Tip } from "#components/tip";
import { CheckIcon, NoSymbolIcon } from "#icons";
import { fire } from "../../transport.ts";
import { useStore } from "@nanostores/react";
import { useCallback, useRef, useState, type KeyboardEvent, type MouseEvent } from "react";
import { atom } from "nanostores";
import type { Path, StructureNode } from "@stesura/wordgard-dev-tools";
import { ROOT, ancestorIds, dataPath, itemId, pathOf } from "#lib/paths.ts";
import { NodeMenu, createNodeMenuAnchor } from "#components/node-menu";
import { NodePane } from "#components/node-pane";
import { SearchBox, searchStrip, useSearch, searchRest } from "#components/search-box";
import { SplitPane, type SplitKind } from "#components/split-pane";
import type { PanelStore } from "#stores/panel-store.ts";
import { createStructureSource } from "./structure-source.ts";
import { scrollInto, whenRendered } from "#lib/dom.ts";
import { Box } from "./boxes.tsx";
import { createPane } from "#stores/pane.ts";
import { createTreeState } from "#stores/tree-state.ts";
import { DecorationsPane } from "./decorations-pane.tsx";
import { createDecorationsSource, indexDecorations } from "./decorations-source.ts";

// The decorations' pane, beside the document and its node: side by side from 960px.
const DECORATIONS_SPLIT: SplitKind = {
  key: "wordgard-devtools:decorations-pane",
  wide: 960,
  defaults: { horizontal: 360, vertical: 200 },
  min: { horizontal: 240, vertical: 100 },
};

/**
 * The ids of the nodes matching a search, in document order: text leaves by their text, others by
 * name or param.
 */
const search = (doc: StructureNode, query: string) => {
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
const folders = (node: StructureNode, out: string[] = []) => {
  if (!node.children.length) return out;
  out.push(itemId(node.path));
  if (node.textPreview == null) for (const child of node.children) folders(child, out);
  return out;
};

const itemOf = (target: EventTarget) =>
  target instanceof Element ? target.closest("[data-path]") : null;

/**
 * The item standing for `id`: itself, or its nearest ancestor still in the document and not in a
 * closed box.
 */
const shownItem = (doc: StructureNode, id: string, collapsed: ReadonlySet<string>) => {
  let node = doc;
  for (const index of pathOf(id)) {
    const child = node.children[index];
    if (!child || collapsed.has(itemId(node.path))) break;
    node = child;
  }
  return itemId(node.path);
};

/** Whether focus is nowhere to be seen: on the body, in a closing menu, or in a hidden tab. */
const focusLost = (element: Element) => {
  let active = element.ownerDocument.activeElement;
  while (active?.shadowRoot?.activeElement) active = active.shadowRoot.activeElement;
  return (
    !active ||
    active == element.ownerDocument.body ||
    active.closest("[role='menu']") != null ||
    !active.checkVisibility()
  );
};

/** The whole document as nested boxes, with positions. Mounted per editor. */
export const Structure = ({ store, editorId }: { store: PanelStore; editorId: number }) => {
  const [source] = useState(() => createStructureSource(store.transport, editorId));
  const { value: doc, error } = useStore(source.state);
  const { selection } = useStore(store.state);
  const info = selection?.id == editorId ? selection.info : null;
  // The selected node (shown in the pane), and the item holding the tree's tab stop. Selection
  // follows focus; Escape clears the selection, not the focus. Closing a box that holds either
  // moves it to the box.
  const [{ selectedNode, tabStop, tree }] = useState(() => {
    const selectedNode = atom<string | null>(null);
    const tabStop = atom(ROOT);
    return { selectedNode, tabStop, tree: createTreeState(ancestorIds, [selectedNode, tabStop]) };
  });
  const selected = useStore(selectedNode);
  const active = useStore(tabStop);
  const collapsed = useStore(tree.collapsed);
  const scroller = useRef<HTMLDivElement | null>(null);
  // A clicked box's node is outlined in the page until another is clicked, or the tab or editor
  // changes.
  const [outline] = useState(() => createOutline(store.transport, editorId));
  const [decorationsSource] = useState(() => createDecorationsSource(store.transport, editorId));
  // The node pane: on by default.
  const [{ pane: nodePane, button: nodeButton }] = useState(() =>
    createPane("wordgard-devtools:structure-node-pane", true)
  );
  const nodePaneShown = useStore(nodePane.open);
  // Decorations: off by default (nothing is asked of the page). Closing the pane turns them off.
  const [{ pane: decorationsPane, button: decorationsButton }] = useState(() =>
    createPane(
      "wordgard-devtools:structure-decorations",
      false,
      () => void decorationsSource.load()
    )
  );
  const showing = useStore(decorationsPane.open);
  const decorations = useStore(decorationsSource.state);
  const index = showing && decorations.value ? indexDecorations(decorations.value) : null;

  // Selects a node and scrolls to it, once the structure holding it has loaded and rendered. Takes
  // focus only when it's lost (a "Show in Structure" from another tab's menu), not from the page or
  // the search box.
  const reveal = useCallback(
    async (path: Path) => {
      selectedNode.set(itemId(path));
      tabStop.set(itemId(path));
      // Selected, so outlined: the picker's own outline went with the click.
      outline.show(path);
      tree.openTo(itemId(path));
      await source.ready();
      const element = await whenRendered(() =>
        scroller.current?.querySelector(`[data-path='${path.join(".")}']`)
      );
      const container = scroller.current;
      if (!container || !element) return;
      scrollInto(container, element);
      if (element instanceof HTMLElement && focusLost(element))
        element.focus({ preventScroll: true });
    },
    [source, selectedNode, tabStop, tree, outline]
  );

  // Loads while its tab is shown: on showing (when the document changed meanwhile) and on each
  // document change. Takes a pick's reveal while shown.
  const container = useCallback(
    (element: HTMLDivElement | null) => {
      scroller.current = element;
      if (!element) return;
      const stop = whileShown(store, {
        tab: "structure",
        editorId,
        on: "doc",
        load: () => void source.load(),
        onHide: outline.hide,
        onReveal: () => {
          // From the Log: what a flush changed, with the decorations shown.
          if (store.takeDecorationsReveal(editorId) && !decorationsPane.open.get())
            decorationsPane.set(true);
          const path = store.takeReveal(editorId);
          if (path) void reveal(path);
        },
      });
      // On every state change, not only the document's: a source can follow the selection.
      const stopDecorations = whileShown(store, {
        tab: "structure",
        editorId,
        on: "state",
        load: () => {
          if (decorationsPane.open.get()) void decorationsSource.load();
        },
      });
      return () => {
        outline.hide();
        stop();
        stopDecorations();
        scroller.current = null;
      };
    },
    [store, editorId, source, reveal, outline, decorationsPane, decorationsSource]
  );

  const focusItem = (element: Element | null) => {
    const path = dataPath(element);
    if (!element || !path || !(element instanceof HTMLElement)) return;
    selectedNode.set(itemId(path));
    tabStop.set(itemId(path));
    element.focus({ preventScroll: true });
    // Found from the item, not the scroller ref: the context menu's anchor, built during render,
    // holds this function, and the React Compiler rejects refs reached from render.
    const tree = element.closest("[role='tree']");
    if (tree instanceof HTMLElement) scrollInto(tree, element);
  };

  // A click or a key: the node is selected, focused and outlined in the page.
  const select = (element: Element | null) => {
    focusItem(element);
    const path = dataPath(element);
    if (path) outline.show(path);
  };

  // The box a context menu opens on takes focus.
  const [menu] = useState(() => createNodeMenuAnchor((row) => focusItem(row)));

  const clear = () => {
    selectedNode.set(null);
    outline.hide();
  };

  // A tree's keys (WAI-ARIA): Up and Down walk the items shown, in document order; Right opens a
  // closed box or goes to its first child; Left closes an open one or goes to the parent; Home and
  // End jump to the ends. Enter scrolls the node into view in the editor (as a double-click);
  // Escape clears the selection.
  const onKeyDown = (event: KeyboardEvent) => {
    menu.onKeyDown(event);
    if (event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey) return;
    if (event.key == "Escape" && selected != null) {
      event.preventDefault();
      clear();
      return;
    }
    const item = itemOf(event.target);
    const path = dataPath(item);
    if (!item || !path) return;
    if (event.key == "Enter") {
      event.preventDefault();
      fire(store.transport, { type: "scrollIntoView", id: editorId, path });
      return;
    }
    const expanded = item.getAttribute("aria-expanded");
    if (
      (event.key == "ArrowRight" && expanded == "false") ||
      (event.key == "ArrowLeft" && expanded == "true")
    ) {
      event.preventDefault();
      tree.toggle(itemId(path));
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
    if (target) select(target);
  };

  const find = doc ? (query: string) => search(doc, query) : null;
  const searching = useSearch(find, (id) => void reveal(pathOf(id)));

  const marks = {
    selection: info,
    selected,
    // Never in a closed box, nor gone with an edit: the tree keeps its tab stop.
    active: doc ? shownItem(doc, active, collapsed) : ROOT,
    all: searching.all,
    current: searching.current,
    collapsed,
    toggle: tree.toggle,
    decorations: index,
  };

  // The document isn't shown in the pane.
  const paneId = selected == ROOT ? null : selected;

  // Each panel has its own header bar, as in the Extensions tab: the document's toolbar, the
  // node's, the decorations'.
  const documentAndNode = (
    <SplitPane
      pane={
        nodePaneShown ? (
          <NodePane
            source={source}
            focused={paneId}
            onShowType={(kind, name) => store.showType(editorId, name, kind)}
            onLog={(path, part) =>
              fire(
                store.transport,
                part == "json"
                  ? { type: "logNode", id: editorId, path, json: true }
                  : { type: "logNode", id: editorId, path, part }
              )
            }
            onClose={nodePane.close}
          />
        ) : null
      }
    >
      <div className={searchStrip}>
        <h3 className="shrink-0 font-medium">Structure</h3>
        <SearchBox
          search={searching}
          label="Search the structure"
          placeholder="Search text, node names, params"
        />
        <span className={searchRest}>
          <Tip label="Show the selected node's detail and JSON (or double-click a node)">
            <Button
              ref={nodeButton}
              variant="ghost"
              size="xs"
              aria-pressed={nodePaneShown}
              onClick={nodePane.toggle}
              className="aria-pressed:bg-foreground/10 aria-pressed:shadow-[inset_0_-2px_0_var(--color-ring)]"
            >
              {nodePaneShown && <CheckIcon />}
              Node
            </Button>
          </Tip>
          <Tip label="Show the editor's decorations: widgets, attributes, shapes and wrappers">
            {/* On: the decorations' badge gradient, and a check (not by colour alone). Forced
                colours drop the gradient: the pressed style is theirs. */}
            <Button
              ref={decorationsButton}
              variant="ghost"
              size="xs"
              aria-pressed={showing}
              onClick={decorationsPane.toggle}
              className="aria-pressed:bg-linear-to-r aria-pressed:from-violet-600 aria-pressed:to-purple-700 aria-pressed:text-white aria-pressed:hover:text-white forced-colors:bg-none"
            >
              {showing && <CheckIcon />}
              Decorations
            </Button>
          </Tip>
          <Tip label="Clear the selection and its outline in the page">
            <Button
              variant="ghost"
              size="icon-xs"
              aria-label="Clear the selection"
              disabled={selected == null}
              onClick={clear}
            >
              <NoSymbolIcon />
            </Button>
          </Tip>
          <ExpandCollapse
            onExpand={tree.expandAll}
            // The document stays open: its blocks show. The selection goes to the block holding it.
            onCollapse={() => {
              if (doc) tree.collapseAll(folders(doc).filter((id) => id != ROOT));
            }}
          />
        </span>
      </div>
      <div
        ref={container}
        role="tree"
        aria-label="Document structure"
        className="min-w-0 flex-1 overflow-auto p-2 font-mono text-xs"
        onClick={(event: MouseEvent) => select(itemOf(event.target))}
        // Opens the node pane, and scrolls the node into view in the editor.
        onDoubleClick={(event: MouseEvent) => {
          const path = dataPath(itemOf(event.target));
          if (!path) return;
          nodePane.set(true);
          fire(store.transport, { type: "scrollIntoView", id: editorId, path });
        }}
        onKeyDown={onKeyDown}
        onContextMenu={menu.onContextMenu}
      >
        {doc && <Box node={doc} marks={marks} />}
      </div>
    </SplitPane>
  );

  return (
    <div className="@container flex min-h-0 flex-1 flex-col">
      <LoadError what="the structure" error={error} onRetry={() => void source.load()} />
      <SplitPane
        kind={DECORATIONS_SPLIT}
        pane={
          showing ? (
            <DecorationsPane
              index={index}
              error={decorations.error}
              doc={doc}
              selected={paneId == null ? null : pathOf(paneId)}
              onShow={(path) => void reveal(path)}
              onLog={(item) =>
                fire(store.transport, {
                  type: "logDecoration",
                  id: editorId,
                  source: item.source,
                  index: item.index,
                })
              }
              onClose={decorationsPane.close}
            />
          ) : null
        }
      >
        {documentAndNode}
      </SplitPane>
      <NodeMenu store={store} editorId={editorId} anchor={menu} />
    </div>
  );
};
