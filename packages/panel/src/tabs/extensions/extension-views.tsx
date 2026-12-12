import type {
  DetailValue,
  ExtensionNode,
  ExtensionsInfo,
  FacetOrder,
  Path,
} from "@stesura/wordgard-dev-tools";
import { closeOnEscape, paneHeader } from "#components/pane-header";
import { cn } from "cn";
import type { KeyboardEvent } from "react";
import { XMarkIcon } from "#icons";
import { TreeRow } from "#components/tree-row";
import { IconButton } from "#components/icon-button";
import { GuidePopover } from "#components/guide-popover";
import { EXTENSION_DETAIL, type Guide } from "../../guides/guides.ts";
import { Tag } from "#components/ui/badge";
import { Field } from "#components/node-pane";
import { JsonView } from "#components/json-view";
import type { MenuAnchor } from "#lib/menu-anchor.ts";
import { treeRow, type Line } from "./extension-tree.ts";
import type { RowValues } from "./extensions-source.ts";
import { facetNote, orderMatters } from "./facet-notes.ts";

const KIND_COLOUR: Partial<Record<ExtensionNode["kind"], string>> = {
  field: "text-green-700 dark:text-green-400",
  "derived field": "text-green-700 dark:text-green-400",
  facet: "text-sky-700 dark:text-sky-400",
  precedence: "text-violet-700 dark:text-violet-300",
  compartment: "text-amber-700 dark:text-amber-400",
};

export const Row = ({
  line,
  start,
  selected,
  match,
  onToggle,
}: {
  line: Line;
  start: number;
  selected: boolean;
  /** A search match's tint, in place of the selection's. */
  match: string;
  onToggle: (id: string) => void;
}) => {
  const { node } = line;
  return (
    <TreeRow
      id={`extension-${line.id}`}
      data="extension"
      line={line}
      folder={node.children.length > 0}
      start={start}
      selected={selected}
      focused={selected}
      match={match}
      onToggle={onToggle}
    >
      <span
        className={cn(
          "shrink-0",
          node.duplicate ? "text-muted-foreground line-through" : KIND_COLOUR[node.kind]
        )}
      >
        {node.label}
      </span>
      {node.kind != "precedence" && node.prec != "default" && <Tag>{node.prec}</Tag>}
      {node.duplicate && <Tag>duplicate</Tag>}
      {node.order && node.order.of > 1 && (
        <span className="shrink-0 text-muted-foreground">
          #{node.order.index + 1} of {node.order.of}
        </span>
      )}
      {node.value != null && !node.duplicate && (
        <span className="truncate text-muted-foreground">{node.value}</span>
      )}
      {line.collapsed && (
        <span className="text-muted-foreground">{node.children.length + node.more} inside</span>
      )}
      {node.more > 0 && !line.collapsed && (
        <span className="text-muted-foreground">(+{node.more} not shown)</span>
      )}
    </TreeRow>
  );
};

/** A value in full, as a tree; or the error reading it threw. */
const Full = ({ value, label }: { value: DetailValue; label: string }) =>
  "error" in value ? (
    <span className="text-destructive">{value.error}</span>
  ) : (
    <JsonView value={value.value} label={label} />
  );

const placeOf = ({ from, to }: { from: number; to: number }) =>
  from == to ? `${from}` : `${from}–${to}`;

/**
 * The selected row: what it is, its values now, its links. Its actions are in its context menu
 * (the tree row's): the body takes focus for Shift+F10.
 */
const ExtensionPane = ({
  id,
  node,
  values,
  facets,
  capped,
  menu,
  onShowNode,
  onShowRow,
  onShowKeys,
  onClose,
}: {
  /** The row's id in the tree. */
  id: string | null;
  node: ExtensionNode | null;
  values: RowValues;
  facets: FacetOrder[];
  /** The tree left rows out: an order may miss values. */
  capped: boolean;
  menu: Pick<MenuAnchor<object>, "onContextMenu" | "onKeyDown">;
  /** The Structure, with decorations on: a node, or the document. */
  onShowNode: (path: Path) => void;
  /** Selects another row, by its id in the tree. */
  onShowRow: (id: string) => void;
  /** Opens the Key bindings pane. */
  onShowKeys: () => void;
  onClose: () => void;
}) => {
  const about = (
    <GuidePopover guide={EXTENSION_DETAIL} label="About the extension details" align="start" />
  );
  const close = (
    <IconButton label="Close the extension details" className="ml-auto" onClick={onClose}>
      <XMarkIcon />
    </IconButton>
  );
  const escape = closeOnEscape(onClose);
  const onKeyDown = (event: KeyboardEvent<HTMLElement>) => {
    menu.onKeyDown(event);
    escape(event);
  };
  if (!node || id == null) {
    return (
      <aside
        aria-label="Extension"
        className="flex h-full min-h-0 flex-col text-xs"
        onKeyDown={onKeyDown}
      >
        <div className={paneHeader}>
          <h3 className="text-muted-foreground">Extension</h3>
          {about}
          {close}
        </div>
        <p className="p-2 text-muted-foreground">Select an extension to see it here.</p>
      </aside>
    );
  }
  const { source } = node;
  const output = values.output;
  const own = values.values?.own;
  return (
    <aside
      aria-label="Extension"
      className="flex h-full min-h-0 flex-col text-xs"
      onContextMenu={menu.onContextMenu}
      onKeyDown={onKeyDown}
    >
      <div className={paneHeader}>
        <h3 className="truncate font-medium">{node.label}</h3>
        {about}
        <span className="shrink-0 text-muted-foreground">{node.kind}</span>
        {close}
      </div>
      <div
        data-extension-detail={id}
        tabIndex={0}
        className="min-h-0 flex-1 overflow-auto p-2 font-mono outline-none focus-visible:ring-1 focus-visible:ring-ring focus-visible:ring-inset"
      >
        <Field label="kind">{node.kind}</Field>
        <Field label="precedence">{node.prec}</Field>
        {/* The full value once loaded; the row's preview until then, or when it has no other. */}
        {own ? (
          <Field label="value">
            <Full key={id} value={own} label="the value" />
          </Field>
        ) : (
          node.value != null && <Field label="value">{node.value}</Field>
        )}
        {values.values?.value != null && (
          <Field label="now">
            <Full key={id} value={values.values.value} label="the value now" />
          </Field>
        )}
        {values.values?.outcome && (
          <Field label={values.values.outcome.label}>{values.values.outcome.value}</Field>
        )}
        {values.error != null && <p className="text-destructive">{values.error}</p>}
        {node.order && (
          <Order
            facet={facets[node.order.facet]}
            index={node.order.index}
            capped={capped}
            onShowRow={onShowRow}
            onShowKeys={onShowKeys}
          />
        )}
        {values.values?.resolved != null && (
          <section aria-label="Resolved">
            <div className={sectionHeading}>
              <h4>Resolved</h4>
              <GuidePopover guide={RESOLVED} label="About the resolved value" align="start" />
            </div>
            <Full key={id} value={values.values.resolved} label="the resolved value" />
          </section>
        )}
        {source != null && output && <Decorations output={output} onShowNode={onShowNode} />}
      </div>
    </aside>
  );
};

const sectionHeading = "mt-2 mb-1 flex items-center gap-1 font-sans font-medium";

/** The resolved value's guide. */
const RESOLVED: Guide = {
  title: "Resolved",
  summary:
    "What [`state.facet`](https://wordgard.net/docs/ref/#state.GardState.facet) returns now: Wordgard's combination of the facet's values.",
  notes: [],
  tips: [],
};

const OrderLink = ({
  label,
  name,
  id,
  onShowRow,
}: {
  label: string;
  /** Its accessible name: the label is an arrow. */
  name: string;
  id: string;
  onShowRow: (id: string) => void;
}) => (
  <button
    type="button"
    aria-label={name}
    className="cursor-pointer px-1 font-normal text-primary hover:underline"
    onClick={() => onShowRow(id)}
  >
    {label}
  </button>
);

/** The facet whose order the Key bindings pane shows, binding by binding. */
const KEYMAP = "KeyBinding.source";

/** A row of the order: a value, linked unless it's the current one. */
const OrderItem = ({
  value,
  at,
  current,
  onShowRow,
}: {
  value: FacetOrder["values"][number];
  at: number;
  current: boolean;
  onShowRow: (id: string) => void;
}) => {
  const id = value.path.join(".");
  return (
    <li
      aria-current={current || undefined}
      className={cn("flex items-center gap-2 border-b py-0.5", current && "bg-accent")}
    >
      <span className="shrink-0 text-muted-foreground">#{at + 1}</span>
      {value.prec != "default" && <Tag>{value.prec}</Tag>}
      {current ? (
        <span className="truncate">{value.value ?? "this one"}</span>
      ) : (
        <button
          type="button"
          className="cursor-pointer truncate text-left text-primary hover:underline"
          onClick={() => onShowRow(id)}
        >
          {value.value ?? "show"}
        </button>
      )}
      {value.from && <span className="truncate text-muted-foreground">in {value.from}</span>}
    </li>
  );
};

/** The facet's own words on its order, for the guide beside it. */
const orderGuide = (facet: FacetOrder, keymap: boolean): Guide => ({
  title: `Order in ${facet.label}`,
  summary: facetNote(facet.wordgard ?? facet.label) ?? "What the order does depends on the facet.",
  notes: [
    facet.reordered
      ? "A precedence moved values: highest first, then configuration order."
      : "No precedence moved any: the order is the tree's.",
    ...(facet.reordered && !keymap
      ? ["Listed: the values a precedence moved, and this one's neighbours."]
      : []),
    ...(keymap
      ? ["The Key bindings pane lists the bindings in the order Wordgard tries them."]
      : []),
  ],
  tips: ["Click ‹ or ›, or a listed value, to select its row."],
});

/**
 * A facet value's place among its facet's, where the order changes something; when a precedence
 * moved values, those and this one's neighbours. The key bindings' order is the Key bindings
 * pane's.
 */
const Order = ({
  facet,
  index,
  capped,
  onShowRow,
  onShowKeys,
}: {
  facet: FacetOrder | undefined;
  index: number;
  capped: boolean;
  onShowRow: (id: string) => void;
  onShowKeys: () => void;
}) => {
  if (!facet || facet.values.length < 2) return null;
  if (!orderMatters(facet.wordgard ?? facet.label, facet.reordered)) return null;
  const { values } = facet;
  const idOf = (i: number) => values[i]?.path.join(".");
  const previous = idOf(index - 1);
  const next = idOf(index + 1);
  const keymap = facet.wordgard == KEYMAP;
  // Shown: the moved values, this one and its neighbours; a gap counts what's left out.
  const shown = values.flatMap((value, at) =>
    value.prec != "default" || Math.abs(at - index) <= 1 ? [{ at, value }] : []
  );
  const items: (
    { at: number; value: FacetOrder["values"][number] } | { gap: number; from: number }
  )[] = [];
  shown.forEach((item, j) => {
    const before = item.at - (j == 0 ? 0 : (shown[j - 1]?.at ?? 0) + 1);
    if (before > 0) items.push({ gap: before, from: item.at - before });
    items.push(item);
  });
  const after = values.length - 1 - (shown.at(-1)?.at ?? -1);
  if (after > 0) items.push({ gap: after, from: values.length - after });
  return (
    <section aria-label="Order">
      <div className={sectionHeading}>
        <h4>Order</h4>
        <GuidePopover guide={orderGuide(facet, keymap)} label="About this order" align="start" />
        <span className="font-normal text-muted-foreground">
          #{index + 1} of {values.length}
        </span>
        {previous != null && (
          <OrderLink label="‹" name="Previous value" id={previous} onShowRow={onShowRow} />
        )}
        {next != null && <OrderLink label="›" name="Next value" id={next} onShowRow={onShowRow} />}
        {keymap && (
          <button
            type="button"
            className="ml-auto cursor-pointer font-normal text-primary hover:underline"
            onClick={onShowKeys}
          >
            Key bindings
          </button>
        )}
      </div>
      {capped && (
        <p className="mb-1 font-sans text-amber-700 dark:text-amber-400">
          The tree was cut: values may be missing.
        </p>
      )}
      {facet.reordered && !keymap && (
        <ol>
          {items.map((item) =>
            "gap" in item ? (
              <li key={`gap-${item.from}`} className="border-b py-0.5 text-muted-foreground">
                #{item.from + 1}
                {item.gap > 1 && `–#${item.from + item.gap}`} · default
              </li>
            ) : (
              <OrderItem
                key={idOf(item.at)}
                value={item.value}
                at={item.at}
                current={item.at == index}
                onShowRow={onShowRow}
              />
            )
          )}
        </ol>
      )}
    </section>
  );
};

const Decorations = ({
  output,
  onShowNode,
}: {
  output: NonNullable<RowValues["output"]>;
  onShowNode: (path: Path) => void;
}) => (
  <section aria-label="Decorations">
    <h4 className="mt-2 mb-1 font-sans text-muted-foreground">
      Decorations: {output.source?.count ?? output.decorations.length}
      {output.source?.exact === false && "+"}
    </h4>
    {output.source?.error != null && <p className="text-destructive">{output.source.error}</p>}
    <ul>
      {output.decorations.map((decoration) => {
        const [path] = decoration.paths;
        const target = path ?? decoration.at;
        return (
          <li key={decoration.index} className="flex gap-2 border-b py-0.5">
            {target ? (
              <button
                type="button"
                className="shrink-0 cursor-pointer text-primary hover:underline"
                onClick={() => onShowNode(target)}
              >
                {placeOf(decoration)}
              </button>
            ) : (
              <span className="shrink-0 text-muted-foreground">{placeOf(decoration)}</span>
            )}
            <span>{decoration.kind}</span>
            {decoration.note != null && (
              <span className="truncate text-muted-foreground">{decoration.note}</span>
            )}
          </li>
        );
      })}
    </ul>
  </section>
);

/** The selected row's pane: its tree row (by facet, a facet's row stands for one), its values. */
export const ExtensionDetails = ({
  info,
  byFacet,
  selected,
  values,
  ...rest
}: {
  info: ExtensionsInfo | null;
  byFacet: boolean;
  selected: string | null;
  values: RowValues;
} & Pick<
  Parameters<typeof ExtensionPane>[0],
  "menu" | "onShowNode" | "onShowRow" | "onShowKeys" | "onClose"
>) => {
  const row = info ? treeRow(info, byFacet, selected) : null;
  return (
    <ExtensionPane
      id={row?.id ?? null}
      node={row?.node ?? null}
      // Another row's, until this one's load.
      values={
        row && values.id == row.id ? values : { ...values, values: null, output: null, error: null }
      }
      facets={info?.facets ?? []}
      capped={info?.capped ?? false}
      {...rest}
    />
  );
};
