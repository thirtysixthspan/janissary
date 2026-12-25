<!-- This file is for maintaining work items tied to a pull request and lives on a pull request's own branch while that pull request is open. It should be empty on master, holding no more than this comment and the heading. Accepts Problem Items, Change Items, and Work Items; format: ai/guidelines/backlog.md. -->

# pull-request

* No timeline construction case passes an invalid preceding or trailing hold, so the hold validation at construction is never discriminated.
Severity: 3/10, Risk: 2/10
This misses *Covers error and empty cases*: `holdMilliseconds` in `scripts/demo-video/timeline.mjs` rejects a non-number, non-finite or negative `precedingHold` or `trailingHold` at construction with passage-labelled messages, returning 0 only for undefined. In `scripts/demo-video/timeline.test.mjs` the construction cases pin an empty passage list, a passage with no clips, duration-count mismatches on both sides, and zero, negative, NaN and Infinity clip durations, and the hold-timing case pins zero, negative, NaN and Infinity standalone `hold()` calls; but every clip and passage fixture passes a valid hold (0, 1, 1.5, 2 or 3 seconds), so no case passes a negative, NaN, infinite or non-number preceding or trailing hold, whose promised result is a construction throw naming that hold. Removing the hold validation passes every case.
A hand-built passage with a negative or non-finite hold would silently schedule clips at backwards or nonsensical offsets instead of failing at construction, mis-timing the take with no error pointing at the bad hold.


* No say case calls the passage number equal to the expected one past the last passage, so the out-of-range boundary at the expected value is never discriminated.
Severity: 3/10, Risk: 2/10
This misses *Covers boundaries*: `say` in `scripts/demo-video/timeline.mjs` checks the integer and expected-passage conditions before reading the passage at `normalized[passageNumber - 1]`, so a number equal to `expectedPassage` when all passages are spoken indexes one past the normalized array. In `scripts/demo-video/timeline.test.mjs`, 'fails out-of-range and non-integer passage numbers before waiting' calls `say(0)` and `say(3)` while passage 1 is expected (both rejected by the expected check, with the clock reading and snapshot asserted unchanged), and the order cases repeat or skip within range; no case speaks every passage and then calls `say` with the next number, whose promised result by the pattern of those cases is a clean expected-passage rejection with the snapshot unchanged and `finish` still reporting the completed take. The current code instead reads the clock and dereferences the missing passage, so removing any range guard at that boundary passes every case.
A driver that calls `say` once too many gets an opaque TypeError from dereferencing a missing passage instead of the expected-passage error every other out-of-order call produces, after the take is otherwise complete.


* No openSession case passes an empty or non-string ready selector, so the selector validation before connecting is never discriminated.
Severity: 3/10, Risk: 2/10
This misses *Covers error and empty cases*: `resolveReady` in `scripts/e2e/session.mjs` accepts a selector readiness only when `ready.selector` is a non-empty string, throwing a TypeError before `openSession` connects, while a load readiness must be exactly `load`. In `scripts/e2e/session.test.mjs` the invalid-ready `it.each` rows pin both-targets and neither-target (exactly-one message), an unknown load state, and zero and negative timeouts, each asserting no connect or new-context calls, and the valid selector cases use `.ready-marker` and the default `.tabstrip`; no row passes `selector: ''` or a non-string selector, whose promised result is the selector TypeError with no connect calls. Deleting the selector check passes every case, with the failure surfacing only later inside the browser wait.
An empty selector from caller logic would connect, open a context and page and navigate before failing with the browser library's own error, leaking the opened session instead of failing fast before connecting with the pinned message.

