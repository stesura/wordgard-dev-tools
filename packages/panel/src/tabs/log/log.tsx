import { LoadError } from "#components/load-error";
import { cn } from "cn";
import { NoticeBar } from "#components/notice-bar";
import { useNotice } from "#hooks/use-notice.ts";
import { copyRepro } from "./copy-repro.ts";
import { useCallback, useRef, useState, type KeyboardEvent } from "react";
import { createLogSource } from "./log-source.ts";
import { createMenuAnchor } from "#lib/menu-anchor.ts";
import type { PanelStore } from "#stores/panel-store.ts";
import { SplitPane } from "#components/split-pane";
import { keepRowInView, useRows } from "#hooks/use-rows.ts";
import { SortHeading } from "#components/sort-heading";
import { COLUMNS, HEADINGS, ROW, Row, type Sort, sorted } from "./log-rows.tsx";
import { useStore } from "@nanostores/react";
import { FilterBar, createLogFilters, filteredRows } from "./log-filters.tsx";
import { RowMenu, type RowTarget } from "./row-menu.tsx";
import { flushEnds, rowMove } from "./log-format.ts";
import { useFollow } from "./use-follow.ts";
import { Timeline } from "./log-timeline.tsx";
import { EntryPane } from "./entry-pane.tsx";
import { LogToolbar } from "./log-toolbar.tsx";
import { watchLog } from "./log-watch.ts";

/**
 * The transaction log of one editor, with record/pause and per-update timing. Mounted per editor.
 */
export const Log = ({ store, editorId }: { store: PanelStore; editorId: number }) => {
  const [source] = useState(() => createLogSource(store.transport, editorId));
  const view = useStore(source.state);
  const [selected, setSelected] = useState<number | null>(null);
  const scroller = useRef<HTMLDivElement | null>(null);

  // A copied repro, or why not: shown until closed, replaced, or the tab or editor changes. Focus
  // goes to the list.
  const {
    notice,
    notify,
    close: closeNotice,
    clear: clearNotice,
  } = useNotice(() => scroller.current?.querySelector<HTMLElement>("[role='listbox']")?.focus());
  // State, not only a ref: the list may mount a render after this component (the split pane
  // measures first), and the rows are read from it when this component renders.
  const [scrollElement, setScrollElement] = useState<HTMLDivElement | null>(null);
  const { rows } = view;
  const rowCount = rows.length;
  const [sort, setSort] = useState<Sort>({ key: "index", descending: false });
  // Also read by a reveal, which runs outside a render: set with the state, in the event.
  const sortNow = useRef(sort);
  const changeSort = (next: Sort) => {
    sortNow.current = next;
    setSort(next);
  };
  const [savedFilters] = useState(createLogFilters);
  const filters = useStore(savedFilters);
  const filtered = filteredRows(rows, filters, view.decorations);
  const shown = sorted(filtered, sort);
  // The newest rows come last: new ones are followed.
  const chronological = (sort.key == "index" || sort.key == "time") && !sort.descending;

  // The column header is a sticky row at the top of the scroller.
  const { indices, height } = useRows(scrollElement, shown.length, ROW, { margin: ROW });

  // Stable: the list's ref callback uses it, and would subscribe again on a new one.
  const select = useCallback(
    (index: number) => {
      setSelected(index);
      const order = sorted(
        filteredRows(source.state.get().rows, savedFilters.get(), source.state.get().decorations),
        sortNow.current
      );
      // Two rows of room: the sticky column header covers the first.
      keepRowInView(
        scroller.current,
        order.findIndex((row) => row.index == index),
        ROW,
        2
      );
    },
    [source, savedFilters]
  );

  const { followRows, track } = useFollow(scroller, rowCount, chronological);

  const container = useCallback(
    (element: HTMLDivElement | null) => {
      scroller.current = element;
      setScrollElement(element);
      if (!element) return;
      const untrack = track(element);
      const stop = watchLog({
        element,
        store,
        editorId,
        source,
        filters: savedFilters,
        onHide: clearNotice,
        reveal: (index, loaded) => (loaded ? select(index) : setSelected(index)),
      });
      return () => {
        stop();
        untrack();
        scroller.current = null;
      };
    },
    [store, editorId, source, select, savedFilters, clearNotice, track]
  );

  // The row a menu opens on is selected.
  const [menu] = useState(() =>
    createMenuAnchor<RowTarget>(
      "[data-index]",
      (row) => ({ index: Number(row.getAttribute("data-index")) }),
      (_, target) => setSelected(target.index)
    )
  );

  const onKeyDown = (event: KeyboardEvent) => {
    menu.onKeyDown(event);
    if (event.defaultPrevented) return;
    if (!shown.length) return;
    const position = shown.findIndex((row) => row.index == selected);
    const next = rowMove(event.key, position, shown.length);
    const row = next == null ? undefined : shown[next];
    if (!row) return;
    event.preventDefault();
    select(row.index);
  };

  const selectedRow = rows.find((row) => row.index == selected) ?? null;
  // Only a rendered row can be the active descendant.
  const activeRow = indices.some((index) => shown[index]?.index == selected) ? selectedRow : null;
  // Badges go on the last row shown of each flush.
  const ends = view.decorations ? flushEnds(filtered) : null;

  return (
    <div className="@container flex min-h-0 flex-1 flex-col">
      <LogToolbar
        source={source}
        view={view}
        shownCount={filtered.length}
        onClear={() => {
          setSelected(null);
          void source.clear();
        }}
        onCopy={() => void copyRepro(source, notify)}
      />
      <NoticeBar notice={notice} onClose={closeNotice} />
      <LoadError what="the log" error={view.error} onRetry={() => void source.load()} />
      <FilterBar
        rows={rows}
        filters={filters}
        decorations={view.decorations}
        onChange={(update) => savedFilters.set(update(savedFilters.get()))}
      />
      <Timeline rows={filtered} selected={selected} onSelect={select} />
      <SplitPane
        pane={
          <EntryPane
            source={source}
            row={selectedRow}
            onShowNode={(path) => store.showNode(editorId, path, { decorations: true })}
            onShowExtensions={() => store.showExtensions(editorId)}
          />
        }
      >
        {/* The header sits outside the listbox, which holds only rows. */}
        <div ref={container} className="relative min-h-0 min-w-0 flex-1 overflow-auto">
          <div className="min-w-[34rem]">
            <div
              className={cn(
                COLUMNS,
                "sticky top-0 z-10 h-6 items-center border-b bg-background px-2 text-xs text-muted-foreground"
              )}
            >
              {HEADINGS.map(({ key, label, tip, right }) => (
                <SortHeading
                  key={key}
                  sortKey={key}
                  label={label}
                  tip={tip}
                  sort={sort}
                  onSort={changeSort}
                  right={right}
                />
              ))}
            </div>
            {!rows.length && view.loaded && (
              <p className="p-2 text-xs text-muted-foreground">
                {view.recording
                  ? "Recording: use the editor."
                  : "Not recording. Press Record, then use the editor."}
              </p>
            )}
            {rows.length > 0 && !shown.length && (
              <p className="p-2 text-xs text-muted-foreground">
                No transactions match the filters.
              </p>
            )}
            <div
              ref={followRows}
              role="listbox"
              aria-label="Transactions"
              tabIndex={0}
              aria-activedescendant={activeRow ? `log-row-${activeRow.index}` : undefined}
              onKeyDown={onKeyDown}
              onContextMenu={menu.onContextMenu}
              onClick={(event) => {
                const index =
                  event.target instanceof Element
                    ? event.target.closest("[data-index]")?.getAttribute("data-index")
                    : null;
                if (index != null) setSelected(Number(index));
              }}
              className="relative outline-none focus-visible:ring-1 focus-visible:ring-ring focus-visible:ring-inset"
              style={{ height }}
            >
              {indices.map((index) => {
                const row = shown[index];
                return (
                  row && (
                    <Row
                      key={row.index}
                      row={row}
                      start={index * ROW}
                      selected={row.index == selected}
                      decorations={
                        ends?.has(row.index) && typeof row.decorationSummary == "object"
                          ? row.decorationSummary
                          : null
                      }
                    />
                  )
                );
              })}
            </div>
          </div>
        </div>
      </SplitPane>
      <RowMenu source={source} rows={rows} anchor={menu} />
    </div>
  );
};
