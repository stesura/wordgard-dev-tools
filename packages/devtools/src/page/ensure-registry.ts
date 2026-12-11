import { createAgent } from "../agent/agent.ts";
import { createRegistry, currentRegistry, type Registry } from "./registry.ts";

/** The page's registry, created with its agent when there is none yet. */
export const ensureRegistry = (): Registry | null => {
  if (window.__WORDGARD_DEVTOOLS__) return currentRegistry();
  const registry = createRegistry();
  window.__WORDGARD_DEVTOOLS__ = registry;
  registry.agent = createAgent(registry);
  return registry;
};
