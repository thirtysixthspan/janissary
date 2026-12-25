# Reject speaking a passage number past the last passage

**Complexity: 1/10** — 3 added production lines in 1 production file, 2 requirements and 1 scenario (p=3.21)

## Goal

Speaking a passage number past the last passage must fail with the timeline's named errors instead of crashing with a raw TypeError. `createTimeline`'s `say` already rejects a finished timeline, a non-integer number and any number other than the expected passage, but once the last passage has been spoken the expected number itself is past the end of the normalized passages, so it dereferences undefined while reading that passage's clips. Bounding the expected number by the passage count before the passage is read makes a driver that speaks one passage too many get a clear out-of-range error before any waiting, with the completed take left intact for `finish`.

## Requirements

1. A `say` call whose number is the expected passage but past the last passage fails with a named out-of-range error, not a TypeError from dereferencing a missing passage, and it fails before any waiting, before the clock is read, and without setting time zero or advancing the expected passage. (Backlog entry: "Speaking a passage number past the last passage crashes with a raw TypeError instead of the timeline's named errors, because that is the one passage-number variant without a range check.")
2. The failed past-the-end call leaves the take as it was: the snapshot is unchanged and `finish()` still succeeds afterwards, reporting the completed take exactly as it would have without the extra call.

## Design decisions

- Add the range check to `say` in `scripts/demo-video/timeline.mjs` after the finished, integer and expected-passage checks and before the normalized passage is read or the clock is read, throwing a plain named error naming the passage as out of range. Placing it after the expected check keeps every mismatched number on the existing expected-passage error, and placing it before the passage read and the clock reading keeps the failure before waiting and state change, as the other order failures already behave.
- Use a plain `Error` for the out-of-range failure, matching the expected-passage, finished and hold errors, rather than the `TypeError` reserved for a non-integer passage number, so the failure is told apart from both the integer failure and the raw undefined-dereference crash.
- Add the regression case to the passage-order cluster in `scripts/demo-video/timeline.test.mjs` beside 'fails out-of-range and non-integer passage numbers before waiting', driving a one-passage timeline with the existing fake clock: speak passage 1, then speak passage 2 and assert the named error, the unchanged clock reading and call count, and the unchanged snapshot, then assert `finish()` still reports the completed take. This pins both requirements in one scenario whose expected offsets and reading are worked out by hand from the fake clock.
- Record the behaviour in the timing section of `product/specs/demo-videos.md`, because that section states the speaking order the timeline enforces and gains the past-the-end failure it does not yet state.

## Preserved behavior

1. A number other than the expected passage still fails with the expected-passage error before waiting, guarded by the existing 'fails out-of-range and non-integer passage numbers before waiting' test; the regression it must never allow is a mismatched number reaching the new range check and reporting out of range instead of the passage that was expected, or a past-the-end expected number falling through to the expected check.
2. A skipped, repeated or reordered in-range number still fails without advancing the expected passage, guarded by the existing 'fails a skipped first passage without setting time zero or advancing, then accepts passage 1' and 'fails a repeat and a reordering without advancing the expected passage' tests; the regression it must never allow is the range check changing which in-range order failures are accepted or how the counter advances.
3. A non-integer number still fails with the integer TypeError, and speaking after `finish` still fails with the finished error, guarded by the same out-of-range test and by 'repeats the first result on a second finish and fails say and hold after finish'; the regression it must never allow is the new check running before either of those earlier checks.
4. A completed take still finishes with its scheduled clips, guarded by the existing say-timing and finish tests; the regression it must never allow is an extra past-the-end call corrupting the recorded clips or the scheduled end before it fails.

## Assumptions

1. `scripts/demo-video/timeline.mjs:75` settles that a finished timeline is rejected first, in `"if (finished) throw new Error('cannot say after finish');"`.
2. `scripts/demo-video/timeline.mjs:76` settles that a non-integer passage number is rejected next with a TypeError, in `"if (!Number.isSafeInteger(passageNumber)) {"`.
3. `scripts/demo-video/timeline.mjs:79` settles that a number other than the expected passage is rejected with the expected-passage error, in `"if (passageNumber !== expectedPassage) {"`.
4. `scripts/demo-video/timeline.mjs:82` settles that the passage is read from the normalized list by number immediately after those checks, in `"const passage = normalized[passageNumber - 1];"`, with no bound against the passage count.
5. `scripts/demo-video/timeline.mjs:88` settles that the missing passage is dereferenced when its clips are read, in `"for (const clip of passage.clips) {"`.
6. `scripts/demo-video/timeline.mjs:125` settles that `finish` already treats an expected passage past the normalized length as all passages spoken, in `"if (expectedPassage <= normalized.length) {"`.

## Existing functionality

1. `scripts/demo-video/timeline.mjs:74` `say` owns the finished, integer and expected-passage validation before any waiting; add the range bound there so it shares the same before-waiting failure shape.
2. `scripts/demo-video/timeline.mjs:66` `expectedPassage` starts at 1 and advances only on a successful `say` at `scripts/demo-video/timeline.mjs:99`, so after the last passage it holds exactly the first past-the-end number the new check must reject.
3. `scripts/demo-video/timeline.test.mjs:247` 'fails out-of-range and non-integer passage numbers before waiting' pins the expected and integer errors with the clock reading unchanged; add the past-the-end case beside it through the same fake clock, extending its assertions with the clock call count and the still-successful `finish`.
4. `product/specs/demo-videos.md:43` is the timing section stating when each passage begins and when the recording ends; add the past-the-end failure there.

## Implementation steps

1. In `scripts/demo-video/timeline.mjs`, bound the passage number by the normalized passage count in `say`, after the expected-passage check and before the passage or the clock is read, throwing the named out-of-range error for a number past the last passage. Build command: `$janissary/scripts/run.mjs check-diff`.
2. In `scripts/demo-video/timeline.test.mjs`, add the past-the-end case named in the Tests section to the passage-order cluster. Build command: `$janissary/scripts/run.mjs check-diff`.
3. In `product/specs/demo-videos.md`, add one sentence to the timing section stating that speaking a passage number past the last passage fails with a named error before any waiting and leaves the completed take unchanged, so `finish` still reports it. Build command: `$janissary/scripts/run.mjs check-diff`.

## Tests

- `scripts/demo-video/timeline.test.mjs`: 'fails a passage number past the last passage with a named error and still finishes' — on a one-passage timeline with a fake clock, `say(1)` succeeds, then `say(2)` rejects with the out-of-range error while the clock reading, the clock call count and the snapshot are unchanged, and `finish()` still returns the completed take (requirements 1 and 2, *Covers boundaries* and *Checks which error*); without the range bound this case fails with the raw TypeError reading the missing passage's clips, and counting a clock read before the check fails the call-count assertion.
- The preserved-behavior tests named above must keep passing unchanged.

## Out of scope

- The remaining pull-request backlog entries, including the separate missing-coverage entries for construction holds and for this same boundary as a test gap, which stay in `product/backlog/pull-request.md` untouched; this fix removes only the first entry, whose demanded remedy is the range check itself.
- Any change to `hold`, `finish` or `snapshot` behaviour, to the expected-passage or integer errors, or to timing offsets for spoken passages.
- Help pages and the user and developer documentation trees: no command, flag or key binding changes, and neither tree is edited by this fix.

## Verification

1. Run `$janissary/scripts/run.mjs check-diff`.
2. Mutation check: temporarily remove the new range bound from `say`, run `npm --silent run check:diff -- --quiet`, and confirm the new past-the-end case fails with the raw TypeError while the preserved tests still pass; restore the bound and confirm the check is green again. The change is incomplete if a past-the-end `say` throws a TypeError, reads the clock, waits, changes the snapshot, or stops `finish` reporting the completed take.
