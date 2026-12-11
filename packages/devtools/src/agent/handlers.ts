import { accessor } from "../protocol/accessor.ts";
import { PROTOCOL, type Request, type RequestType, type Results } from "../protocol/messages.ts";
import type { Registry } from "../page/registry.ts";
import type * as Decorations from "../decorations/decorations.ts";
import type * as Extensions from "../extensions/extensions.ts";
import type * as Tags from "../decorations/tags.ts";
import type * as Keymap from "../extensions/keymap.ts";
import type * as Fields from "../fields/fields.ts";
import type * as Inspect from "../inspect/inspect.ts";
import type * as Log from "../log/log.ts";
import type * as Repro from "../log/repro.ts";
import type * as Schema from "../schema/schema.ts";
import type * as View from "../view/view.ts";
import type * as Serialisers from "../state/serialise.ts";
import { VERSION } from "../page/version.ts";
import type { ConsoleGlobals } from "./console-globals.ts";

/** Who asked: the in-page panel calls the agent directly, the extension over postMessage. */
export type Client = "local" | "remote";
export const clients: Client[] = ["local", "remote"];

export type Handlers = {
  [K in RequestType]: (request: Request<K>, client: Client) => Results[K] | Promise<Results[K]>;
};

/** An entry of a JSON object or array, by its key. */
const childOf = (value: unknown, key: string): unknown =>
  Array.isArray(value)
    ? value[Number(key)]
    : typeof value == "object" && value != null
      ? Reflect.get(value, key)
      : undefined;

export type HandlerDeps = {
  registry: Registry;
  s: typeof Serialisers;
  schema: typeof Schema;
  view: typeof View;
  decorations: typeof Decorations;
  extensions: typeof Extensions;
  tags: typeof Tags;
  keymap: typeof Keymap;
  repro: typeof Repro;
  inspector: Inspect.Inspector;
  recorder: Log.Recorder;
  tracker: Fields.FieldTracker;
  select: (client: Client, id: number | null) => void;
  globals: ConsoleGlobals;
};

export const createHandlers = ({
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
  recorder,
  tracker,
  select,
  globals,
}: HandlerDeps): Handlers => {
  const entry = (id: number) => {
    for (const e of registry.editors.values()) if (e.id == id) return e;
    throw new Error(`No editor with id ${id}`);
  };
  return {
    listEditors: () => ({
      agent: { version: VERSION, protocol: PROTOCOL },
      editors: [...registry.editors.values()].map(s.editorInfo),
    }),
    select: ({ id }, client) => {
      if (id != null) entry(id);
      select(client, id);
      return null;
    },
    stateJSON: ({ id }) => s.stateJSON(entry(id)),
    replaceState: ({ id, json }) => s.replaceState(entry(id), json),
    node: ({ id, path }) => s.node(entry(id).wg.state.doc, path),
    structure: ({ id }) => s.structure(entry(id).wg.state.doc),
    schema: ({ id }) => {
      const { state } = entry(id).wg;
      return schema.schemaInfo(state.schema, {
        decorations: tags.typeDecorations(state),
        isAtom: (type) => state.isAtom(type),
      });
    },
    view: ({ id }) => view.viewInfo(entry(id).wg),
    status: ({ id }) => view.viewStatus(entry(id).wg),
    viewElement: ({ id, path, action }) => {
      const target = view.viewNode(entry(id).wg, path);
      if (action == "outline") inspector.outlineDOM(target, view.viewLabel(target));
      else if (action == "logHTML")
        console.log(
          `[wordgard-devtools] the editor's <${view.viewLabel(target)}>, outer HTML`,
          view.outerHTML(target)
        );
      else console.log(`[wordgard-devtools] the editor's <${view.viewLabel(target)}>`, target);
      return null;
    },
    viewHTML: ({ id, path }) => view.outerHTML(view.viewNode(entry(id).wg, path)),
    selection: ({ id }) => s.selection(entry(id).wg.state),
    selectionDetail: ({ id }) => s.selectionDetail(entry(id).wg.state),
    decorations: ({ id }) => decorations.decorations(entry(id).wg.state),
    logDecoration: ({ id, source, index }) => {
      decorations.logDecoration(entry(id).wg.state, source, index);
      return null;
    },
    extensions: ({ id }) => {
      const e = entry(id);
      return extensions.extensions(e.wg.state, e);
    },
    extension: ({ id, path }) => {
      const e = entry(id);
      return extensions.extensionDetail(e.wg.state, e, path);
    },
    logExtension: ({ id, path, resolved }) => {
      const e = entry(id);
      extensions.logExtension(e.wg.state, e, path, resolved);
      return null;
    },
    keymap: ({ id }) => keymap.keymap(entry(id).wg.state),
    logKeyBinding: ({ id, index, shift }) => {
      keymap.logKeyBinding(entry(id).wg.state, index, shift);
      return null;
    },
    resolve: ({ id, pos }) => s.resolve(entry(id).wg.state.doc, pos),
    logPos: ({ id, pos }) => {
      console.log(
        `[wordgard-devtools] doc.resolve(${pos})`,
        s.resolvePos(entry(id).wg.state.doc, pos)
      );
      return null;
    },
    logNodeDOM: ({ id, path }) => {
      const { wg } = entry(id);
      const target = s.nodeAtPath(wg.state.doc, path);
      const { element, name, own } = view.nodeElement(wg, path);
      console.log(
        own
          ? `[wordgard-devtools] ${name}'s element`
          : `[wordgard-devtools] ${target.node.name} draws no element; ${name}'s`,
        element
      );
      return null;
    },
    logEditor: ({ id }) => {
      console.log("[wordgard-devtools] editor", entry(id).wg);
      return null;
    },
    logSlice: ({ id }) => {
      const { state } = entry(id).wg;
      console.log(
        "[wordgard-devtools] state.selection.toSlice(state.doc)",
        state.selection.toSlice(state.doc)
      );
      return null;
    },
    fields: ({ id }) => tracker.list(entry(id)),
    field: ({ id, index }) => tracker.detail(entry(id), index),
    fieldChange: ({ id, index, seq }) => tracker.changeDetail(entry(id), index, seq),
    logField: ({ id, index, seq, history }) => {
      tracker.log(entry(id), index, seq, history);
      return null;
    },
    clearFieldHistory: ({ id, index }) => {
      tracker.clearHistory(entry(id), index);
      return null;
    },
    findFields: ({ id, query }) => tracker.find(entry(id), query),
    logType: ({ id, kind, name, json }) => {
      const state = entry(id).wg.state;
      if (json || kind == "group") {
        const info = schema.schemaInfo(state.schema);
        const found =
          kind == "group"
            ? info.groups.find((g) => g.name == name)
            : (kind == "node" ? info.nodes : info.marks).find((t) => t.name == name)?.spec;
        if (!found) throw new Error(`No ${kind} ${name}`);
        console.log(
          `[wordgard-devtools] the ${name} ${kind == "group" ? "node group" : `${kind} type's spec`}`,
          found
        );
        return null;
      }
      const type = (kind == "node" ? state.schema.nodes : state.schema.marks).find(
        (t) => t.name == name
      );
      if (!type) throw new Error(`No ${kind} type ${name}`);
      console.log(`[wordgard-devtools] the ${name} ${kind} type`, type);
      return null;
    },
    watchFields: ({ id, on }, client) => {
      const e = entry(id);
      if (on && !e.attached) throw new Error("Select the editor before watching its fields");
      tracker.watch(e, client, on);
      return null;
    },
    record: ({ id, on, size, selectPointer, focusChanges }) => {
      const e = entry(id);
      // The log records only what a panel shows (see `sync`).
      if (on && !e.attached) throw new Error("Select the editor before recording");
      recorder.record(e, on, { size, selectPointer, focusChanges });
      return null;
    },
    clear: ({ id }) => {
      recorder.clear(entry(id));
      return null;
    },
    log: ({ id, from, to, decorations }) => recorder.slice(entry(id), from, to, decorations),
    entry: ({ id, index }) => recorder.detail(entry(id), index),
    logEntry: ({ id, index, part }) => {
      recorder.log(entry(id), index, part);
      return null;
    },
    highlight: ({ id, path }) => {
      inspector.highlight(path ? entry(id) : null, path);
      return null;
    },
    pick: ({ on }) => {
      inspector.pick(on);
      return null;
    },
    scrollIntoView: ({ id, path }) => {
      inspector.scrollIntoView(entry(id), path);
      return null;
    },
    logNode: ({ id, path, json, part }) => {
      const { node, from } = s.nodeAtPath(entry(id).wg.state.doc, path);
      const to = from + node.length;
      const at = `${node.name} at range ${from}–${to}`;
      if (part == null) {
        console.log(`[wordgard-devtools] ${at}`, json ? node.toJSON() : node);
        return null;
      }
      if (typeof part == "object") {
        const mark = node.marks[part.mark];
        if (!mark) throw new Error(`No mark ${part.mark} on ${at}`);
        console.log(`[wordgard-devtools] ${at}, mark ${mark.name}`, mark);
        return null;
      }
      const parts = {
        type: ["type", node.type],
        path: ["path", path],
        range: ["from–to", { from, to }],
        param: ["param", node.tag.param],
        text: ["text", node.isText ? node.param : null],
      } satisfies Record<typeof part, [string, unknown]>;
      const [label, value] = parts[part];
      console.log(`[wordgard-devtools] ${at}, ${label}`, value);
      return null;
    },
    logState: ({ id, keys, json }) => {
      const e = entry(id);
      const { state } = e.wg;
      const [first, ...rest] = keys;
      const field =
        first != null && !rest.length && Object.hasOwn(e.fields ?? {}, first)
          ? e.fields?.[first]
          : undefined;
      const show = (label: string, value: unknown) => {
        console.log(`[wordgard-devtools] ${label}`, value);
        return null;
      };
      // The live objects where there's one; the rest from the JSON.
      if (!json && first == null) return show("state", state);
      if (!json && first == "selection" && !rest.length)
        return show("state.selection", state.selection);
      if (!json && field) return show(`state.field(${first})`, state.field(field, false));
      return show(`state.toJSON()${accessor(keys)}`, keys.reduce<unknown>(childOf, s.stateJSON(e)));
    },
    setConsole: ({ id, index }) => {
      const e = entry(id);
      globals.set(e.wg, index == null ? null : recorder.transaction(e, index));
      return null;
    },
    repro: ({ id }) => {
      const e = entry(id);
      return repro.reproScript(recorder.transactions(e), { editor: e.name, version: VERSION });
    },
  };
};

export const run = <K extends RequestType>(
  handlers: Handlers,
  request: Request<K>,
  client: Client
) => {
  if (!Object.hasOwn(handlers, request.type))
    throw new Error(`Unknown request ${String(request.type)}`);
  return handlers[request.type](request, client);
};
