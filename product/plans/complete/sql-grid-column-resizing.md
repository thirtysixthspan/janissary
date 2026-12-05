# Resize SQL grid columns by dragging their borders
**Complexity: 4/10** — ~145 added production lines, 4 existing files, and 7 verification scenarios (p=5.15)

## Goal

Let people read more of a clipped SQL grid value by widening its column directly in the grid.

## Requirements

1. From “clicking and dragging column borders,” drag the right edge of any visible data header to change the width of that column and its cells. A drag can give the grid horizontal overflow, and the header controls set the minimum width.
2. From “including on hover state and drag state,” show a resize cursor and a highlighted edge on hover. Keep the active edge highlighted through release or cancellation, even if the pointer moves off the handle.
3. From “in the sql tab,” keep resized widths in the current result view across paging, filtering, and column visibility changes. Start at automatic widths when opening a different table or result.

## Design decisions

- Put the hit area at the right edge of each visible data header and leave the order and filter buttons as separate click targets.
- Use pointer capture for the drag and measure its starting width from the rendered header.
- Override the automatic width and clipping only for resized columns. Keep width state local to the displayed grid and address columns by their position in that result.

## Preserved behavior

1. Automatic widths respond to a change of frame size, as covered by `fits the columns on arrival and again whenever the frame is resized`. Opening a grid must still fit its columns before a drag.
2. Header clicks still request a change to the sort order, as covered by `asks for a new order when a column header is pressed`. A drag must send no sort request.
3. The editor remains visible in a clipped column, as covered by `marks the cell being edited so it is not truncated`. Resizing must keep the editing exemption.

## Assumptions

1. `src/plugins/sql/shared.ts:91` identifies console results with `keyless`; their `sql` and column order distinguish their layout from a table page.
2. `web/src/plugins/sql/grid-view.ts:122` gives `visibleColumns` the original column index, which stays stable when other columns are hidden.

## Existing functionality

1. `web/src/plugins/sql/DataGrid.tsx:68` calls `useColumnFit` for page, visibility, and editor changes.
2. `web/src/plugins/sql/sql.css:68` clips `td.sql-cell`, and the next rule exempts the editing cell.
3. `web/src/plugins/sql/GridRow.tsx:73` renders the body in the same visible column order as the header.

## Implementation steps

1. Extract `GridHeader` from `DataGrid.tsx`, add a `ColumnResizeHandle` for the drag and a `useColumnWidths` hook for result-scoped widths, and apply corresponding sizing to `GridRow`. Update the header width measurement in `column-fit.ts` to measure the header controls independently of the handle. Update `sql.css` with the width override, minimum, and hover and drag affordances. A drag of about 100 pixels should reveal more of a clipped value under the same header. Run `$janissary/scripts/run.mjs check-diff`.
2. Add regression tests and update `product/specs/sql-database.md` and the fitting behavior already described in `documentation/user-documentation/tab-types/sql-browser.md`. Run `$janissary/scripts/run.mjs check-diff`.

## UI design

1. The SQL grid's sticky header row exposes a narrow hit area inside the right edge of each data column, including the last. Gutters have no handle. Use `col-resize` and an accent line on hover and while dragging. The mouse hit area adds no tab stop and leaves the existing sort, filter, and grid focus controls available. Empty results with column headers support resizing. Wider columns scroll inside the grid frame.

## Tests

- `web/src/plugins/sql/ColumnResize.test.tsx` covers the live width update, persistence on release, a minimum width, cancellation, and width retention on a refreshed page or a hidden and restored column. It verifies a different object starts at automatic widths and the grip is separate from sort and filter (requirements 1–3).
- Existing fitting and editing tests cover the preserved behavior.

## Out of scope

Saved width preferences, server changes, and resizing row-control gutters.

## Verification

Run `$janissary/scripts/run.mjs check-diff`. Open a scratch SQLite file with a long text value, hover the text header's right edge, drag it to the right past the frame, then release over a row. Check that the cursor and highlight appear, the visible text grows beneath the same header, and the grid scrolls horizontally. A stale highlight, a sort change, or an unmoved column indicates a failure. Click the sort control separately and verify that it still changes the order.
