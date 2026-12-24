# Correct four keep-alive description gaps in PR 2725

**Complexity: 1/10** — 0 added production lines, 0 production files edited, 4 requirements, 4 preserved scenarios (p=3.31); a description correction only

### Goal

Correct the four minor description gaps recorded for pull request 2725 so a verifier following the description is not misled about the Claude launch flag row, gate alerts from a keep-alive ping, the third screenshot, or the no-limit tooltip. The remedy is a description correction applied after the fix commit is pushed; no application behavior changes.

### Requirements

1. Verification step 1, which launches `harness claude --keep-alive 1 --keep-alive-limit 10`, must not expect an auto-resume icon before the heart-pulse icon, because a Claude launch carries no auto-resume flag.
2. Each no-unread-badge claim for a keep-alive reply must be qualified to a reply that plainly finishes, and must state that a permission gate a keep-alive prompt leads to alerts as an ordinary gate would.
3. The caption for the third screenshot must not claim a tooltip that `product/screenshots/2725/keep-alive-flag-row.png` does not show.
4. The tooltip sentence in the What section must cover the no-limit form: the limit appears only when a limit was given, and a launch with only an interval shows no limit clause.

### Design decisions

- Correct only the sentences and caption the recorded entry names, preserving every other paragraph of the pull request description exactly, and leave the title untouched.
- Phrase the step 1 expectation around the Claude launch actually described: the plain heart-pulse icon appears in the metadata bar with no auto-resume icon before it on that launch, rather than naming a different predecessor icon.
- Qualify the badge claim with the plain-finish and gate cases the code and spec already distinguish, without claiming a parked capture alerts.
- Remove only the tooltip claim from the screenshot alt text, keeping the code citation for the composed tooltip text that follows the image.
- State the no-limit tooltip by its rule, and give its form, so a reader launching with only `--keep-alive` does not expect a limit clause.

### Preserved behavior

1. Busy decisions inside a keep-alive turn must keep deciding gate and parked captures exactly as today, with no keep-alive marker; the representative existing test is `decides gate and parked captures inside a keep-alive turn exactly as today, with no marker` in `src/harness/busy-status.test.ts`, and the description must not imply that behavior changes.
2. The keep-alive tooltip must keep composing the interval always and the limit only when present in every state; the representative existing test is the parameterized `reads %s with limit %s as its exact tooltip` cases in `web/src/harness/keep-alive-label.test.ts`.
3. The metadata flag order must keep placing the keep-alive flag after the auto-resume flag when that flag is present and before the browser flag; the representative existing test is `sits directly after the auto-resume flag and before the browser flag` in `src/tab/view.test.ts`.

### Assumptions

1. `src/harness/command-parse.ts:174` sets `autoResume` from `supportsHarnessAutoResume(name)`, and `src/harness/auto-resume.ts:176` defines `RESUME_TABLE` with only `codex` and `opencode`, so a Claude launch has `autoResume` false.
2. `src/tab/view-flags.ts:41` returns no flag when `tab.autoResume` is false, and `src/tab/view-flags.ts:17` orders `keepAliveFlag` after that empty auto-resume slot.
3. `src/harness/busy-status.ts:85` takes the parked or permission-gate branch before the quiet keep-alive ready decision, and `src/harness/busy-status.ts:90` decides an unanswered gate with `unread` and no `keepUnread` marker.
4. `web/src/harness/keep-alive-label.ts:10` builds the limit suffix only when `limitMinutes` is present.
5. `product/screenshots/2725/keep-alive-flag-row.png` shows only the metadata strip with the cwd text and flag icons and no tooltip text or tooltip box.

### Existing functionality

1. `parseHarnessFlags` in `src/harness/command-parse.ts:150` is the launch parser whose `supportsHarnessAutoResume(name)` check settles assumption 1 for any harness name.
2. `BusyTracker.observe` in `src/harness/busy-status.ts:66` is the decision the badge and gate wording describes, including its gate branch at `src/harness/busy-status.ts:85`.
3. `keepAliveLabel` in `web/src/harness/keep-alive-label.ts:8` composes every tooltip form, including the no-limit form its test covers at `web/src/harness/keep-alive-label.test.ts:7`.
4. `tabFlags` in `src/tab/view-flags.ts:17` is the flag order the step 1 expectation must match for a Claude launch.

### Implementation steps

Write the fix plan to the draft folder, rate it, and move it to ready. Implement nothing in application code: the commit for this repair carries the completed plan under `product/plans/complete/` and the drained pull-request backlog skeleton, and it is pushed to `feat/harness-keep-alive` before any description edit. After the push, read the current pull request body, correct only the step 1 expectation, the two no-badge sentences, the third screenshot caption, and the What tooltip sentence as the Requirements state, preserving every other paragraph exactly and leaving change-set statistics and the title out, write the revised body to `./temp/pr-body.md`, and apply it with `gh pr edit` using that body file. Run `$janissary/scripts/run.mjs check-diff` after the plan and backlog edits and confirm the pull request stays open at the pushed head.

### Tests

Documentation-only change with no code changes: no new automated tests, and no test files in the repository `ai/` tree are added. Verify the documents by reading them against the code cited in Assumptions: the revised description sentences against `src/harness/command-parse.ts`, `src/harness/auto-resume.ts`, `src/tab/view-flags.ts`, `src/harness/busy-status.ts`, and `web/src/harness/keep-alive-label.ts`, and the screenshot caption against the image itself. The preserved-behavior tests named above must keep passing under the diff check.

### Out of scope

No application code, test, spec, or help changes; `product/specs/harness.md` and `product/specs/tabs.md` already state the gate, plain-finish, flag-order, and no-limit behaviors correctly. No new screenshot and no tooltip added to the existing image. No edits under `documentation/user-documentation/` or `documentation/developer-documentation/`. No title change, no merge, and no unrelated description paragraphs.

### Verification

Run `$janissary/scripts/run.mjs check-diff` and read the changed plan and backlog files plus the revised pull request body. Confirm each Requirement is met in the body as published, that no other paragraph changed, and that the image at `product/screenshots/2725/keep-alive-flag-row.png` still shows no tooltip while its caption no longer claims one; a caption that still names tooltip text, a step 1 that still expects an auto-resume icon on the Claude launch, an unqualified no-badge sentence, or a tooltip sentence without the no-limit form each show the edit is incomplete.
