# Correct PR 2669's sixth How to verify step to select the failed event write tests

**Complexity: 1/10** — description-only fix: 0 production lines, 0 files, 2 requirements (p=2.35)

## Goal

Step 6 of the PR 2669 "How to verify" list promises to show that a failed final event write rechecks the caller's existing ready prompt.
Its `-t` filter alternative `last event paste fails` no longer matches any test, because the far-host case was renamed to "rechecks an idle caller when its last event write fails (%s)" and the local case is "holds a terminal event through delivery or a failed paste".
The command passes without running a failed-write test, so a reviewer could take the rule as verified when it was never exercised.
This fix corrects the description so the documented check runs those cases.

## Requirements

1. The step 6 `-t` filter selects the far-host failed-write cases (thrown paste, rejected paste, rejected Enter) and the local terminal-event cases (none, thrown, rejected), from the entry: "replace the `last event paste fails` alternative in the `-t` filter with patterns that match the current test names".
2. The step 6 Expect line says that a thrown or rejected final paste or Enter rechecks and badges the existing ready prompt without fresh captures, locally and on the far host, naming both test files, from the entry: "change the Expect line ... Name both test files as anchors."

## Design decisions

- Use the alternatives `last event write fails` and `holds a terminal event through delivery or a failed paste`, as the entry proposes, because each matches its test name exactly.
- Keep the other three alternatives and every other paragraph of the description unchanged, as the task forbids unrelated description edits.

## Preserved behavior

None found

## Assumptions

1. `src/remote/serve-processes.test.ts:1286` names the far-host case `'rechecks an idle caller when its last event write fails (%s)'` over `'thrown paste', 'rejected paste', 'rejected Enter'`, and asserts `idleFrame('r1', true)` after the failed write with no fresh ready capture fed.
2. `src/harness/busy-status.test.ts:1403` names the local case `'holds a terminal event through delivery or a failed paste (failure: %s)'` over `'none', 'thrown', 'rejected'`, and for a failure asserts `harness.hasUnread` is `true` without further `ready(handler)` captures.

## Existing functionality

None found

## Implementation steps

There is no code change. After the backlog entry is removed and pushed, read the current body with `gh pr view`, replace only step 6's `-t` filter and Expect line, and apply the body with `gh pr edit --body-file`. `$janissary/scripts/run.mjs check-diff` is the build command for the backlog and plan commit.

## Tests

Documentation-only plan with no code changes; no tests are added.
Before editing, `git grep -n -e '<pattern>' -- 'src/**/*.test.ts'` confirms each alternative matches at least one test, and the corrected command is run to confirm it selects the six failed-write and terminal-event cases.

## Out of scope

Source and test changes, other How to verify steps, and the PR title.

## Verification

Run `$janissary/scripts/run.mjs check-diff`.
Then run `npm run test:server -- src/harness/busy-status.test.ts src/remote/serve-processes.test.ts -t 'same-label replacement|only badges a child without one|last event write fails|holds a terminal event through delivery or a failed paste|restarts the fresh debounce'` and confirm the verbose output lists the three `rechecks an idle caller when its last event write fails` cases and the three `holds a terminal event through delivery or a failed paste` cases as passed; if either group is missing, the filter is still stale.
Read the updated PR body and confirm that only step 6 changed.
