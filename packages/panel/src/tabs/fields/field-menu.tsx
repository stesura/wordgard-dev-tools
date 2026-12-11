import { useStore } from "@nanostores/react";
import { ArrowUpRightIcon, ClipboardDocumentIcon, CommandLineIcon } from "#icons";
import { AnchoredMenu } from "#components/anchored-menu";
import { ContextMenuItem } from "#components/ui/context-menu";
import type { FieldsSource } from "./fields-source.ts";
import { copy } from "#lib/clipboard.ts";
import type { MenuAnchor } from "#lib/menu-anchor.ts";
import { json } from "#lib/json.ts";

/** `log`: its last change's transaction in the log. */
export type MenuTarget = { index: number; log: number | null };

/**
 * A value's context menu, a field's or a change's: log it, copy it, show its transaction (`log`) in
 * the log.
 */
export const ValueMenu = <T extends { log: number | null }>({
  anchor,
  finalFocus,
  logValue,
  copyValue,
  onLog,
}: {
  anchor: MenuAnchor<T>;
  finalFocus: (row: HTMLElement | undefined) => HTMLElement | null | undefined;
  logValue: (target: T) => void;
  copyValue: (target: T) => Promise<void>;
  onLog: (index: number) => void;
}) => {
  const target = useStore(anchor.target);
  return (
    <AnchoredMenu anchor={anchor} finalFocus={finalFocus}>
      <ContextMenuItem onClick={() => target && logValue(target)}>
        <CommandLineIcon /> Log to console
      </ContextMenuItem>
      <ContextMenuItem onClick={() => target && void copyValue(target)}>
        <ClipboardDocumentIcon /> Copy value
      </ContextMenuItem>
      {target?.log != null && (
        <ContextMenuItem onClick={() => target.log != null && onLog(target.log)}>
          <ArrowUpRightIcon /> Show #{target.log} in Log
        </ContextMenuItem>
      )}
    </AnchoredMenu>
  );
};

/** A field's context menu. */
export const FieldMenu = ({
  source,
  anchor,
  list,
  onLog,
}: {
  source: FieldsSource;
  anchor: MenuAnchor<MenuTarget>;
  list: HTMLElement | null;
  onLog: (index: number) => void;
}) => (
  <ValueMenu
    anchor={anchor}
    finalFocus={() => list}
    logValue={(target) => source.logValue(target.index)}
    copyValue={async (target) => {
      const result = await source.detail(target.index, source.state.get().version);
      if (result.field) await copy(json(result.field.value));
    }}
    onLog={onLog}
  />
);
