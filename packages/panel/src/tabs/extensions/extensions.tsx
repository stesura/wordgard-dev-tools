import { useStore } from "@nanostores/react";
import { useCallback, useState, type KeyboardEvent } from "react";
import type { PanelStore } from "#stores/panel-store.ts";
import { LoadError } from "#components/load-error";
import { matchClass, useSearch } from "#components/search-box";
import { SplitPane, type SplitKind } from "#components/split-pane";
import { keepRowInView, useRows } from "#hooks/use-rows.ts";
import { centreRow } from "#lib/dom.ts";
import {
  ancestorsOf,
  facetsTree,
  folders,
  isWithin,
  linesOf,
  nodeAt,
  nodeIn,
  search,
  shownIdOf,
  shownNodeIn,
} from "./extension-tree.ts";
import { ExtensionMenu } from "./extension-menu.tsx";
import { ExtensionDetails, Row } from "./extension-views.tsx";
import { ROW } from "#components/tree-row";
import { LineTree } from "#components/line-tree";
import { treeKey } from "#lib/tree.ts";
import { createExtensionsModel } from "./extensions-model.ts";
import { ExtensionsToolbar } from "./extensions-toolbar.tsx";
import { watchExtensions } from "./extensions-watch.ts";
import { FocusBar } from "./focus-bar.tsx";
import { KeymapPane } from "./keymap-pane.tsx";

// The extensions | the key bindings: on the right when the tab is wide, under it below that.
const KEYS_SPLIT: SplitKind = {
  key: "wordgard-devtools:keys-pane",
  wide: 1024,
  defaults: { horizontal: 440, vertical: 240 },
  min: { horizontal: 280, vertical: 100 },
};

/** The editor's configuration as a tree of extensions. Mounted per editor. */
export const Extensions = ({ store, editorId }: { store: PanelStore; editorId: number }) => {
  const [model] = useState(() => createExtensionsModel(store.transport, editorId));
  const {
    source,
    keymapSource,
    selection,
    keysPane,
    keysButton,
    detailsPane,
    detailsButton,
    tree,
    select,
    setByFacet,
    menu,
    paneMenu,
    logExtension,
    logShown,
    copyValue,
    copyShown,
    setFocus,
    logKeyBinding,
  } = model;
  const { value: info, error } = useStore(source.tree.state);
  const values = useStore(source.row);
  const selected = useStore(selection);
  const [scrollElement, setScrollElement] = useState<HTMLDivElement | null>(null);
  const keysOpen = useStore(keysPane.open);
  const { value: keymap, error: keymapError } = useStore(keymapSource.state);
  const byFacet = useStore(model.byFacet);
  const paneOpen = useStore(detailsPane.open);
  const collapsed = useStore(tree.collapsed);
  const focus = useStore(model.focus);
  const facets = info && byFacet ? facetsTree(info) : null;
  // The tree narrowed to a row, while it's there and holds rows.
  const focusNode = info && !byFacet && focus != null ? nodeAt(info.root, focus) : undefined;
  const focused = focusNode && focusNode.children.length > 0 ? focus : null;
  // The rows shown: the tree (or the focused row's), or the facets view, whose rows stand for
  // the tree's. `from`: the shown root's id.
  const root = (focused != null ? focusNode : null) ?? facets?.root ?? info?.root ?? null;
  const from = focused ?? "";
  const lines = root ? linesOf(root, collapsed, from) : [];
  const { indices, height } = useRows(scrollElement, lines.length, ROW);

  const container = useCallback(
    (element: HTMLDivElement | null) =>
      element ? watchExtensions(element, store, editorId, model) : undefined,
    [store, editorId, model]
  );

  // As in a tree. Escape clears the selection.
  const onKeyDown = (event: KeyboardEvent) => {
    menu.onKeyDown(event);
    if (event.defaultPrevented) return;
    if (event.key == "Escape" && selected != null) {
      event.preventDefault();
      select(null);
      return;
    }
    treeKey(event, lines, selected, {
      folder: (line) => line.node.children.length > 0,
      // The focused row isn't shown: its children are top lines.
      parent: (line) => {
        const parent = ancestorsOf(line.id).at(-1) ?? null;
        return parent == focused ? null : parent;
      },
      toggle: tree.toggle,
      focus: (line, position) => {
        select(line.id);
        keepRowInView(scrollElement, position, ROW);
      },
    });
  };

  // A match opens the rows holding it, is selected and scrolled to. `within`: the rows shown.
  const reveal = (id: string, within = root, at = from) => {
    const next = tree.openTo(id);
    select(id);
    if (within)
      centreRow(
        scrollElement,
        linesOf(within, next, at).findIndex((line) => line.id == id),
        ROW
      );
  };
  const find = root ? (query: string) => search(root, query, from) : null;
  const searching = useSearch(find, reveal);

  // A row of the tree, in the view shown.
  const showRow = (id: string) => {
    const shown = info ? shownIdOf(info, byFacet, id) : id;
    if (shown == null) return;
    // Outside the focused row: the whole tree again.
    if (focused != null && info && (shown == focused || !isWithin(shown, focused))) {
      setFocus(null);
      reveal(shown, info.root, "");
    } else reveal(shown);
  };
  const focusOn = byFacet ? undefined : setFocus;
  const active = indices.some((index) => lines[index]?.id == selected) ? selected : null;

  const extensions = (
    <SplitPane
      pane={
        paneOpen ? (
          <ExtensionDetails
            info={info}
            byFacet={byFacet}
            selected={selected}
            values={values}
            menu={paneMenu}
            onShowNode={(path) => store.showNode(editorId, path, { decorations: true })}
            onShowRow={showRow}
            onShowKeys={() => keysPane.set(true)}
            onClose={detailsPane.close}
          />
        ) : null
      }
    >
      <LoadError what="the extensions" error={error} onRetry={() => void source.tree.load()} />
      <ExtensionsToolbar
        searching={searching}
        info={info}
        byFacet={byFacet}
        onByFacet={(on) => {
          setByFacet(on);
          // The selection, in the other view: scrolled to, as it may be far from the top.
          const id = selection.get();
          if (!info || id == null) return;
          const shown = on ? facetsTree(info).root : info.root;
          centreRow(
            scrollElement,
            linesOf(shown, tree.collapsed.get()).findIndex((line) => line.id == id),
            ROW
          );
        }}
        onExpand={tree.expandAll}
        onCollapse={() => {
          if (root) tree.collapseAll(folders(root, from));
        }}
        detailsShown={paneOpen}
        detailsButton={detailsButton}
        onDetailsToggle={detailsPane.toggle}
        keysShown={keysOpen}
        keysButton={keysButton}
        onKeysToggle={keysPane.toggle}
      />
      {info && focused != null && (
        <FocusBar root={info.root} focused={focused} onFocus={setFocus} />
      )}
      <LineTree
        ref={setScrollElement}
        label="Extensions"
        activeId={active == null ? undefined : `extension-${active}`}
        data="extension"
        height={height}
        indices={indices}
        lines={lines}
        className="min-w-0"
        onKeyDown={onKeyDown}
        onContextMenu={menu.onContextMenu}
        onLine={(id) => {
          if (id != null) select(id);
        }}
        onLineDoubleClick={(id) => {
          if (id != selection.get()) select(id);
          detailsPane.set(true);
        }}
        row={(line, index) => (
          <Row
            key={line.id}
            line={line}
            start={index * ROW}
            selected={line.id == selected}
            match={matchClass(line.id, searching)}
            onToggle={tree.toggle}
          />
        )}
      />
    </SplitPane>
  );
  // Called by the menus in their render: built in this one, so they change with the tree.
  const nodeOf = (id: string) => nodeIn(info, id);
  const shownNodeOf = (id: string) => shownNodeIn(info, byFacet, id);
  const showField = (index: number) => store.showField(editorId, index);

  // Each panel has its own header bar: the tree's toolbar, the pane's, the key bindings'.
  return (
    <div ref={container} className="flex min-h-0 flex-1 flex-col">
      <SplitPane
        kind={KEYS_SPLIT}
        pane={
          keysOpen ? (
            <KeymapPane
              keymap={keymap}
              error={keymapError}
              onRetry={() => void keymapSource.load()}
              onLog={logKeyBinding}
              onClose={keysPane.close}
            />
          ) : null
        }
      >
        {extensions}
      </SplitPane>
      <ExtensionMenu
        anchor={menu}
        nodeOf={shownNodeOf}
        focusBack={scrollElement}
        onLog={logShown}
        onCopyValue={copyShown}
        onFocus={focusOn}
        onShowField={showField}
      />
      <ExtensionMenu
        anchor={paneMenu}
        nodeOf={nodeOf}
        focusBack={null}
        onLog={logExtension}
        onCopyValue={copyValue}
        onFocus={focusOn}
        onShowField={showField}
      />
    </div>
  );
};
