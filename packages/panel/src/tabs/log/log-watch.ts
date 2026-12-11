import type { WritableAtom } from "nanostores";
import type { PanelStore } from "#stores/panel-store.ts";
import { whileShown } from "#stores/while-shown.ts";
import { noFilters, type Filters } from "./log-filters.tsx";
import type { LogSource } from "./log-source.ts";

/**
 * Loads while the tab is shown: on showing (when the log changed meanwhile) and on each change.
 * Reports whether the editor records, for the tab's red dot. Returns the stop function.
 */
export const watchLog = ({
  element,
  store,
  editorId,
  source,
  filters,
  onHide,
  reveal,
}: {
  element: HTMLElement;
  store: PanelStore;
  editorId: number;
  source: LogSource;
  filters: WritableAtom<Filters>;
  onHide: () => void;
  /** Selects an entry: at once, and again once the rows are in. */
  reveal: (index: number, loaded: boolean) => void;
}) => {
  // The tab's red dot: kept mounted while hidden, this tab knows whether its editor records.
  const report = () => store.setRecording(source.state.get().recording);
  const stopSource = source.state.listen(report);
  report();
  const stop = whileShown(store, {
    tab: "log",
    editorId,
    on: "log",
    load: () => void source.load(),
    // An editor list change may be this editor reconnecting with a new log, under the same id.
    reconnect: true,
    // The tabs stay mounted: the banner would wait for the tab's return.
    onHide,
    // An entry another tab links to (a field's change): selected once its rows are in, and the
    // list focused (the link that asked is in a hidden tab).
    onReveal: () => {
      const index = store.takeLogReveal(editorId);
      if (index == null) return;
      // The entry may be filtered out.
      filters.set(noFilters);
      reveal(index, false);
      void source.load().then(() =>
        requestAnimationFrame(() => {
          reveal(index, true);
          element.querySelector<HTMLElement>("[role='listbox']")?.focus({ preventScroll: true });
        })
      );
    },
  });
  return () => {
    stop();
    stopSource();
    store.setRecording(false);
  };
};
