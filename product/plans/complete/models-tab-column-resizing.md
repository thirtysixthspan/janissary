# Resize Models tab columns by dragging their header borders
**Complexity: 4/10** — ~90 added lines across 2 existing files, 6 requirements, 8 test scenarios (p=5.24)

## Goal

The Models tab's Model and Name columns share fixed fractions of the tab, so long model ids and names are cut off with an ellipsis and there is no way to see more of them. The issue asks for the column widths to be resizable "just like in the sql tab", so a person can widen or narrow the Model, Name, and Harness columns by dragging the right edge of their headings.

## Requirements

1. From "the column widths should be resizable", dragging the right edge of the Model, Name, or Harness heading in the center table changes that column's width for the heading and every row together.
2. From "just like in the sql tab", hovering the edge shows a horizontal resize cursor and an accent line, and the line thickens while dragging and returns to its idle look on release or cancellation (pointer cancel or lost capture).
3. From "just like in the sql tab", the heading's own label sets the minimum width, so a column never shrinks past its name.
4. From "just like in the sql tab", widening columns past the tab's width lets the table scroll sideways instead of squeezing the other columns.
5. Resized widths survive a catalog change (Refresh or Delete repainting the tab) while the tab stays open.
6. The actions column has no resize handle, and docked (narrow) rows, which have no headings, are unaffected.

## Design decisions

- Keep the CSS grid layout and drive its `grid-template-columns` from one custom property set on the tab, so the heading row and every row keep sharing one template; columns without a dragged width keep their current default tracks (see Assumption 1).
- Build a models-local `ColumnResizeHandle` that mirrors the SQL grid's pointer-capture drag rather than importing it, because plugins may not import each other (see Assumption 3) and the SQL handle measures `th`/`.sql-head`, which the models grid does not have.
- Hold widths in `ModelsTab` component state keyed by column position; the tab is a singleton, so state lives as long as the tab and survives payload repaints (Requirement 5). Widths are not persisted.
- Wrap each heading label in its own element so its width is the drag minimum, matching the SQL rule that header controls set the minimum.
- Allow horizontal overflow on the tab and let the rows grow to the template's width so wider columns scroll together.

## Preserved behavior

1. The center table shows Model, Name, Harness and an empty actions heading, as covered by `shows provider groups and the four center-table columns`. Wrapping the labels must not change the headings' text.
2. Docked rows stack id and actions above name and harness without headings, as covered by `stacks id and actions above name and harness while docked`. Resizing must not add headings to a docked tab.
3. An empty catalog shows `No models` without headings, as covered by `shows the empty message without column headings`.

## Assumptions

1. `web/src/plugins/models/models.css:12` sets `grid-template-columns: minmax(0, 1.4fr) minmax(0, 1.2fr) 7em 3.5em` on both `.models-columns` and `.models-row`.
2. `web/src/plugins/models/ModelsTab.tsx:54` renders the heading row only when `modelCount > 0 && !narrow`.
3. `ai/guidelines/react-code-organization.md` forbids cross-feature imports, so `web/src/plugins/models` cannot import `web/src/plugins/sql/ColumnResizeHandle`.

## Existing functionality

1. `web/src/plugins/sql/ColumnResizeHandle.tsx:5` "ColumnResizeHandle" is the pointer-capture drag (begin, move, end on up/cancel/lost capture, `data-resizing` flag) to mirror.
2. `web/src/plugins/sql/sql.css:74` ".sql-column-resize" gives the hit area, hover, and dragging styles to match.
3. `web/src/plugins/sql/ColumnResize.test.tsx:5` "resizeHandle" shows how to stub `getBoundingClientRect` and `setPointerCapture` in jsdom tests.

## Implementation steps

1. Add `web/src/plugins/models/column-template.ts` with a pure function that turns a map of column index to pixel width into a grid template, using the default tracks for unset columns. Add `web/src/plugins/models/ColumnResizeHandle.tsx`, a drag handle that measures its heading's starting width and its label's width as the minimum and reports new widths. In `ModelsTab.tsx`, keep the widths in state, render each heading label in a `.models-column-label` span with a handle on the Model, Name and Harness headings, and set the template custom property on the tab. Update `models.css` so both grids read the custom property, headings are positioned for the handle, the handle has the SQL hover and drag looks, and the tab scrolls sideways when the rows are wider. Dragging the Model heading's edge 100 pixels right should widen the ids beneath it. Run `$janissary/scripts/run.mjs check-diff`.
2. Add the tests below and update `product/specs/models-tab.md`. Run `$janissary/scripts/run.mjs check-diff`.

## UI design

1. The Models tab's center heading row gets an 8-pixel hit area inside the right edge of the Model, Name, and Harness headings. Hover shows `col-resize` and a 1-pixel accent line; dragging shows a 2-pixel line and a `col-resize` cursor across the tab. The handle is pointer-only and adds no tab stop, matching the SQL grid. Wider columns scroll horizontally within the tab. Docked and empty states have no headings and so no handles.

## Tests

- `web/src/plugins/models/ColumnResize.test.tsx` covers: a drag that widens the Model heading and sets the matching template on the tab (Requirement 1); the `data-resizing` flag during a drag and its removal on release, pointer cancel, and lost capture (Requirement 2); the label width as the minimum when dragging left (Requirement 3); the width surviving a rerender with a new payload (Requirement 5); and no handle on the actions heading (Requirement 6).
- `web/src/plugins/models/column-template.test.ts` covers the default template and a template with one and with all three resized columns (Requirements 1 and 4).
- Existing `ModelsTab.test.tsx` cases cover the preserved behavior.

## Out of scope

Persisting widths across tab reopen or restart, keyboard resizing, resizing the actions column, and sharing one handle component between the SQL and Models plugins.

## Verification

Run `$janissary/scripts/run.mjs check-diff`. Open `models`, hover the right edge of the Model heading and check for the resize cursor and accent line, then drag it right past the tab's edge and release. The ids beneath should widen, the line should return to idle, and the tab should scroll sideways. Press Refresh and confirm the width stays. A column that does not move, rows misaligned with the heading, or a stuck highlight indicates a failure.
