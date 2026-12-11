import { LoadError } from "#components/load-error";
import { fire } from "../../transport.ts";
import { useStore } from "@nanostores/react";
import { useCallback, useRef, useState, type KeyboardEvent, type MouseEvent } from "react";
import type { Path } from "@stesura/wordgard-dev-tools";
import { ROOT, dataPath, itemId, pathOf } from "#lib/paths.ts";
import { NodeMenu } from "#components/node-menu";
import { NodePane } from "#components/node-pane";
import { useSearch } from "#components/search-box";
import { SplitPane, type SplitKind } from "#components/split-pane";
import type { PanelStore } from "#stores/panel-store.ts";
import { Box } from "./boxes.tsx";
import { DecorationsPane } from "./decorations-pane.tsx";
import { indexDecorations } from "./decorations-source.ts";
import { createStructureModel } from "./structure-model.ts";
import { folders, itemOf, onTreeKey, search, shownItem } from "./structure-tree.ts";
import { scrollToBox, watchStructure } from "./structure-watch.ts";
import { StructureToolbar } from "./structure-toolbar.tsx";

// The decorations' pane, beside the document and its node: side by side from 960px.
const DECORATIONS_SPLIT: SplitKind = {
  key: "wordgard-devtools:decorations-pane",
  wide: 960,
  defaults: { horizontal: 360, vertical: 200 },
  min: { horizontal: 240, vertical: 100 },
};

/** The whole document as nested boxes, with positions. Mounted per editor. */
export const Structure = ({ store, editorId }: { store: PanelStore; editorId: number }) => {
  const [model] = useState(() => createStructureModel(store.transport, editorId));
  const {
    source,
    decorationsSource,
    selectedNode,
    tabStop,
    tree,
    outline,
    nodePane,
    nodeButton,
    decorationsPane,
    decorationsButton,
    menu,
    select,
    clear,
  } = model;
  const { value: doc, error } = useStore(source.state);
  const { selection } = useStore(store.state);
  const info = selection?.id == editorId ? selection.info : null;
  const selected = useStore(selectedNode);
  const active = useStore(tabStop);
  const collapsed = useStore(tree.collapsed);
  const nodePaneShown = useStore(nodePane.open);
  const showing = useStore(decorationsPane.open);
  const decorations = useStore(decorationsSource.state);
  const index = showing && decorations.value ? indexDecorations(decorations.value) : null;
  const scroller = useRef<HTMLDivElement | null>(null);

  // Selects a node and scrolls to it, once the structure holding it has loaded and rendered.
  const reveal = useCallback(
    async (path: Path) => {
      selectedNode.set(itemId(path));
      tabStop.set(itemId(path));
      // Selected, so outlined: the picker's own outline went with the click.
      outline.show(path);
      tree.openTo(itemId(path));
      await source.ready();
      await scrollToBox(() => scroller.current, path);
    },
    [source, selectedNode, tabStop, tree, outline]
  );

  const container = useCallback(
    (element: HTMLDivElement | null) => {
      scroller.current = element;
      if (!element) return;
      const stop = watchStructure({
        store,
        editorId,
        source,
        decorations: decorationsSource,
        decorationsShown: () => decorationsPane.open.get(),
        showDecorations: () => decorationsPane.set(true),
        outline,
        reveal: (path) => void reveal(path),
      });
      return () => {
        stop();
        scroller.current = null;
      };
    },
    [store, editorId, source, reveal, outline, decorationsPane, decorationsSource]
  );

  const onKeyDown = (event: KeyboardEvent) => {
    menu.onKeyDown(event);
    onTreeKey(event, {
      selected: selected != null,
      clear,
      scrollIntoView: (path) =>
        fire(store.transport, { type: "scrollIntoView", id: editorId, path }),
      toggle: tree.toggle,
      select,
    });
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
      <StructureToolbar
        searching={searching}
        nodeShown={nodePaneShown}
        nodeButton={nodeButton}
        onNodeToggle={nodePane.toggle}
        decorationsShown={showing}
        decorationsButton={decorationsButton}
        onDecorationsToggle={decorationsPane.toggle}
        canClear={selected != null}
        onClear={clear}
        onExpand={tree.expandAll}
        // The document stays open: its blocks show. The selection goes to the block holding it.
        onCollapse={() => {
          if (doc) tree.collapseAll(folders(doc).filter((id) => id != ROOT));
        }}
      />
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
