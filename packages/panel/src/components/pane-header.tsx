import type { KeyboardEvent } from "react";

/** A panel's header bar, as every tab's panes have: its label, then its actions. */
export const paneHeader =
  "flex min-h-7 shrink-0 items-center gap-1 border-b bg-strip px-2 font-sans text-xs";

/**
 * A side pane's `onKeyDown`: Escape closes it. Only from the pane itself: a popup's Escape (its
 * menu, a guide) bubbles here too, through React.
 */
export const closeOnEscape = (onClose: () => void) => (event: KeyboardEvent<HTMLElement>) => {
  if (
    event.key == "Escape" &&
    !event.defaultPrevented &&
    event.target instanceof Node &&
    event.currentTarget.contains(event.target)
  ) {
    event.preventDefault();
    onClose();
  }
};
