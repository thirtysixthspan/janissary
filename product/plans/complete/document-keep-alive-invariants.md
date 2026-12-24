# Document the keep-alive state machine's invariants

**Complexity: 4/10** — ~96 added comment lines, 1 file edited, 8 requirements, 7 pinned scenarios (p=5.18)

## Goal

`src/harness/keep-alive.ts` is a state machine whose correctness rests on invariants that live only in `src/harness/keep-alive.test.ts` sequences. A maintainer changing `tick`, `endTurn`, or `finishAttempt` must reverse-engineer why a send attempt tracks its own submission separately from the submitted callback, why the sent timestamp is cleared when a busy stretch starts, what the never-cleared ready latch licenses, and why the initial busy and turn-kind values are what they are — and a plausible simplification (dropping the own-event check, clearing the latch, reordering the drop window) breaks turn classification or suppression silently, surfacing only as a wrong keep-alive send or badge. This fix adds comments in the style of the neighboring harness state machines (`src/harness/busy-status.ts`, `src/harness/write-boundary.ts`, `src/harness/keep-alive-keys.ts`, `src/harness/keep-alive-setting.ts`) stating each invariant where it is enforced. It changes no behavior.

## Requirements

1. A header comment states what `createKeepAlive` owns — the prompt, the countdown, when a due prompt may be sent, held, dropped, or ended by the limit, and how a busy stretch is classified — and names its inputs: the committed busy feeds and capture facts it is handed, the `human-input` and `prompt-submitted` bus events, and the state callback.
2. The send-attempt fields are explained separately from the submitted callback: `ownEventConsumed` records that this attempt's own `prompt-submitted` event arrived, `superseded` records that the attempt outlived its drop window, and `finishAttempt` arms the awaiting classification only when the attempt is still current, not superseded, submitted, and its own event was consumed. A true submitted callback with no own event does not count as this module's submission.
3. `awaitingSentAt` is explained as the pending classification consumed exactly once: setting it in `finishAttempt` is what lets the next busy flip classify that stretch keep-alive (when no other submission intervened), clearing it at that flip prevents a later stretch from inheriting it, and clearing it when the one-minute sent-but-no-busy drop fires makes a late stretch real.
4. `otherSubmissionSinceOwn` is explained as the per-attempt reset in `trySend` and the intervening-submission record: a counted submission between send and busy makes the stretch real from its first capture, and one during a keep-alive stretch reclassifies it real at once.
5. The ready latch is explained as never cleared once set by a not-busy feed or by a gate, parked, or usage-limit capture fact, and as the condition that — beside content before the Enter — licenses a bare Enter to count as a submission, so a bare Enter before any readiness evidence (a startup dialog dismissal) does not.
6. The initial values are explained: `committedBusy` starts true so the harness's startup stretch is in progress before any feed and its first ending is a busy-to-ready edge rather than a repeat feed, and `turnKind` starts `'real'` for that startup stretch while `undefined` means no stretch is in progress between a ready edge and the next busy flip.
7. The tick ordering is explained: the limit wins over a due send, an awaiting sent prompt drops to paused strictly after one minute with its pending classification cleared, an unsent due prompt drops strictly after one minute and supersedes a still-pending attempt so its late completion arms nothing, and a send is attempted only at or after the due time with no pending attempt and nothing blocking, with a refused, dropped, or thrown write leaving the attempt cleared and the due time standing for a retry on a later tick inside the same window.
8. `endTurn` and the waiting-state activation are explained: a real turn ending with a counted submission starts the countdown from `waiting`, an active countdown re-arms on any turn end, only a real turn reactivates from `paused`, and a gate or usage-limit capture while counted and not busy starts the countdown from `waiting` because that capture is the harness having stopped without a busy-to-ready edge — while a parked fact alone does not.

## Design decisions

- Comments sit at the invariant they explain, in the neighboring modules' manner: a module header for ownership, field comments on the state variables whose initial values and clearing rules carry meaning, and comments inside `finishAttempt`, `trySend`, `tick`, `endTurn`, `onCapture`, `onCommittedBusy`, and the two bus subscriptions. No separate documentation file is created, and no comment restates the next line of code.
- The own-event rule is stated as a pairing between the two signals `typeIntoHarness` delivers: it raises `prompt-submitted` only when the delayed Enter was written, before it invokes the submitted callback, so the module requires both the event it consumed as its own and the callback's `true` before it believes a send landed. Either signal alone is not proof the prompt was submitted.
- The drop window is stated as an ordering rule, not just a duration: tick checks the limit first, then the awaiting-sent drop, then the unsent-due drop, then the blocked and due checks, so a comment that named only the minute would license moving a check across another.
- No code line changes. The diff is comments only, which keeps the change reviewable against the test sequences that pin each statement and leaves every sequence's result untouched.
- No spec or help change: `product/specs/harness.md` already describes the user-visible keep-alive behavior these comments explain internally, and no command, flag, or key binding changes.

## Preserved behavior

1. A bare Enter before the ready latch does not count, typed text plus Enter does, and a bare Enter after the latch counts, so dismissing a startup dialog never starts the countdown. Pinned by `src/harness/keep-alive.test.ts` "does not count a bare Enter before the ready latch, but counts typed text plus Enter before it" and "counts a bare Enter after the ready latch is set by a not-busy feed".
2. A sent prompt whose own `prompt-submitted` event never arrives is not classified as this module's submission even when the submitted callback reports true, so the following stretch stays real and readable. Pinned by `src/harness/keep-alive.test.ts` "does not treat a true submitted callback with no own prompt-submitted event as its own submission".
3. Classification is consumed at the busy flip: true through a keep-alive stretch, false before its busy flip and between stretches, and cleared so a prompt dropped for no following busy stretch leaves the next stretch real. Pinned by `src/harness/keep-alive.test.ts` "classifies stretches: false before and between, true through a keep-alive stretch, false for the next unsent stretch" and "drops a sent prompt with no busy stretch, clears its pending classification, and a late real turn restarts a paused countdown".
4. A due prompt is dropped strictly after one minute — still active at exactly one minute — and a still-pending attempt superseded by that drop arms nothing when its write later completes. Pinned by `src/harness/keep-alive.test.ts` "keeps a draft-held prompt active at exactly one minute after due, then pauses with the draft untouched" and "ignores a submitted callback that resolves after its attempt window dropped it to paused".

## Assumptions

1. `src/harness/input.ts:45` `` `if (enterWritten) messageBus.emit('pty', { type: 'prompt-submitted', id: ptyId });` `` — the own event is raised only for a written Enter and before the submitted callback runs, which is the ordering the own-event comment relies on.
2. `src/harness/busy-status.ts:42` `private busy = true;` — the busy tracker also starts busy, the precedent for `committedBusy` starting true.
3. `src/harness/keep-alive.ts:148` `if (advance.enterOccurred && (advance.contentBeforeEnter || ready)) recordCountedSubmission();` — the latch's only licensing site, so its comment is placed with the latch's setters and this consumer in view.
4. `src/harness/keep-alive.ts:69` `if (attempt.superseded || !submitted || !attempt.ownEventConsumed) return;` — the four-way gate in `finishAttempt`, including the attempt-identity check on the line above it.

## Existing functionality

1. The header-comment manner of `src/harness/busy-status.ts:21` `// The busy/ready/unread decision for one harness's capture stream` — ownership and outranking rules stated before the class, which this module's header follows.
2. The lease-and-generation rationale of `src/harness/write-boundary.ts:1` `// One automated prompt writer at a time per PTY` — a state machine explaining which stale completions it refuses, the same shape as the send-attempt supersession rule.
3. The field and function comments throughout `src/harness/keep-alive-setting.ts:25` `// The four keep-alive rules, checked in the order` — the same addition's own precedent for stating ordering rules where they are enforced.
4. The submitted-callback contract of `src/harness/input.ts:39` `const finish = (submitted: boolean, enterWritten = false): void => {` — the other half of the own-event pairing, already documented at its definition and cited rather than repeated.

## Implementation steps

In `src/harness/keep-alive.ts` only, add comments and change no code: a header above `createKeepAlive` covering requirements 1 and 7, field comments on `sendAttempt`'s type, `ready`, `countedSubmission` beside `otherSubmissionSinceOwn`, `committedBusy`, `turnKind`, `awaitingSentAt`, and `dueAt` covering requirements 2 to 6, comments in `recordCountedSubmission`, `finishAttempt`, `trySend`, `tick`, `endTurn`, and `blocked` covering requirements 2, 4, 7, and 8, and comments on the `human-input` and `prompt-submitted` subscriptions and on `onCapture` and `onCommittedBusy` covering requirements 3 to 6 and 8. Each step keeps the file within the 200-line code limit, which excludes comments. After the edits, run `npm --silent run check:diff -- --quiet` and confirm the diff adds comment lines only.

## Tests

None added. This is a comment-only change with no behavior to pin; the existing `src/harness/keep-alive.test.ts` sequences named under Preserved behavior already pin every invariant the comments state, and they must pass unchanged. A test asserting comment text would pin wording, not behavior, and is out of scope.

## Out of scope

- Any change to send, classification, drop, latch, or activation logic, including simplifying a field the comments explain.
- The other entries in `product/backlog/pull-request.md` (draft-parser string escapes, bare line-feed Enter, latch disjuncts, flag reset at a second send).
- Spec, help, and documentation changes: the behavior is already specified in `product/specs/harness.md`, and user and developer documentation is owned by `update-documentation.md`, not by a feature PR or plan.
- Comments in the neighboring modules, which already document their invariants.

## Verification

1. Run `$janissary/scripts/run.mjs check-diff`. It must pass.
2. Read the full diff of `src/harness/keep-alive.ts` and confirm every added line is a comment, then read each new comment against the test named for it under Preserved behavior: the latch comment against the bare-Enter cases, the own-event comment against the no-own-event case, the consumed-classification comment against the classification and drop cases, and the drop comment against the exactly-one-minute and late-callback cases. A comment whose claim its test would not catch, or that the code does not enforce, is the visible failure.
