import { useStore } from "@nanostores/react";
import { atom, type ReadableAtom, type WritableAtom } from "nanostores";
import { useCallback, useState, type KeyboardEvent } from "react";
import { whileShown } from "#stores/while-shown.ts";
import type { PanelStore } from "#stores/panel-store.ts";
import { LoadError } from "#components/load-error";
import { ExpandCollapse } from "#components/expand-collapse";
import { SearchBox, matchClass, searchStrip, useSearch, searchRest } from "#components/search-box";
import { IconButton } from "#components/icon-button";
import { SplitPane, type SplitKind } from "#components/split-pane";
import { keepRowInView, useRows } from "#hooks/use-rows.ts";
import { centreRow } from "#lib/dom.ts";
import { createMenuAnchor } from "#lib/menu-anchor.ts";
import { persistentFlag } from "#stores/persistent.ts";
import { createPane } from "#stores/pane.ts";
import { createTreeState } from "#stores/tree-state.ts";
import { KeyboardIcon, PlusCircleIcon } from "#icons";
import { Tip } from "#components/tip";
import { GuidePopover } from "#components/guide-popover";
import { EXTENSIONS_TREE } from "../../guides/guides.ts";
import { fire } from "../../transport.ts";
import { Button } from "#components/ui/button";
import {
  ancestorsOf,
  facetsTree,
  folders,
  linesOf,
  nodeAt,
  pathOfId,
  search,
  shownIdOf,
  treeRow,
} from "./extension-tree.ts";
import { ExtensionMenu, type ExtensionTarget } from "./extension-menu.tsx";
import { ExtensionPane, Row } from "./extension-views.tsx";
import { ROW } from "#components/tree-row";
import { LineTree } from "#components/line-tree";
import { treeKey } from "#lib/tree.ts";
import { createExtensionsSource, type ExtensionsSource } from "./extensions-source.ts";
import { createKeymapSource } from "./keymap-source.ts";
import { KeymapPane } from "./keymap-pane.tsx";

// The extensions | the key bindings: on the right when the tab is wide, under it below that.
const KEYS_SPLIT: SplitKind = {
  key: "wordgard-devtools:keys-pane",
  wide: 1024,
  defaults: { horizontal: 440, vertical: 240 },
  min: { horizontal: 280, vertical: 100 },
};

const counted = (n: number, noun: string) => `${n} ${noun}${n == 1 ? "" : "s"}`;

/**
 * Selecting a shown row loads its tree row's values. Reads the atoms, never a render's values: the
 * menu's anchor and the loaders keep the first.
 */
const createSelecting = (
  source: ExtensionsSource,
  selection: WritableAtom<string | null>,
  byFacet: ReadableAtom<boolean>
) => {
  const rowOf = (id: string | null) => {
    const loaded = source.tree.state.get().value;
    return loaded ? treeRow(loaded, byFacet.get(), id) : null;
  };
  const loadSelected = () => {
    const row = rowOf(selection.get());
    void source.loadRow(row?.id ?? null, row?.node.source ?? null);
  };
  const select = (id: string | null) => {
    selection.set(id);
    loadSelected();
  };
  return { rowOf, loadSelected, select };
};

/** The editor's configuration as a tree of extensions. Mounted per editor. */
export const Extensions = ({ store, editorId }: { store: PanelStore; editorId: number }) => {
  const [source] = useState(() => createExtensionsSource(store.transport, editorId));
  const { value: info, error } = useStore(source.tree.state);
  const values = useStore(source.row);
  // An atom: read when the state changes, outside a render.
  const [selection] = useState(() => atom<string | null>(null));
  const selected = useStore(selection);
  const [scrollElement, setScrollElement] = useState<HTMLDivElement | null>(null);
  const [keymapSource] = useState(() => createKeymapSource(store.transport, editorId));
  // The key bindings' pane. Saved, shared by every editor's tab; read when the configuration
  // changes.
  const [{ pane: keysPane, button: keysButton }] = useState(() =>
    createPane("wordgard-devtools:key-bindings", false, () => void keymapSource.load())
  );
  const keysOpen = useStore(keysPane.open);
  const { value: keymap, error: keymapError } = useStore(keymapSource.state);
  // "By facet": the facets, each with its values in Wordgard's order. Saved, shared by every
  // editor.
  const [byFacetAtom] = useState(() =>
    persistentFlag("wordgard-devtools:extensions-by-facet", false)
  );
  const byFacet = useStore(byFacetAtom);
  // The selected extension's pane. Saved, shared by every editor's tab.
  const [{ pane: detailsPane, button: detailsButton }] = useState(() =>
    createPane("wordgard-devtools:extension-pane", true)
  );
  const paneOpen = useStore(detailsPane.open);
  const [{ rowOf, loadSelected, select }] = useState(() =>
    createSelecting(source, selection, byFacetAtom)
  );
  // Closing a row that holds the selection selects it.
  const [tree] = useState(() =>
    createTreeState(ancestorsOf, [{ get: () => selection.get(), set: select }])
  );
  const collapsed = useStore(tree.collapsed);
  const facets = info && byFacet ? facetsTree(info) : null;
  // The rows shown: the tree, or the facets view, whose rows stand for the tree's.
  const root = facets?.root ?? info?.root ?? null;
  const lines = root ? linesOf(root, collapsed) : [];
  const { indices, height } = useRows(scrollElement, lines.length, ROW);
  // The row a context menu opens on is selected.
  const [menu] = useState(() =>
    createMenuAnchor<ExtensionTarget>(
      "[data-extension]",
      (row) => ({ id: row.getAttribute("data-extension") ?? "" }),
      (_, target) => select(target.id)
    )
  );
  // The pane's: the same items, on the extension it shows.
  const [paneMenu] = useState(() =>
    createMenuAnchor<ExtensionTarget>(
      "[data-extension-detail]",
      (element) => ({ id: element.getAttribute("data-extension-detail") ?? "" }),
      () => {}
    )
  );

  // The tree and the key bindings reload on each reconfigure; the selected row's values on each
  // state change. Shown from the Log, the tree takes focus.
  const container = useCallback(
    (element: HTMLDivElement | null) => {
      if (!element) return;
      const stopTree = whileShown(store, {
        tab: "extensions",
        editorId,
        on: "config",
        load: () => {
          // By facet, the selection is a facet's place in a sorted list, which a reconfigure can
          // shift: it follows its row in the tree instead.
          const id = selection.get();
          const real = byFacetAtom.get() ? rowOf(id)?.id : undefined;
          void source.tree.load().then(() => {
            const loaded = source.tree.state.get().value;
            if (real == null || !loaded || !byFacetAtom.get() || selection.get() != id) return;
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
    },
    [
      store,
      editorId,
      source,
      selection,
      keysPane,
      keymapSource,
      byFacetAtom,
      rowOf,
      loadSelected,
      select,
    ]
  );

  // By the row's id in the tree.
  const logExtension = (id: string, resolved: boolean) =>
    fire(store.transport, { type: "logExtension", id: editorId, path: pathOfId(id), resolved });
  const logKeyBinding = (index: number, shift: boolean) =>
    fire(store.transport, { type: "logKeyBinding", id: editorId, index, shift });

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
      parent: (line) => ancestorsOf(line.id).at(-1) ?? null,
      toggle: tree.toggle,
      focus: (line, position) => {
        select(line.id);
        keepRowInView(scrollElement, position, ROW);
      },
    });
  };

  // A match opens the rows holding it, is selected and scrolled to.
  const reveal = (id: string) => {
    const next = tree.openTo(id);
    select(id);
    if (root)
      centreRow(
        scrollElement,
        linesOf(root, next).findIndex((line) => line.id == id),
        ROW
      );
  };
  const find = root ? (query: string) => search(root, query) : null;
  const searching = useSearch(find, reveal);

  // A row of the tree, in the view shown.
  const showRow = (id: string) => {
    const shown = info ? shownIdOf(info, byFacet, id) : id;
    if (shown != null) reveal(shown);
  };
  // Rows open again on switching; the selected row follows when the other view has it.
  const setByFacet = (on: boolean) => {
    const real = rowOf(selection.get())?.id;
    byFacetAtom.set(on);
    tree.expandAll();
    select(real == null || !info ? null : shownIdOf(info, on, real));
  };

  const active = indices.some((index) => lines[index]?.id == selected) ? selected : null;
  const row = info ? treeRow(info, byFacet, selected) : null;

  const extensions = (
    <SplitPane
      pane={
        paneOpen ? (
          <ExtensionPane
            id={row?.id ?? null}
            node={row?.node ?? null}
            values={
              row && values.id == row.id
                ? values
                : { ...values, values: null, output: null, error: null }
            }
            facets={info?.facets ?? []}
            capped={info?.capped ?? false}
            menu={paneMenu}
            onShowNode={(path) => store.showNode(editorId, path, { decorations: true })}
            onShowRow={showRow}
            onClose={detailsPane.close}
          />
        ) : null
      }
    >
      <LoadError what="the extensions" error={error} onRetry={() => void source.tree.load()} />
      <div className={searchStrip}>
        <h3 className="shrink-0 font-medium">Extensions</h3>
        <GuidePopover guide={EXTENSIONS_TREE} label="About the extensions" align="start" />
        <SearchBox
          search={searching}
          label="Search the extensions"
          placeholder="Search names and values"
        />
        <span className={searchRest}>
          {info && (
            <span className="shrink-0 text-muted-foreground">
              {facets ? counted(info.facets.length, "facet") : counted(info.count, "extension")}
              {info.capped && ", some left out"}
            </span>
          )}
          <Tip label="Each facet, with its values in the order Wordgard gives them">
            <Button
              variant={byFacet ? "secondary" : "ghost"}
              size="xs"
              aria-pressed={byFacet}
              onClick={() => setByFacet(!byFacet)}
            >
              By facet
            </Button>
          </Tip>
          <ExpandCollapse
            onExpand={tree.expandAll}
            onCollapse={() => {
              if (root) tree.collapseAll(folders(root));
            }}
          />
          <IconButton
            ref={detailsButton}
            label="Extension details"
            pressed={paneOpen}
            onClick={detailsPane.toggle}
          >
            <PlusCircleIcon />
          </IconButton>
          <IconButton
            ref={keysButton}
            label="Key bindings"
            pressed={keysOpen}
            onClick={keysPane.toggle}
          >
            <KeyboardIcon />
          </IconButton>
        </span>
      </div>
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
  // The tree's menu is on shown rows; the pane's, on the tree's.
  const nodeOf = (id: string) => (info && nodeAt(info.root, id)) ?? null;
  const shownNodeOf = (id: string) => (info && treeRow(info, byFacet, id)?.node) ?? null;
  const logShown = (id: string, resolved: boolean) => {
    const real = info && treeRow(info, byFacet, id)?.id;
    if (real != null) logExtension(real, resolved);
  };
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
        onShowField={showField}
      />
      <ExtensionMenu
        anchor={paneMenu}
        nodeOf={nodeOf}
        focusBack={null}
        onLog={logExtension}
        onShowField={showField}
      />
    </div>
  );
};
