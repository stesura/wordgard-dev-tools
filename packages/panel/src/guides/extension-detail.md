# Extension details

The selected row: what it is, and its values in full (the row shows a preview), each as a tree: its keys shown, what they hold closed. Wordgard's objects show as what they are: `[Mark.Type Link]`, `[GardState.Facet readOnly]`; a node or mark as its type's name when it's that type's default, with nothing of its own.

- `kind`: an array, a precedence, a compartment (its current content, which a transaction can reconfigure), a state field or derived field, a facet value, or an object carrying an `extension`.
- `value`: a facet value, as the configuration gives it. `now`: a field's value, as [`state.field`](https://wordgard.net/docs/ref/#state.GardState.field) reads it.
- `new block`: for a schema element, the block the document fills in by default: the first node type in the schema that fits in it, a `defaultBlock` one first. Inside other nodes (a blockquote, a list item) commands pick their own.
- Order: a facet value's place among its facet's, where the order changes something; its ? says what. A [key binding](https://wordgard.net/docs/ref/#editor.KeyBinding)'s order is the Key bindings pane's.
- Resolved: what Wordgard combined from the facet's values, as [`state.facet`](https://wordgard.net/docs/ref/#state.GardState.facet) reads it.
- A [point](https://wordgard.net/docs/ref/#editor.Decoration.Point.source) or [range](https://wordgard.net/docs/ref/#editor.Decoration.Range.source) decoration source lists its decorations, each a link to the Structure.

## Tips

- Click ‹ or › beside Order, or a listed value, to select its row.
- In a value, search its keys and values (the matches open), or open and close it all with the chevrons; arrow keys move and open, Ctrl+C copies the focused part as JSON.
- Press Escape or click the close button to close the details; double-click a row, or click the + button, to open them again.
