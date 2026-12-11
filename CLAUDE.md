# CLAUDE.md

Wordgard DevTools: a DevTools panel for Wordgard editors. MIT. The plan is `docs/partially-executed/plan.md`.

- Layout: npm workspaces. `packages/devtools` (`@stesura/wordgard-dev-tools`, page side, framework-free),
  `packages/panel` (`@stesura/wordgard-dev-tools-panel`, the React panel and `mountDevtools()`),
  `packages/extension` (WXT shell), `demo/` (Vite page with the in-page panel docked).
- `wordgard` is a local path dependency on `../wordgard`; the demo takes `@stesura/react-wordgard`
  from npm. Wordgard's source in `../wordgard` is documentation: read it, never edit
  it. `../wordgard` needs `npm install --no-package-lock` once (builds its `dist/`).
- Before writing code against Wordgard, read `../react-wordgard/skills/react-wordgard/SKILL.md`
  and its `references/wordgard.md`.
- Checks: `npm run typecheck`, `npm run lint` (Rules of React), `npm test` (Vitest, Chromium
  through Playwright; run `npx playwright install chromium` once), `npm run build`,
  `npm run compiler:check` (after build), `npm run check:deps` (dependency-cruiser; rules in
  `.dependency-cruiser.cjs`), `npm run format:check` (Prettier; `npm run format` fixes).
  `npm run check` runs the static ones. Demo: `npm run dev`.
- Release: `npm run release:prepare -- X.Y.Z`, commit and push, `npm run release:publish`
  (`scripts/release.ts`, react-wordgard's flow; see RELEASE.md). Changes go in `CHANGELOG.md`
  under `## Unreleased`.
- Panel layout (`packages/panel/src`): `tabs/<tab>/`, `panel/`, `components/` (shadcn in
  `components/ui/`), `hooks/`, `stores/` (nanostores), `lib/` (no React), `guides/*.md` (the
  guides, in markdown). Layers, tests and the `shadcn add` steps are in CONTRIBUTING.md.
- Page side layout (`packages/devtools/src`): `page/` (plugin, registry), `agent/` (request
  handling), `protocol/` (wire types, by domain), `shared/` (helpers the serialisers share), and
  one folder per tab's serialisers (`state/`, `log/`, `schema/`, …).
- Tests, in every package, always in a `__tests__/` folder beside what they test (lint enforces
  it): unit tests `<module>.spec.ts`; integration tests (editors on a page) `<what>.test.ts`, or
  `<what>.<scenario>.test.ts`, their shared setup in `<what>-fixture.ts`; the extension's end to
  end `*.e2e.test.ts`. Helpers shared by a package's tests: `src/__tests__/helpers.ts`.
- End to end: `npm run e2e -w wordgard-devtools-extension` builds the extension and the demo, then
  drives the extension's panel page (opened with `?tabId=`) against the demo in Chromium.
- Extension: background routes between the panel and one bridge per frame; the bridge (isolated
  world, injected while the panel is open) relays the page agent's postMessage protocol.

## Rules

- Use npm.
- Never run `git commit` or `git stash`.
- Arrow functions, not `function`.
- No typecasts (`as`, `!`, `<T>x`). If one is unavoidable, say so.
- No inline imports, except `import()` for lazy loading.
- Comments: terse, only for decisions, workarounds or what the code can't say.
- React: avoid `useEffect`. Prefer external stores (`useSyncExternalStore`), event handlers and
  ref callbacks.
- Answers: brief.
- Plans in `docs/`: when a phase is implemented, mark it executed in the plan and note
  deviations.

## Handoff

When I ask you to write handoff, write it in chat, don't write in a file.

## Plan implementation - audit loop

When you implement a plan that is in /docs or any large bit of work that modified a lot of files or was complex; when the work is implemented and your checks are green:

1. **Launch an opus audit.** Use the Agent tool with `model: "opus 5.5" with medium reasoning`, in the background. Fable only audits; it must not edit files, commit or stash. It has no context, so its prompt must be self-contained:
   - What changed and why: [one paragraph, or "summarise the task above"].
   - The files changed (`git status`, `git diff`).
   - What to scrutinise: [the risky parts, e.g. "edge cases in X, the interaction with Y, test fidelity"].
   - Claims to verify, not trust: your test and typecheck results, with counts.
   - The project rules (CLAUDE.md).
   - The output format: findings most severe first, each with file:line, a concrete failure scenario, and "confirmed" (traced or run) or "plausible".

2. **Verify each finding yourself.** Don't take the audit on trust: check every finding against the code, or by running it. Fix the ones that hold up. Reject the rest with a reason. You make all the changes; not the auditing agent.

3. **Re-run your checks** after the fixes. Re-audit only if the fixes were substantial.

4. **Update the plan(s)** Mark the elements of plan that are done as being executed, if you devieted from the plan explain how and why, if there are sill open points or issues you've raised, add them at the bottom of the plan, if the plan is partially executed, put it in docs/partially executed, if fully executed put it in docs/executed.

5. **Report:**
   - what you implemented;
   - each finding, marked accepted (and fixed) or rejected, with the reason;
   - the final check results;
   - a short commit message and a short description;
   - if there is a next step, a handoff prompt for the next agent to take over.

## Don't ever say "co-authored by Claude"
