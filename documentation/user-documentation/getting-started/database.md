# Databases

<DocVideo name="use-database" />

Janissary can keep structured data for a project in a SQLite database: rows in tables, stored in a file in the project. A tab, or its agent, can create one, fill it, and query it without any outside service, and the database stays there between sessions until you delete it.

<img class="agent-float" src="/agents/bilal-south-west.png" alt="" />

There are two ways to work with the same database. The `db` command creates, queries, lists, and deletes databases, and prints query results as text tables. The SQL browser opens a database as a grid you can look through, filter, and edit by hand. The video creates a shop database, lets a coding agent fill it with tacos and ingredients, then tours the browser.

## Create a database and let an agent fill it

Run `db sqlite create shop` in the command bar, and a database called `shop` is created:

```
db sqlite create shop
db sqlite query shop SELECT name, price FROM tacos ORDER BY price DESC
```

Query results print as a table in the tab, so you can check what a database holds before opening it. In the file navigator, the file itself is `shop.sqlite`, kept under `.janissary`, then `db`, then `sqlite`, in your project.

A coding agent can fill the database for you. Ask it to invent the rows you need, such as ingredients with what a portion of each costs and tacos priced from those costs, and it adds them to the same file. Because the connection to a database is shared across tabs, the agent and the command bar read and write the same data, so a check with `db sqlite query` shows exactly what the agent added.

See [Databases](/user-documentation/command-bar/database#subcommands) for every `db` subcommand, and [Databases persist across sessions](/user-documentation/command-bar/database#databases-persist-across-sessions) for where the files live and when they go away.

## Open a database to look through it

Run `sql database shop`, and the database opens in the SQL browser, one tab named after the database:

```
sql database shop
```

The same database the `db` command made is now a grid, with its tables in a dropdown at the top. Each database gets one tab, so you can browse two side by side, and opening a database again focuses the tab that is already open.

Reopening a tab keeps its filters, search term, hidden columns, order, and page. Closing the tab starts it over: open the database again and Janissary reads its schema afresh. The browser never creates a database, so a name it does not know tells you to create it with `db sqlite create` first.

See [Open a database](/user-documentation/tab-types/sql-browser#open-a-database) for opening by file path as well as by name, and for what each refusal means.

## Pick a table

Two dropdowns sit at the top of the browser. The first lists the project's databases, and the second lists what's in the open one: its tables, views, indexes, and triggers, under those headings. Choose a table or a view to see it as a grid. The header below them names the table on screen and says how much of it there is, such as `tacos Rows 1-6 of 6 rows`.

<img class="agent-float left" src="/agents/cavus-south-east.png" alt="" />

Indexes and triggers are listed so you can see they exist, but you can't choose them. Choosing another database in the first dropdown opens or focuses that database's own tab and leaves this one as it was. Databases with an open connection are marked with a dot.

See [Pick a table](/user-documentation/tab-types/sql-browser#pick-a-table) for how the grid fits its columns, and what happens to your filters when you choose a different table.

## Filter, sort, and search

Every column header has a funnel button. Open it, pick an operator and a value, and press **Apply**, as with `price` below ten dollars:

```
price lt 10
```

The filter shows as a chip above the grid, such as `price < 10`, and the header narrows to match. **Clear filters** removes them all. **Search every column** above the grid finds a value in any column without you knowing which one holds it, and clicking a column header sorts by that column: ascending, then descending, then back to the usual order.

A page holds 100 rows at a time by default, moved with **Previous** and **Next** in the pager below the grid. **Refresh** there reads the table again and keeps your page, which is how the browser notices changes made in another tab. Double-clicking a filter chip switches it off without losing it, and clicking it again brings it back.

See [Filter, sort, and page](/user-documentation/tab-types/sql-browser#filter-sort-and-page) for every operator, parking a filter, hiding columns, and following a foreign key into the row it names.

## Edit a row in place

Double-click a cell to change it where it sits. Press `Return` to save, or `Escape` to leave it unchanged. **Insert row** at the top right opens a form headed `New row in <table>`, with one field per column, so you can add a row without writing SQL. Each row also has a **Delete row** button, which asks before it deletes anything. There is no undo, so read the question before you confirm.

A missing value shows as a muted `NULL`, so it never looks like an empty string, and the editor has a `NULL` checkbox for writing a real null. When you insert a row, a column you leave alone is left out of the statement the form shows, so the table's own default applies.

See [Edit rows](/user-documentation/tab-types/sql-browser#edit-rows) for the insert form in full, and for which tables are read-only.

## Run your own SQL

The line at the bottom of the tab is a SQL console, with the prompt `SQL >`. Type a statement and press `Return` to run it. A `SELECT` fills the grid with its result, marked read-only because it is a statement's result, not a table. Anything else is a write: it runs, the tab reads itself again so the change shows, and the outcome comes back as a notification under the database's name. Nothing prints under the prompt.

Joining tables is the console's job: the grid works with one table at a time, so to combine tables or work out a total, type a statement that does it, and the result fills the grid. A read reports how many rows it returned in its notification, with the whole result in a file the notification links to.

See [Run your own SQL](/user-documentation/tab-types/sql-browser#run-your-own-sql) for statement history, result files, and the row limits on results.

## Export a table

The **CSV** and **JSON** buttons at the top right export the whole table on screen, filtered and sorted as it is, not just the page you're looking at. The file is written into `.janissary/db/exports/` in your project, and appears in the top row as a link you can download.

Each export gets its own numbered file, such as `shop-tacos-1.csv`, and a second export of the same table takes the next number instead of overwriting the first. The tab keeps links to its last five exports, with the row count and size on hover. A view, or a table the grid won't edit, can still be exported.

<img class="agent-float" src="/agents/dogan-south.png" alt="" />

See [Export a table](/user-documentation/tab-types/sql-browser#export-a-table) for what each format holds, and the limits on export size.

## Learn more

- [SQL database browser](/user-documentation/tab-types/sql-browser): filtering, sorting, paging, editing rows, the SQL console, and exports, in full.
- [Databases](/user-documentation/command-bar/database): creating, querying, listing, and deleting databases with the `db` command.
