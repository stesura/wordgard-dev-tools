import { defaultServerConditions } from "vite";
import { defineConfig } from "vitest/config";

export default defineConfig({
  // Node tests resolve through the server-side resolver: the workspace packages' source.
  ssr: { resolve: { conditions: ["source", ...defaultServerConditions] } },
  // Unit specs, in __tests__ beside their module; the end-to-end tests (`*.e2e.test.ts`) run in
  // vitest.e2e.config.ts.
  test: { include: ["src/**/__tests__/*.spec.ts"], environment: "node" },
});
