import { IconButton } from "#components/icon-button";
import { CodeBracketIcon } from "#icons";
import { createPane } from "#stores/pane.ts";
import { ToggleGroup, ToggleGroupItem } from "#components/ui/toggle-group";
import { whileShown } from "#stores/while-shown.ts";
import { LoadError } from "#components/load-error";
import { fire } from "../../transport.ts";
import { toggled } from "#lib/sets.ts";
import { useCallback, useRef, useState, type KeyboardEvent } from "react";
import { createMenuAnchor } from "#lib/menu-anchor.ts";
import { createSchemaSource } from "./schema-source.ts";
import type { PanelStore } from "#stores/panel-store.ts";
import { SCHEMA_GROUPS, SCHEMA_MARKS, SCHEMA_NODES } from "../../guides/guides.ts";
import { SplitPane } from "#components/split-pane";
import { useStore } from "@nanostores/react";
import {
  type SchemaFilters,
  noFilters,
  none,
  createSchemaFilters,
  type FilteredSection,
  filterSection,
  pressedIn,
  isFiltered,
} from "./schema-filters.ts";
import { type JSONView, type Log, SpecPane, jsonOf } from "./spec-pane.tsx";
import { type MenuTarget, SchemaMenu } from "./schema-menu.tsx";
import type { Go, Kind } from "./card-parts.tsx";
import { GroupCard, MarkCard, NodeCard, groupTags, nodeTags } from "./schema-cards.tsx";
import { SchemaSection, count } from "./schema-heading.tsx";
import { cardOf, onCardKey, scrollToCard } from "./schema-nav.ts";
import { SchemaToolbar } from "./schema-toolbar.tsx";

/** The editor's node and mark types. Mounted per editor. */
export const Schema = ({ store, editorId }: { store: PanelStore; editorId: number }) => {
  const [{ source, savedFilters, pane }] = useState(() => ({
    source: createSchemaSource(store.transport, editorId),
    savedFilters: createSchemaFilters(),
    // The JSON pane: saved, shared by every editor's Schema.
    pane: createPane("wordgard-devtools:schema-json", true).pane,
  }));
  const { value: schema, error } = useStore(source.state);
  const filters = useStore(savedFilters);
  const { query, open } = filters;
  const setFilters = (patch: Partial<SchemaFilters>) =>
    savedFilters.set({ ...savedFilters.get(), ...patch });
  const [byRank, setByRank] = useState(false);
  // The card clicked or shown last (a "show type" from the Structure): ringed.
  const [selectedCard, setSelectedCard] = useState<string | null>(null);
  const scroller = useRef<HTMLDivElement | null>(null);
  const paneOpen = useStore(pane.open);
  // Kept from card to card.
  const [jsonView, setJSONView] = useState<JSONView>("spec");
  const showJSON = (card: string) => {
    setSelectedCard(card);
    pane.set(true);
  };
  // Closed from inside the pane, focus goes to the selected card (or the first): the pane's
  // controls go with it.
  const closePane = (refocus: boolean) => {
    pane.set(false);
    if (!refocus) return;
    const list = scroller.current;
    const card =
      list?.querySelector("[data-type][aria-current]") ?? list?.querySelector("[data-type]");
    if (card instanceof HTMLElement) card.focus({ preventScroll: true });
  };
  const logCard: Log = (kind, name, json) =>
    fire(store.transport, { type: "logType", id: editorId, kind, name, json });
  // The card a context menu opens on is selected.
  const [menu] = useState(() =>
    createMenuAnchor<MenuTarget>(
      "[data-type]",
      (row) => ({ card: row.getAttribute("data-type") ?? "" }),
      (_, target) => setSelectedCard(target.card)
    )
  );

  // Clears the filters so the card is there, rings and focuses it, then scrolls to it once drawn.
  // Stable: the list's ref callback takes reveals with it.
  const go: Go = useCallback(
    (kind, name) => {
      setSelectedCard(`${kind}-${name}`);
      savedFilters.set(noFilters);
      requestAnimationFrame(() => {
        const container = scroller.current;
        const card = container?.querySelector(`[data-type='${kind}-${CSS.escape(name)}']`);
        if (!container || !(card instanceof HTMLElement)) return;
        card.focus({ preventScroll: true });
        scrollToCard(container, card);
      });
    },
    [savedFilters]
  );

  // A card focused is selected (onFocus).
  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    menu.onKeyDown(event);
    if (event.defaultPrevented) return;
    onCardKey(event, { paneOpen, closePane: () => closePane(false), showJSON });
  };

  // Loads while its tab is shown: on showing (when the configuration changed meanwhile) and on
  // each configuration change.
  const container = useCallback(
    (element: HTMLDivElement | null) => {
      scroller.current = element;
      if (!element) return;
      const stop = whileShown(store, {
        tab: "schema",
        editorId,
        on: "config",
        load: () => void source.load(),
        // A context menu's "show type": once the schema is in, the card is scrolled to.
        onReveal: () => {
          const type = store.takeTypeReveal(editorId);
          if (type) void source.ready().then(() => go(type.kind, type.name));
        },
      });
      return () => {
        stop();
        scroller.current = null;
      };
    },
    [store, editorId, source, go]
  );

  const nodeSection = filterSection(schema?.nodes ?? [], nodeTags, query, filters.nodes);
  const markSection = filterSection(
    schema?.marks ?? [],
    (type) => type.flags,
    query,
    filters.marks
  );
  const groupSection = filterSection(schema?.groups ?? [], groupTags, query, filters.groups);
  const nodes = nodeSection.shown;
  const groups = groupSection.shown;
  // By rank, unranked last; otherwise in the schema's order.
  const marks = byRank
    ? markSection.shown.toSorted((a, b) => (a.rank ?? Infinity) - (b.rank ?? Infinity))
    : markSection.shown;
  // From the latest: two clicks can land before a render.
  const toggleOpen = (kind: Kind) => {
    const latest = savedFilters.get();
    savedFilters.set({ ...latest, open: { ...latest.open, [kind]: !latest.open[kind] } });
  };
  // What the three sections' bars share: their count, open state and tag filters.
  const bar = (
    kind: Kind,
    key: "nodes" | "marks" | "groups",
    { tags, pressed, shown, count: all }: FilteredSection
  ) => ({
    count: count(shown.length, all),
    open: open[kind],
    onToggleOpen: () => toggleOpen(kind),
    tags,
    pressed,
    // From the latest: two clicks can land before a render.
    onToggle: (tag: string) => {
      const latest = savedFilters.get();
      savedFilters.set({ ...latest, [key]: toggled(pressedIn(latest[key], tags), tag) });
    },
    onClear: () => savedFilters.set({ ...savedFilters.get(), [key]: none }),
  });
  // A collapsed section counts as a filter.
  const filtered = isFiltered(filters, [nodeSection, markSection, groupSection]);
  const clearAll = () => savedFilters.set(noFilters);

  return (
    <div className="@container flex min-h-0 flex-1 flex-col">
      <LoadError what="the schema" error={error} onRetry={() => void source.load()} />
      <SchemaToolbar
        schema={schema}
        query={query}
        onQuery={(next) => setFilters({ query: next })}
        onEmptyEscape={() => {
          if (paneOpen) closePane(false);
        }}
        filtered={filtered}
        onClearAll={clearAll}
        open={open}
        onToggleOpen={toggleOpen}
      />
      <SplitPane
        pane={
          paneOpen ? (
            <SpecPane
              shown={jsonOf(schema, selectedCard)}
              view={jsonView}
              onView={setJSONView}
              onLog={logCard}
              onClose={() => closePane(true)}
            />
          ) : null
        }
      >
        <div
          ref={container}
          className="min-h-0 flex-1 overflow-auto font-mono text-xs"
          onClick={(event) => {
            const card = cardOf(event.target);
            if (card != null) setSelectedCard(card);
          }}
          onDoubleClick={(event) => {
            const card = cardOf(event.target);
            if (card) showJSON(card);
          }}
          onContextMenu={menu.onContextMenu}
          onKeyDown={onKeyDown}
          onFocus={(event) => {
            if (event.target.matches("[data-type]"))
              setSelectedCard(event.target.getAttribute("data-type"));
          }}
        >
          <SchemaSection
            title="Nodes"
            guide={SCHEMA_NODES}
            {...bar("node", "nodes", nodeSection)}
            empty={schema && !nodes.length ? "No node types match." : null}
            actions={
              !paneOpen && (
                <IconButton label="Show the JSON" onClick={() => pane.set(true)}>
                  <CodeBracketIcon />
                </IconButton>
              )
            }
          >
            {nodes.map((type) => (
              <NodeCard
                key={type.name}
                type={type}
                selected={selectedCard == `node-${type.name}`}
                onGo={go}
              />
            ))}
          </SchemaSection>
          <SchemaSection
            title="Marks"
            guide={SCHEMA_MARKS}
            {...bar("mark", "marks", markSection)}
            empty={schema && !marks.length ? "No mark types match." : null}
            actions={
              <>
                <span className="text-muted-foreground">order</span>
                {/* One of the two: pressing the pressed one keeps it. */}
                <ToggleGroup
                  aria-label="Mark order"
                  variant="chip"
                  size="chip"
                  spacing={1}
                  value={[byRank ? "rank" : "schema"]}
                  onValueChange={([order]) => {
                    if (order) setByRank(order == "rank");
                  }}
                >
                  <ToggleGroupItem value="schema">schema</ToggleGroupItem>
                  <ToggleGroupItem value="rank">rank</ToggleGroupItem>
                </ToggleGroup>
              </>
            }
          >
            {marks.map((type) => (
              <MarkCard
                key={type.name}
                type={type}
                selected={selectedCard == `mark-${type.name}`}
                onGo={go}
              />
            ))}
          </SchemaSection>
          <SchemaSection
            title="Node groups"
            guide={SCHEMA_GROUPS}
            {...bar("group", "groups", groupSection)}
            empty={schema && !groups.length ? "No groups match." : null}
            last
          >
            {groups.map((group) => (
              <GroupCard
                key={group.name}
                group={group}
                selected={selectedCard == `group-${group.name}`}
                onGo={go}
              />
            ))}
          </SchemaSection>
        </div>
      </SplitPane>
      <SchemaMenu
        schema={schema}
        anchor={menu}
        paneOpen={paneOpen}
        onShow={showJSON}
        onLog={logCard}
      />
    </div>
  );
};
