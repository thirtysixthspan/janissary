# Return a failure line when writing a tts clip hits a filesystem error

**Complexity: 2/10** — ~12 added lines in 1 production file, 6 requirements, 3 test scenarios (p=4.33)

## Goal

`writeTtsClip` creates the clip's parent directory and writes the clip with no error handling, so a permission error, a full disk, a read-only volume, or a `.janissary` that is a regular file makes `runTts` reject with a raw Node error after the provider has already synthesized the clip. Every other refusal resolves as `{ kind: 'failure' }`, and rejection is reserved for cancellation, which each caller maps to its own cancellation line. This fix turns a filesystem error during the write into an ordinary failure line that names the path, so the callers that later subplans add (the tab service, the remote operation, the ACP tool, and the MCP executor) need no catch of their own and never show a disk error as a cancellation.

## Requirements

1. When creating the clip's parent directory fails, `writeTtsClip` returns `{ error }` instead of throwing. (Backlog entry: "a permission error, a full disk, a read-only volume, or a .janissary that is a regular file makes runTts reject with a raw Node error".)
2. When writing the clip file fails, `writeTtsClip` returns `{ error }` instead of throwing. (Backlog entry: "writeTtsClip calls mkdirSync and atomicWriteFile with no error handling".)
3. The error line is the `file write` reason line for the error code followed by the shown path, for example `Filesystem error ENOTDIR; check the item and destination, then try again: .janissary/tts/tts-20261221-143005.wav.` (Backlog proposal: "return { error: mutationFailureLine(reason, shown) }".)
4. The shown path is the typed `--output` for an `--output` target and the root-relative path for the default target, matching the wording each target check already uses. (Backlog proposal.)
5. `runTts` resolves `{ kind: 'failure', text: <that line> }` for a write failure and keeps rejecting only for an aborted signal. (Backlog proposal: "keep runTts in src/tts/run.ts rejecting only for an aborted signal".)
6. A failed clip write leaves no clip file and no temporary file behind. (Source plan requirement 24: "No file is written, and no partial file is left behind, when the command fails or is cancelled.")

## Design decisions

- Wrap the parent `mkdirSync` and the `atomicWriteFile` call each in `runFileOperation`, the way `src/file-write/filesystem.ts` and `src/file-write/edit.ts` wrap their writes, and map a failed result through `mutationFailureLine(reason, shown)`. This reuses `file write`'s reason wording for every error code (see [Assumption 2](#assumptions)).
- Keep the order check, mkdir, check again, write, so the write-time confinement tests stay as they are.
- Carry the shown path beside each target's check: the private target builders in `src/tts/write-clip.ts` return the check and the shown path together, so the write step names the same path the check's refusal already names.
- Do not route the `--output` branch through `resolveMutationTarget` plus `createTargetParents`: `resolveTtsOutput` already rechecks through `resolveMutationTarget`, so the two wrapped calls give the same result with no change to the confinement path, and the default target cannot use `createTargetParents` because `resolveMutationTarget` refuses any `.janissary` segment (see [Assumption 4](#assumptions)).
- Test the mkdir failure with a regular file at `root/.janissary`, which needs no permission change and so does not pass vacuously when the suite runs as root. Test the write failure with a small `vi.mock` of `../atomic-write.js` that throws an `ENOSPC` error once, because no filesystem state can make the rename fail after both checks pass.
- `product/specs/tts.md` does not exist yet; subplan 13 creates it and copies every failure line from the landed code. Add this failure line to subplan 13's Errors list so the spec it writes includes it (see [Assumption 5](#assumptions)).

## Preserved behavior

1. An `--output` into a nested missing directory is created and written; a regression would refuse or fail a valid nested target. Pinned by `writeTtsClip` "writes an --output target into a nested missing directory" in `src/tts/write-clip.test.ts`.
2. The default target creates `.janissary/tts` and writes the clip there; a regression would fail the default write. Pinned by "creates .janissary/tts for the default target and writes the clip there".
3. A target whose parent became an outside symlink during the call is refused with `Outside the workspace: <path>.` and nothing is written outside; a regression would move the check after the write. Pinned by `runTts write-time confinement` "refuses a default target whose .janissary/tts became an outside symlink during the call" in `src/tts/run.test.ts`.
4. `runTts` rejects with the abort error when the signal aborts; a regression would turn cancellation into a failure line. Pinned by `runTts cancellation` "rejects and writes nothing when a valid response arrives after the abort".

## Assumptions

1. `runFileOperation` catches a thrown error and returns `{ ok: false, reason: fileOperationReason(error) }`: `src/file-navigator/file-operation-result.ts:34` "export function runFileOperation".
2. `fileOperationReason` maps known codes (EACCES, ENOSPC, EROFS, …) to fixed sentences and any other code to `Filesystem error <code>; check the item and destination, then try again`: `src/file-navigator/file-operation-result.ts:26` "export function fileOperationReason".
3. `mkdirSync` with `recursive: true` throws `ENOTDIR` when a path component is a regular file, and `createRequestedTargetCheck` treats `ENOTDIR` as an absent path, so the first check passes and the mkdir fails: `src/file-read/policy.ts:92` "return code === 'ENOENT' || code === 'ENOTDIR';".
4. `resolveMutationTarget` refuses a `.janissary` segment as Protected file: `src/file-write/target.ts:130` "checkProtectedPath(path.relative(root, resolved))".
5. Subplan 13 writes `product/specs/tts.md` and lists the failure lines: `product/plans/ready/tts-command-elevenlabs-13-typed-command-and-help.md:40` "**Errors**".
6. `atomicWriteFile` removes its temporary file when the write or rename throws: `src/atomic-write.ts:17` "rmSync(temporary, { force: true })".

## Existing functionality

1. `runFileOperation` and `fileOperationReason` in `src/file-navigator/file-operation-result.ts:34`, reused for both wrapped calls.
2. `mutationFailureLine` in `src/file-write/outcome.ts:23` "export function mutationFailureLine", already used by `src/tts/write-clip.ts` for the default target's refusal.
3. The same wrapping pattern in `src/file-write/filesystem.ts:34` "return runFileOperation(() => atomicWriteFile(destination.value, encoded));".

## Implementation steps

1. In `src/tts/write-clip.ts`, replace the private `TargetCheck`-returning builders with ones that return the check and the shown path together (`outputCheck` shows the typed `--output`; `defaultCheck` shows the root-relative path it already computes). In `writeTtsClip`, run the parent `mkdirSync` through `runFileOperation` and return `{ error: mutationFailureLine(reason, shown) }` on failure, then the second check, then `atomicWriteFile` through `runFileOperation` with the same mapping. `runTts` in `src/tts/run.ts` needs no change because it already returns `failure(written.error)`. Build: `$janissary/scripts/run.mjs check-diff`.
2. Add the tests below. Build: `$janissary/scripts/run.mjs check-diff`.
3. In `product/plans/ready/tts-command-elevenlabs-13-typed-command-and-help.md`, add to the Errors list the filesystem-error line printed when writing the clip fails, in `file write`'s reason wording followed by the shown path. Build: `$janissary/scripts/run.mjs check-diff`.

Example, with `.janissary` a regular file in the project:

```
tts text Hi
Filesystem error ENOTDIR; check the item and destination, then try again: .janissary/tts/tts-20261221-143005.wav.
```

## Tests

- `src/tts/write-clip.test.ts`: "returns a failure line when the default target's .janissary is a regular file" creates `root/.janissary` as a file and asserts `{ error: 'Filesystem error ENOTDIR; …: .janissary/tts/tts-20261221-143005.wav.' }` and that `.janissary` is still a file (requirements 1, 3, 4).
- `src/tts/write-clip.test.ts`: "returns a failure line naming the typed --output when the clip write fails" makes the mocked `atomicWriteFile` throw an `ENOSPC` error and asserts `{ error: 'The disk is full; free some space, then try again: clips/hi.wav.' }` and that no file exists in `root/clips` (requirements 2, 3, 4, 6).
- `src/tts/run.test.ts`: "resolves a failure when the default target's .janissary is a regular file" asserts `runTts` resolves `{ kind: 'failure', text: <the ENOTDIR line> }` after a successful synthesis (requirement 5).

## Out of scope

- The zero-second clip entry in `product/backlog/pull-request.md`, handled by a later run.
- Caller-side handling in subplans 11, 12, 16, 18, and 19, which call `runTts` and get the failure line unchanged.
- Writing `product/specs/tts.md`, which subplan 13 creates.

## Verification

Run `$janissary/scripts/run.mjs check-diff`; it must pass with the new tests. No caller registers `tts` yet, so there is no command to type in a running app; the new `runTts` test is the end-to-end check at the core. Confirm by reading `src/tts/write-clip.ts` that the order is check, mkdir, check, write, and that `src/tts/run.ts` is unchanged. A thrown error from `writeTtsClip` in any new test, or a changed confinement test, is a failure.
