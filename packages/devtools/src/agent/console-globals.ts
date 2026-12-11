import type { Wordgard } from "wordgard/editor";

/**
 * `$wg` and `$tr` in the page's console: the editor a panel shows, the transaction it opened.
 * `tr` left out keeps the transaction while the editor stays the same.
 */
export type ConsoleGlobals = { set: (wg: Wordgard | null, tr?: unknown) => void };

export const createConsoleGlobals = (): ConsoleGlobals => {
  let editor: Wordgard | null = null;
  let transaction: unknown = null;
  const getters: [string, () => unknown][] = [
    ["$wg", () => editor ?? undefined],
    ["$tr", () => transaction ?? undefined],
  ];
  const install = () => {
    for (const [name, get] of getters) {
      // The page's own `$wg` stays; ours is defined once, and a page assigning one takes it over.
      if (Object.getOwnPropertyDescriptor(window, name)) continue;
      const set = (value: unknown) =>
        Object.defineProperty(window, name, {
          configurable: true,
          enumerable: true,
          writable: true,
          value,
        });
      try {
        Object.defineProperty(window, name, { configurable: true, get, set });
      } catch {
        // A frozen window: no globals.
      }
    }
  };
  return {
    set: (wg, tr) => {
      transaction = tr !== undefined ? tr : wg == editor ? transaction : null;
      editor = wg;
      if (wg) install();
    },
  };
};
