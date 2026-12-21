# Show which rows open in the Connections popup
**Complexity: 2/10** — Four added lines in one stylesheet, with three requirements (p=3.61).

## Goal

Make it clear that an ACP session can be opened from the Connections popup.

## Requirements

1. Show a pointer cursor and underline the row text on hover for rows that open a connection tab, as requested by “show that acp connections like `acp:ask:opencode-go/hy4-flash` can be clicked with the appropriate hover state.”
2. Show the same underline when keyboard focus is visible on an openable row, so the click cue has a keyboard equivalent.
3. Keep the click cue off informational rows, since the issue asks to show which rows can be clicked.

## Design decisions

- Use the popup row's existing button role as the CSS selector so the cue follows the same eligibility as opening the row.
- Underline the text to make the hover cue visible across themes without shifting the popup layout.

## Preserved behavior

1. A live ACP row opens its own connection tab by click or by Enter. The existing test `opens a tab-scoped ACP row by pointer and keyboard` guards against losing either input path.
2. The snapshot button opens the snapshot independently of the row. The existing test `keeps the snapshot button separate from row opening` guards against opening a record tab when taking a snapshot.

## Assumptions

1. `web/src/shared/status-windows/StatusPanels.tsx:54` assigns `role={openRow ? 'button' : undefined}` only when a row has an open action.

## Existing functionality

1. `web/src/theme.css:451` defines `.panel-row` alongside the shared Connections and Schedule popup styles.

## Implementation steps

1. Extend the popup styles in `web/src/theme.css` to show a pointer cursor for openable rows and underline their text on hover and visible keyboard focus. Run `$janissary/scripts/run.mjs check-diff`.
2. Add a regression case to `web/src/shared/status-windows/StatusPanels.test.tsx` for the scoped pointer and underline. Run `$janissary/scripts/run.mjs check-diff`.
3. Describe the cue in `product/specs/connections-tab.md`, `help/connections.md`, and the user guide's Connections window section. Run `$janissary/scripts/run.mjs check-diff`.

## UI design

1. In the tab's floating Connections popup, the openable row shows a pointer cursor and its text underlines on hover or visible keyboard focus. The row and its icon controls retain their positions and input behavior.

## Tests

In `web/src/shared/status-windows/StatusPanels.test.tsx`, render an openable ACP row and an informational shell row. Check that only the openable row gets a pointer cursor and that the stylesheet underlines hover and visible focus for that same selector.

## Out of scope

Connection routing, snapshot controls, and the separate Connections tab.

## Verification

Run `$janissary/scripts/run.mjs check-diff`. In a scratch app, open a shell's Connections popup with an active ACP session. Hover the ACP row and check for an underline and pointer cursor. Move to the shell row and check that neither cue appears. Focus the ACP row by keyboard and check the underline, then click it and confirm its connection tab opens. A missing cue or a cue on the shell row fails the check.
