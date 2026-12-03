# Restore warning-count comparison in the hygiene verification

**Complexity: 2/10** — 8 requirements, 4 test scenarios, no production files (p=3.72)

## Goal

The hygiene playbooks compare lint warnings before and after a refactor, but their final verification step was switched to a quiet lint whose passing output has no counts. This fix restores a count-bearing lint at that verification step so the comparison and the report fields are executable again, without touching production code, user/CI commands, or the quiet checks that only need pass/fail.

## Requirements

1. "change Step 6's lint command from `npm --silent run lint:diff:quiet 2>&1` to the detailed `npm run lint:diff 2>&1`" in both `ai/tasks/hygiene/improve-modularity.md` and `ai/tasks/hygiene/reduce-complexity.md`.
2. "so the `✖ … problems (… errors, … warnings)` summary and per-rule warning entries are present" in the output of each Step 6 lint call.
3. "make item 3's 'look at the ✖ line again' and 'warnings must be the same or fewer than Step 1' check executable against that output" by naming the Step 6 lint output as the source of the after-counts in both playbooks.
4. Make Step 7's "before/after lint and complexity numbers" fillable by stating there where the after-values come from.
5. "keep Step 6's typecheck and test commands quiet, since those need only pass/fail" with their exact `npm --silent run …:quiet 2>&1` spellings.
6. "leave Step 1's detailed baseline commands and `npm run quality` unchanged" in both playbooks.
7. "Update scripts/agent-guidance.test.mjs's `keeps diagnostic-consuming commands detailed in the hygiene playbooks` case to assert that the Step 6 lint command is detailed ... so the migration cannot silently remove the counts again", keeping the existing quiet typecheck and test assertions green.
8. "Keep the user/CI commands and other playbooks unchanged": no edit to `AGENTS.md`, `.github/workflows/ci.yml`, or any playbook other than the two hygiene ones.

## Design decisions

- Restore the counts at the verification step instead of exposing success logs from the quiet runner. Changing `scripts/check-process.mjs` would alter a shared quiet-check contract for every agent and contradict the documented "passing run gives the caller no log location" behavior. (Assumptions 2, 5)
- Only the lint call becomes detailed. The typecheck and test calls in Step 6 stay quiet because they are pass/fail gates, so the response grows by one verbose check, not three. (Assumption 2)
- Step 1 and `npm run quality` already produce the before-numbers; leaving them detailed keeps the comparison symmetric. (Assumptions 3, 4)
- The regression belongs in `scripts/agent-guidance.test.mjs`, where the quiet spellings and the diagnostic-consuming commands are already asserted. (Assumption 6)
- No help page describes these task commands, so no help update is needed. No user or developer documentation tree is edited.

## Preserved behavior

1. CI keeps running the four full npm commands. Negative assertion: `.github/workflows/ci.yml` must not switch any job to a `:quiet` variant. Pinned by `scripts/ci-workflow.test.mjs`'s `has a %s job that installs dependencies and runs %s` case.
2. Failure steps still tell agents to search the retained log with `rg -n` or read the original log. Negative assertion: the log-search instruction must not be dropped when Step 6's lint becomes detailed. Pinned by `scripts/agent-guidance.test.mjs`'s `tells agents to search the retained log when a check fails` case.
3. The canonical development command stays `$janissary/scripts/run.mjs check-diff`. Negative assertion: `AGENTS.md` must not replace it with an npm alias. Pinned by `scripts/agent-guidance.test.mjs`'s `keeps the detailed runner command and the full CI commands intact` case.

## Assumptions

1. "`npm run lint:diff 2>&1` is the detailed diff-scoped lint. See `package.json:57` (`"lint:diff": "node scripts/lint-files.mjs"`)."
2. "A passing quiet check exposes no log and no child output. See `scripts/check-process.mjs:86` (`const exposedLog = finalOutcome.status === 'fail' ? log : null`) and `scripts/quiet-npm.mjs:21-23` (`statusLine`)."
3. "Step 1 records lint before-counts from a detailed run. See `ai/tasks/hygiene/improve-modularity.md:71` (`✖ 16 problems (0 errors, 16 warnings)`)."
4. "The quality table supplies the before and after FTA numbers. See `ai/tasks/hygiene/reduce-complexity.md:90` (`npm run quality`)."
5. "`lint-files` prints full ESLint output in detailed mode. See `scripts/lint-files.mjs:57` (`if (!quiet) console.error(...)`) and `scripts/lint-files.mjs:78` (`stdio: 'inherit'`)."
6. "The guidance tests read playbooks straight from disk. See `scripts/agent-guidance.test.mjs:7` (`readProjectFile`)."

## Existing functionality

1. "`scripts/lint-files.mjs:69-80` already implements both the captured and inherited-output lint modes; no wrapper change is needed."
2. "`scripts/agent-guidance.test.mjs:84` already asserts the Step 6 quiet spellings for both hygiene playbooks."
3. "`scripts/agent-guidance.test.mjs:144` already asserts the detailed Step 1 commands and the `✖` summary example."
4. "`product/specs/testing.md:67-73` already documents quiet checks in agent playbooks and their retained-log behavior."
5. "`ai/tasks/hygiene/improve-modularity.md:174` and `ai/tasks/hygiene/reduce-complexity.md:194` already state the warning-count comparison that needs a count source."

## Implementation steps

Change only the lint line in each hygiene playbook's Step 6 command block (`ai/tasks/hygiene/improve-modularity.md:161-168` and `ai/tasks/hygiene/reduce-complexity.md:183-188`) from `npm --silent run lint:diff:quiet 2>&1` to `npm run lint:diff 2>&1`. Leave the surrounding typecheck and test commands exactly as they are, and leave `npm run quality` detailed. Both Step 6 blocks now present the ESLint summary and per-rule entries to the agent. Build and verify with `$janissary/scripts/run.mjs check-diff`.

Update Step 6 item 3 in each playbook to say the after-counts come from the `✖ … problems (… errors, … warnings)` line in that detailed Step 6 lint output, and that those are the numbers to carry into Step 7. Keep the existing rules that errors must be 0 and warnings must be the same as or fewer than Step 1, including the `sonarjs/cognitive-complexity` target check in `reduce-complexity.md`. Add one sentence under each Step 7 report shape naming the after-values' source: the lint summary from Step 6's detailed lint and, where a field needs it, the FTA table from Step 6's `npm run quality`. Build and verify with `$janissary/scripts/run.mjs check-diff`.

Add a paragraph under `### Quiet checks in agent playbooks` in `product/specs/testing.md`: a playbook that consumes warning counts keeps a detailed lint at its verification step, while routine pass/fail checks stay quiet. State that this is why the two hygiene playbooks run `npm run lint:diff` in Step 6 and that a passing quiet check's status line carries no counts. Leave the other quiet-command sections intact. Build and verify with `$janissary/scripts/run.mjs check-diff`.

Update `scripts/agent-guidance.test.mjs`: in `switches routine agent checks to the exact quiet spellings`, replace the hygiene Step 6 lint assertion with the detailed `npm run lint:diff 2>&1` spelling and assert the quiet lint spelling is gone, while keeping the typecheck and test assertions. In `keeps diagnostic-consuming commands detailed in the hygiene playbooks`, assert that both playbooks' Step 6 blocks still contain detailed lint and that their comparison text names the Step 6 lint output as the source of the after-counts. Keep every other case unchanged. Build and verify with `$janissary/scripts/run.mjs check-diff`.

The playbook edits, spec paragraph, and guidance tests land together so the tests pin the contract at the same commit. No application code, npm script, CI job, help page, or other playbook changes. Build and verify with `$janissary/scripts/run.mjs check-diff`.

## UI design

1. The surface is terminal output from an agent task, not an application view; no UI component changes.
2. Step 6's response now includes one detailed ESLint report: the `✖ … problems (… errors, … warnings)` summary and per-rule warning entries, alongside the quiet typecheck and test status lines.
3. A clean lint run keeps the usual short ESLint output; the comparison step reads it from the response rather than from a log path.
4. A failing check still follows the existing log-search instruction, unchanged.

## Tests

1. `scripts/agent-guidance.test.mjs`: add a case that reads both hygiene playbooks, scopes to the Step 6 section, and asserts detailed lint with no quiet lint there plus an after-count source in the comparison text. Ties to requirements 1–3 and 7.
2. `scripts/agent-guidance.test.mjs`: update `switches routine agent checks to the exact quiet spellings` so typecheck and test stay quiet while lint is detailed. Ties to requirements 1, 5, and 7.
3. `scripts/agent-guidance.test.mjs` and `scripts/ci-workflow.test.mjs`: keep the existing diagnostic-command, log-search, detailed-runner, and CI cases passing unchanged. Ties to requirements 6 and 8 and preserved behaviors 1–3.

## Out of scope

- No change to `scripts/check-process.mjs`, `scripts/quiet-npm.mjs`, or the retained-log contract: a passing quiet check still prints no log path.
- No change to user or CI commands, `AGENTS.md`, help pages, or documentation under `documentation/`.
- No change to playbooks other than the two hygiene ones, and no application source files.

## Verification

`$janissary/scripts/run.mjs check-diff`

Read `ai/tasks/hygiene/improve-modularity.md` and `ai/tasks/hygiene/reduce-complexity.md` end to end. Confirm Step 6 runs `npm run lint:diff 2>&1` while typecheck and test stay quiet, Step 1 still runs the four detailed commands, `npm run quality` is unchanged, item 3 names the `✖` line in Step 6's lint output as the after-count source, and Step 7 says where the after-values come from. Then read `scripts/agent-guidance.test.mjs` and `product/specs/testing.md`: the new case must fail if Step 6 lint goes quiet again, and the spec must state that count-consuming playbooks keep detailed lint. A quiet Step 6 lint, a missing after-count source, or a changed user/CI command fails the check.
