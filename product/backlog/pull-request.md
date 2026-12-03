<!-- This file is for maintaining work items tied to a pull request and lives on a pull request's own branch while that pull request is open. It should be empty on master, holding no more than this comment and the heading. -->

# pull-request

* Deliver the plan's migration of the start task's build call to the quiet build alias, which still names the detailed command.

Existing Issue: The canonical plan names ai/tasks/workspace/start-application.md among the playbooks whose build calls migrate to the quiet alias, and that playbook's Step 3 now runs `npm --silent run build:quiet`, but its "Janissary, specifically" paragraph still says the build is `npm run build` and tells the agent to build. Severity: 4/10

Existing Risk: 4/10 - An agent following that paragraph runs the detailed build and dumps tsc and vite output into its context, which is the exact verbose-log problem this pull request removes, and the guidance test only checks that the file contains the quiet spelling somewhere, so the residue is unpinned.

Proposal Risk: 1/10 - The change is one prose spelling in a file with no executable behavior, the alias and retained-log paths are already covered by their own tests, and the surrounding explanation of the compiler, the web build, and the in-app error string stays intact.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2301 "migrate the start task's remaining detailed build spelling to the quiet alias". In ai/tasks/workspace/start-application.md, change the "Janissary, specifically" build paragraph so the command it names and the instruction to build use `npm --silent run build:quiet`. Keep the explanation that the build compiles the server and then the web app, the facts about `dist/` and `web/dist/` being ignored, and the distinct `npm run build:web` string quoted from the app's boot error; leave Step 3 and the rest of the playbook unchanged. In scripts/agent-guidance.test.mjs, extend the assertion that currently only requires this file to contain the quiet spelling so that the build paragraph itself names `npm --silent run build:quiet` and the file no longer contains the exact backticked detailed `npm run build`, while still allowing the separate `npm run build:web` reference. The existing scripts/quiet-npm.test.mjs and scripts/check-process.test.mjs cases cover the alias, reporter, and retained-log behavior, so no production code changes; verify by reading the playbook straight through and confirming the only build command an agent is told to run is the quiet alias. Where the strengthened guidance assertion could miss a second detailed spelling, read the full file rather than only the edited paragraph.


* Correct the pull request description's Setup claim about where the status-line forms are defined, which the shared-formatter repair invalidated.

Existing Issue: The "How to verify" Setup paragraph says the status-line forms are defined in scripts/quiet-npm.mjs and scripts/check-diff.mjs and points at a fixed range in scripts/check-process.mjs for log reservation, but the shared-formatter repair moved the wording into scripts/check-process.mjs and left the two named files with one-line re-exports. Severity: 2/10

Existing Risk: 2/10 - A reader following those anchors lands on alias functions that show no status-line wording and on a shifted log-reservation region, so the authoritative format is harder to locate and the description can drift again without being noticed.

Proposal Risk: 1/10 - This is a description-only correction that changes no code, spec, or test and leaves every other paragraph byte-for-byte intact, so the shared formatter and its unit cases stay as they are.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2301 "correct the description's Setup anchors for the status-line formatter and log reservation". Apply a description correction only: rewrite the Setup sentence that points at scripts/quiet-npm.mjs and scripts/check-diff.mjs so it names scripts/check-process.mjs as the single definition site of the quiet status-line wording and notes that those two files re-export it, and remove the stale line-range anchors in that paragraph instead of replacing them with fresh line numbers, which would go stale on the next push. Leave every other sentence of the description, including all behavior examples and the verification steps, exactly as the author wrote them; change no source file, spec, or test. Verify by reading the body back with gh pr view and confirming the Setup paragraph directs a reader to the shared formatter while the rest of the body is unchanged.
