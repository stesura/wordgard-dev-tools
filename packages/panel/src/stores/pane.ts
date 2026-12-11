import { persistentFlag } from "./persistent.ts";

/**
 * A pane shown or hidden by a button, saved under `key`. `onOpen` runs as it opens (a load).
 * Closed from inside the pane, focus goes back to the button: the pane's controls go with it.
 * `button` is the button's ref callback, apart: the React Compiler takes an object holding a ref
 * for a ref, and rejects reading it in render.
 */
export const createPane = (key: string, fallback: boolean, onOpen?: () => void) => {
  const open = persistentFlag(key, fallback);
  let button: HTMLElement | null = null;
  const set = (on: boolean) => {
    open.set(on);
    if (on) onOpen?.();
  };
  return {
    pane: {
      open,
      set,
      toggle: () => set(!open.get()),
      close: () => {
        set(false);
        button?.focus();
      },
    },
    button: (element: HTMLElement | null) => {
      button = element;
    },
  };
};
