# Pin invalid preceding and trailing holds at timeline construction

**Complexity: 1/10** — 0 added production lines, 0 production files edited, 2 requirements, 1 scenario (p=2.61)

## Goal

A hand-built passage carrying an invalid hold must fail when the timeline is constructed instead of silently scheduling clips at backwards or nonsensical offsets. `createTimeline` already validates each clip's preceding hold and each passage's trailing hold through one shared helper, but no construction case passes an invalid hold of either kind, so removing that validation passes every existing test. Adding the discriminating construction case pins the promised failure — a throw naming the offending hold — for both hold positions, with no production change.

## Requirements

1. A passage whose clip preceding hold is negative, NaN, infinite or not a number fails at `createTimeline` construction with an error naming that passage's clip hold, before any clip is scheduled. (Backlog entry: "No timeline construction case passes an invalid preceding or trailing hold, so the hold validation at construction is never discriminated.")
2. A passage whose trailing hold is negative, NaN, infinite or not a number fails at `createTimeline` construction with an error naming that passage's trailing hold, before any clip is scheduled. (Same backlog entry.)

## Design decisions

- Add the discriminating case to the construction cluster in `scripts/demo-video/timeline.test.mjs` beside the invalid-duration case, rather than changing `scripts/demo-video/timeline.mjs`: its shared hold helper already rejects a non-number, non-finite or negative value for both hold positions with a passage-labelled message, and returns a zero hold only for an omitted value, so the requirements are met by pinning that behavior. This links both requirements to the existing construction validation.
- Pass a negative value, NaN, Infinity and a non-number string as the preceding hold in one passage and as the trailing hold in another, asserting the passage-labelled clip-hold and trailing-hold messages respectively. Each input sits on a different side of the validation — below zero, not finite in each NaN and infinite form, and not a number at all — so a construction that skipped the validation, checked only one side of it, or coerced a numeric string would fail the case. This links the requirements to *Covers error and empty cases* and *Checks which error*.
- Record the behavior in the timing section of `product/specs/demo-videos.md`, because that section states how holds affect a recorded demo's timing and does not yet state that an invalid hold fails at construction. This links requirement 1 and requirement 2 to the spec that already carries the past-the-end speaking rule.

## Preserved behavior

1. Valid holds still schedule exactly as before — a zero preceding hold starts its clip at once, a positive preceding hold spaces clips by that hold, and a positive trailing hold delays the next passage — guarded by the existing 'spaces a passage with an inner hold by exactly that hold', 'delays the return of say and the first clip by a leading passage hold' and 'extends the scheduled end by a trailing passage hold that the next say waits out' tests; the regression they must never allow is the new case being satisfied by rejecting valid holds or by changing the scheduled offsets.
2. A standalone `hold()` call still rejects zero, negative and non-finite lengths before anything is scheduled, guarded by the existing 'fails on zero, negative and non-finite holds before anything is scheduled' test; the regression it must never allow is the construction case being satisfied by weakening or removing the separate standalone-hold validation.
3. The other construction failures still fire — an empty passage list, a passage with no clips, a duration-count mismatch, a non-positive or non-finite duration, and a clock missing either half — guarded by the existing construction tests in `scripts/demo-video/timeline.test.mjs`; the regression they must never allow is an invalid hold being reported as, or masking, one of those failures.

## Assumptions

1. `scripts/demo-video/timeline.mjs:10` settles that the shared hold validation rejects every non-number, non-finite or negative value, in `"if (typeof value !== 'number' || !Number.isFinite(value) || value < 0) {"`.
2. `scripts/demo-video/timeline.mjs:9` settles that an omitted hold is the one accepted non-finite-shaped input, in `"if (value === undefined) return 0;"`.
3. `scripts/demo-video/timeline.mjs:38` settles that a clip's preceding hold is validated at construction under its passage's clip-hold label, in `"precedingHoldMs: holdMilliseconds("` with `"passage ${passageIndex + 1} clip hold"` at line 40.
4. `scripts/demo-video/timeline.mjs:45` settles that a passage's trailing hold is validated at construction under its trailing-hold label, in `"trailingHoldMs: holdMilliseconds("` with `"passage ${passageIndex + 1} trailing hold"` at line 47.
5. `scripts/demo-video/timeline.mjs:11` settles that the failure is a thrown error naming the labelled hold, in ``"throw new Error(`${label} must be a finite number of seconds above zero`);"``.

## Existing functionality

1. `scripts/demo-video/timeline.mjs:8` `holdMilliseconds` is the single validation both hold positions share at construction; pin it unchanged through both call sites.
2. `scripts/demo-video/timeline.test.mjs:47` 'fails on a non-positive or non-finite duration' is the neighboring construction case listing each invalid input with its labelled message; add the invalid-hold case beside it in the same style.
3. `scripts/demo-video/timeline.test.mjs:195` 'fails on zero, negative and non-finite holds before anything is scheduled' pins the separate standalone `hold()` validation, which stays unchanged.
4. `product/specs/demo-videos.md:43` is the timing section stating when each passage begins, how holds delay speech and when the recording ends; add the construction failure there.

## Implementation steps

1. In `scripts/demo-video/timeline.test.mjs`, add the construction case named in the Tests section to the `createTimeline construction` cluster, after the invalid-duration case. Build command: `$janissary/scripts/run.mjs check-diff`.
2. In `product/specs/demo-videos.md`, add one sentence to the timing section stating that a passage with a negative, non-finite or non-number preceding or trailing hold fails at construction with an error naming that hold instead of scheduling clips at a wrong offset. Build command: `$janissary/scripts/run.mjs check-diff`.

Each step is green alone: the case passes against the validation already in the timeline module, and the spec sentence then records the behavior the case pins.

## Tests

- `scripts/demo-video/timeline.test.mjs`: 'fails on an invalid preceding or trailing hold at construction' — construction throws the passage-labelled clip-hold error for a preceding hold of -1, NaN, Infinity and the string '1', and the passage-labelled trailing-hold error for a trailing hold of -1, NaN, Infinity and the string '1', each with a matching clip-duration count so the hold validation is the failure under test (requirements 1 and 2, *Covers error and empty cases*, *Covers boundaries* and *Checks which error*); a construction that skipped or narrowed the hold validation would schedule or coerce these holds instead of throwing.
- The preserved-behavior tests named above must keep passing unchanged.

## Out of scope

- Any change to `scripts/demo-video/timeline.mjs`: the shared hold validation already rejects the invalid inputs for both positions.
- The remaining pull-request backlog entries, which stay in `product/backlog/pull-request.md` untouched; this fix removes only the invalid-hold entry it resolves.
- Help pages and the user and developer documentation trees: no command, flag or key binding changes, and neither tree is edited by this fix.

## Verification

1. Run `$janissary/scripts/run.mjs check-diff`.
2. Mutation check: temporarily disable the hold validation in `holdMilliseconds`, run `npm --silent run check:diff -- --quiet`, and confirm the new construction case fails while the preserved tests still pass; restore the validation and confirm the check is green again and the production file is unchanged. The change is incomplete if a construction with an invalid preceding or trailing hold succeeds or throws an error naming a different hold.
