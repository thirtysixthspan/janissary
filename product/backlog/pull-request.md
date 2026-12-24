<!-- This file is for maintaining work items tied to a pull request and lives on a pull request's own branch while that pull request is open. It should be empty on master, holding no more than this comment and the heading. Accepts Problem Items, Change Items, and Work Items; format: ai/guidelines/backlog.md. -->

# pull-request

* The new keep-alive state machine has no comments explaining its invariants, unlike the neighboring harness state machines that document theirs.
Severity: 2/10, Risk: 2/10
src/harness/keep-alive.ts contains no comment lines at all, while the neighboring stateful harness modules document their invariants in place — the class rationale in src/harness/busy-status.ts, the lease and generation rules in src/harness/write-boundary.ts, and the header and field comments throughout src/harness/keep-alive-keys.ts and src/harness/keep-alive-setting.ts in the same addition. Nothing in the module states why a send attempt tracks ownEventConsumed and superseded separately from the submitted callback, why awaitingSentAt is cleared when a busy stretch starts, what the never-cleared ready latch licenses a bare Enter to count as, or why committedBusy starts true and turnKind starts real. src/harness/keep-alive.test.ts pins the resulting sequences extensively, but no test or comment states the rationale a maintainer needs to change tick, endTurn, or finishAttempt safely.
The next change to this module must reverse-engineer each invariant from the test sequences; a plausible simplification that drops the own-event check, clears the ready latch, or reorders the drop window breaks turn classification or suppression silently, with the failure surfacing only as a wrong keep-alive send or badge.


* The draft parser's string-escape branch is never exercised by any case.
Severity: 5/10, Risk: 3/10
This misses *Rejects a wrong implementation* and *Covers error and empty cases*. In `src/harness/keep-alive.test.ts`, "changes nothing for complete escape sequences, including one split across chunks" covers CSI, SS3, focus, and mouse sequences, and other cases cover split CSI paste markers and a lone trailing escape, but no case sends a DCS/SOS/PM/APC string escape (ESC P, ESC X, ESC ^, or ESC _). In `src/harness/keep-alive-keys.ts`, `parseEscape` dispatches those four second bytes to `parseStringEscape`, which consumes through a BEL or ESC-backslash terminator and carries an unterminated sequence in `pendingEscape`; treating them as generic two-character escapes instead would draft the payload characters, and every case in the file would still pass.
A terminal that answers queries with DCS string escapes into the input stream would leave a phantom draft set, holding every due keep-alive prompt until it paused, even though the user typed nothing.


* A bare line-feed is never tested as an Enter by the draft parser.
Severity: 4/10, Risk: 3/10
This misses *Covers boundaries* and *Rejects a wrong implementation*. In `src/harness/keep-alive.test.ts`, the Enter cases use a carriage return ("reports no content before a bare Enter" and "drafts typed text and releases it on Enter, reporting the content before that Enter"), a line-feed inside a paste is content, and "counts a same-chunk carriage-return/line-feed pair as one Enter and ends the draft" consumes the line-feed through the pair-skip, so no case sends a bare line-feed outside a paste. In `src/harness/keep-alive-keys.ts`, `advancePlainCharacter` enters on carriage return or line-feed; an implementation entering only on carriage return passes every case today, yet typed text followed by a bare line-feed alone should report Enter with content before it and clear the draft.
A submission whose Enter arrives as a bare line-feed would never be counted, so the countdown would not start from that turn even though the user sent content.


* The ready latch is pinned only for parked facts, never isolatedly for gate or usage-limit facts.
Severity: 4/10, Risk: 2/10
This misses *Covers error and empty cases* and *Rejects a wrong implementation*. In `src/harness/keep-alive.test.ts`, "does not start on a parked fact alone, and a parked fact sets the ready latch for a bare Enter" isolates the parked disjunct of the latch in `src/harness/keep-alive.ts` (`facts.gate || facts.parked || facts.usageLimit` in `onCapture`), but the gate and usage-limit cases ("starts the countdown from waiting on a gate or usage-limit fact after a counted submission while not busy") first feed `onCommittedBusy(false)`, which sets the latch itself, before the bare Enter that gets counted. A gate fact followed by cleared facts and a bare Enter, and a usage-limit fact followed by a bare Enter, should each latch readiness so the Enter counts and the following not-busy feed activates the countdown; dropping either disjunct passes every case today.
A bare Enter submitted after a gate or usage-limit screen clears would not be counted, so that turn would not start the countdown until a later typed submission happened to count.


* The reset of the other-submission flag at a second send is never pinned by a classification assertion.
Severity: 6/10, Risk: 4/10
This misses *Rejects a wrong implementation* and *Covers boundaries*. In `src/harness/keep-alive.test.ts`, "makes the stretch real from its first capture when another submission lands between send and busy" pins `otherSubmissionSinceOwn` for a first send, and "drops a sent prompt with no busy stretch, clears its pending classification, and a late real turn restarts a paused countdown" sends a second prompt after a restart without asserting its classification. In `src/harness/keep-alive.ts`, `trySend` resets `otherSubmissionSinceOwn` before each send and `onCommittedBusy` classifies a busy flip as keep-alive only when `awaitingSentAt` is set and that flag is clear; after a first stretch made real by another submission, a second send followed by its busy flip should classify as keep-alive again, but without the reset it would stay real, and no case asserts `isKeepAliveTurn()` for a second stretch.
Every keep-alive response after an intervening real submission during an earlier ping stretch would be misclassified as a real turn at its first busy capture, defeating the own-submission classification for every ping after the first intervening submission.
