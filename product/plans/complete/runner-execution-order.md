# Test which script runs when names collide
**Complexity: 1/10** — 2 requirements, 2 test scenarios, 0 production files edited (p=2.76)

## Goal

The lookup-order test compares candidate lists without checking which script the runner executes when several exist. A change to the search order could run a different script and leave both lists intact.

## Requirements

1. When both `publish.mjs` and `publish.sh` exist, invoking `publish` runs only `publish.mjs`. The spec says the runner tries “`<name>.mjs`, then `<name>.sh`” and “runs the first that exists”.
2. When only `publish.sh` and `publish` exist, invoking `publish` runs only `publish.sh`. The spec puts “`<name>.sh`, then `<name>` exactly” in that order.

## Design decisions

- Run a copy of the launcher and its listing module in a fresh directory per test so the checkout's scripts cannot affect the result.
- Give each candidate a distinct output line. Comparing all of stdout catches both a wrong choice and extra executions.

## Preserved behavior

1. The linter and runner must agree on the candidate order. Keep the test “tries .mjs, then .sh, then the exact name, as the missing-script-reference lint rule does” under the clearer title “lists candidates in the same order as the missing-script-reference lint rule” to catch a change to either list.
2. Calling the runner without a name must still list each runnable script once. Keep “lists only runnable scripts, each once” to catch duplicate names or entries for tests and directories.

## Assumptions

1. The launcher resolves names beside itself. See `scripts/run.mjs:12` and `path.dirname(fileURLToPath(import.meta.url))`.
2. Child output reaches the caller through `scripts/run.mjs:34` and `stdio: 'inherit'`.

## Existing functionality

1. Reuse the launcher's `find(existsSync)` search in `scripts/run.mjs:23` by invoking the actual entry point.
2. Reuse the child process pattern in `scripts/script-listing.test.mjs:51` with `execFileSync(process.execPath` to capture stdout.

## Implementation steps

1. Add two cases to `scripts/script-listing.test.mjs` with a fresh temporary directory and cleanup after each case. Run the copied launcher with `publish` and expect just `publish.mjs` or `publish.sh` on its own line. Run `$janissary/scripts/run.mjs check-diff`.
2. Clarify the two collisions under Resolving a name in `product/specs/script-runner.md`. Run `$janissary/scripts/run.mjs check-diff`.

## Tests

- In `scripts/script-listing.test.mjs`, invoke the runner with the module and shell script present. Expect exactly the module's output (1).
- In the same suite, invoke it with the shell script and extensionless file present. Expect exactly the shell script's output (2).

## Out of scope

Changes to the runner, lint rule, help pages or PR description.

## Verification

### Read-only review

Read the evidence without running commands or changing files in the review checkout.

`scripts/script-listing.mjs` lists the module, shell script and bare name in that order. `scripts/run.mjs` selects the first existing candidate. In `scripts/script-listing.test.mjs`, the two collision tests capture actual output. The first expects only `publish.mjs` followed by a newline and the second only `publish.sh` followed by a newline.

### Testing in a trusted disposable checkout

Run checks only in a separate, trusted disposable checkout with dependencies prepared. Keep the review checkout read-only. Keep all scratch files and temporary edits in the disposable checkout and discard it after testing, including if interrupted.

Run `$janissary/scripts/run.mjs check-diff` and `npm run test:server -- scripts/script-listing.test.mjs`. In a fresh directory inside the disposable checkout, copy the launcher and listing module and give all three candidates distinct output. Run `node run.mjs publish` there. Expect only `publish.mjs`. Remove the module and repeat for `publish.sh`. A different line or extra output signals a failure. Reverse the search in the disposable copy and confirm the two collision cases would select the wrong script.
