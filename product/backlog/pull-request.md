<!-- This file is for maintaining work items tied to a pull request and lives on a pull request's own branch while that pull request is open. It should be empty on master, holding no more than this comment and the heading. -->

# pull-request

* Correct the pull request description's sixth How to verify step, whose test-name filter no longer selects the failed-write case it promises to show.

Existing Issue: Edge case 6 in How to verify runs `-t 'same-label replacement|only badges a child without one|last event paste fails|restarts the fresh debounce'` and expects that "a failed final paste rechecks the existing ready prompt", but the last fix renamed the far-host case to "rechecks an idle caller when its last event write fails (%s)", and the local case is "holds a terminal event through delivery or a failed paste", so no test matches the `last event paste fails` alternative and the command passes without ever exercising the failed-write recheck. Severity: 3/10

Existing Risk: 3/10 - A reviewer who follows the step sees a green run and takes the dropped-write rule as verified, though the step never ran a failed-write test, so a later regression in that path would not show up through the documented check.

Proposal Risk: 1/10 - The step would select the renamed far-host and local failed-write cases by name, and the only thing left to go wrong is a later rename that leaves the filter stale again, which a zero-match alternative would still hide.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2669 "update How to verify step 6 to select the renamed failed event write tests". In the PR body's "Edge cases" step 6 ("Usage limits, replacement, and failed writes"), replace the `last event paste fails` alternative in the `-t` filter with patterns that match the current test names: `last event write fails` (the parameterized thrown-paste, rejected-paste, and rejected-Enter case in `src/remote/serve-processes.test.ts`) and `holds a terminal event through delivery or a failed paste` (the none, thrown, and rejected case in `src/harness/busy-status.test.ts`). Then change the Expect line from "A failed final paste rechecks the existing ready prompt" to say that a thrown or rejected final paste or Enter rechecks and badges the existing ready prompt without fresh captures, locally and on the far host. Name both test files as anchors. Before editing, confirm each alternative in the new filter matches at least one test with `git grep -n -e '<pattern>' -- 'src/**/*.test.ts'`. Do not change source or tests; this is a description-only fix.
