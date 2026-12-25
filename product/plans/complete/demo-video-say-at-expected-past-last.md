# Pin say at the expected number past the last passage

**Complexity: 1/10** — no production lines changed, 2 requirements and 1 scenario (p=2.61)

## Goal

Speaking every passage and then calling `say` with the next expected number — one past the last passage — must fail with the timeline's named out-of-range error, leaving the completed take unchanged. The recorded entry ("No say case calls the passage number equal to the expected one past the last passage, so the out-of-range boundary at the expected value is never discriminated.") was written before the range guard landed; the one-passage case added with that guard calls the boundary only where passage count and clip count coincide, so a guard bound by the wrong count on a multi-passage, multi-clip take would pass every case while dereferencing a missing passage. Pinning the boundary after every passage of such a take is spoken discriminates the passage-count bound at the expected value itself.

## Requirements

1. On a timeline where every passage has been spoken, a `say` call whose number equals the expected passage (one past the last passage) fails with the named out-of-range error, not a TypeError from dereferencing a missing passage, and it fails before any waiting and before the clock is read. (Backlog entry: "No say case calls the passage number equal to the expected one past the last passage, so the out-of-range boundary at the expected value is never discriminated.")
2. The failed past-the-end call leaves the take as it was: a repeat of the same expected number fails the same way, the snapshot is unchanged, and `finish()` still succeeds afterwards reporting the completed take exactly as it would have without the extra calls.

## Design decisions

- Make no production change: `say` in `scripts/demo-video/timeline.mjs` already checks the integer and expected-passage conditions and then bounds the number by the normalized passage count before reading the passage or the clock, throwing the plain named out-of-range error. The remedy for this entry is the missing discrimination, not new logic, so the production file stays untouched and the fix is verified by mutation below.
- Expect the out-of-range error, not the expected-passage error the entry's evidence guessed from the pattern of mismatched calls: a number equal to the expected passage passes the expected check by construction, so the range bound is the check that must reject it, exactly as the timing spec already states for a number past the last passage.
- Add the case to the passage-order cluster in `scripts/demo-video/timeline.test.mjs` beside the one-passage past-the-end case, driving a two-passage timeline whose first passage holds two clips (three clips over two passages) with the existing fake clock: speak both passages, then call `say` with 3 — the expected number, one past the last passage and below the clip count — twice, asserting the named error, the unchanged clock reading and call count, and the unchanged snapshot, then assert `finish()` still reports the completed take. Because the clip count (3) differs from the passage count (2), a bound against the clip count fails this case while passing the one-passage case, which is the discrimination this entry asks for.
- Clarify the timing section of `product/specs/demo-videos.md` so it states the expected-number-after-completion form of the past-the-end failure explicitly, alongside the general past-the-end sentence already there.

## Preserved behavior

1. A one-passage timeline still fails its expected past-the-end number with the named error and still finishes, guarded by the existing 'fails a passage number past the last passage with a named error and still finishes' test; the regression it must never allow is the new multi-passage case replacing or weakening that single-passage boundary.
2. A number other than the expected passage still fails with the expected-passage error before waiting, and a non-integer still fails with the integer TypeError, guarded by the existing 'fails out-of-range and non-integer passage numbers before waiting' test; the regression it must never allow is a mismatched number reporting out of range instead of the passage that was expected.
3. A skipped, repeated or reordered in-range number still fails without advancing the expected passage, guarded by the existing 'fails a skipped first passage without setting time zero or advancing, then accepts passage 1' and 'fails a repeat and a reordering without advancing the expected passage' tests; the regression it must never allow is the completed-take boundary changing which in-range order failures are accepted.
4. A completed take still finishes with its scheduled clips, guarded by the existing say-timing and finish tests; the regression it must never allow is an extra past-the-end call corrupting the recorded clips, the snapshot or the scheduled end before it fails.

## Assumptions

1. `scripts/demo-video/timeline.mjs:76` settles that a non-integer passage number is rejected with a TypeError before the expected check, in `"if (!Number.isSafeInteger(passageNumber)) {"`.
2. `scripts/demo-video/timeline.mjs:79` settles that a number other than the expected passage is rejected with the expected-passage error, in `"if (passageNumber !== expectedPassage) {"`.
3. `scripts/demo-video/timeline.mjs:82` settles that the expected number is then bounded by the passage count with a plain named error, in `"if (passageNumber > normalized.length) {"` and `"throw new Error(\`passage ${passageNumber} is out of range\`);"`.
4. `scripts/demo-video/timeline.mjs:85` settles that the passage is read only after that bound, in `"const passage = normalized[passageNumber - 1];"`, and the clock is read after it at `scripts/demo-video/timeline.mjs:86`.
5. `scripts/demo-video/timeline.mjs:51` settles that the total clip count is a separate value from the passage count, in `"const clipCount = durationIndex;"`, so a bound against the clip count is a distinct wrong implementation a multi-clip take can expose.
6. `scripts/demo-video/timeline.mjs:102` settles that the expected passage advances only on a successful `say`, in `"expectedPassage += 1;"`, so after the last passage the expected number is exactly one past the last passage.
7. `product/specs/demo-videos.md:45` settles the promised failure, in `"Speaking a passage number past the last passage fails with a named out-of-range error before any waiting, leaving the completed take unchanged so it can still finish."`

## Existing functionality

1. `scripts/demo-video/timeline.mjs:82` `say` already owns the range bound after the expected check and before the passage or clock read; the new case drives that same bound at the expected value on a completed multi-passage take, so no production mechanism is added.
2. `scripts/demo-video/timeline.test.mjs:271` 'fails a passage number past the last passage with a named error and still finishes' pins the boundary on a one-passage, one-clip timeline through the fake clock's call count, reading and snapshot; add the completed multi-passage case beside it through the same fake clock, extending its assertions to a take whose clip count exceeds its passage count.
3. `scripts/demo-video/timeline.test.mjs:258` 'fails out-of-range and non-integer passage numbers before waiting' pins the expected and integer errors while passage 1 is expected; the new case complements it with the number that equals the expected passage only after every passage is spoken.
4. `product/specs/demo-videos.md:45` timing section states the past-the-end failure; clarify that sentence there to name the expected-number form.

## Implementation steps

1. In `scripts/demo-video/timeline.test.mjs`, add the completed-take case named in the Tests section to the passage-order cluster, beside the one-passage past-the-end case, using the existing fake clock and hand-worked literals. Build command: `$janissary/scripts/run.mjs check-diff`.
2. In `product/specs/demo-videos.md`, clarify the timing section's past-the-end sentence to include the expected number after every passage has been spoken. Build command: `$janissary/scripts/run.mjs check-diff`.

## Tests

- `scripts/demo-video/timeline.test.mjs`: 'fails the expected number past the last passage of a completed take and still finishes' — on a two-passage timeline with three clips in all (durations 1000, 500 and 2000 ms, no holds) and a fake clock, `say(1)` and `say(2)` succeed recording clips at 0, 1000 and 1500 with the reading at 1500 ms past the epoch, then `say(3)` rejects twice with the out-of-range error while the clock reading, the clock call count and the snapshot are unchanged, and `finish()` returns the completed take with end offset 3500 (requirements 1 and 2, *Covers boundaries* and *Checks which error*); a bound against the clip count instead of the passage count lets `say(3)` through to dereference the missing passage, and removing the bound fails the same way.
- The preserved-behavior tests named above must keep passing unchanged.

## Out of scope

- The remaining pull-request backlog entry (the openSession ready-selector cases), which stays in `product/backlog/pull-request.md` untouched; this fix removes only the say-boundary entry.
- Any change to production timing logic in `scripts/demo-video/timeline.mjs`, including the existing range bound, the expected-passage and integer errors, and timing offsets for spoken passages.
- Help pages and the user and developer documentation trees: no command, flag or key binding changes, and neither tree is edited by this fix.

## Verification

1. Run `$janissary/scripts/run.mjs check-diff`.
2. Mutation checks, each restored afterwards with the check green again: removing the range bound from `say` fails the new completed-take case (and the one-passage case) with the raw TypeError reading the missing passage; bounding by the clip count instead of the passage count fails exactly the new completed-take case while the one-passage case still passes. The change is incomplete if a completed take's expected-number `say` throws a TypeError, reads the clock, waits, changes the snapshot, or stops `finish` reporting the completed take.
