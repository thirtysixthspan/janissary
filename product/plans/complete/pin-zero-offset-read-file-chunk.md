# Pin forwarding of a zero offset by the near-side chunk read

**Complexity: 1/10** — 0 added production lines, 0 production files edited, 2 requirements, 1 scenario (p=2.61)

## Goal

Pin the near-side `readFileChunk` forwarding of offset 0 with a test, so a version that sends the offset only when it is truthy fails the suite instead of passing it green and then making the far side reject every first chunk. The recorded entry is titled “No near-side chunk test forwards a zero offset”; until this fix, every call in the `RemoteFileSystemPort.readFileChunk` describe passes a non-zero offset (12_345 or 999), including the exact-frame case.

## Requirements

1. A `readFileChunk` call with offset 0 sends a `read-file-chunk` frame carrying the workspace-mapped path and `offset: 0`, with the argument keys exactly path and offset and no other key, from the recorded entry: “no case calls `readFileChunk` with offset 0 and asserts the sent frame carries `offset: 0`” and “A version forwarding the offset only when it is truthy passes every in-scope case.”
2. That zero-offset call resolves to the decoded bytes with the reported size and modification time from its reply, so the first-chunk round trip is pinned whole and not only as a sent frame, from the recorded entry: “The first chunk of every remote media file is read at offset 0, so dropping that falsy value would make the far side reject every first chunk as invalid arguments instead of returning bytes.”

## Design decisions

- Make no production change: `remoteReadFileChunk` already always sends `{ path, offset }`, and this fix only adds the missing boundary case.
- Add one test, `sends a zero offset exactly and resolves the first chunk`, to the existing `RemoteFileSystemPort.readFileChunk` describe in `src/file/navigator/remote/port/index.test.ts`, immediately after the non-zero exact-frame case it mirrors, reusing that file's fake-channel harness unchanged.
- Call with offset 0 against the same sub-rooted tree and mapped path the neighboring exact-frame case uses, assert the operation and the mapped path with `offset: 0` exactly and the argument keys exactly, then reply with the neighboring resolution case's hand-written base64 bytes, size and modification time and assert the resolved object exactly.
- Derive every expected value by hand as a literal from the requirement, so a truthy-only forwarding version, which would send only the path, fails on the missing `offset: 0` and on the exact key list while every non-zero case still passes.
- Leave the far-side operation, its decoder, and the shared harness untouched; the far side already accepts offset 0 and refuses a missing offset.

## Preserved behavior

1. A non-zero offset is still sent exactly with the workspace-mapped path and no other argument keys; the regression that must never occur is the zero case being bought by weakening the exact-frame assertion for ordinary offsets. Representative existing test: 'sends the workspace-mapped path and the given non-zero offset exactly' in `src/file/navigator/remote/port/index.test.ts`.
2. A successful reply at a non-zero offset still resolves to the decoded bytes with the reported size and modification time; the regression that must never occur is the zero case being bought by weakening the reply decoding. Representative existing test: 'resolves to the decoded bytes with the reported size and modification time' in `src/file/navigator/remote/port/index.test.ts`.

## Assumptions

1. The near-side helper always sends the offset, at `src/file/navigator/remote/port/reads.ts:38`, `const result = await request('read-file-chunk', { path: await paths.to(root, relPath), offset });`.
2. The port delegate passes its offset argument through unchanged, at `src/file/navigator/remote/port/index.ts:132`, `readFileChunk(root: string, relPath: string, offset: number)`.
3. The wire argument type requires the offset, unlike the optional text-read offsets, at `src/remote/protocol-frames.ts:48`, `'read-file-chunk': { path: string; offset: number };`.
4. The far side bounds the offset from 0, so a present 0 is valid and a missing offset is not, at `src/remote/filesystem/read-file-chunk-operation.ts:42`, `&& boundedInteger(args.offset, 0, Number.MAX_SAFE_INTEGER)`.
5. The spec already states the version 58 offset domain including 0 in both places it describes the operation, at `product/specs/remote-server.md:695`, “an `offset` (a whole number of 0 or more, up to the largest safe whole number)”.

## Existing functionality

1. The fake-channel harness at `src/file/navigator/remote/port/index.test.ts:12`, `function harness(ready: Promise<unknown> = Promise.resolve('/remote/ws'), sessionRoot?: string)`, records sent frames and replies to the last request, reused unchanged.
2. The chunk-read describe and its request helpers at `src/file/navigator/remote/port/index.test.ts:740`, `describe('RemoteFileSystemPort.readFileChunk', () => {`, with the non-zero exact-frame case at `src/file/navigator/remote/port/index.test.ts:744` supplying the frame, key-list and mapped-path shape the new case mirrors at the zero boundary.
3. The resolution case at `src/file/navigator/remote/port/index.test.ts:757`, `it('resolves to the decoded bytes with the reported size and modification time', async () => {`, supplying the hand-written reply and expected bytes, size and modification time the new case asserts at offset 0.

## Implementation steps

1. In `src/file/navigator/remote/port/index.test.ts`, in the `RemoteFileSystemPort.readFileChunk` describe immediately after the non-zero exact-frame case, add the test `sends a zero offset exactly and resolves the first chunk`: call `readFileChunk` on the sub-rooted tree with the same mapped media path and offset 0, wait for the request, assert the `read-file-chunk` operation with the mapped path and `offset: 0` and the argument keys exactly path and offset, reply with the hand-written base64 bytes, size and modification time from the neighboring resolution case, and assert the call resolves to exactly those decoded bytes, size and modification time. Change no production file. Build and check with `$janissary/scripts/run.mjs check-diff`.

## Tests

- `src/file/navigator/remote/port/index.test.ts`: the new test `sends a zero offset exactly and resolves the first chunk` covers requirements 1 and 2 in the one zero-offset scenario; it rejects the truthy-only forwarding version named in the recorded entry, which sends no offset at 0 and so fails both the exact argument assertion and the exact key list, while a version sending a nonzero or absent offset at 0 also fails. The existing 'sends the workspace-mapped path and the given non-zero offset exactly' and 'resolves to the decoded bytes with the reported size and modification time' tests pin preserved behavior 1 and 2 and must pass unchanged.

## Out of scope

- Any change to `remoteReadFileChunk`, the port delegate, the far-side chunk operation or its decoder; the forwarding under test is already correct and unconditional.
- Specification edits: `product/specs/remote-server.md` already describes the version 58 `read-file-chunk` offset as a whole number of 0 or more in both places, and the near-side frame shape is internal with no user-visible behavior change, so nothing in the specs is left false by this fix.
- Help or user/developer documentation changes; no command, flag, or key binding changes.

## Verification

Run `$janissary/scripts/run.mjs check-diff`.

Then prove the new test catches the wrong implementation named in the recorded entry: temporarily change the chunk helper in `src/file/navigator/remote/port/reads.ts` to forward the offset only when it is truthy, rerun the changed-file checks, and confirm the new zero-offset test fails because the sent frame carries no `offset: 0` while the non-zero cases still pass. Restore the helper exactly, confirm `src/file/navigator/remote/port/reads.ts` is unchanged with `git diff`, and rerun the checks to green. A mutant that still passes, or a restored file that differs, is a failure.
