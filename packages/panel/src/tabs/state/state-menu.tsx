import { useStore } from "@nanostores/react";
import {
  ClipboardDocumentIcon,
  CodeBracketIcon,
  CommandLineIcon,
  MapPinIcon,
  RectangleGroupIcon,
  ViewfinderCircleIcon,
} from "#icons";
import { accessor, type Path } from "@stesura/wordgard-dev-tools";
import { AnchoredMenu } from "#components/anchored-menu";
import { ContextMenuItem, ContextMenuSeparator } from "#components/ui/context-menu";
import { copy } from "#lib/clipboard.ts";
import type { MenuAnchor } from "#lib/menu-anchor.ts";
import type { PanelStore } from "#stores/panel-store.ts";
import { childOf } from "#lib/json-lines.ts";
import { nodePathOf } from "./node-path.ts";

export type MenuTarget = { keys: string[] };

/** A line's context menu. Highlighting is for node objects only; the rest is for any value. */
export const StateMenu = ({
  store,
  editorId,
  json,
  anchor,
  tree,
  onHighlight,
}: {
  store: PanelStore;
  editorId: number;
  json: unknown;
  anchor: MenuAnchor<MenuTarget>;
  tree: HTMLElement | null;
  onHighlight: (path: Path) => void;
}) => {
  const target = useStore(anchor.target);
  const keys = target?.keys ?? [];
  const path = nodePathOf(keys);
  const log = (json: boolean) =>
    (path
      ? store.transport.send({ type: "logNode", id: editorId, path, json })
      : store.transport.send({ type: "logState", id: editorId, keys, json })
    ).catch(() => {});
  return (
    <AnchoredMenu anchor={anchor} finalFocus={() => tree}>
      {path && (
        <>
          <ContextMenuItem onClick={() => onHighlight(path)}>
            <ViewfinderCircleIcon /> Highlight in the editor
          </ContextMenuItem>
          <ContextMenuItem onClick={() => store.showNode(editorId, path)}>
            <RectangleGroupIcon /> Show in Structure
          </ContextMenuItem>
        </>
      )}
      <ContextMenuItem onClick={() => void log(false)}>
        <CommandLineIcon /> Log to console
      </ContextMenuItem>
      <ContextMenuItem onClick={() => void log(true)}>
        <CodeBracketIcon /> Log as JSON
      </ContextMenuItem>
      <ContextMenuSeparator />
      <ContextMenuItem
        onClick={() =>
          void copy(JSON.stringify(keys.reduce<unknown>(childOf, json), null, 2) ?? "undefined")
        }
      >
        <ClipboardDocumentIcon /> Copy JSON
      </ContextMenuItem>
      <ContextMenuItem
        disabled={!keys.length}
        onClick={() => void copy(accessor(keys).replace(/^\./, ""))}
      >
        <MapPinIcon /> Copy path
      </ContextMenuItem>
    </AnchoredMenu>
  );
};
