# Preserve UTF-8 in Chrome app window replies
**Complexity: 2/10** — 3 added lines in 1 production file, 3 requirements and 10 test scenarios (p=4.04)

## Goal

Keep Chrome's reply text intact when a read ends inside a character. This matters when a warning names a path containing non-ASCII characters.

## Requirements

1. “Preserve UTF-8 characters across reads of Chrome app window replies.” A split character in a result must reach its caller intact.
2. “A read boundary inside a character silently changes a page title or Chrome error message.” Preserve the original error message across the same boundary.
3. “Keep it per instance.” Test two pipes with interleaved partial replies so neither can consume bytes from the other.

## Design decisions

- Give each pipe its own streaming decoder, following the existing transcript reader. Decode before separating replies so a chunk can finish one reply and carry another.

## Preserved behavior

1. Replies must reach the right caller even in reverse order. Keep “routes concurrent replies by unique id even when they arrive out of order” passing.
2. Ignore malformed JSON and unrelated IDs without losing the next response. Keep “parses split frames and ignores malformed and unrelated messages” passing.
3. Reject pending requests on closure so no caller hangs. Keep “rejects every pending command when the pipe closes” passing.
4. A timeout must leave later requests usable. Keep “times out one command without disrupting later commands” passing.
5. A pipe error must reject every pending command. Keep “rejects every pending command when a pipe errors” passing.

## Assumptions

1. `src/app-window.ts:97` creates the transport with `new CdpPipe(writePipe, readPipe)` for the extension and window commands.

## Existing functionality

1. Reuse the `StringDecoder('utf8')` pattern from `src/harness/transcript/jsonl-tail.ts:12` to hold partial characters between reads.

## Implementation steps

Use a private StringDecoder in CdpPipe in `src/cdp-pipe.ts`. In onData, feed each chunk through it before appending to the frame buffer. Run `$janissary/scripts/run.mjs check-diff` and check that a split café arrives as café.

Add the regression cases in `src/cdp-pipe.test.ts` and run `$janissary/scripts/run.mjs check-diff`. Clarify the warning text guarantee in `product/specs/cli.md`.

## Tests

Run `src/cdp-pipe.test.ts` with the preserved cases and a split result followed by a complete reply in the same chunk (1). Interleave two pipes with split error messages (2 and 3). Run `src/chrome-extension-loader.test.ts` and `src/cdp-window-resize.test.ts` for warnings and window commands.

## Out of scope

Chrome launch options and recovery from invalid UTF-8.

## Verification

Run `$janissary/scripts/run.mjs check-diff`. Send a reply containing café through a PassThrough stream with the first byte of é in one write and the rest in the next. Expect café and check for replacement characters.
