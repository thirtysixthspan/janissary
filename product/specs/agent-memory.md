# Agent memory

Agent memory is a store that the agents in one harness session share, and a search over it takes a short query. This spec describes the query language first. Later sections add the store, the tool, and the command as their behavior lands.

## Search queries

A query is made of words, quoted phrases, the operators `AND`, `OR`, and `NOT`, and parentheses. Operators count only in capitals, so `and` is an ordinary word. Words written next to each other must all match, so `alpha beta` finds a record that holds both. Parentheses group part of a query, as in `(a OR b) AND c`.

Without parentheses, `NOT` binds tightest, then `AND` (which includes words written next to each other), then `OR`. So `a OR b AND c` finds a record holding `a`, or one holding both `b` and `c`. And `a OR b NOT c` finds a record holding `a`, or one holding `b` but not `c`.

A minus written directly before a word or a quoted phrase reads as `NOT`, so `alpha -beta` and `alpha -"beta"` each find a record holding `alpha` but not `beta`, the same as `alpha NOT beta`. A run of several minus characters before a quoted phrase reads the same way, so `alpha --"beta"` also finds a record holding `alpha` but not `beta`, as `alpha --beta` does. A minus with no operand before it, such as one at the start of a query, at the start of a group, or straight after `OR`, is refused with `dangling operator`, the same as a leading `NOT`. A lone `-` with no letter or digit is dropped as described below, so `alpha - beta` finds a record holding both words. A minus, or a run of several minus characters, written directly before an opening parenthesis negates the group that the parenthesis opens, so `alpha -("beta" OR "gamma")` and `alpha --("beta" OR "gamma")` each find a record holding `alpha` but neither `beta` nor `gamma`, the same as `alpha NOT ("beta" OR "gamma")`. A parenthesis after such a minus that is never closed is refused with `unbalanced parentheses`, the same as one written without a minus. A minus written straight after the opening parenthesis of a negated group has no operand before it, so `alpha -(-"beta")` is refused with `dangling operator`, the same as `alpha (-"beta")`.

A word that ends in `*` is a prefix. It finds a record holding a word that starts with the rest, so `foo*` finds `foo` and `foobar`. A quoted phrase finds its words in that order. A `*` written directly after the closing quote makes the phrase's last word a prefix, so `"exact phrase"*` finds `exact phrase here` but not `exactly phrased`. Only that one `*` belongs to the phrase. Any text after it is read as a separate word, so `"a"*b` searches for a prefix of `a` and for the word `b`.

A word or quoted phrase with no letter or digit, such as `-`, `*`, `"&"`, or `""`, is dropped from the query before the search runs. So `alpha - beta` searches for `alpha` and `beta`, and `alpha "&"` or `alpha ""` searches for `alpha`. A query with no word or phrase left after the drop is refused with `empty query`, the same refusal a blank query gets. A group whose only word or phrase was dropped is refused with `dangling operator`, the same as an empty group `()`.

A query whose parentheses nest more than 100 groups deep is refused with `nested too deeply`. Such a query gets no partial result, and a shallower query is unaffected.

A query longer than 1000 characters is refused with `query too long`, whatever its content. Such a query gets no partial result, and a query of up to 1000 characters is unaffected.

## Store

Each memory store is one SQLite file named `<store id>.sqlite` in `.janissary/memory/` under the project directory. A store id is a lowercase UUID, and an id that is not one is refused before any directory or file is created. The first call of any memory action on a well-formed id creates the directory and the file when they are missing, so a harness that never calls memory leaves no file. The directory and the store files are readable by their owner only: an existing directory or store file that other users can read is tightened to owner-only on open, unless it is a symlink, belongs to another user, or cannot be changed, and a `-wal` or `-shm` file left over from before keeps its old mode until the store's last connection closes.

The store runs in WAL mode, and a connection waits up to 5000 ms for a lock held by another connection. The first open of a new file creates the schema and records the creation time in one transaction, so two first opens never both create it and a failed first open leaves no half-built schema. The schema holds the records, one row that stores the store's creation time as an ISO 8601 UTC string, and a full-text index over each record's title, content, references, and split identifiers. A title match counts for most, then references, then content, then identifiers.

Every action opens its own connection, runs in a single transaction that commits when the action succeeds and rolls back when it fails, and closes the connection when it is done. Closing writes the log into the main file first, and when it is the last open connection to the store it also removes the `-wal` and `-shm` files, leaving one complete file. While another connection to the same store is open, those files remain beside the main file and belong to the store until the last connection closes. No connection outlives an action, so a store stays on disk after the tab that used it closes.

Reading a store's creation time, as the `memory list` command does, never creates a file or a schema and never changes the store. A file that is not a store, or has no creation time, gives no time and is left out of the list.
