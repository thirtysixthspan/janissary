<!-- This file is for maintaining work items tied to a pull request and lives on a pull request's own branch while that pull request is open. It should be empty on master, holding no more than this comment and the heading. -->

# pull-request

* Keep peer-supplied SQL result file paths away from the local OS file opener.

Existing Issue: A remote `sql-reply` can carry an absolute `export.path` or `query.report.file` from the far host, and the new decoder accepts any string in those fields, so the local SQL tab can hand a peer-chosen path to the OS file opener as if it were a local file. Severity: 8/10

Existing Risk: 7/10 - A compromised or mistaken peer can name an arbitrary local path that `notifyUser` and the OS opener act on, with cmd.exe shell handling on Windows, while an honest far host still sends paths that do not exist locally so export and console-result links break.

Proposal Risk: 2/10 - Replies carry an explicit remote marker and their path fields are suppressed until an artifact is written locally, leaving only the existing local export path handling, which is already confined.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2308 "tag remote SQL result paths so peer-supplied paths never reach the local OS file opener". In src/remote/frame/decode-sql.ts, reject or explicitly mark absolute `path` on `export` results and `report.file` on `query` results rather than accepting any string, and validate `report` when it is present. In src/plugins/topic-actions.ts, when publishing a reply obtained through `channel.requestSql`, clear or tag those path fields so src/plugins/sql/fold.ts cannot call `rememberPath` with a far-host path and src/plugins/sql/activate.ts cannot pass `report.file` to `notifyUser({openFile})`; leave the local `DatabaseBrowser` result path unchanged. When framed artifact transfer lands, replace the suppressed link with a locally written file. Add cases to src/remote/protocol.test.ts and src/plugins/topics.test.ts asserting a remote reply with an absolute `path` or `report.file` publishes no locally openable path, and keep src/database/export.test.ts and src/plugins/sql/activate.test.ts passing unchanged.


* Release far-side memory SQL handles when their harness exits.

Existing Issue: The far-side SQL store cache in src/remote/serve-sql.ts is populated on first use and `releaseSqlStore` is exported but referenced only by tests, so no process exit, kill, or server shutdown closes the `DatabaseSync` it opened. Severity: 4/10

Existing Risk: 4/10 - A long-lived remote-serve process accumulates an open store handle and lock file for every harness that ran SQL, and a cached browser keyed only by process id would serve a reused id from a previous harness's store.

Proposal Risk: 2/10 - Teardown closes each handle where the process entry is removed, leaving only the in-flight request race to guard against.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2308 "release far-side memory SQL store handles on harness teardown". In src/remote/serve-sql.ts, key the open-store cache by process id and store id and compare the current store before reusing a browser; in src/remote/serve-processes.ts, call `releaseSqlStore` from `finish`, `kill`, and `killAll` where `disposeResources` runs, and in src/remote/serve.ts release every still-open store in `shutdown` before `exit`. Guard against disposal while a `sql-request` is still executing by settling or draining it first. Extend src/remote/serve-sql.test.ts with a case that runs a query, exits the process, asserts the handle closed, and spawns again with the same id to confirm the new store is opened; keep the existing cases in src/remote/serve-sql.test.ts and src/remote/serve-processes.test.ts passing unchanged.
