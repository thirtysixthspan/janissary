// The set of keys the grid answers, kept beside the selection hook rather than in the component so
// `DataGrid.tsx` does not grow past its 200-line limit. The movement rule itself is the shared
// `nextListSelection`, imported through the plugin API: a grid highlights rows and not cells, so the
// rule is one-dimensional here too, with no column for a key to move along.
//
// Left and right are absent on purpose. The grid is a list of rows, so they have nothing to move, and
// a key with no effect is left to the browser rather than swallowed with a `preventDefault`.
//
// Tab is deliberately not handled: it belongs to the host, which walks out of a plugin tab and must
// keep doing so.

export const GRID_NAVIGATION_KEYS = new Set(['ArrowUp', 'ArrowDown', 'Home', 'End']);
