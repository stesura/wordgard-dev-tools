import { vi } from "vitest";
import { Wordgard } from "wordgard/editor";
import { basicSchema } from "wordgard/schema";
import { wordgardDevtools } from "@stesura/wordgard-dev-tools";
import { mountDevtools, type MountedDevtools } from "../index.ts";
import { shadow, until } from "./helpers.ts";

export const live: { mounted: MountedDevtools | null } = { mounted: null };

export const editors: Wordgard[] = [];

/** More handles a test holds; released after it. */
const handles: MountedDevtools[] = [];

export const open = (name: string, doc: string) => {
  const wg = Wordgard.create({
    parent: document.body,
    doc,
    config: [basicSchema(), wordgardDevtools({ name })],
  });
  editors.push(wg);
  return wg;
};

export const text = () => shadow().textContent ?? "";

export const entryOf = (wg: Wordgard) => window.__WORDGARD_DEVTOOLS__?.editors.get(wg);

export const hosts = () => document.querySelectorAll("wordgard-devtools").length;

export const mount = (options?: Parameters<typeof mountDevtools>[0]) => {
  const handle = mountDevtools(options);
  handles.push(handle);
  return handle;
};

/** Through the Dock menu. */
export const dockTo = async (side: string) => {
  (await until(() => shadow().querySelector<HTMLElement>("[aria-label^='Dock: ']"))).click();
  const item = await until(() =>
    [...shadow().querySelectorAll<HTMLElement>("[role='menuitemradio']")].find(
      (element) => element.textContent == side
    )
  );
  item.click();
};

export const savedDock = () => JSON.parse(localStorage.getItem("wordgard-devtools:dock") ?? "{}");

export const mountDock = async () => {
  open("first", "<p>Alpha</p>");
  live.mounted = mountDevtools();
  await live.mounted.ready;
  const dock = await until(() => shadow().querySelector<HTMLElement>("[role='region']"));
  const handle = await until(() =>
    shadow().querySelector<HTMLElement>("[aria-label='Resize Wordgard DevTools']")
  );
  return { dock, handle };
};

export const cleanup = () => {
  live.mounted?.unmount();
  live.mounted = null;
  for (const handle of handles.splice(0)) handle.unmount();
  for (const wg of editors.splice(0)) wg.dom.remove();
  localStorage.clear();
  vi.restoreAllMocks();
};
