// Writes coverage/coverage-final.json, which fallow's CRAP scores read: each package's tests with
// coverage of its own source only, then the reports joined. One run over every package would key a
// file once per package importing it, each instrumented its own way: those don't merge.
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("..", import.meta.url));
const packages = ["devtools", "panel", "extension"];
const out = `${root}coverage`;

const read = (file: string): Record<string, unknown> => {
  const json: unknown = JSON.parse(readFileSync(file, "utf8"));
  return typeof json == "object" && json != null ? Object.fromEntries(Object.entries(json)) : {};
};

rmSync(out, { recursive: true, force: true });
const joined: Record<string, unknown> = {};
let failed = false;
for (const name of packages) {
  const dir = `${out}/${name}`;
  const { status } = spawnSync(
    "npx",
    [
      "vitest",
      "run",
      "--coverage.enabled",
      "--coverage.provider=istanbul",
      "--coverage.reporter=json",
      `--coverage.reportsDirectory=${dir}`,
      "--coverage.include=src/**/*.{ts,tsx}",
      "--coverage.exclude=**/__tests__/**",
      "--coverage.exclude=src/components/ui/**",
    ],
    { cwd: `${root}packages/${name}`, stdio: "inherit", shell: true }
  );
  if (status != 0) failed = true;
  const report = `${dir}/coverage-final.json`;
  if (existsSync(report)) Object.assign(joined, read(report));
}
mkdirSync(out, { recursive: true });
writeFileSync(`${out}/coverage-final.json`, JSON.stringify(joined));
if (failed) {
  console.error("Some tests failed: their packages' coverage may be missing.");
  process.exit(1);
}
