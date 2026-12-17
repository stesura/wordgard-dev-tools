## 0.3.0 (2026-12-17)

### Breaking changes

Protocol 5: the `extension` request returns each value in full (`{value}` or `{error}`), with the row's own value as `own`, and each facet order says whether a precedence `reordered` it. A panel and a page on different protocols say so, as before.

Requires `wordgard` ~0.8.0 (0.8.x).

### New features

In the Extensions tab, the details show a value in full (a facet value, a field's, the facet's resolved value) where the row shows a preview, as a tree like the State tab's: its keys shown and what they hold closed, searchable, with expand and collapse all. Values up to a million characters, twelve levels deep. "Copy value" copies it in full.

The Fields tab shows a field's value as the same tree. Every value of a facet shows the facet's resolved value, not only the first.

In the Extensions tree, "Focus on this" (a row's context menu) narrows the tree to that row; a bar above it goes back up.

In the Extensions tree, an unnamed array says what it holds (`holds GardState.schemaElement ×7, KeyBinding ×11`), in place of nothing.

The Extensions tab names Wordgard 0.8's `GardState.parseRule` facet and says what its order does.

`attachDevtools(root?, options?)` registers the editors on the page that don't have the plugin, found with `Wordgard.findFromDOM` (Wordgard 0.8), by appending `wordgardDevtools(options)` to their configuration.

### Bug fixes

The Extensions tab names `Menu.Item.source` (it looked for `Menu.source`, which doesn't exist, and showed the debug name `menuItem`).

The Schema tab flags a mark `keepOnSplit` unless its spec sets it to `false`: Wordgard 0.8 made it the default.

With Wordgard 0.8, which calls `connect` on a plugin added to a connected editor, an editor whose devtools plugin a reconfigure removed stayed in the panel.

In the Extensions details, a facet value's Order shows only where the order changes something: its place, links to the previous and next values, and a guide saying what the order does. When a precedence moved values, it lists those and the value's neighbours. For `KeyBinding.source` it links to the Key bindings pane. A schema element also shows the block the document fills in by default. The pane's explanations moved into guides.

Values sent to the panel show Wordgard's objects by what they are, `[Mark.Type Link]`, `[Plot.Type Doc]`, `[GardState.Facet readOnly]`, not their fields (no more `[Circular]` back-references from a type's default node). A node or mark is named only when it's its type's default; others still show their parameter, marks or value. A state is `[GardState]`, not its document and selection.

Switching "By facet" scrolls to the selected row.

A collapsed object in the State tab says "1 key" and "1 item", not "1 keys".

Escape in a search box clears the search and stops there: a pane that closes on Escape stays open until the next one.

On a narrow Extensions toolbar, the count stays with the expand and collapse buttons.

In the Extensions tree, a row's chevron no longer takes focus when clicked, as in the DOM and State trees, and the chevron has a name (Expand or Collapse).

In the Extensions tree, a derived field no longer holds a row of itself marked as a duplicate.

In the Schema tab, Escape in the spec pane no longer closes it when something inside the pane has already handled the key, as in the other panes.

## 0.2.0 (2026-11-11)

### Breaking changes

Requires `wordgard` ~0.7.0 (0.7.x): each Wordgard minor release, which may break its API, needs a devtools release.

`mountDevtools()` returns `host` as `HTMLElement | null`: it is `null` where there is no DOM (server rendering). In a browser it is always the element, as before.

### New features

The panel shows the debug names Wordgard 0.7 adds: of state fields and derived fields, facets, compartments, node groups and roles, effects and annotations. Unnamed ones are still numbered; the `fields` and `names` options override debug names.

The Log names a transaction's effects by their debug names, not just "effect", and saves annotation filters for named annotations.

In a narrow panel, a tab's toolbar wraps: its label and search stay on the first line, with the search's own buttons, and the other buttons go on a line under it, at the right. The Schema tab's "Clear filters" stays beside its filter. The Log's toolbar wraps too, its two recording settings under the rest, and its transaction count no longer breaks across lines.

### Bug fixes

`mountDevtools()` mounts at most one panel per page: while one is mounted, later calls return handles to it, and the panel is removed when every handle has been unmounted. A page that called it from a React effect without returning `unmount` got two panels in development, where Strict Mode runs effects twice.

The DOM tab marks widgets as chrome again: Wordgard 0.7 no longer makes them uneditable, so an element is now chrome when it draws no node and holds none of the document's text.

`mountDevtools()` no longer throws during server rendering (Next.js, Remix): without a DOM it does nothing. Called before the page's body exists (a script in `<head>`), it mounts once the body is there.

Keys typed in the panel docked in the page no longer reach the page's own keyboard shortcuts. Escape still does, so the panel's menus close on it.

The panel docked in the page shrinks with the window: a dock larger than a window made smaller kept its size, with its tabs and resize handle out of view.

In the Extensions tab, Ctrl+F goes to the search nearest the focus: the key bindings' search from their pane, the extensions' search from anywhere else. It went to whichever was shown last.

When the devtools turn themselves off after an error, their editors leave the panel, which showed them with a state that no longer updated.

In the extension, a reply the page can't send (a transaction inserting a node whose parameter isn't plain data) fails with a message, not after a ten-second wait; the Log's changes are now always plain data.

The extension takes a reply only from the frame it asked: a frame of the page could answer a request sent to another frame's editor.

## 0.1.2 (2026-11-07)

### Bug fixes

The packages' links, and the panel's link to the project, point to the renamed repository, github.com/stesura/wordgard-dev-tools.

## 0.1.1 (2026-11-07)

### Bug fixes

The panel docked in the page draws its focus and selection rings, and its menus' borders and shadows, again: the published build wrote a ring's default offset as a bare `0`, which made every ring and shadow invalid inside the panel's shadow root.

## 0.1.0 (2026-11-07)

### New features

First release: `@stesura/wordgard-dev-tools` registers Wordgard editors with the `wordgardDevtools()` plugin and answers the panel, and `@stesura/wordgard-dev-tools-panel` docks the panel in the page with `mountDevtools()`.

Requires `wordgard` >=0.6.2 <1. Both packages are released together, at one version.

The panel lists every connected editor on the page, iframes included, and finds a node by clicking it in the page, without moving the caret.

Its tabs show the document's structure, the selection, the state, the rendered DOM, the schema, the state fields, the extensions as Wordgard resolves them, and a log of transactions and decoration flushes with their timing.

The Extensions tab lists each facet's values in the order Wordgard gives them, by precedence, and names facets, compartments and other extensions from the `names` option or a `{name, extension}` object.

A recorded log copies as a Node script that replays it on plain Wordgard.

In production builds both calls do nothing unless `enabled` is set, and the panel downloads nothing.

The panel package ships an Agent Skill, `skills/wordgard-devtools/SKILL.md`, for coding agents setting up the devtools.
