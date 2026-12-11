import { defineConfig } from "vitest/config";

// The packages' tests in one run, for one coverage report: fallow's CRAP scores read it.
export default defineConfig({
  test: {
    projects: ["packages/devtools", "packages/panel", "packages/extension/vitest.config.ts"],
    coverage: {
      provider: "istanbul",
      reporter: ["json"],
      reportsDirectory: "coverage",
      include: ["packages/*/src/**/*.{ts,tsx}"],
      exclude: ["**/__tests__/**", "packages/panel/src/components/ui/**"],
    },
  },
});
