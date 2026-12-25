# Pin a second demo script fence at its own longer length

**Complexity: 1/10** — 0 added production lines, 0 production files edited, 1 requirement, 1 scenario (p=2.32)

## Goal

A demo script with two fenced examples, where the second fence is longer than the first, keeps the second example shielded until its own fence closes. The parser already records the length of each fence as it opens, but no test closes one fence and then opens a second one, so leaving that recorded length at the first fence's length passes every existing case and a shorter fence line inside the second example could be read as spoken or direction text.

## Requirements

1. After a three-backtick fence has closed, a four-backtick fence containing a three-backtick line stays open past that shorter line and closes only at a four-backtick line, so the contents of both fences contribute no passage, hold, link or voice override and the passage after the second fence is the only spoken passage, with no problems (backlog entry: "No fence case opens a second fence after closing a first, so the recorded fence length from a closed fence is never discriminated.").

## Design decisions

- Add the discriminating case to the parser tests in `scripts/demo-video/script.test.mjs` beside the existing single-fence length cases, rather than changing `parseScript`: the opening branch in `scripts/demo-video/script.mjs` already sets `fenceLength` from the marker that opens each fence, so the requirement is met by pinning that behavior. This links requirement 1 to the existing fence handling.
- Give both fenced blocks shielded content that would be collected if the block closed early — a quote line, a hold, a link and, in the second block, a `Voice:` line — and assert the spoken passage after the second closing fence, so an early close changes the passages, holds, links, voice and problems together. This links requirement 1 to the fault-detection standard: leaving `fenceLength` at the first length closes the second fence at its three-backtick line and fails the case.

## Preserved behavior

1. A longer fence stays open past a shorter nested fence example; the representative existing test is 'keeps a longer fence open past a shorter nested fence example' in `scripts/demo-video/script.test.mjs`, and it guards against the new case being satisfied by treating the first fence as the only one whose length matters.
2. A fence does not close at a fence line carrying an info string; the representative existing test is 'does not close a fence at a fence line carrying an info string' in `scripts/demo-video/script.test.mjs`.
3. A fence closes at a longer run of the same character and at a run followed only by trailing whitespace; the representative existing tests are 'closes a fence at a longer run of the same character' and 'closes a fence at a run followed only by trailing whitespace' in `scripts/demo-video/script.test.mjs`.
4. Quote lines, holds, links and voice lines inside a single fence stay shielded; the representative existing test is 'starts no passage from quote marks inside a fence' in `scripts/demo-video/script.test.mjs`.

## Assumptions

1. `scripts/demo-video/script.mjs:263` settles that opening a fence records that marker's length, in `fenceLength = marker.length`, on every opening and not only the first.
2. `scripts/demo-video/script.mjs:252` settles that a fence closes only at a marker of the same character whose run is at least the recorded length and whose remainder is whitespace, in `marker[1].length >= fenceLength`.
3. `product/specs/demo-videos.md:23` settles that a fenced block continues until a fence line with the same marker, at least as many markers as the opening fence, and nothing after the markers but trailing spaces or tabs.

## Existing functionality

1. `scripts/demo-video/script.mjs:261` the fence-opening branch records `fenceCharacter`, `fenceLength` and `fenceLine` for each new fence; reuse it unchanged and pin it with the new case.
2. `scripts/demo-video/script.test.mjs:115` 'keeps a longer fence open past a shorter nested fence example' pins the length rule for a first fence only; add the second-fence case beside it.
3. `product/specs/demo-videos.md:23` states the per-fence closing rule generically; extend that paragraph so it also states that each block's length comes from its own opening fence.

## Implementation steps

1. In `scripts/demo-video/script.test.mjs`, add the case named in the Tests section after the existing single-fence length cases. Build command: `$janissary/scripts/run.mjs check-diff`.
2. In `product/specs/demo-videos.md`, extend the fenced-block paragraph named in Existing functionality with the per-block length rule. Build command: `$janissary/scripts/run.mjs check-diff`.

## Tests

- `scripts/demo-video/script.test.mjs`: a three-backtick fence holding a quote line, a hold and a link, closed by a three-backtick line and followed immediately by a four-backtick fence holding a three-backtick line, another quote line, a hold, a link and a `Voice:` line, closed by a four-backtick line and followed by a spoken passage, yields only that passage with its line number, no standalone holds, no links, no voice override and no problems (requirement 1).

## Out of scope

- Any change to the fence parsing in `scripts/demo-video/script.mjs`, which already records each opening fence's length.
- Cases for a second fence shorter than its first, a different fence character in the second fence, or an unclosed second fence: the existing cases pin those rules for a first fence, and this fix is the recorded entry's discriminating second-fence case only.
- Help pages and the user and developer documentation trees: no command, flag or key binding changes, and neither tree is edited by this fix.

## Verification

1. Run `$janissary/scripts/run.mjs check-diff`.
2. Mutation check: temporarily leave `fenceLength` at the first fence's length when a later fence opens, run the parser tests through `npm --silent run check:diff -- --quiet`, and confirm the new case fails because the three-backtick line inside the second fence is read as closing it and its shielded contents are collected; restore the assignment and confirm the case passes. The change is incomplete if the mutated parser still passes the new case.
