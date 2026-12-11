import type { Wordgard } from "wordgard/editor";
import { agentReading } from "../agent/reads.ts";
import type { Log, Timer } from "./entries.ts";

type Dispatch = Wordgard["dispatch"];
type Flush = Wordgard["flush"];

/**
 * Own-property wrappers on `flush` (on the prototype: the rAF callback and `ensureFlushed` look
 * it up on the instance) and `dispatch` (bound in the constructor; callers that kept the
 * original aren't timed).
 *
 * @remarks
 * They pass every argument and the result through, so a Wordgard whose signatures changed still
 * works. Our bookkeeping never throws into the app: an error in it restores the originals, with
 * one warning. The originals' own errors propagate.
 */
export const time = (wg: Wordgard, log: Log, changed: () => void): Timer => {
  const saved = {
    flush: Object.getOwnPropertyDescriptor(wg, "flush"),
    dispatch: Object.getOwnPropertyDescriptor(wg, "dispatch"),
  };
  const flush = wg.flush;
  const dispatch = wg.dispatch;
  let active = true;
  let depth = 0;
  const installed = { flush: false, dispatch: false };

  // Someone who wrapped ours keeps their wrapper; ours passes through.
  const restore = (key: "flush" | "dispatch", ours: unknown) => {
    if (!installed[key] || wg[key] != ours) return;
    installed[key] = false;
    const descriptor = saved[key];
    if (descriptor) Object.defineProperty(wg, key, descriptor);
    else Reflect.deleteProperty(wg, key);
  };

  let warned = false;
  const ours = (f: () => void) => {
    try {
      f();
    } catch (e) {
      stop();
      if (!warned) console.warn("Wordgard DevTools stopped timing this editor after an error.", e);
      warned = true;
    }
  };

  const timedFlush: Flush = (...args) => {
    if (!wg.connected || (!active && !log.unflushed.length)) return flush.apply(wg, args);
    // Plain reads and assignments: nothing here can throw before the original runs.
    const drawn = log.unflushed;
    log.unflushed = [];
    const agent = agentReading();
    const start = performance.now();
    let result: ReturnType<Flush>;
    try {
      result = flush.apply(wg, args);
    } catch (e) {
      // Not drawn (react-wordgard refused the update): the next flush draws them.
      log.unflushed = [...drawn, ...log.unflushed];
      throw e;
    }
    const ms = performance.now() - start;
    ours(() => {
      if (drawn.length) {
        const flushNumber = ++log.flushes;
        for (const item of drawn)
          Object.assign(item, { flushMs: ms, flush: flushNumber, agentFlush: agent });
        changed();
      }
      if (!active && !log.unflushed.length) restore("flush", timedFlush);
    });
    return result;
  };

  // Nested dispatches (a transaction listener dispatching) count toward the outermost call.
  const timedDispatch: Dispatch = (...args) => {
    if (!active) return dispatch.apply(wg, args);
    if (depth++ == 0) log.dispatched = [];
    const start = performance.now();
    try {
      return dispatch.apply(wg, args);
    } finally {
      if (--depth == 0) {
        const ms = performance.now() - start;
        ours(() => {
          for (const item of log.dispatched ?? []) item.dispatchMs = ms;
        });
        log.dispatched = null;
      }
    }
  };

  const stop = () => {
    active = false;
    log.unflushed = [];
    log.dispatched = null;
    restore("flush", timedFlush);
    restore("dispatch", timedDispatch);
  };

  const install = () => {
    active = true;
    if (!installed.flush) wg.flush = timedFlush;
    if (!installed.dispatch) wg.dispatch = timedDispatch;
    installed.flush = installed.dispatch = true;
  };
  install();
  return {
    pause: () => {
      active = false;
      log.dispatched = null;
      restore("dispatch", timedDispatch);
      if (!log.unflushed.length || !wg.connected) restore("flush", timedFlush);
    },
    resume: install,
    stop,
  };
};
