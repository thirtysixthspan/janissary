# Keep complete UTF-8 characters in capped monitor feeds
**Complexity: 2/10** — 3 added lines in 1 production file, 3 requirements and 9 test scenarios (p=4.00)

## Goal

Prevent monitor feeds from introducing a replacement character when a byte cutoff falls inside a character. Apply the same limit to editor and page snapshots, diffs and harness transcript batches.

## Requirements

1. “Retain the longest complete UTF-8 prefix within the byte budget.” Keep all text that fits in 20,000 bytes, including a character ending exactly at the limit.
2. “Keep complete UTF-8 characters at the 20,000-byte limit for monitor feeds.” Stop before a character that crosses the limit, including two-, three- and four-byte characters.
3. “Append the existing note with the original byte count.” Check the complete output for a one-byte overflow and for a split character.

## Design decisions

- Write oversized text to a 20,000-byte buffer and decode only the bytes written. This avoids allocating a second copy of the entire input and lets the encoder stop at a complete character.

## Preserved behavior

1. Short entries must pass through unchanged. Keep “returns text under the byte limit unchanged” passing.
2. An editor change must send a diff instead of a new snapshot. Keep “emits a unified diff once the file changes” in the editor suite passing.
3. A page must send its visible text on first sight. Keep “emits the full current content on first sight” in the page suite passing.
4. A large harness batch must still carry the truncation note. Keep “caps an oversized batch with the truncation note” passing.

## Assumptions

1. `src/monitor/feed-diff.ts:4` sets `MAX_FEED_BYTES` to 20,000 for the content.
2. `src/monitor/harness-transcript-feed.ts:30` applies `cap` to the joined batch.

## Existing functionality

1. Keep the `Buffer.byteLength` check in `src/monitor/feed-diff.ts:7` for the original size and the short path.
2. Reuse the shared `diffFeedEntry` calls in `src/monitor/editor-feed.ts:24` and `src/monitor/page-feed.ts:23`.

## Implementation steps

Change cap in `src/monitor/feed-diff.ts` to use a bounded UTF-8 write. Replace the split-character expectation in `src/monitor/feed-diff.test.ts` in the same step so the check stays green. Run `$janissary/scripts/run.mjs check-diff` and confirm the prefix ends before a split é.

Add boundary cases and run `$janissary/scripts/run.mjs check-diff`. Clarify the cutoff in `product/specs/monitoring.md`, `documentation/user-documentation/automation/monitoring.md` and `documentation/user-documentation/tab-types/web-pages.md`.

## Tests

In `src/monitor/feed-diff.test.ts`, check an exact fit, a one-byte overflow after a complete character and a split at each UTF-8 width (1–3). Run `src/monitor/editor-feed.test.ts`, `src/monitor/page-feed.test.ts` and `src/monitor/harness-transcript-feed.test.ts` for the shared callers.

## Out of scope

Harness screen compression, the saved transcript and grouping of combining marks.

## Verification

Run `$janissary/scripts/run.mjs check-diff`. Pass 19,999 ASCII letters followed by é to cap. Expect 19,999 letters and a note reporting 20,001 bytes. A replacement character or a different total indicates a failure.
