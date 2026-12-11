import { cn } from "cn";
import { useId } from "react";
import type { SchemaGroup, SchemaMarkType, SchemaNodeType } from "@stesura/wordgard-dev-tools";
import { Tag } from "#components/ui/badge";
import { Tip } from "#components/tip";
import {
  Card,
  CardTitle,
  Line,
  Links,
  Param,
  TagItem,
  TagList,
  Tags,
  cardClass,
  groupLink,
  itemFocus,
  linkName,
  type Go,
} from "./card-parts.tsx";

/** What tag decorations do to a type, in one line. */
const decorationSummary = (type: SchemaNodeType) => {
  const d = type.decorations;
  const count = (n: number, what: string) => `${n} ${what}${n == 1 ? "" : "s"}`;
  return [
    ...(d?.shape != null ? [`shape ${d.shape}`] : []),
    ...(d?.wrappers.length ? [count(d.wrappers.length, "wrapper")] : []),
    ...(d?.widgets ?? []).map((widget) => `widget ${widget}`),
    ...(d?.attributes ?? []).map((attribute) => `attribute ${attribute}`),
    // A shape decoration can change it.
    ...(type.effective.notes.atom == "override"
      ? [type.atom ? "drawn as an atom" : "drawn with content"]
      : []),
    ...(d?.errors.length ? [`${count(d.errors.length, "function")} threw`] : []),
  ].join("; ");
};

/** A term and its value: a group in the card's `<dl>`. */

const tagGroups = new Map([
  ["plot", "Plot"],
  ["leaf", "Leaf"],
  ["inline", "Inline"],
  ["block", "Block"],
  ["textblock", "Textblock"],
]);

/**
 * A node's tags, those naming a group linked to its card (reached with the arrows, as the links).
 */
const NodeTags = ({ items, onGo }: { items: string[]; onGo: Go }) => (
  <TagList>
    {items.map((item) => {
      const group = tagGroups.get(item);
      return (
        <TagItem key={item}>
          {group == null ? (
            <Tag>{item}</Tag>
          ) : (
            <Tag
              render={
                <button
                  type="button"
                  tabIndex={-1}
                  data-card-item
                  aria-label={`${item} ${linkName.group}`}
                  onClick={(event) => {
                    event.stopPropagation();
                    onGo("group", group);
                  }}
                />
              }
              className={cn("cursor-pointer", groupLink, itemFocus)}
            >
              {item}
            </Tag>
          )}
        </TagItem>
      );
    })}
  </TagList>
);

export const nodeTags = (type: SchemaNodeType) => [
  type.kind,
  type.inline ? "inline" : "block",
  ...type.flags,
];

export const NodeCard = ({
  type,
  selected,
  onGo,
}: {
  type: SchemaNodeType;
  selected: boolean;
  onGo: Go;
}) => (
  <Card
    kind="node"
    name={type.name}
    tags={<NodeTags items={nodeTags(type)} onGo={onGo} />}
    shape={type.shape}
    selected={selected}
  >
    {type.groups.length > 0 && (
      <Line label="groups">
        <Links kind="group" names={type.groups} onGo={onGo} />
      </Line>
    )}
    {type.roles.length > 0 && <Line label="roles">{type.roles.join(", ")}</Line>}
    {type.content != null && (
      <Line label="content">
        {type.content} <span className="text-muted-foreground">(spec)</span>
      </Line>
    )}
    {type.kind == "plot" && (
      <Line label="holds">
        <Links kind="node" names={type.holds} onGo={onGo} />
      </Line>
    )}
    <Line label="marks">
      <Links kind="mark" names={type.marks} onGo={onGo} />
    </Line>
    <Param param={type.param} />
    {type.flags.includes("decorated") && (
      <Line label="decorated">
        {decorationSummary(type)}
        {type.decorations?.at != null && (
          <span className="text-muted-foreground"> (for the node at {type.decorations.at})</span>
        )}
      </Line>
    )}
  </Card>
);

export const MarkCard = ({
  type,
  selected,
  onGo,
}: {
  type: SchemaMarkType;
  selected: boolean;
  onGo: Go;
}) => (
  <Card
    kind="mark"
    name={type.name}
    tags={<Tags items={[...type.flags, ...(type.rank == null ? [] : [`rank ${type.rank}`])]} />}
    shape={type.shape}
    selected={selected}
  >
    {type.decoration != null && <Line label="decorated">shape {type.decoration}</Line>}
    {type.target != null && (
      <Line label="target">
        {type.target} <span className="text-muted-foreground">(spec)</span>
      </Line>
    )}
    <Line label="goes on">
      <Links kind="node" names={type.targets} onGo={onGo} />
    </Line>
    <Param param={type.param} />
  </Card>
);

const AUTOMATIC = "automatic";

export const groupTags = (group: SchemaGroup) => [
  group.builtIn ? "Wordgard's" : "the schema's",
  ...(group.implied ? [AUTOMATIC] : []),
];

const AUTOMATIC_MEANS =
  "Not declared: Wordgard puts a type in it by what it is (a leaf or a plot, inline or block, a textblock). Node cards show it as a tag, not among their groups.";

/** "automatic", with what it means: on hover or focus, and as its description. Reached with the
 * arrows, as the links. */
const AutomaticTag = () => {
  const id = useId();
  return (
    <>
      <Tip label={<span className="block max-w-72">{AUTOMATIC_MEANS}</span>}>
        <Tag
          className={cn("cursor-help", itemFocus)}
          tabIndex={-1}
          data-card-item
          aria-describedby={id}
        >
          {AUTOMATIC}
        </Tag>
      </Tip>
      {/* A description can come from a hidden element: not read twice. */}
      <span id={id} hidden>
        {AUTOMATIC_MEANS}
      </span>
    </>
  );
};

/** A group's tags. */
const GroupTags = ({ group }: { group: SchemaGroup }) => (
  <TagList>
    {groupTags(group).map((tag) => (
      <TagItem key={tag}>{tag == AUTOMATIC ? <AutomaticTag /> : <Tag>{tag}</Tag>}</TagItem>
    ))}
  </TagList>
);

/** A node group: its types, and the content and mark targets that name it. */
export const GroupCard = ({
  group,
  selected,
  onGo,
}: {
  group: SchemaGroup;
  selected: boolean;
  onGo: Go;
}) => (
  <article
    data-type={`group-${group.name}`}
    aria-label={`${group.name} group`}
    aria-current={selected || undefined}
    tabIndex={0}
    className={cn(cardClass(selected), "border-l-muted-foreground/40")}
  >
    <div className="flex flex-wrap items-center gap-1.5">
      <CardTitle>{group.name}</CardTitle>
      <GroupTags group={group} />
    </div>
    <dl>
      <Line label="types">
        <Links kind="node" names={group.members} onGo={onGo} />
      </Line>
      {group.inContentOf.length > 0 && (
        <Line label="content of">
          <Links kind="node" names={group.inContentOf} onGo={onGo} />
        </Line>
      )}
      {group.inTargetOf.length > 0 && (
        <Line label="target of">
          <Links kind="mark" names={group.inTargetOf} onGo={onGo} />
        </Line>
      )}
    </dl>
  </article>
);
