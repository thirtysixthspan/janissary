# Tab Navigator

A fuzzy-searchable jump list for switching directly to any visible center action tab, including a nested descendant that has no main-strip entry of its own, by typing part of its label or number.

### Opening the navigator

`Ctrl+G` (or the `nav` command, optionally followed by a query, e.g. `nav depl`) opens a modal window listing visible center action tabs (harness, SSH, shell, and viewer tabs) and every eligible nested descendant of those tabs, floating above the command bar. A nested descendant counts as eligible even though it has no main-strip entry. Selecting one shows it in its root's pane. Hidden tabs, docked tabs, and reporting tabs are excluded. If the navigator is already open, `Ctrl+G` or `nav` closes it again instead of reopening it. In any tab with a command bar — a shell tab, a harness tab, or another plugin tab — `Ctrl+G` opens the navigator; it overlays whichever tab was focused when it opened, never a different, unrelated tab.

### Filtering

Typing narrows the list to tabs whose displayed name (its alias if renamed, otherwise its label) contains the typed text anywhere (case-insensitive), or whose tab number starts with it. The matched portion of the displayed name is highlighted. Number matches are listed first, followed by name matches, each group sorted alphabetically by displayed name. Running `nav <query>` opens the navigator pre-filtered to `<query>` instead of sending the text as a command. When nothing matches, the window shows a `(no matching tabs)` placeholder.

### Renamed tabs

A tab renamed with `rename` (see the tab strip's alias) shows and matches by its alias in the navigator, the same way it does in the tab strip — its underlying routing label still exists but is not what's displayed or searched.

### Selecting a tab

`Up`/`Down` (or `Ctrl+P`/`Ctrl+N`) move the highlighted selection through the filtered list. `Return` jumps to the highlighted tab and closes the navigator. A row can also be clicked to jump to it directly. `Escape` closes the navigator without changing the active tab.

### Data source

The navigator reads the full eligible tab list the client already holds, including nested descendants that the main strip does not show as entries; opening it does not request anything new from the server. Selecting a tab shows that tab in its pane, or in its root's pane when it is a nested descendant.
