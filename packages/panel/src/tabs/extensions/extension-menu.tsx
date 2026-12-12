import type { ExtensionNode } from "@stesura/wordgard-dev-tools";
import { useStore } from "@nanostores/react";
import {
  ArrowUpRightIcon,
  ClipboardDocumentIcon,
  CodeBracketIcon,
  CommandLineIcon,
  ViewfinderCircleIcon,
} from "#icons";
import { AnchoredMenu } from "#components/anchored-menu";
import { ContextMenuItem, ContextMenuSeparator } from "#components/ui/context-menu";
import { copy } from "#lib/clipboard.ts";
import type { MenuAnchor } from "#lib/menu-anchor.ts";

export type ExtensionTarget = { id: string };

/** An extension's context menu, on its tree row and on the pane showing it. */
export const ExtensionMenu = ({
  anchor,
  nodeOf,
  focusBack,
  onLog,
  onCopyValue,
  onFocus,
  onShowField,
}: {
  anchor: MenuAnchor<ExtensionTarget>;
  nodeOf: (id: string) => ExtensionNode | null;
  /** Where focus goes when it closes; else the element it opened on. */
  focusBack: HTMLElement | null;
  onLog: (id: string, resolved: boolean) => void;
  /** Copies its value in full when loaded, else its preview. */
  onCopyValue: (id: string) => void;
  /** Narrows the tree to the row; undefined where the tree isn't shown (by facet). */
  onFocus?: (id: string) => void;
  onShowField: (index: number) => void;
}) => {
  const target = useStore(anchor.target);
  const id = target?.id ?? null;
  const node = id == null ? null : nodeOf(id);
  const field = node?.field ?? null;
  return (
    <AnchoredMenu anchor={anchor} finalFocus={(row) => focusBack ?? row}>
      <ContextMenuItem onClick={() => id != null && onLog(id, false)}>
        <CommandLineIcon /> Log to console
      </ContextMenuItem>
      {node?.kind == "facet" && !node.duplicate && (
        <ContextMenuItem onClick={() => id != null && onLog(id, true)}>
          <CommandLineIcon /> Log its facet&apos;s value
        </ContextMenuItem>
      )}
      {onFocus && node && node.children.length > 0 && (
        <ContextMenuItem onClick={() => id != null && onFocus(id)}>
          <ViewfinderCircleIcon /> Focus on this
        </ContextMenuItem>
      )}
      {field != null && (
        <ContextMenuItem onClick={() => onShowField(field)}>
          <ArrowUpRightIcon /> Show in Fields
        </ContextMenuItem>
      )}
      <ContextMenuSeparator />
      <ContextMenuItem onClick={() => node && void copy(node.label)}>
        <ClipboardDocumentIcon /> Copy name
      </ContextMenuItem>
      {/* An array's value says what it holds: not one to copy. */}
      {node?.value != null && node.kind != "group" && (
        <ContextMenuItem onClick={() => id != null && onCopyValue(id)}>
          <ClipboardDocumentIcon /> Copy value
        </ContextMenuItem>
      )}
      <ContextMenuItem onClick={() => node && void copy(JSON.stringify(node, null, 2))}>
        <CodeBracketIcon /> Copy as JSON
      </ContextMenuItem>
    </AnchoredMenu>
  );
};
