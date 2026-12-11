import type { Wordgard } from "wordgard/editor";
import {
  PROTOCOL,
  SOURCE,
  mismatch,
  type Message,
  type Push,
  type Reply,
  type Request,
  type RequestType,
} from "../protocol/messages.ts";
import type { Agent, Entry, Registry } from "../page/registry.ts";
import type * as Fields from "../fields/fields.ts";
import type * as Inspect from "../inspect/inspect.ts";
import type * as Log from "../log/log.ts";
import { VERSION } from "../page/version.ts";
import { createConsoleGlobals } from "./console-globals.ts";
import { clients, createHandlers, run, type Client, type Handlers } from "./handlers.ts";
import { byAgent } from "./reads.ts";

const fromBridge = (data: unknown, kind: string) =>
  typeof data == "object" &&
  data != null &&
  "source" in data &&
  data.source == SOURCE &&
  "kind" in data &&
  data.kind == kind;

const isRequest = (data: unknown): data is Extract<Message, { kind: "request" }> =>
  fromBridge(data, "request");

export const createAgent = (registry: Registry): Agent => {
  const listeners = new Set<(push: Push) => void>();
  const lastUpdate = new WeakMap<Entry, Wordgard.Update>();
  // Set once a request arrives over postMessage, i.e. a bridge is listening.
  let remote = false;
  let handlers: Promise<Handlers> | null = null;
  let inspector: Inspect.Inspector | null = null;
  let recorder: Log.Recorder | null = null;
  let tracker: Fields.FieldTracker | null = null;
  // Each client's editor: one doesn't detach the other's (the dock and the extension at once).
  const selected: Record<Client, number | null> = { local: null, remote: null };
  const sync = () => {
    for (const e of registry.editors.values()) {
      e.attached = e.id == selected.local || e.id == selected.remote;
      // Nothing records unless a panel shows it: the log pauses, and keeps what it has.
      if (e.recording && !e.attached) recorder?.record(e, false);
      // Each panel watches the fields of the editor it shows.
      for (const client of clients)
        if (selected[client] != e.id && tracker?.watching(e, client))
          tracker.watch(e, client, false);
    }
  };
  const globals = createConsoleGlobals();
  const select = (client: Client, id: number | null) => {
    selected[client] = id;
    sync();
    // The editor this panel shows, else the other panel's.
    const shown = id ?? clients.map((c) => selected[c]).find((other) => other != null) ?? null;
    globals.set([...registry.editors.values()].find((e) => e.id == shown)?.wg ?? null);
  };

  const post = (message: Message) => window.postMessage(message, "*");

  const push = (message: Push) => {
    for (const listener of listeners) {
      try {
        listener(message);
      } catch (e) {
        console.error(e);
      }
    }
    if (remote) post({ source: SOURCE, v: PROTOCOL, kind: "push", push: message });
  };

  // Serialisers load on the first request: pages that never open the panel skip them.
  const loadHandlers = () =>
    (handlers ??= Promise.all([
      import("../state/serialise.ts"),
      import("../inspect/inspect.ts"),
      import("../log/log.ts"),
      import("../schema/schema.ts"),
      import("../fields/fields.ts"),
      import("../view/view.ts"),
      import("../decorations/decorations.ts"),
      import("../extensions/extensions.ts"),
      import("../decorations/tags.ts"),
      import("../extensions/keymap.ts"),
      import("../log/repro.ts"),
    ]).then(
      ([s, inspect, log, schema, fields, view, decorations, extensions, tags, keymap, repro]) => {
        inspector = inspect.createInspector(registry, push);
        const logged = log.createRecorder(registry, push);
        recorder = logged;
        tracker = fields.createFieldTracker(registry, logged.indexOf);
        return createHandlers({
          registry,
          s,
          schema,
          view,
          decorations,
          extensions,
          tags,
          keymap,
          repro,
          inspector,
          recorder: logged,
          tracker,
          select,
          globals,
        });
      },
      (e) => {
        handlers = null;
        throw e;
      }
    ));

  const request = async <K extends RequestType>(
    message: Request<K>,
    client: Client
  ): Promise<Reply<K>> => {
    try {
      const loaded = await loadHandlers();
      // Reads that force a flush are tagged in the log.
      return { ok: true, value: await byAgent(() => run(loaded, message, client)) };
    } catch (e) {
      return { ok: false, error: e instanceof Error ? e.message : String(e) };
    }
  };

  registry.subscribe(() => {
    recorder?.prune();
    tracker?.prune();
    // A reconnected editor (same instance, same id) is attached again.
    sync();
    push({ type: "editorsChanged" });
  });

  const info = { version: VERSION, protocol: PROTOCOL };
  const announce = () => post({ source: SOURCE, v: PROTOCOL, kind: "announce", agent: info });

  window.addEventListener("message", (event) => {
    if (event.source != window) return;
    const { data } = event;
    if (fromBridge(data, "ping")) announce();
    else if (fromBridge(data, "detach")) {
      remote = false;
      inspector?.stop();
      select("remote", null);
    } else if (isRequest(data)) {
      const { id, v, request: message } = data;
      remote = true;
      const reply: Promise<Reply> =
        v == PROTOCOL
          ? request(message, "remote")
          : Promise.resolve({ ok: false, error: mismatch(PROTOCOL, v) });
      const answer = (r: Reply) =>
        post({ source: SOURCE, v: PROTOCOL, kind: "reply", id, reply: r });
      void reply.then((r) => {
        try {
          answer(r);
        } catch (e) {
          // A value postMessage can't clone: the panel hears why, instead of waiting.
          answer({
            ok: false,
            error: `The reply couldn't be sent: ${e instanceof Error ? e.message : String(e)}`,
          });
        }
      });
    }
  });
  // A bridge injected before the agent existed learns about it here.
  announce();

  return {
    version: VERSION,
    protocol: PROTOCOL,
    request: (message) => request(message, "local"),
    onPush: (listener) => {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    updated: (entry, update) => {
      // Two copies of the package on one editor both report the same update.
      if (!entry.attached || lastUpdate.get(entry) == update) return;
      lastUpdate.set(entry, update);
      tracker?.updated(entry, update);
      push({
        type: "stateChanged",
        id: entry.id,
        docChanged: update.docChanged,
        selectionSet: update.selectionSet,
        reconfigured: update.startState.config != update.state.config,
      });
    },
    recorded: (entry, transactions) => recorder?.recorded(entry, transactions),
  };
};
