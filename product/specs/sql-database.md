# SQL database browser

A dockable tab that browses a SQLite database — one of the project's named databases, or a file
reached by path: a metadata row naming the database and the object, and a data grid with filtering,
ordering, paging, cell editing, row insert and delete, export, and a SQL console. Reach it through
`sql`, `open`, `edit`, or the file navigator. It is a bundled tab plugin like the other
file and list views, so everything about how it
is loaded, docked, and broken is described in [[tab-plugins]]; this describes what it does.

It reads and writes through the same connection registry `db sqlite query` uses, and it changes
nothing about that command's own output — the aligned text table a `db` invocation prints is
unchanged. See [[database]] for the registry, the name rules, and the file layout.

### The `sql` command

The command has three forms and nothing else: `sql file <path>`, `sql database <name>`, and bare
`sql`. Any other argument is refused with the exact usage line
`Usage: sql [file <path>|database <name>]` and opens no tab. That includes the old bare name
(`sql shop`), the removed dock words (`sql left` and `sql right`), an upper-case keyword, a keyword
with no separating whitespace such as `file/path`, and a keyword with no value (`sql file`,
`sql database`, or a value that is only whitespace). Keywords are lower case only and must be
followed by whitespace; the value is the remainder after that first whitespace run, trimmed at the
ends and taken verbatim, so a path with interior or repeated spaces survives — including a trailing
space-separated `left` or `right`, which is part of the path rather than a dock word. No form docks:
every SQL tab the command opens lands in the centre.

`sql file <path>` opens and browses the SQLite file at that path. A relative path resolves against
the application's project/launch directory; an absolute path passes through unchanged. If no file
exists there, the command reports `No database file at "<path>".` and opens no tab; no file is
created. The `<path>` in that line is the resolved absolute path that was checked, so a relative
argument and an absolute one report the same way. A path-backed tab is keyed by that resolved
absolute path and titled with the file's
basename with exactly one trailing `.sqlite` removed case-insensitively; any other extension, such
as `.db`, is kept. Opening the same path again focuses the one tab, while two paths that share a
basename stay two distinct tabs. A path under `.janissary/db/sqlite/` is still path-keyed and
distinct from the same file opened by name.

`sql database <name>` opens or focuses that database's tab, and refuses a name the registry has never
heard of with `No database named "<name>". Create it with: db sqlite create <name>` — a typed command
is far more likely to carry a typo than a wish for a new database, so it does not create one. A
database is made with `db sqlite create <name>`, which is the only way to make one: the tab's
switcher lists the databases the registry has and refuses an unknown name the same way the command
does. A name the registry's own rule would refuse — anything with a `/`, a `..`, or a character
outside letters, digits, `-`, and `_` — is refused with `Invalid database name "<name>".` before
anything is opened.

Bare `sql` opens or focuses the tab for the database whose connection was opened most recently, by
anything in the application — a `db` command in any tab counts as much as a `sql` tab does, and
reaching a database whose connection is already open does not change which one that is. With no
connection open it opens the first database by name. With no database named and none in the registry
at all, it reports `No databases. Create one with: db sqlite create <name>`.

### Open a SQLite file by extension

`open <path>` and `edit <path>` open existing `.sqlite`, `.sqlite3`, and `.db` files in the SQL tab. Matching is case-insensitive. A relative path in either command starts at the issuing tab's working directory. Opening the same path with `sql file <path>` focuses the same SQL tab and keeps its current view. A missing file passed to `edit` reports `No database file at "<path>".`

The file navigator's **Open** and **Edit** entries open the same SQL tab. **Open with** offers **Open as sql**. **Open in SQL tab** appears for a single local SQLite file or a selection consisting entirely of those files. It opens the eligible files in selection order. The SQL browser requires a local database file. When opening one from a remote tree, the notification reads `Open a local copy to browse a remote SQLite database.`

The Memory icon of a harness with a ready store opens that store in the same SQL tab, focused by its store id (without the `.sqlite` suffix) for a local harness, or by the harness's session and process and the store id for a remote one. Opening the same remote store from the same harness focuses its one tab and keeps its view. A remote tab reads and writes the live database on the harness host; it never stages a local copy.

One tab per opened database, titled after it, so two databases can be browsed side by side and
`sql database notes` twice focuses the tab already open rather than opening a second one. Reopening
keeps that tab's filters, search term, hidden columns, order, page, and exports, and reads nothing
again. A tab that was closed starts over: opening its database again reads the schema afresh, and
nothing from the closed tab comes back.

### Remote memory store tabs

The SQL tab opened from a remote harness's Memory icon rides that harness's channel. It is keyed by the session and process that own the store, titled with the bare store id, and shows the ordinary grid, pager, console, and export surfaces against the live database on the harness host. No local file is opened. Two tabs opened from different processes that name the same store stay separate: each keeps its own view, pending request, and target, and closing one leaves the other's tab untouched. The tab closes when the harness detaches, its channel is lost, its process ends, or either tab closes; reopening after reattach makes a fresh tab. A request's answer settles once, late replies are discarded, and a write whose result was lost stays uncertain until the user reads it again. If the store file on the harness host has disappeared, the tab reports `No memory store "<id>".` instead of opening an empty database, and the harness's Memory icon returns to absent.

Formatting and row limits stay on the harness host. When an export or console statement finishes there, its finished bytes cross the attached channel in bounded, ordered, acknowledged chunks named by the process and request ids; the next chunk waits for the acknowledgement of the one before it. The near host stages those chunks in a private temporary directory and registers a downloadable file only after the last chunk arrives with its declared length and total. A single staged artifact is capped at 64 MiB: a transfer declaring more, or one whose accepted chunks would cross that ceiling, is refused, its staged bytes are deleted, and the request settles once without restarting the deadline. The refusal stays with that request: the channel remains attached, and unrelated in-flight SQL requests still settle normally. A remote CSV or JSON export then appears in the tab's finished-export list exactly like a local one, with its name, row count, size tooltip, and the newest-five bound; a remote console result appears as the ordinary one-line notification with its file link. No partial link or file reference is visible while bytes are arriving. A completed artifact's staged bytes stay available while its tab lives, and are deleted when that tab is released, its process ends, or its channel ends or settles.

Every remote request has fifteen seconds of inactivity to receive its first reply or an accepted chunk, and each accepted chunk restarts that window. A stalled request reports `Remote SQL request timed out.` once through the tab's existing feedback and Notifications, with no download link. A disconnect, a closed tab, a duplicate or out-of-order chunk, a declared-length mismatch, and a late reply after settlement all discard staged bytes and settle the request only once. A timed-out write is never replayed; the person can submit a fresh request immediately on the same attached channel, and it gets a new id. The far side gives up on the same schedule: a transfer whose acknowledgement stops arriving for fifteen seconds releases its stream and cached file, an answer nobody requests leaves the far-side cache after fifteen seconds, and an exiting harness or a channel that closes discards transfers still waiting. The near-side capture reply wait and these artifact windows stay on one fifteen-second schedule, so a change to one end is a change to both. The `/open/<id>` token and allow-list guard are unchanged; a far-host path is never offered as a local file. An answer that never finished staging locally keeps that guarantee, however it reaches the host: its export path and console result file are empty, while its name, size and row count and the result's text are unchanged. An answer whose artifact finished staging publishes the locally staged path instead, so the finished export's download link and the console result's notification file link open the staged bytes. A far-host path is never published in place of the staged one.

### What the tab shows

The tab is one metadata row across the top and one body below it. The row is the shape a harness tab
has: the facts on the left, the actions at its right end, a border under the lot. Docked in a sidebar
— which is narrow — it is the same tab, narrower; there is nothing to switch between, so there is no
view switch.

The row carries a database dropdown and, beside it, a table dropdown, then the actions: **Insert
row**, **Columns**, the **CSV** and **JSON** exports, any finished exports as download links, and the
split control. **Insert row** is offered only for an object that can be written to. For a
path-backed tab the database control is a read-only label instead of a dropdown: it shows the file's
basename, with one trailing `.sqlite` removed case-insensitively, and carries the full resolved path
in its tooltip.

The table dropdown lists every table, view, index, and trigger in the database, under the headings
`Tables`, `Views`, `Indexes`, and `Triggers`. Indexes and triggers are listed but cannot be chosen;
tables and views can. The database dropdown lists the databases the registry has, marking one whose
connection is open with `•`. Choosing another database opens or focuses that database's own tab —
one tab per database — and leaves this one as it was.

Below the row, the grid's own header names the object on screen (`—` when there is none) and reports
how much of it is there. Under it come the **Columns** chooser or the insert form when either is open,
the **Search every column** field, and a chip row listing every filter, parked ones included, with
**Clear filters** once anything is set. Below the table, the pager reads **Previous**, the same range
line the header shows, **Next**, a `Rows` page-size choice, and **Refresh**. The tab shows no SQL errors: a failure is a
notification attributed to the tab, described under the console below, and a read that failed leaves
the page it had on screen — `No rows.` included — rather than a message in its place. The table scrolls inside the tab rather than running into the command bar.

With automatic widths, when the columns do not all fit across the tab, the values are cut off with an ellipsis so the table
fits rather than scrolling sideways. The widest values are cut first — a column whose values are all
short keeps its width — and a cut-off value is shown whole in its cell's tooltip. A column never
shrinks past its own name, so a table with more columns than the tab has room to name still scrolls
sideways. A table that fits is drawn with every value whole, the fit is worked out again when the tab
is resized or docked, and the cell being edited is never cut off.

The right edge of each data column header has a resize handle. Hovering over it shows a horizontal resize cursor and an accent line. Drag the edge to change the width of the header and its cells together. The line thickens during the drag and returns to its hover or idle appearance on release or cancellation. The header name and its controls set the minimum width. Widening a column can make the grid scroll sideways.

Width adjustments stay with the current table, view, or console result through page changes, filtering, sorting, and hiding or showing columns. Selecting a different table or view, or displaying a console result with a different statement or set of columns, starts with automatic widths.

Every read the tab makes is answered before the next one starts, so a tab that has just opened fills
in on its own: the table dropdown gains the database's objects and the grid its first page without
anything being asked of it twice, and a tab never rests in the state it was in before an answer. Until
the first page arrives the grid header reads `Loading…`; after that it keeps the last range line while
a read is outstanding, and the dot at the console's prompt shows the tab is waiting. Once the answer
lands, `No tables.` means the database is empty rather than that nothing has been read yet.

### Filtering, ordering, and paging

A filter is a column, an operator, and a value, chosen in a row that opens under the column's header
from its filter button, with **Apply** and **Cancel**; Enter in the value applies. The operators are
`contains` (the default), `eq`, `ne`, `gt`, `gte`, `lt`, `lte`, `isNull`, and `notNull`; the last two
bind no value and hide the value field. A column has at most one filter: setting another on it
replaces the first, and filtering the same column the same way again removes it, so experimenting
does not accumulate a list of them. A chip reads `<column> contains <value>`, `<column> = <value>`, or
the same with `≠`, `>`, `≥`, `<`, or `≤`, and `<column> is null` or `<column> is not null`. Double-clicking a filter's chip switches
it off and on without retyping it: a switched-off filter stays in the chip row, drawn greyed out and
struck through, its tooltip reading **Enable** where a live one reads **Disable**, and the query
leaves it out, so the grid shows what the remaining filters say. It keeps its column, operator and
value while it is parked, so bringing it back is that one double-click. **Clear filters** removes
them all.

A filter belongs to a column of one object, so selecting a different object drops the filters naming
columns it does not have — keeping them would build a statement naming a column that is not there.
A filter on a column the new object does have stays, and an object the tab has never listed has no
known columns and so keeps everything. A parked filter is still a filter, so it is dropped with the
rest of that column's.

**Search every column** takes one term and matches it against the whole row, so a value can be found
without knowing which column holds it. It is the other order of narrowing — a per-column filter is
asked when the column is known, and this when it is not — so it sits above the per-column chips. Each
column contributes its own match and they are joined with `OR`, with every value rendered as text
first so a number and a string are searched alike; a null column simply does not match, and cannot
keep another column's match from showing the row. The term is its own group, so a row must match the
term *and* every per-column filter. Enter submits it, and its chip reads `matches "<term>" anywhere`;
that chip cannot be parked. It names no column, so it survives a switch to another object.
Submitting an empty term, or the field's **Clear**, removes it, and **Clear filters** takes it away
with the rest.

A **Columns** control in the metadata row lists the grid's columns, each one toggling, with
**Show all** to take them all back and **Done** to close it. A wide table is otherwise only usable by
horizontal scrolling, and a dock or a split pane leaves little width to scroll within. Hiding a column
does not change the statement: it is still selected and still filtered, so this is about which
columns are on screen, not which rows come back, though the grid is read again from its first page.
The control's tooltip reads `Columns (<n> hidden)` while any are hidden. Like a filter, a hidden column belongs to
one object, so selecting another object drops the ones it does not have.

A column header toggles the order: ascending, then descending, then none. One column orders the grid
at a time, so pressing another header replaces the order. With no order chosen the grid orders by the
object's primary-key columns in key order, or by its first column when it has none — a page needs a
total order, or paging skips and repeats rows. The order is a fact about a column of one object, as
a filter is, so selecting a different object drops an order naming a column it does not have and
the new object is ordered by its own key instead.

A column declared as a foreign key shows its value as a control rather than as text, titled with the
table and column it points at, as `<table>.<column>`. Activating it selects that table filtered to
the value, replacing any existing filter on that column; filters on other columns stay when the
target table has those columns and are dropped when it does not, as for any change of object. The
filter travels inside the selection, not as a second action, because the grid's actions are answered
against the state before the last one landed. Every column of a composite key follows to the key's
first target column, and a column offers nothing to follow when the value is null, or when the referenced table's own key could not be
resolved to a single column — following an unresolved key would filter on nothing and look broken.
That is the whole of it: the key is followed one hop, into the row the value names, and no further,
because the grid is one object at a time.

Pages hold 50, 100 (the default), or 500 rows. The pager reads `Rows 1–100 of 4,213 rows`, or
`Rows 1–2 of 3 of 51,882 rows` once a filter is narrowing something — a filtered view that reported
only the filtered total would read as though the table were that small. The second figure counts the
object with no filters at all — and a **Search every column** term narrows a query as much as a
per-column filter does — so it is right even when the first query for an object arrives
already filtered, as following a key into an unvisited table does. The second figure is the object's
size as of the last read, and it is re-counted after a write, after any console statement, and by
**Refresh**, so it never reports an object smaller than the one the first figure is counting. Any
change to the filters, the search term, the order, the hidden columns, or the page size returns to
the first page. **Refresh** re-reads the schema and the current query and keeps the page.

Every value a filter, an order, or a write supplies is bound to the statement rather than
concatenated into it. The object, an order's column, and a written column are checked against the
database's own schema; a filter's column is quoted as an identifier, so it can only ever name a
column. A
filter value is compared as text, except in a comparison operator, where a value that parses as a
number binds as a number and one that does not binds as text. `contains` matches with `LIKE` and
escapes any `%` or `_` the value itself contains.

### Editing

Double-clicking a cell opens an editor; Enter or clicking away commits it and Escape leaves it without
changing anything. The rows answer the keyboard while the rows have the focus: the highlighted row starts on
the first row of whatever page arrives, `ArrowUp` and `ArrowDown` move it a row at a time and stop at
the ends rather than wrapping, `Home` and `End` reach the first and last row of the page, and `Escape`
clears the highlight while the rows keep the focus; the next arrow starts again from the top. The page scrolls to follow the highlighted row, and it counts
the column header — which stays put while the rows scroll under it — as out of sight, so a row is
brought out from under the header rather than left behind it. Reaching the first row again scrolls the
frame all the way back to the top of the table. The left and
right arrows are not the grid's — a run of rows has no column to move along — so they are left to the
application, which scrolls the frame the way it otherwise would. The highlight is back on the first
row after a new query, so it never sits on a row that now holds other values. The same page arriving
again unchanged, as it does whenever anything else in the application changes, leaves the highlight
and the scroll position where they were.

The table is not outlined or highlighted when the rows have the focus: a ring around the whole table
would read as the whole of it being selected, and the highlighted row is what shows where the keys
act.

A keypress belongs to whichever of the two panes has the focus, and to no other: the copy key with
the command bar focused copies what is selected in the command bar, and `ArrowUp` in it recalls a
statement rather than moving the highlighted row. A cell holds either text
or null, and they are drawn differently: a null reads `NULL` in a muted style rather than as a blank
cell, so an empty string and a null are never confused. The editor has a **NULL** toggle, so writing a
null and writing the four characters `NULL` are two different acts. The toggle is part of the value
being edited rather than a write of its own — it takes effect when the editor commits, the same way
the typed text does, and leaving it with Escape changes nothing. A cell that already holds null opens
the editor with the toggle on, and typing takes the cell out of null: the toggle clears on the first
keystroke and what was typed is the value, so filling in a missing one is not the same act as typing
into a cell that has it.

The editor starts with the value from the column named by the cell, even when columns are hidden or
shown in a different order. A missing cell starts as empty text; a null cell starts as null.

A write addresses one row by an identity the server issued when it returned the page. A client cannot
name a row it was not handed, and cannot write its own `WHERE`. An identity stays good for the last
eight pages read from that database — counting every page, including one that returned no rows — and
always names the same primary key, so it can never reach a different row; a write naming a row from an
older page is refused with `That row is no longer loaded. Refresh and try again.`

**Insert row** opens a form headed `New row in <object>`, with one input per column (a key column is
marked `pk`), the statement the save will run shown above the controls with a `?` for each value —
`INSERT INTO "orders" ("customer", "status") VALUES (?, ?)` — and a **Save** and a **Cancel**. Save
sends the row and closes the form only after the server accepts the request. While acceptance is
pending, the form fields and Save are disabled; a rejected request leaves the form available with its
values intact. Acceptance does not prove that the database write later succeeded. Nothing is written until Save, and a column the user leaves alone
is not named by that statement at all — so the table's own `DEFAULT` runs for it, which is what a
column nobody filled in is asking for. A `NOT NULL` column with no default and nothing typed into it
is the one that gets refused, by the database, naming the column. The primary key is the one column
that starts as an explicit null, since a key nobody chose is the one value a new row always has.
Each input carries a **NULL** toggle matching the cell editor's, and it is off until the user turns it
on, except on a primary-key column, where it starts on — a blank field and an explicit null are different values, so the distinction is a control rather
than a convention about typing nothing, and turning the toggle off leaves the column unnamed again. A
field whose column is null is disabled, so a typed value cannot silently contradict the toggle beside
it. **Delete row** is on every row of an object that can be written to, and asks first, through the
application's own confirmation, `Delete row from "<object>"?` with **Delete** and **Cancel**. It sits
in the table's first column, ahead of the row header, so it is in the same place on every table and
on screen without scrolling across a wide one.

A run of highlighted rows is copied as tab-separated text, one line per row with every column of the
row, hidden ones included, by the platform's own copy key. There is no header line.
A spreadsheet pastes it as a table with no quoting rules to disagree
about, so a value holding a comma cannot change the shape of what lands. A null copies as the `NULL`
the grid shows rather than as an empty cell the paste would turn back into a string, and a run that
runs off the end of the page copies only what was on screen. A text selection the browser has made
inside a cell is left alone, so copy still gets the
word. If the system clipboard is unavailable, the text is shown in a band above the table reading `Copy is
unavailable here. Select and copy this text: <text>`, with a **Dismiss** control, rather than being
dropped. That band is the text the user asked to copy, not a SQL
error.

The grid highlights whole rows and never individual cells, because a row is the unit everything here
acts on: a write names a row and a column because the statement needs both, and nothing in the tab
acts on a cell alone. One press anywhere in a row highlights that whole row, and double-clicking a
cell is what opens its editor — so reading down a table does not open an editor on every row it
passes. The narrow header in front of each row, titled `Highlight row`, highlights a row the same way,
and carries no text because the pager already says which rows the page holds. A shift-click extends
the run to the row it is held over, as does moving the pointer across rows with `Shift` held, and the
run reaches the same rows whether it was taken downwards or upwards. The
keyboard does the same with `Shift` held: `Shift+ArrowDown` and `Shift+ArrowUp` move the run's edge a
row at a time, and `Shift+Home` and `Shift+End` take it to the first and last row of the page — the
file navigator's own rules, so the two feel the same, and it moves its own highlight and scrolls to
follow it the same way. A whole row copies as one tab-separated line, which is what a row pastes as.

A **view** is always read-only, and so is a **table with no primary key**: there is no statement
that can address one row of it rather than several, and `rowid` is not a safe answer because a
`VACUUM` reassigns it and a `WITHOUT ROWID` table has none. Such a table's header reads `Read-only:
"<name>" is a view.` or `Read-only: "<name>" has no primary key.` and offers no edit, insert, or
delete control at all. Its grid is otherwise ordinary, and the console still writes to it.

A **statement's result** is read-only for the same reason: a statement the user typed is not
necessarily about one object, so there is no row in it for a write to name. Its header reads
`Read-only: this is a statement's result, not a table.`, it offers no edit, insert, or delete control
at all, and pressing a cell does nothing rather than writing. It can be read and copied. Changing a
filter, the search term, the order, or the columns reads the selected table again in its place, and
the header keeps naming that table; an export exports the selected table's query, not the result. The
console still writes to the database.

The selected object's write availability and the statement-result marker apply together: a statement
result stays read-only even when it has no rows and the selected object is a writable table.

### Statement history

The command bar is the only way to inspect what this tab has run. `ArrowUp` walks back through the
last fifty distinct statements sent from it in this window, `ArrowDown` walks forward again and past
the newest returns to whatever was half-typed, and a statement sent again moves to the newest place.
The list lives in the open window and is gone after a reload. Sending a statement empties the line,
and a recalled statement is put in the line rather than run on the spot, so it is always something the user can read and change before they
send it. There is no second list of the tab's statements anywhere in the tab, and no control that
empties one. What a statement produced is in the notifications feed, and the tab keeps nothing of
its own.

A statement the grid's own query issued is not in that walk, because the user did not type it. The
command bar is the only place SQL is entered, which is what makes one answer to "run this" enough.

### Export

Exporting writes the whole filtered, ordered query — not one page — as CSV or JSON, to
`.janissary/db/exports/<database>-<object>-<n>.<ext>`, numbered from `1`, and the tab offers it as a
download. A `CSV` and a `JSON` control in the metadata row start one, and the file appears in the
tab's own list of exports as a link named for the file, its tooltip reading `<name> — <n> rows,
<size>`; the tab keeps links to its five most recent exports. Both controls are unavailable while the
tab is waiting on something else, because it takes one request at a time, and while no object is
selected. A second export of the same object gets the next number rather than overwriting the first.
A CSV has a header row and a line per row; a field containing a comma, a quote, or a line break is
quoted, and an interior quote is doubled. A JSON export is an array of objects keyed by column name.
In both, a null is written as an empty string, and a blob as base64.

An export reads rather than writes, so a view — or a table with no primary key, which the grid will
not edit — can still be exported.

In the file name, every character of the object's name other than a letter, a digit, `.`, `_`, or
`-` becomes `-`, so a path separator can never take the file out of the export directory. A name
with no letter or digit left is refused with `Cannot export "<name>": its name has no characters a
file can carry.`

An export over 1,000,000 rows is refused with `Export too large: <n> rows (limit 1,000,000). Add a
filter and try again.` rather than blocking the whole application while it is written.

### Statistics

There is no statistics panel. A per-column distribution of the selected object is a question the
command bar answers with a statement, and a control that asks the database for one is one more thing
between the user and the rows.

### The console

The tab's bottom line is the application's own command bar, so it looks and behaves like every other
line of text in the application, and Shift+Enter starts a new line. Its prompt reads `SQL >` rather
than a bare `>`, because a chevron on its own in a tab full of grids reads as the application's own
command line and this one is not that. It is the only place SQL is entered: there is no second control
for it anywhere in the tab.

Enter submits what is typed. The line stays in place and is not added to local history until the
server accepts the request; a rejected request leaves it available to edit or submit again. While
acceptance is pending, another submission is ignored. If the user types a newer line while an older
request is pending, accepting the older request does not clear the newer line. Acceptance confirms
only that the intent was received, not that the database operation later succeeded. The tab shows a
dismissible local request error separately from database query errors, and never retries an ambiguous
failure automatically. Once accepted, the tab decides whether the request was a read or a write by the same test
`db sqlite query` uses: a statement beginning `SELECT`, `PRAGMA`, `WITH`, or `EXPLAIN` is a read and
fills the grid, and anything else — `INSERT … RETURNING` included — is a write whose outcome is
reported as a notification, as described below. Nothing is written under the prompt.
Arrow keys walk back through the last fifty statements typed in this tab.

The console's keys are the shared command bar's, and they are the console's own while it has the focus:
the left and right arrows move the caret along the line, the up and down arrows walk the fifty
statements back and forward again, `Enter` sends, and `Shift+Enter` starts a new line. While typing,
the newest earlier statement that begins with what is typed is shown ghosted after the caret, and
`ArrowRight` or `End` at the end of the line accepts it. Nothing pressed
here reaches the rows above — an up arrow recalls a statement and does not also move the highlighted
row.

`Tab` moves focus from the command bar to the rows, and `Tab` again brings it back to the command bar.
The tab is two panes and this is how a user crosses between them; `Shift+Tab` is left to the
application, which walks out of a plugin tab. Unlike the shared command bar, `Tab` here does not
complete a word: there is nothing in this tab for a word to be completed against.

A statement's result is a **notification**, and the tab says nothing about it. The line under the
prompt was the first thing anything else typed replaces and the first thing lost when the user looks
at another tab, so a result the user asked for belongs where it outlasts the tab. Every notification
the tab reports — a result, an `OK.`, or a failure — is formatted like any other line in the feed and
attributed to the database's tab, so it reads `● 8:32pm shop: …` with the tab's colour on the dot.

A statement typed into the console that returns no rows reports `OK.` It runs the way `db sqlite
query` runs one, so a semicolon-separated script is accepted, and no changed-row count is reported.
An edit, insert, or delete made from the grid reports nothing when it succeeds, since the grid shows
the change. A statement that returned rows reports it in one line — `Query returned 12
rows.`, `Query returned 1 row.`, or `Query returned no rows.` — and the result itself is attached to
the notification as a file the line links to. The line carries a file icon that opens the file in an
editor tab: the same arrangement an auto-approved permission prompt's screen capture uses, so the feed
stays a list of one-line events rather than holding a table. The file holds the column names, one
tab-separated line per row, and a closing count — `(12 rows)`, `(no rows)`, or `(more than 1,000,000
rows, capped at 1,000,000)` — so a result with no rows still records what it would have returned.
It is written to `.janissary/db/exports/<database>-result-<timestamp>.txt`, the timestamp being the
time the statement ran with its `:` and `.` turned into `-`, and is named for when the
statement ran, so a link on an older notification keeps opening the result that notification is about.
A result of more than a million rows is written out to that million, and the line reads `Query
returned more than 1,000,000 rows; the first 1,000,000 are in the file.`, because a capped file read as
a complete one would be worse than a query too large to export. If the file cannot be written, the line
carries the result itself instead — the column names and the first forty rows, with the real count —
and has nothing to open, so a statement that ran never loses what it returned. See [[notifications]]
for the feed.

A statement that fails is the same kind of notification, and it says the SQLite error. A failure is
the one result a user did not ask for and cannot predict. It is attributed to the tab the statement
was run from. A statement typed into the console that fails is always said. Any other failure — a
page, a write, an export — is said once and not again until something succeeds in between, so a
**Refresh** that fails the same way twice says it once, and a failure that has gone away and come
back says it again. The notification is the only place a database operation error is said: the tab
shows no query error of its own, whether the failure was a statement typed here, a page the grid asked
for, a write, or an export. A rejected client request is different: it appears as a dismissible local
request error and does not replace the database error in the payload. A failed statement leaves the
grid as it was, and is not also reported as a count.

The tab keeps no record of the statements it has run. What ran is in the notifications feed, and the
command bar's own `ArrowUp` walk is the way back to what was typed.

A statement that succeeds reports its outcome, and the tab then
reads itself again: the object list, then the page it was showing. That is the same reading **Refresh**
does, and it is what makes a `CREATE`, an `ALTER` or a `DROP` typed into the command bar show up
without a second press — the console is the only way to change a schema, so the schema changes there.
It is also how a table a `CREATE` made becomes the tab's page: there is nothing on screen to re-read
before the statement, and the object list is what picks one.

A statement that failed changes nothing the tab can show, so it asks for no re-read at all. A statement
that returns rows only fills the grid, since a read cannot have changed anything.

A read fills the grid with the first two hundred rows it returns. A result longer than that is cut
off there and the range line says so rather than reporting a table of two hundred, because a query
the console refused to finish is not the same thing as a small one. The grid is a shortening of the
result and the notification's file is the whole of it, up to its million-row ceiling. What the grid
fills with is
read-only, as described under Editing: a statement is not a page of one object, so nothing in it can
be written to.

Nothing a grid or a console does disables the plugin, and nothing is written to a transcript. That
holds for a database file the tab cannot read too — one that is not an SQLite database at all, or one
another process holds locked: its object list, its pages, and its exports each fail with the SQLite
error, said the same way as any other failure, while every other SQL tab carries on.

A database deleted by `db sqlite delete` while its tab is open is not an ordinary read failure. The
tab drops the grid, and the grid's header — where the range line would be — reads
`Database "<name>" does not exist. Create it to start.` rather than keeping rows that describe a file
which is gone. The header states a failure only when the tab has no page to show — a tab whose first
read failed says so there too — and a deleted database is the one failure that takes away the page it
had, because otherwise the header would read `Loading…` for good. Pressing **Refresh** says the same thing instead of bringing
the empty database back.

### What it does not do

- The metadata-row dropdown lists only named databases. Use `sql file <path>` for a database with an extension that `open` and `edit` do not recognize.
- It does not make a database. Its switcher offers the ones the registry has and refuses an unknown
  name, because reading a schema opens a connection and that would create the file behind a name
  that is more likely a typo than a wish. `db sqlite create <name>` is the way to make one, and
  `db sqlite delete` is the way to remove one.
- It does not change a schema from the grid. The console is the way to run `CREATE`, `ALTER`, or
  `DROP`, exactly as `db sqlite query` already is.
- It does not show the statement behind the grid, and offers no way to run one the user did not type.
  The console is the only place SQL is entered.
- It does not join tables or build a query. The grid is one object at a time.
- It does not report statistics. A per-column distribution is a statement in the command bar.
- It has no copy control. The highlighted rows are copied by the application's own copy key.
- It does not watch other tabs. A `db` command run elsewhere that changes the data leaves this view
  showing what it last read, which is what **Refresh** is for.
- It does not undo. A cell edit commits or it does not.
- It adds no `sqlite:` row to the tab's own connections panel: a plugin tab runs no `db` command, so
  the tab is not credited with the connection. A named database's connection is global, so it appears
  in `connections list` and in tab-completion app-wide, and `connections close sqlite:<name>` closes
  it. A path-backed database is not in the registry, so it is absent from `connections list`, from
  tab-completion, and from the tab's own connections panel, and `connections close sqlite:<name>`
  cannot close it.
