import type { ExtensionNode } from "@stesura/wordgard-dev-tools";
import { Fragment } from "react";
import { IconButton } from "#components/icon-button";
import { XMarkIcon } from "#icons";
import { ancestorsOf, nodeAt } from "./extension-tree.ts";

const crumb = "cursor-pointer truncate text-primary hover:underline";

/** The row the tree is narrowed to, and the rows holding it: each narrows the tree to itself. */
export const FocusBar = ({
  root,
  focused,
  onFocus,
}: {
  root: ExtensionNode;
  focused: string;
  onFocus: (id: string | null) => void;
}) => (
  <nav
    aria-label="Focused extension"
    className="flex min-h-7 shrink-0 items-center gap-1 border-b px-2 text-xs"
  >
    <button type="button" className={crumb} onClick={() => onFocus(null)}>
      configuration
    </button>
    {ancestorsOf(focused).map((id) => (
      <Fragment key={id}>
        <span className="text-muted-foreground">›</span>
        <button type="button" className={crumb} onClick={() => onFocus(id)}>
          {nodeAt(root, id)?.label}
        </button>
      </Fragment>
    ))}
    <span className="text-muted-foreground">›</span>
    <span aria-current="location" className="truncate font-medium">
      {nodeAt(root, focused)?.label}
    </span>
    <IconButton
      label="Show the whole configuration"
      className="ml-auto"
      onClick={() => onFocus(null)}
    >
      <XMarkIcon />
    </IconButton>
  </nav>
);
