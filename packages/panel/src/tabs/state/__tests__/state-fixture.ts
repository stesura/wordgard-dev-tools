import { vi } from "vitest";
import { Wordgard } from "wordgard/editor";
import { basicSchema } from "wordgard/schema";
import { wordgardDevtools } from "@stesura/wordgard-dev-tools";
import { mountDevtools, type MountedDevtools } from "../../../index.ts";
import { shadow, tab, until } from "../../../__tests__/helpers.ts";

export const live: { wg: Wordgard | null; mounted: MountedDevtools | null } = {
  wg: null,
  mounted: null,
};

export const line = (id: string) =>
  shadow().querySelector<HTMLElement>(`[aria-label='State'] [data-line='${id}']`);

// In the State tab's panel: the Structure has buttons of the same names.
export const button = (label: string) =>
  shadow()
    .querySelector("[aria-label='State']")
    ?.closest("[role='tabpanel']")
    ?.querySelector<HTMLButtonElement>(`[aria-label="${label}"]`);

export const setup = async () => {
  live.wg = Wordgard.create({
    parent: document.body,
    doc: "<p>Hi</p>",
    config: [basicSchema(), wordgardDevtools()],
  });
  localStorage.setItem(
    "wordgard-devtools:dock",
    JSON.stringify({ side: "bottom", size: 640, collapsed: false })
  );
  live.mounted = mountDevtools();
  await live.mounted.ready;
  (await until(() => tab("State"))).click();
  await until(() => line("$/doc/type"));
  return live.wg;
};

export const panelOf = () =>
  shadow().querySelector("[aria-label='State']")?.closest("[role='tabpanel']");

const fileInput = () => panelOf()?.querySelector<HTMLInputElement>("input[type='file']");

export const pick = (file: File) => {
  const input = fileInput();
  if (!input) throw new Error("No file input");
  const files = new DataTransfer();
  files.items.add(file);
  input.files = files.files;
  input.dispatchEvent(new Event("change", { bubbles: true }));
};

export const banner = () =>
  panelOf()?.querySelector<HTMLElement>("p[role='status'], p[role='alert']");

export const closeButton = () => button("Close the message");

export const broken = () => new File(["{not json"], "broken.json");

export const cleanup = () => {
  live.mounted?.unmount();
  live.mounted = null;
  live.wg?.dom.remove();
  live.wg = null;
  localStorage.clear();
  vi.restoreAllMocks();
};
