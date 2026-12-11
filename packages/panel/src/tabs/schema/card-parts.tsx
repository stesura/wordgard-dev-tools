import { cn } from "cn";
import type { ReactNode } from "react";
import type { SchemaParam } from "@stesura/wordgard-dev-tools";
import { Tag } from "#components/ui/badge";
import { json } from "#lib/json.ts";
import { hue, markColour, typeColour, type ColourKind } from "#lib/colours.ts";

// What the Schema's cards are built from.
export type Kind = "node" | "mark" | "group";
export type Go = (kind: Kind, name: string) => void;

export const Line = ({ label, children }: { label: string; children: ReactNode }) => (
  <div className="grid grid-cols-[4.5rem_1fr] gap-2 py-0.5">
    <dt className="text-muted-foreground">{label}</dt>
    <dd className="min-w-0 wrap-break-word">{children}</dd>
  </div>
);

// `contents`: the tags stay items of the title row. The explicit roles keep the list for screen
// readers (list-style none and display: contents can drop it).
export const TagList = ({ children }: { children: ReactNode }) => (
  <ul role="list" aria-label="tags" className="contents">
    {children}
  </ul>
);

export const TagItem = ({ children }: { children: ReactNode }) => (
  <li role="listitem" className="contents">
    {children}
  </li>
);

export const Tags = ({ items }: { items: string[] }) =>
  items.length > 0 && (
    <TagList>
      {items.map((item) => (
        <TagItem key={item}>
          <Tag>{item}</Tag>
        </TagItem>
      ))}
    </TagList>
  );

export const linkName: Record<Kind, string> = {
  node: "node type",
  mark: "mark type",
  group: "node group",
};

/** Keyboard focus on a link or tag in a card: an outline, apart from the card's selection ring. */
export const itemFocus =
  "outline-none focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-ring focus-visible:outline-solid";

// Selection: a ring, and in forced colours (which drop box shadows) an outline. Keyboard focus on
// the card itself: an outline outside the ring, so it shows apart from focus on what's inside.
export const cardClass = (selected: boolean) =>
  cn(
    "mb-1.5 rounded border border-l-4 px-2 py-1 outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring focus-visible:outline-solid",
    selected &&
      "ring-2 ring-ring forced-colors:outline-2 forced-colors:outline-offset-1 forced-colors:outline-[Highlight] forced-colors:outline-solid"
  );

export const CardTitle = ({ children }: { children: ReactNode }) => (
  <h4 className="font-semibold">{children}</h4>
);

// Groups have no colour of their own: a dotted underline marks the link.
export const groupLink = "underline decoration-dotted underline-offset-2 hover:decoration-solid";

/** Type or group names, each a link to its card. Reached with the arrows from the card, not Tab. */
export const Links = ({ kind, names, onGo }: { kind: Kind; names: string[]; onGo: Go }) =>
  names.length ? (
    <span className="flex flex-wrap gap-x-2">
      {names.map((name) => (
        <button
          key={name}
          type="button"
          tabIndex={-1}
          data-card-item
          // The visible name first (label in name), then what it links to.
          aria-label={`${name} ${linkName[kind]}`}
          className={cn(
            "cursor-pointer rounded",
            itemFocus,
            kind == "mark"
              ? cn(markColour, "px-1 hover:underline")
              : kind == "node"
                ? cn(typeColour, "hover:underline")
                : groupLink
          )}
          style={kind == "group" ? undefined : hue(kind, name)}
          onClick={(event) => {
            // The target card is the one ringed, not the one holding the link.
            event.stopPropagation();
            onGo(kind, name);
          }}
        >
          {name}
        </button>
      ))}
    </span>
  ) : (
    <span className="text-muted-foreground">none</span>
  );

export const Param = ({ param }: { param: SchemaParam }) =>
  param.validate == null && param.default === undefined ? null : (
    <Line label="param">
      {param.validate ?? "any"}
      {param.default !== undefined && (
        <span className="text-muted-foreground"> · default {json(param.default)}</span>
      )}
    </Line>
  );

// A node's tags that name the automatic group it's in.

export const Card = ({
  kind,
  name,
  tags,
  shape,
  selected,
  children,
}: {
  kind: ColourKind;
  name: string;
  tags: ReactNode;
  shape: string;
  selected: boolean;
  children: ReactNode;
}) => (
  <article
    data-type={`${kind}-${name}`}
    aria-label={`${name} ${kind}`}
    aria-current={selected || undefined}
    tabIndex={0}
    className={cn(cardClass(selected), "border-l-[hsl(var(--hue)_60%_50%)]")}
    style={hue(kind, name)}
  >
    <div className="flex flex-wrap items-center gap-1.5">
      <CardTitle>{name}</CardTitle>
      {tags}
      <span className="ml-auto text-muted-foreground">
        <span className="sr-only">shape </span>
        {shape}
      </span>
    </div>
    <dl>{children}</dl>
  </article>
);
