import { isRecord } from "#lib/json.ts";
import { isTab, type Tab } from "../tabs/tabs.ts";
import { asJSON, persistent } from "./persistent.ts";

// The tab and the editor shown last, restored on reload. The editor by name: ids don't survive one.
const KEY = "wordgard-devtools:panel";
export type SavedPanel = { tab: Tab; editor: string | null };

// Saved before the DOM tab's id was "dom": `{view}`, with the DOM tab as "view".
const savedTab = (stored: unknown): Tab => {
  const tab = isRecord(stored) ? (stored.tab ?? stored.view) : null;
  return tab == "view" ? "dom" : isTab(tab) ? tab : "structure";
};

const readSaved = (json: unknown): SavedPanel => ({
  tab: savedTab(json),
  editor: isRecord(json) && typeof json.editor == "string" ? json.editor : null,
});

export const savedPanel = () =>
  persistent<SavedPanel>(KEY, { tab: "structure", editor: null }, asJSON(readSaved));
