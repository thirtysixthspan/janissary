# Preserve split UTF-8 characters across Claude and Codex transcript polls
**Complexity: 2/10** — One reader, four requirements and five test scenarios (p=4.09).

## Goal

Keep filenames and tool arguments intact when Janissary reads a Claude or Codex session while the harness is still writing it. A poll can end inside a character in `café.md` and leave a valid JSON record with the wrong filename.

## Requirements

1. Preserve the exact text of a character split between polls, as requested by “Preserve split UTF-8 characters across polls of Claude and Codex transcripts.”
2. Keep incomplete bytes local to their file. The entry says “Give each `JsonlTail` in `src/harness/transcript/jsonl-tail.ts` its own Node `StringDecoder` for UTF-8.”
3. Decode only the bytes actually read, following “Feed it only the bytes returned by `readFrom`.”
4. Discard incomplete bytes when a file shrinks, following “reset it with the offset and pending line when `read` sees a smaller file.”

## Design decisions

- Store a private UTF-8 `StringDecoder` on each `JsonlTail` so a poll can end inside a character while another file continues to produce records.
- Pass the existing slice of bytes read to the decoder and keep advancing the offset by the byte count. The pending line still controls when a record appears.
- Replace the decoder in the existing shrink branch. The discarded bytes belong to the old file.

## Preserved behavior

1. Return each complete record once. “returns nothing on a second read, having not re-read the file” guards against replay.
2. Wait for the newline before returning a partial record. “holds a trailing partial line until its newline arrives” guards against premature output.
3. Drop the old partial line when a file shrinks. “reads a shrunk file from the start, dropping the held-back partial line” guards against joined records.
4. Retry after a read failure. “reads nothing and holds its offset when the file cannot be read” guards against skipped bytes.
5. Keep valid records on either side of malformed JSON. “skips a corrupt line rather than stopping at it” guards against losing later entries.
6. Preserve Claude subagent discovery and labels. “discovers a subagent file that appears after the first poll and labels its entries” guards against missing or misattributed entries.
7. Keep Codex session selection by working directory. “chooses the rollout whose session_meta cwd matches and skips the one that does not” guards against reading another session.

## Assumptions

1. `src/harness/transcript/jsonl-tail.ts:20` uses `size < this.offset` to detect a shorter file.
2. `src/harness/transcript/claude.ts:63` and `src/harness/transcript/claude.ts:79` each call `new JsonlTail` for the parent and each discovered subagent.
3. `src/harness/transcript/codex.ts:43` uses `new JsonlTail(file)` after matching a rollout.
4. `product/specs/harness-recording.md:23` describes these sources under “Session transcripts.”

## Existing functionality

1. Reuse the byte count in `src/harness/transcript/jsonl-tail.ts:49` at `this.offset += read` and the slice at line 50 for incremental reads.
2. Keep `parseRecordLine` in `src/harness/transcript/json.ts:24` for complete lines.
3. Use the `session` fixture in `src/harness/transcript/jsonl-tail.test.ts:9` for real files and automatic cleanup.

## Implementation steps

1. In `src/harness/transcript/jsonl-tail.ts`, give `JsonlTail` a private decoder from `node:string_decoder`. Have `readFrom` write the bytes read to it and have `read` replace it when the file shrinks. Replace the comment above `readFrom` with a note explaining why an incomplete character waits for the next poll. Run `$janissary/scripts/run.mjs check-diff`.
2. Extend `src/harness/transcript/jsonl-tail.test.ts` with the split and shrink cases below. Run `$janissary/scripts/run.mjs check-diff`.
3. Record the visible behavior in `product/specs/harness-recording.md` under Session transcripts. Run `$janissary/scripts/run.mjs check-diff`.

## Tests

- In `src/harness/transcript/jsonl-tail.test.ts`, split a filename inside a multibyte character. Check that an idle poll still returns nothing and the completed record appears once with its exact spelling (requirements 1 and 3).
- In the same file, poll an incomplete character and replace the file with a shorter complete record. Expect only the new record (requirement 4).
- Run the existing polling cases in `src/harness/transcript/claude.test.ts` and `src/harness/transcript/codex.test.ts`. Check interleaved parent and subagent files in a scratch session (requirement 2).

## Out of scope

Detecting files that have already grown back to the old offset, changing session discovery, and changing OpenCode transcripts.

## Verification

Run `$janissary/scripts/run.mjs check-diff` and `npm run test:server -- src/harness/transcript`. In a scratch app, launch `harness claude --no-workspace --no-browser --no-mcp` and `harness codex --no-workspace --no-browser --no-mcp` with fixture binaries. Write records for Claude, a Claude subagent and Codex up to the first byte of a multibyte filename character. Wait over two seconds, then append the rest of each record. Open `harness transcript claude` and `harness transcript codex`. Each filename should appear once under its own source. A replacement character, a missing entry or a duplicate signals failure.
