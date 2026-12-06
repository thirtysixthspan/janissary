# Databases

<img class="agent-float" src="/agents/ekrem-south-west.png" alt="" />

The `db` command creates, queries, lists, and deletes SQLite databases that persist across sessions, so a tab (or its agent) can store and query structured data without any external service:

```
db sqlite create notes
db sqlite query notes CREATE TABLE items (id INTEGER PRIMARY KEY, text TEXT)
```

`sqlite` is the only supported engine, and it is the first word after `db`. Any other engine name is rejected with `Unsupported engine "<name>". Only "sqlite" is supported.` The four subcommand words are the exception: in that position they read as an engine name, so `db list` and `db create notes` print `Usage: db sqlite <create|delete|query|list> [name] [query]` instead.

Name the engine and database when querying: `db sqlite query notes SELECT * FROM items`. Unprefixed SQL in a shell tab receives the ordinary unknown-command response. The word after `db` is always read as the engine name, so `db SELECT * FROM items` is rejected with `Unsupported engine "select". Only "sqlite" is supported.`

![A db sqlite create command followed by a db sqlite query command in a shell tab, with the query's result table rendered below it.](/screenshots/db-output.png)

## Subcommands

| Subcommand | What it does |
|---|---|
| `db sqlite create <name>` | Create an empty database (reports if it already exists) |
| `db sqlite delete <name>` | Delete the database file (reports if it doesn't exist) |
| `db sqlite query <name> <sql>` | Run SQL against the database |
| `db sqlite list` | List existing database names, one per line, or `No databases.` when the project has none |

A bare `db` prints a `Usage:` line.

## Naming databases

A database name must match `^[A-Za-z0-9_-]+$` — letters, numbers, `-`, and `_` only. This also blocks path traversal, since a name can never contain `/` or `..`. An invalid name reports `Invalid database name "<name>". Use letters, numbers, "-" and "_" only.`

## Running queries

<img class="agent-float left" src="/agents/hamza-south-east.png" alt="" />

`db sqlite query <name> <sql>` runs the SQL verbatim on the database:

- **Matching outer quotes are stripped.** If the whole SQL argument starts and ends with the same single or double quote, that one pair is removed before the statement runs, so `db sqlite query notes "SELECT * FROM items"` sends `SELECT * FROM items`. Quotes inside the statement, like the `'Bob'` in `WHERE name = 'Bob'`, are left alone.
- **Row-returning statements**, meaning those starting with `SELECT`, `PRAGMA`, `WITH`, or `EXPLAIN` (case-insensitive), print an aligned table: a header row, a dashed separator, one row per record, and a trailing `(<n> row(s))` count. No matching rows prints `(0 rows)`.
- **A SQL `NULL` prints as an empty cell** in that table, exactly like an empty string, so the two look the same in the output.
- **Every other statement**, like `CREATE TABLE`, `INSERT`, or `UPDATE`, runs and reports `OK.` on success. Multiple semicolon-separated statements are allowed.
- A bad statement or a missing table reports `Query error: <message>` without crashing the tab.
- If Janissary cannot open the database connection, the command instead reports `Failed to open database "<name>": <message>`. This is different from a SQL error: no statement ran. Check that the project database directory is accessible, then run the command again.
- Creating or deleting can fail on the database file as well, reporting `Failed to create database "<name>": <message>` or `Failed to delete database "<name>": <message>`.
- Querying a database that doesn't exist reports `Database "<name>" does not exist. Create it with: db sqlite create <name>`, and deleting one reports `Database "<name>" does not exist.`

## Connections are global and persistent

<img class="agent-float" src="/agents/malik-south-west.png" alt="" />

The first command that touches a database opens a connection that stays open, shared across every tab and not just the one that opened it, until you close it, delete the database, or quit the app. Creating a database counts as touching it: `db sqlite create notes` opens a connection for `notes`, creating the file on the way, so the database appears in `connections list` straight away. Because the connection is reused, connection-scoped state like open transactions, `TEMP` tables, and pragmas survives between commands. See [Connections](/user-documentation/command-bar/connections) for listing and closing connections, including `connections close sqlite:<name>`.

## Browse a database instead

To look through a database's tables rather than query them, open it in the [SQL database browser](/user-documentation/tab-types/sql-browser) with `sql database <name>`. It filters, sorts, pages, and edits rows, and has its own SQL console. It works on the same databases `db` creates, and `db` keeps printing its own text tables exactly as before.

## Databases persist across sessions

Database files live in `.janissary/db/sqlite/<name>.sqlite`, in a directory created on demand, and are never cleared — not on any launch, not on quit. Unlike a tab's workspace or session state, a database you create sticks around until you `db sqlite delete` it.
