import { useStore } from "@nanostores/react";
import type { ReactNode } from "react";
import { ContextMenu, ContextMenuContent, ContextMenuTrigger } from "./ui/context-menu.tsx";
import type { MenuAnchor } from "#lib/menu-anchor.ts";
import { CopySelection } from "./copy-selection.tsx";

/**
 * A view's context menu, on its anchor's hidden trigger: "Copy" for the selection, then `children`.
 * `finalFocus` takes the row it opened on and says where focus goes when it closes (none: Base UI's
 * default).
 */
export const AnchoredMenu = <T extends object>({
  anchor,
  className = "w-52",
  finalFocus,
  children,
}: {
  anchor: MenuAnchor<T>;
  className?: string;
  finalFocus?: (row: HTMLElement | undefined) => HTMLElement | null | undefined;
  children: ReactNode;
}) => {
  const { target: opened, setTrigger } = anchor;
  const target = useStore(opened);
  return (
    <ContextMenu>
      <ContextMenuTrigger className="hidden">
        <span ref={setTrigger} />
      </ContextMenuTrigger>
      <ContextMenuContent
        className={className}
        finalFocus={finalFocus && (() => finalFocus(opened.get()?.row) ?? true)}
      >
        <CopySelection text={target?.selection} />
        {children}
      </ContextMenuContent>
    </ContextMenu>
  );
};
