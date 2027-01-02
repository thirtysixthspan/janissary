# Pin first-chunk refusals in the remote media copy

**Complexity: 1/10** — 0 added production lines, 0 production files edited, 2 requirements, 2 scenarios (p=2.76)

## Goal

Pin the first-chunk guard in the remote media copy with two tests, so deleting or weakening it fails the suite instead of passing green. Until this fix, the midway cases cover a later empty chunk and a later chunk running past the reported end, and the size-zero case covers an empty first chunk whose reported size is 0, but no case gives a first reply with empty bytes and a size greater than 0, or with more bytes than its reported size. Without the guard an over-long first chunk reaches publish and crashes the copy with a range error instead of the changed-while-copying refusal, and an empty first chunk for a non-empty remote file re-requests offset 0 forever, hanging the media open and burning remote requests.

## Requirements

1. A first reply with empty bytes and a reported size greater than 0 is refused after exactly one request with `open: clip.mp4 changed while it was being copied. Try again.`, leaving a seeded earlier copy intact, from the recorded entry: “no case gives a first reply with empty bytes and size greater than 0 … expecting the changed-while-copying refusal after exactly one request with a seeded copy intact.”
2. A first reply carrying more bytes than its reported size is refused after exactly one request with the same changed-while-copying refusal, leaving a seeded earlier copy intact, from the recorded entry: “or with more bytes than its reported size, expecting the changed-while-copying refusal after exactly one request with a seeded copy intact.”

## Design decisions

- Make no production change: `firstChunkInvalid` already refuses both first-chunk shapes before the copy loop, and this fix only adds the missing cases.
- Add two tests to the existing `copyRemoteMedia` describe in `src/mcp/file/remote-media.test.ts`, immediately after the midway past-end refusal case, reusing that file's `programmed` reply harness and `seed` helper unchanged.
- In each case seed an earlier copy at `EARLIER_MODIFIED` so the size-and-modification-time cache check misses and the first-chunk guard is the only path that can refuse, then assert the exact refusal text as a hand-written literal, exactly one request at offset 0, and the seeded content and modification time unchanged.
- Give the empty case a reported size of 12 with no bytes, and the over-long case a reported size of 12 with 13 bytes, so both numbers are worked out by hand from the requirement and neither case can pass through the cache or the size limit.
- Leave the midway guard, the publish path and the size-zero handling untouched; the behavior under test is already correct.

## Preserved behavior

1. An empty later chunk is still refused with the changed-while-copying text and leaves the earlier copy intact; the regression that must never occur is the new empty-first-chunk case being bought by weakening the midway empty-chunk refusal. Representative existing test: 'refuses an empty chunk before the end and leaves the earlier copy intact' in `src/mcp/file/remote-media.test.ts`.
2. A later chunk running past the reported end is still refused with the same text and leaves the earlier copy intact; the regression that must never occur is the new over-long-first-chunk case being bought by weakening the midway past-end refusal. Representative existing test: 'refuses a chunk running past the reported end and leaves the earlier copy intact' in `src/mcp/file/remote-media.test.ts`.
3. An empty first chunk for a size zero file still publishes an empty copy; the regression that must never occur is the new empty-first-chunk case being bought by refusing every empty first reply regardless of the reported size. Representative existing test: 'publishes an empty copy for a size zero file' in `src/mcp/file/remote-media.test.ts`.

## Assumptions

1. The first-chunk guard refuses exactly the two recorded shapes, at `src/mcp/file/remote-media.ts:30`, `first.bytes.byteLength > first.size || (first.bytes.byteLength === 0 && first.size > 0)`.
2. The guard is checked after the size cap and the cache check and before the copy loop and publish, at `src/mcp/file/remote-media.ts:70`, `if (firstChunkInvalid(first)) return changed(name);`.
3. The loop condition alone does not stop either shape — an empty first chunk loops at offset 0 and an over-long first chunk skips the loop into publish — at `src/mcp/file/remote-media.ts:73`, `while (held < first.size) {`.
4. The programmed harness throws on any request past the programmed replies, so an unguarded empty first chunk fails the new test instead of hanging it, at `src/mcp/file/remote-media.test.ts:62`, `if (reply === undefined) throw new Error(\`unexpected chunk request ${call}\`);`.
5. The midway and size-zero neighbor cases already pin the later-chunk and zero-size shapes the new cases mirror, at `src/mcp/file/remote-media.test.ts:169`, `it('refuses an empty chunk before the end and leaves the earlier copy intact', async () => {`.

## Existing functionality

1. The `programmed` reply harness at `src/mcp/file/remote-media.test.ts:59`, `function programmed(replies: Array<Chunk | Error>): Handler {`, supplying the single-reply fake port and recording requested offsets unchanged.
2. The `seed` helper at `src/mcp/file/remote-media.test.ts:49`, `function seed(destination: string, content: string, modified: number): void {`, planting the earlier copy both new cases assert stays intact.
3. The midway refusal cases at `src/mcp/file/remote-media.test.ts:169` and `src/mcp/file/remote-media.test.ts:183`, supplying the exact refusal literal, request list and seeded-copy assertions the new first-chunk cases mirror.

## Implementation steps

In `src/mcp/file/remote-media.test.ts`, in the `copyRemoteMedia` describe immediately after the midway past-end refusal case: first add the test `refuses an empty first chunk for a non-empty file and leaves the earlier copy intact`, programming one reply with no bytes, modification time `MODIFIED` and size 12, seeding the earlier copy, and asserting the exact changed-while-copying refusal, requests `[0]`, and the seeded content and modification time; check with `$janissary/scripts/run.mjs check-diff`. Then add the test `refuses a first chunk longer than the reported size and leaves the earlier copy intact`, programming one reply with 13 bytes, modification time `MODIFIED` and size 12, with the same seeded copy and the same assertions; check with `$janissary/scripts/run.mjs check-diff`. Change no production file.

## Tests

- `src/mcp/file/remote-media.test.ts`: the new test 'refuses an empty first chunk for a non-empty file and leaves the earlier copy intact' covers requirement 1 in the one-request scenario; it rejects a version without the first-chunk guard, which re-requests offset 0 and fails both the exact refusal assertion and the exact request list, while a version refusing only over-long first chunks also fails it.
- `src/mcp/file/remote-media.test.ts`: the new test 'refuses a first chunk longer than the reported size and leaves the earlier copy intact' covers requirement 2 in the one-request scenario; it rejects a version without the first-chunk guard, which publishes and throws a range error instead of answering the refusal, while a version refusing only empty first chunks also fails it.
- The existing midway empty-chunk, midway past-end and size-zero tests pin preserved behavior 1, 2 and 3 and must pass unchanged.

## Out of scope

- Any change to `firstChunkInvalid`, the copy loop, the cache check or publish; the guard under test is already correct and this fix only pins it.
- The remaining recorded entry about a cached copy matching the modification time but not the size; it stays in `product/backlog/pull-request.md` untouched.
- Wiring `copyRemoteMedia` into the `open` tool; it has no production caller yet and that wiring is separate work.
- Specification edits: this fix changes no behavior, and the helper is not yet reachable from a user-visible surface, so no spec statement becomes false or newly true; there is nothing to add without describing unwired internals.
- Help or user/developer documentation changes; no command, flag, or key binding changes.

## Verification

Run `$janissary/scripts/run.mjs check-diff`.

Then prove the new tests catch the wrong implementation named in the recorded entry: temporarily neutralize the first-chunk guard in `src/mcp/file/remote-media.ts` so the copy proceeds as if the guard were deleted, rerun the changed-file checks, and confirm both new tests fail — the empty case by re-requesting offset 0 instead of answering the refusal after one request, and the over-long case by throwing from publish instead of answering the refusal — while the size-zero case still passes. Restore the guard exactly, confirm `src/mcp/file/remote-media.ts` is unchanged with `git diff`, and rerun the checks to green. A mutant that still passes, or a restored file that differs, is a failure.
