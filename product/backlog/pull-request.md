<!-- This file is for maintaining work items tied to a pull request and lives on a pull request's own branch while that pull request is open. It should be empty on master, holding no more than this comment and the heading. -->

# pull-request

* Release far-side memory SQL handles when their harness exits.

Existing Issue: The far-side SQL store cache in src/remote/serve-sql.ts is populated on first use and `releaseSqlStore` is exported but referenced only by tests, so no process exit, kill, or server shutdown closes the `DatabaseSync` it opened. Severity: 4/10

Existing Risk: 4/10 - A long-lived remote-serve process accumulates an open store handle and lock file for every harness that ran SQL, and a cached browser keyed only by process id would serve a reused id from a previous harness's store.

Proposal Risk: 2/10 - Teardown closes each handle where the process entry is removed, leaving only the in-flight request race to guard against.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2308 "release far-side memory SQL store handles on harness teardown". In src/remote/serve-sql.ts, key the open-store cache by process id and store id and compare the current store before reusing a browser; in src/remote/serve-processes.ts, call `releaseSqlStore` from `finish`, `kill`, and `killAll` where `disposeResources` runs, and in src/remote/serve.ts release every still-open store in `shutdown` before `exit`. Guard against disposal while a `sql-request` is still executing by settling or draining it first. Extend src/remote/serve-sql.test.ts with a case that runs a query, exits the process, asserts the handle closed, and spawns again with the same id to confirm the new store is opened; keep the existing cases in src/remote/serve-sql.test.ts and src/remote/serve-processes.test.ts passing unchanged.
