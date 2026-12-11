type Maybe<T> = T | null | undefined | false;

/**
 * Resolves with `get()` once it is truthy; throws after `timeout` ms. A plain poll: under parallel
 * browser runs `vi.waitFor` stalled some tests past their timeout.
 */
export const until = async <T>(
  get: () => Maybe<T> | Promise<Maybe<T>>,
  timeout = 2000
): Promise<T> => {
  const start = performance.now();
  for (;;) {
    const value = await get();
    if (value) return value;
    if (performance.now() - start > timeout) throw new Error("Timed out");
    await new Promise((resolve) => setTimeout(resolve, 10));
  }
};

/** The mounted panel's shadow root. */
export const shadow = () => {
  const root = document.querySelector("wordgard-devtools")?.shadowRoot;
  if (!root) throw new Error("No shadow root");
  return root;
};

/** A tab by its label; the Log tab's "(recording)" badge is ignored. */
export const tab = (name: string) =>
  [...shadow().querySelectorAll<HTMLElement>("[role='tab']")].find(
    (element) => element.textContent?.replace("(recording)", "") == name
  );

export const item = (text: string) =>
  [...shadow().querySelectorAll<HTMLElement>("[role='menuitem']")].find(
    (element) => element.textContent?.trim() == text
  );

/** False when something cancelled it: one of our menus opened instead of the browser's. */
export const rightClick = (element: HTMLElement) => {
  const rect = element.getBoundingClientRect();
  return element.dispatchEvent(
    new MouseEvent("contextmenu", {
      bubbles: true,
      cancelable: true,
      clientX: rect.left + 4,
      clientY: rect.top + 4,
      button: 2,
    })
  );
};

/** The next animation frame. */
export const frame = () => new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));

/**
 * For asserting that something didn't happen. Frame 1: Wordgard flushes and pushes the change.
 * Frame 2: the panel's coalesced refetches go out; a request to the agent comes back after them.
 * Frame 3: React draws their replies.
 */
export const settled = async () => {
  await frame();
  await frame();
  await window.__WORDGARD_DEVTOOLS__?.agent?.request({ type: "listEditors" });
  await frame();
};
