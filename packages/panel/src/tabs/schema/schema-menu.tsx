import { useStore } from "@nanostores/react";
import { ClipboardDocumentIcon, CodeBracketIcon, CommandLineIcon, EyeIcon } from "#icons";
import type { SchemaInfo } from "@stesura/wordgard-dev-tools";
import { AnchoredMenu } from "#components/anchored-menu";
import { ContextMenuItem, ContextMenuSeparator } from "#components/ui/context-menu";
import { copy } from "#lib/clipboard.ts";
import type { MenuAnchor } from "#lib/menu-anchor.ts";
import { json } from "#lib/json.ts";
import { type Log, jsonOf } from "./spec-pane.tsx";

export type MenuTarget = { card: string };

/** A card's context menu: show, log and copy its JSON. */
export const SchemaMenu = ({
  schema,
  anchor,
  paneOpen,
  onShow,
  onLog,
}: {
  schema: SchemaInfo | null;
  anchor: MenuAnchor<MenuTarget>;
  paneOpen: boolean;
  onShow: (card: string) => void;
  onLog: Log;
}) => {
  const target = useStore(anchor.target);
  const card = jsonOf(schema, target?.card ?? null);
  return (
    <AnchoredMenu anchor={anchor}>
      {/* With the pane open, the menu's card is already in it (opening the menu selects it). */}
      {!paneOpen && (
        <ContextMenuItem disabled={!card} onClick={() => target && onShow(target.card)}>
          <EyeIcon /> Show JSON
        </ContextMenuItem>
      )}
      {card?.kind != "group" && (
        <ContextMenuItem
          disabled={!card}
          onClick={() => card && onLog(card.kind, card.name, false)}
        >
          <CommandLineIcon /> Log to console
        </ContextMenuItem>
      )}
      <ContextMenuItem disabled={!card} onClick={() => card && onLog(card.kind, card.name, true)}>
        <CodeBracketIcon /> Log JSON
      </ContextMenuItem>
      <ContextMenuSeparator />
      <ContextMenuItem disabled={!card} onClick={() => card && void copy(json(card.value))}>
        <ClipboardDocumentIcon /> Copy JSON
      </ContextMenuItem>
    </AnchoredMenu>
  );
};
