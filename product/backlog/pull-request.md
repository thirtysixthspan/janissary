<!-- This file is for maintaining work items tied to a pull request and lives on a pull request's own branch while that pull request is open. It should be empty on master, holding no more than this comment and the heading. -->

# pull-request

* Correct the technical debt where the FTS5 test in the memory query suite checks only that translations do not throw, leaving the boolean matching semantics unverified.

Existing Issue: The `parseMemoryQuery against FTS5` case in `src/memory/query.test.ts` runs representative translations and asserts only that each call does not throw, so the AND, OR, and NOT precedence the translations encode is never checked against the rows FTS5 actually returns. Severity: 3/10

Existing Risk: 4/10 - A precedence mistake in the translator returns the wrong memories while every test stays green, and this parser is the one path every memory search will use.

Proposal Risk: 2/10 - Row-level assertions pin the precedence against FTS5 itself, so a grammar regression fails a test, though the fixture rows must be kept in step with the translation table.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2291 "assert FTS5 row matches for the translated boolean operators". In `src/memory/query.test.ts`, extend the `parseMemoryQuery against FTS5` case so it inserts fixture rows whose words separate the readings of each operator combination, for example one row holding only `alpha`, one only `beta`, one `alpha` and `gamma`, and one `beta` and `gamma`, then asserts the exact `rowid` list that each translated query returns for `alpha OR beta AND gamma`, `alpha OR beta NOT gamma`, `alpha AND NOT beta`, and `alpha beta`. Choose the fixtures so that the two plausible groupings of each query return different row sets, and compute each expected list from those groupings before writing it. The `translates` table stays as it is, and the case's name changes to describe row matching rather than only the absence of a syntax error.
