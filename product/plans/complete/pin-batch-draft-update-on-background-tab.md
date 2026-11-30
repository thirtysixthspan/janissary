# Pin that a batch draft update on a background tab notifies nothing and badges nothing

**Complexity: 1/10** — ~7 added test lines, 0 production files, 2 requirements, 1 scenario (p=3.06)

## Goal

The test "records no notification and no unread badge when a batch draft is updated" in `src/controller/create-managers.test.ts` makes the batch's tab the active tab before the draft update, so its assertions hold whether or not a background-tab draft update notifies or badges the tab. Requirement 34 of the source plan (`product/plans/complete/let-one-question-call-ask-several-questions-at-once.md`) says a draft update records no notification and no unread badge, and the case that matters is the background tab, because a notification or badge there would reach the human on every Next or Back. This plan changes that test so the batch's tab is a background tab when the draft update arrives, so a regression that notifies or badges on draft update fails it.

## Requirements

1. A batch draft update on a background tab records no new notification in the feed. The source is Requirement 34, "A draft update records no notification and no unread badge."
2. A batch draft update on a background tab does not raise the tab's unread badge. The source is Requirement 34, quoted above.

## Design decisions

- The test keeps the batch's tab in the background for the whole of the draft update, so the production path under test is the background-tab path. The active tab is a different tab (`janus`), set before the batch registers on `bob`.
- Registration on the background tab is expected to notify once and badge the tab, as the existing test "records one notification and one unread badge when a batch becomes pending for a background tab" already pins. The new test records the feed and badge state after registration, then clears the badge, so the draft update starts from a known no-badge state. Without the clear, a regression that re-raises the badge would leave it already set and go undetected.
- Only the one test changes. No production code changes.

## Preserved behavior

1. Registering a batch on a background tab still records exactly one "Question from bob" notification and marks the tab unread. The negative assertion is that a second notification is not recorded and that the active tab is not marked unread. Pinned by the existing test "records one notification and one unread badge when a batch becomes pending for a background tab" in `src/controller/create-managers.test.ts`, which is not edited.

## Assumptions

1. `src/questions.ts:100` calls `this.onChange(tab, undefined, 'draft')` from `updateDraft`, so the wiring callback receives no pending view and the reason `'draft'`.
2. `src/controller/create-managers.ts:62` contains `if (reason === 'draft') return;`, which is the production guard that keeps a draft update from notifying or badging.
3. `src/tab/manager.ts:156` defines `clearUnread(label: string): void`, which the test can call to clear a badge without changing the active tab.

## Existing functionality

1. `src/controller/create-managers.ts:60-66`, the `managers.questions = new Questions((label, pending, reason) => { ... })` callback, which already routes registration to `notify` and `markUnreadQuestion`.
2. `src/tab/manager.ts:156`, `clearUnread(label)`, which clears a tab's unread badge through `clearUnreadTab`.
3. `src/controller/create-managers.test.ts`, the helpers `batchRequest`, `feedText`, `makeController`, and `seedTestTab`, already defined at the top of the `createManagers question-pending wiring` describe.

## Implementation steps

1. Edit the test "records no notification and no unread badge when a batch draft is updated" in `src/controller/create-managers.test.ts`, inside the existing `createManagers question-pending wiring` describe. Rename it to say the draft update is on a background tab. Make `janus` the active tab before registering the batch on `bob`. After registration, call `clearUnread('bob')`, record the feed text and assert it contains exactly one "Question from bob", and assert `bob` is not unread. Then call `updateDraft`, and assert the feed text equals the recorded text and `bob` is still not unread.
2. No production file changes. Run `$janissary/scripts/run.mjs check-diff` after the edit; it must pass.

## User interface

None. The change is confined to a unit test; no surface the user sees or operates changes.

## Tests

- `src/controller/create-managers.test.ts`: the renamed test above covers Requirements 1 and 2. The other tests in the file are unchanged.
- Detection: with `src/controller/create-managers.ts:63` temporarily changed so a draft update counts as visible (`const visible = pending !== undefined || reason === 'draft';`), the renamed test must fail on the feed-text assertion, and the production file is then restored so `git diff` shows no change to it.

## Out of scope

- Any production change to the question callback or to `Questions.updateDraft`.
- Changing the other tests in `create-managers.test.ts`, or the other backlog entry in `product/backlog/pull-request.md` about `src/commands.test.ts`.
- Adding a spec change, since no user-visible behavior changes.

## Verification

Run `$janissary/scripts/run.mjs check-diff` and confirm it passes.

Manual check: apply the temporary production change above in `src/controller/create-managers.ts`, run `npx vitest run src/controller/create-managers.test.ts -t "batch draft is updated"`, and confirm the test fails with a received feed of `Question from bob (2 times)`. Then revert that production file with `git checkout -- src/controller/create-managers.ts`, and confirm `git diff -- src/controller/create-managers.ts` prints nothing. A failure of that test with the change in place, and a pass with it reverted, shows the test detects the regression.
