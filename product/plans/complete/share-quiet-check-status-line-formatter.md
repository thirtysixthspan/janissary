# Share one quiet status-line formatter across the quiet checks

**Complexity: 4/10** — ~12 added lines across 3 production files, 6 requirements and 6 test scenarios (p=4.84); a small shared-formatter extraction with two call-site swaps.

## Goal

Quiet checks, the quiet diff report and the quiet gate promise the same status-line wording, but the standalone alias and the diff runner each build those strings for themselves. A future change to the documented contract has to be made in two places, so one can drift from the other and from the spec. This fix gives the three result shapes one formatter and makes both callers use it, without changing a single line the caller sees.

## Requirements

1. A passing result renders as `<name> ✓ (<time>ms)`: "renders the pass line without a log path".
2. A failing result's line states the runner's cause verbatim: "the failure line with its cause".
3. A failing result's retained log is appended as ` · log: <path>` only when the result carries a log: "optional retained-log suffix".
4. A skipped result renders as `<name> - skipped` with no timing and no log path: "and the skipped line".
5. The standalone `:quiet` aliases print the shared formatter's line: "call it from scripts/quiet-npm.mjs ... in place of their local formatters".
6. The quiet diff runner prints the shared formatter's line for every result, skipped ones included: "call it from ... scripts/check-diff.mjs in place of their local formatters".

## Design decisions

- The formatter lives in `scripts/check-process.mjs`, which already creates the results both callers print, so there is one owner of the wording beside the data it formats.
- One exported function handles pass, failure and skipped results; no per-surface subclasses, options object or configuration flag is introduced.
- The two existing export names stay available as aliases of the shared function, because callers and tests already import them by those names.
- The helper reads only the fields `name`, `status`, `time`, `cause` and `log` from a result, so it needs no change to `runCheck` or its result shape.
- `summaryLine` in `scripts/check-diff.mjs` stays a separate formatter: the detailed report is a different surface with different wording.
- The shell gate is untouched; its strings are already identical and its test pins them.
- No behavior, output wording, timing or exit code changes, so the functional spec already describes the result and needs no edit.

## Preserved behavior

1. The detailed diff failure summary still names the cause and rerun command after a colon; it must not pick up the quiet ` · log:` suffix or lose `result.display`. Pinned by `prints the failure block and summary for a failing check without a retained log path`.
2. A standalone failed quiet check still prints one line ending in the retained log path, with the full tool output left in that log; it must not gain a second line or drop the path. Pinned by `exits nonzero and reports the retained log on a single status line when the child fails`.
3. Quiet diff reporting still prints the start line, blank line, one line per check and `total: Nms`, with a log path only on failures; it must not paste child output to stdout. Pinned by `reports one status line per check, with the retained log only on the failing line`.
4. The quiet gate still prints its own start line, one line per check and total line with the same pass and failure wording; it must not be rewritten by this extraction. Pinned by `fails the gate when an earlier failure is followed by passing checks`.
5. The `statusLine` and `quietStatusLine` exports keep yielding the documented strings through their current import paths; the two test files that import them must not need edits. Pinned by `uses the runner cause and log path wording without inventing error text`.

## Assumptions

1. `scripts/check-process.mjs:16` — `function quietResult(check, checkOutcome, start, log, cancelled)` — exposes `log` only on failures, so the helper needs no separate log-state check.
2. `scripts/check-diff.mjs:96` — `{ ...check, status: 'skipped', cause: null, output: '', time: 0 }` — is the skipped result shape; its timing and absent log must not appear in the line.
3. `product/specs/testing.md:57` — `A failing line reads \`tsc ✗ (4210ms) exit 2 · log: /path/to/log\`` — is the authoritative wording the shared formatter must reproduce.
4. `scripts/quiet-npm.mjs:20` — `export function statusLine(result)` — is the binding imported by its test, so it must remain exported under that name.
5. `scripts/check-diff.mjs:20` — `export function quietStatusLine(result)` — is the binding imported by its test, so it must remain exported under that name.

## Existing functionality

1. `scripts/check-process.mjs:125` — `export async function runCheck(check, start, mode = 'detailed')` — already owns result creation for both printing callers.
2. `scripts/quiet-npm.mjs:3` — `import { runCheck } from './check-process.mjs'` — is the existing dependency the helper import joins.
3. `scripts/check-diff.mjs:16` — `import { runCheck } from './check-process.mjs'` — is the same existing dependency on the diff side.
4. `scripts/check-diff.mjs:45` — `function summaryLine(result)` — is the detailed formatter that stays as it is.
5. `scripts/check-process.test.mjs:45` — `describe('runCheck quiet mode', ...)` — is the colocated test file that can pin the new helper directly.

## Implementation steps

1. In `scripts/check-process.mjs`, add and export one `quietStatusLine(result)` helper beside `quietResult`. It renders the skipped line first, then the pass line, then the failure line with the cause and a retained-log suffix only when `result.log` is present. Reproduce the documented strings character for character; do not add comments. Build command: `$janissary/scripts/run.mjs check-diff`.
2. In `scripts/quiet-npm.mjs`, add `quietStatusLine` to the existing `./check-process.mjs` import, remove the local formatting body, and keep `statusLine` exported as an alias of the shared function. `main()` keeps printing through that name, so nothing about timing, selection arguments or exit codes moves. Build command: `$janissary/scripts/run.mjs check-diff`.
3. In `scripts/check-diff.mjs`, add `quietStatusLine` to the existing `./check-process.mjs` import, remove the local formatting body, and re-export the imported helper under the same name for its test. Leave `summaryLine` and the `console.log(quiet ? quietStatusLine(result) : summaryLine(result))` branch untouched. Build command: `$janissary/scripts/run.mjs check-diff`.
4. Add four direct unit cases for the helper to `scripts/check-process.test.mjs`, covering pass, failure with a log, failure without a log, and skipped with an irrelevant log property. Build command: `$janissary/scripts/run.mjs check-diff`.
5. Leave `product/specs/testing.md`, `help/`, the user and developer documentation trees, the pull request description, and the three named test files unchanged; read them at the end to confirm the wording still matches. Build command: `$janissary/scripts/run.mjs check-diff`.

## User interface

1. A successful standalone quiet check still prints exactly one status line with no log path.
2. A failed quiet check still prints one status line naming the cause and, when a log was retained, its path.
3. A quiet diff run still prints one status line per check, with skipped checks shown without timing or log.
4. The detailed diff summary, the gate's lines and all exit codes look and behave exactly as before.

## Tests

1. Requirements 1 through 4 — four new cases in `scripts/check-process.test.mjs` call the exported helper directly: a pass line `(812ms)`, a failure line with `exit 2` and a log path, a failure line with `could not open log (EACCES)` and no path, and a skipped line that ignores both time and a stray log property.
2. Requirements 5 and 6 — the existing string assertions in `scripts/quiet-npm.test.mjs` and `scripts/check-diff.test.mjs` now reach the shared helper through the preserved export names and stay byte-for-byte unchanged.
3. Preserved behavior 4 — `scripts/pr-check-gate.test.mjs` stays byte-for-byte unchanged and keeps pinning the gate's matching strings.

## Out of scope

- The detailed summary line in `scripts/check-diff.mjs`, including its cause, colon and rerun command.
- The shell gate `scripts/pr-check-gate.sh`, its startup lines, and its test.
- Any change to status wording, timing values, log reservation, exit codes or check selection.
- Edits to `product/specs/testing.md`, `help/`, user or developer documentation, or the pull request description.
- New commands, flags, key bindings or a second formatter implementation.

## Verification

`$janissary/scripts/run.mjs check-diff` must pass with no lint, typecheck or test regressions. Manually, run `node -e "import('./scripts/check-process.mjs').then((m) => { for (const r of [{name:'lint',status:'pass',cause:null,time:812},{name:'lint',status:'fail',cause:'exit 2',time:4210,log:'/tmp/log'},{name:'test:web',status:'skipped',cause:null,time:0}]) console.log(m.quietStatusLine(r)); })"` and expect `lint ✓ (812ms)`, `lint ✗ (4210ms) exit 2 · log: /tmp/log` and `test:web - skipped` on three separate lines. Then read `scripts/quiet-npm.mjs` and `scripts/check-diff.mjs` and confirm neither defines the `✓`, `✗` or `- skipped` strings locally, while `summaryLine` in `scripts/check-diff.mjs` still ends with `result.display`.
