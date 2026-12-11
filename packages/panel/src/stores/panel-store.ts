import type {
  AgentInfo,
  EditorInfo,
  Push,
  Request,
  SelectionInfo,
  EditorStatus,
} from "@stesura/wordgard-dev-tools";
import { fire, type Transport } from "../transport.ts";
import { atom, type ReadableAtom } from "nanostores";
import { errorMessage } from "#lib/json.ts";
import type { Tab } from "../tabs/tabs.ts";
import { createChanges, type Change } from "./changes.ts";
import { createReveals, type Reveals } from "./reveals.ts";
import { savedPanel } from "./saved-panel.ts";

export type PanelState = {
  agent: AgentInfo | null;
  editors: EditorInfo[];
  selected: number | null;
  /** The selected editor's selection. */
  selection: { id: number; info: SelectionInfo } | null;
  /** The selected editor's view status (the bottom bar's Editor), loaded with the selection. */
  status: { id: number; info: EditorStatus } | null;
  error: string | null;
  /** Problems with some frames, from the transport. */
  notices: string[];
  /** Pick mode: the next click on an editor in the page selects its node. */
  picking: boolean;
  /** Paused by the user: no pushes, no editor attached, so the page's plugins do nothing. */
  paused: boolean;
  /** The tab shown for the selected editor. */
  tab: Tab;
  /** Whether the shown editor's log records, as its Log tab knows it: for the tab's red dot. */
  recording: boolean;
};

export type PanelStore = Reveals & {
  state: ReadableAtom<PanelState>;
  select: (id: number | null) => Promise<void>;
  /** Something in the selected editor changed (coalesced per frame). */
  on: (change: Change, listener: (id: number) => void) => () => void;
  pick: (on: boolean) => void;
  setTab: (tab: Tab) => void;
  /** From the Log tab: its editor's log records or not. */
  setRecording: (recording: boolean) => void;
  transport: Transport;
  /**
   * Subscribes to pushes and loads the editors (unless paused). Returns the stop function, which
   * detaches.
   */
  start: () => () => void;
  /** Pausing detaches as stopping does; resuming starts again. */
  pause: (on: boolean) => void;
};

export const createPanelStore = (transport: Transport): PanelStore => {
  const saved = savedPanel();
  // The working copy; `published` is what components and tabs read.
  let state: PanelState = {
    agent: null,
    editors: [],
    selected: null,
    selection: null,
    status: null,
    error: null,
    notices: [],
    picking: false,
    paused: false,
    tab: saved.get().tab,
    recording: false,
  };
  const published = atom(state);
  const set = (patch: Partial<PanelState>) => {
    state = { ...state, ...patch };
    if (patch.tab) save();
    published.set(state);
  };
  const fail = (e: unknown) => set({ error: errorMessage(e) });
  const reveals = createReveals((tab) => set({ tab }));

  // Bumped by start and stop: replies for an earlier run are dropped, so a stopped store
  // can't re-attach an editor.
  let run = 0;
  let running = false;
  const current = (at: number) => running && at == run;
  // The user's pick, followed when it comes back: the same instance reconnected keeps its id,
  // a remount (a new instance) or a reload is matched by name. Until it's there, if ever, the
  // first editor is shown.
  const savedEditor = saved.get().editor;
  let chosen: { id: number | null; name: string } | null =
    savedEditor == null ? null : { id: null, name: savedEditor };
  const save = () => saved.set({ tab: state.tab, editor: chosen?.name ?? null });

  // Replies can arrive out of order: only the latest selection request lands.
  let selectionRun = 0;
  const loadSelection = async () => {
    const at = run;
    const mine = ++selectionRun;
    const id = state.selected;
    if (id == null) {
      set({ selection: null, status: null });
      return;
    }
    const [info, status] = await Promise.all([
      transport.send({ type: "selection", id }),
      transport.send({ type: "status", id }),
    ]);
    if (current(at) && mine == selectionRun && id == state.selected)
      set({ selection: { id, info }, status: { id, info: status }, error: null });
  };

  const changes = createChanges(
    () => state.selected,
    (changed) => {
      if (changed.has("state")) loadSelection().catch(fail);
    }
  );

  const attach = async (id: number | null) => {
    const at = run;
    set({
      selected: id,
      selection: state.selection?.id == id ? state.selection : null,
      status: state.status?.id == id ? state.status : null,
    });
    try {
      await transport.send({ type: "select", id });
      if (current(at)) await loadSelection();
    } catch (e) {
      if (current(at)) fail(e);
    }
  };

  const select = (id: number | null) => {
    // Paused: nothing reaches the page.
    if (state.paused) return Promise.resolve();
    const editor = state.editors.find((e) => e.id == id);
    chosen = editor ? { id: editor.id, name: editor.name } : null;
    save();
    return attach(id);
  };

  const refreshEditors = async () => {
    const at = run;
    try {
      const { agent, editors, notices = [] } = await transport.send({ type: "listEditors" });
      if (!current(at)) return;
      set({ agent, editors, notices, error: null });
      const target =
        editors.find((e) => e.id == chosen?.id) ??
        editors.find((e) => e.name == chosen?.name) ??
        editors.find((e) => e.id == state.selected) ??
        editors[0] ??
        null;
      // A remounted editor comes back detached.
      if (target?.id != state.selected || (target && !target.attached))
        await attach(target?.id ?? null);
    } catch (e) {
      if (current(at)) fail(e);
    }
  };

  const pick = (on: boolean) => {
    if (on && state.paused) return;
    set({ picking: on });
    // To every frame, through the transport: one pick ends picking everywhere.
    transport.send({ type: "pick", on }).catch(fail);
  };

  const onPush = (push: Push) => {
    if (push.type == "editorsChanged") void refreshEditors();
    // Another panel's picking (the dock and the extension on one page) isn't ours.
    else if (push.type == "pickCancelled") {
      if (state.picking) set({ picking: false });
    } else if (push.type == "picked") {
      if (!state.picking) return;
      // Ends picking in the other frames too.
      pick(false);
      reveals.aim(push.id, push.path);
      // Shown in the Structure, whichever tab was open; listeners hear once it's selected.
      set({ tab: "structure" });
      void select(push.id);
      reveals.notify();
    } else if (push.type == "stateChanged" && push.id == state.selected) {
      const kinds: Change[] = ["state"];
      if (push.docChanged) kinds.push("doc");
      if (push.reconfigured) kinds.push("config");
      changes.add(...kinds);
    } else if (push.type == "logChanged" && push.id == state.selected) {
      changes.add("log");
    }
  };

  // The host's start, and pause, run this; its result undoes it.
  let started = false;
  let stopRun: (() => void) | null = null;
  /**
   * `resumed`: the tabs reload once the editor is attached again (updates were missed while
   * paused).
   */
  const activate = (resumed = false) => {
    run++;
    running = true;
    const at = run;
    let stopPushes = () => {};
    try {
      stopPushes = transport.onPush(onPush);
    } catch (e) {
      fail(e);
    }
    void refreshEditors().then(() => {
      if (resumed && current(at)) changes.add();
    });
    return () => {
      run++;
      running = false;
      stopPushes();
      changes.cancel();
      if (state.picking) set({ picking: false });
      for (const request of [
        { type: "pick", on: false },
        { type: "highlight", id: 0, path: null },
        { type: "select", id: null },
      ] satisfies Request[]) {
        fire(transport, request);
      }
    };
  };

  return {
    ...reveals.api,
    state: published,
    select,
    on: changes.on,
    pick,
    setTab: (tab) => set({ tab }),
    setRecording: (recording) => {
      if (recording != state.recording) set({ recording });
    },
    transport,
    start: () => {
      started = true;
      if (!state.paused) stopRun = activate();
      return () => {
        started = false;
        stopRun?.();
        stopRun = null;
      };
    },
    pause: (on) => {
      if (on == state.paused) return;
      set({ paused: on });
      if (!started) return;
      stopRun?.();
      stopRun = on ? null : activate(true);
    },
  };
};
