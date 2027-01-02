# Pin the recopy when a cached remote media copy differs only in size

**Complexity: 1/10** — 0 added production lines, 0 production files edited, 1 requirement, 1 scenario (p=2.32)

## Goal

Pin the size half of the cached-copy check in the remote media copy with one test, so a version comparing only modification time fails the suite instead of passing green. Until this fix, the unchanged-seeded-copy case matches both size and modification time, and the midway refusal cases match size but carry an earlier modification time, so the modification-time half is discriminated and the size half is not. A remote file rewritten at the same modification time with a different size would keep serving the stale cached copy instead of the new bytes, with the suite staying green.

## Requirements

1. A cached copy whose modification time in whole milliseconds equals the reported one but whose size differs is not returned as unchanged: the remote content is recopied chunk by chunk and published in its place, from the recorded entry: “no case seeds a copy with the reported modification time and a different size and expects the remote content to be copied and published.”

## Design decisions

- Make no production change: `cachedCopyMatches` already requires both a size match and a whole-millisecond modification-time match, and this fix only adds the missing case.
- Add one test to the existing `copyRemoteMedia` describe in `src/mcp/file/remote-media.test.ts`, immediately after the unchanged-seeded-copy case, reusing that file's `slicing` reply harness and `seed` helper unchanged.
- Seed a stale copy at `MODIFIED` whose size differs from the reported size, so the modification-time term matches and only the size term can miss the cache, and let the remote reply carry a different, hand-written content at the same `MODIFIED`.
- Assert the exact result, the exact request offsets beyond offset 0, the published bytes byte for byte, and the published modification time, so a modification-time-only comparison fails on the request list and on the bytes it wrongly leaves in place.
- Leave the size cap, the cache check, the copy loop and publish untouched; the behavior under test is already correct.

## Preserved behavior

1. A seeded copy matching both the reported size and modification time is still returned after exactly one request with nothing written; the regression that must never occur is the new size-mismatch case being bought by always recopying. Representative existing test: 'returns an unchanged seeded copy after exactly one request and writes nothing' in `src/mcp/file/remote-media.test.ts`.
2. A seeded copy matching the reported size but carrying an earlier modification time still misses the cache, and a midway size change still refuses the copy leaving that earlier copy intact; the regression that must never occur is the modification-time term being dropped while the size term is pinned. Representative existing test: 'refuses a midway size change and leaves the earlier copy intact' in `src/mcp/file/remote-media.test.ts`.

## Assumptions

1. The cache check requires a regular file whose size equals the reported size and whose modification time truncated to whole milliseconds equals the reported one, at `src/mcp/file/remote-media.ts:49`, `return stat.isFile() && stat.size === size && Math.trunc(stat.mtimeMs) === Math.trunc(modified);`.
2. The cache check runs on the first reply and returns the cached path in place of copying when it matches, at `src/mcp/file/remote-media.ts:69`, `if (cachedCopyMatches(destination, first.size, first.modified)) return { path: destination };`.
3. The `seed` helper writes the given content and stamps it with the given modification time, at `src/mcp/file/remote-media.test.ts:49`, `function seed(destination: string, content: string, modified: number): void {`.
4. The `slicing` helper answers each offset with that slice of one content at one modification time and the content's full length as the reported size, at `src/mcp/file/remote-media.test.ts:55`, `function slicing(content: Uint8Array, modified: number, chunkBytes: number): Handler {`.
5. The unchanged neighbor seeds a 7-byte copy at `MODIFIED` for a reported size of 7 and expects one request and no write, at `src/mcp/file/remote-media.test.ts:126`, `it('returns an unchanged seeded copy after exactly one request and writes nothing', async () => {`.

## Existing functionality

1. The `slicing` handler at `src/mcp/file/remote-media.test.ts:55`, `function slicing(content: Uint8Array, modified: number, chunkBytes: number): Handler {`, supplying the multi-chunk remote content whose reported size and modification time the new case matches and mismatches respectively.
2. The `seed` helper at `src/mcp/file/remote-media.test.ts:49`, `function seed(destination: string, content: string, modified: number): void {`, planting the different-size copy at the reported modification time that only the size term can reject.
3. The unchanged-seeded-copy case at `src/mcp/file/remote-media.test.ts:126`, `it('returns an unchanged seeded copy after exactly one request and writes nothing', async () => {`, supplying the neighbour shape, the single-request expectation and the modification-time assertion the new case mirrors with the outcomes inverted.

## Implementation steps

In `src/mcp/file/remote-media.test.ts`, in the `copyRemoteMedia` describe immediately after the unchanged-seeded-copy case, add the test `recopies when the cached copy matches the modification time but not the size`: seed a stale copy of a different size at `MODIFIED`, serve a longer hand-written remote content through `slicing` in 4-byte chunks at `MODIFIED`, and assert the cached path is returned only after the remote bytes are published, with the exact request offsets, the exact published bytes and the truncated published modification time `MODIFIED`; check with `$janissary/scripts/run.mjs check-diff`. Change no production file.

## Tests

- `src/mcp/file/remote-media.test.ts`: the new test 'recopies when the cached copy matches the modification time but not the size' covers requirement 1; it rejects a modification-time-only version of `cachedCopyMatches`, which answers after the offset-0 request and leaves the stale bytes in place, failing both the exact request list and the exact published bytes, while a size-only version still fails the preserved midway cases.
- The existing unchanged-seeded-copy and midway size-change tests pin preserved behavior 1 and 2 and must pass unchanged.

## Out of scope

- Any change to `cachedCopyMatches`, the copy loop, the cache check ordering or publish; the check under test is already correct and this fix only pins it.
- Specification edits: this fix changes no behavior, and `copyRemoteMedia` has no production caller yet, so no spec statement becomes false or newly true; there is nothing to add without describing unwired internals. The remote-media wiring subplan owns the user-visible statement when it lands.
- Help or user/developer documentation changes; no command, flag, or key binding changes.

## Verification

Run `$janissary/scripts/run.mjs check-diff`.

Then prove the new test catches the wrong implementation named in the recorded entry: temporarily reduce `cachedCopyMatches` in `src/mcp/file/remote-media.ts` to a modification-time-only comparison, rerun the changed-file checks, and confirm the new test fails — by answering after one request and leaving the stale seeded bytes in place instead of publishing the remote content — while the unchanged-seeded-copy case still passes. Restore the comparison exactly, confirm `src/mcp/file/remote-media.ts` is unchanged with `git diff`, and rerun the checks to green. A mutant that still passes, or a restored file that differs, is a failure.
