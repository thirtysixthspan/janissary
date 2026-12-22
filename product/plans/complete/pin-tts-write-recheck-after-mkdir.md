# Pin the tts clip write's target re-check after directory creation

**Complexity: 1/10** — 0 production lines or files, 5 requirements, 2 test scenarios (p=3.25)

## Goal

`writeTtsClip` checks the clip's target, creates its parent directory, and checks the target again before writing, so that a parent directory or `.janissary/tts` swapped for a symlink leading outside the workspace during the call is refused. Every existing symlink test is already refused by the first check, so deleting the second check leaves the suite green. This fix adds tests that pass the first check and swap the directory for an outside symlink during directory creation, so the re-check the plan promises in requirement 24 of `product/plans/complete/tts-command-with-elevenlabs-provider.md` is pinned where that plan places it.

## Requirements

1. A typed `--output` of `link/hi.wav`, where `link` is a real directory when the first check runs and is replaced by a symlink to an outside directory during directory creation, returns `{ error: 'Outside the workspace: link/hi.wav.' }` ("a parent or `.janissary/tts` swapped for a symlink leading outside the root during the call is refused").
2. In the case of requirement 1, nothing is written to the outside directory and `atomicWriteFile` is never called ("No file is written").
3. A default target whose `.janissary/tts` is a real directory when the first check runs and is replaced by a symlink to an outside directory during directory creation returns `{ error: 'Outside the workspace: .janissary/tts/<default name>.' }` (same quote as requirement 1).
4. In the case of requirement 3, nothing is written to the outside directory and `atomicWriteFile` is never called (same quote as requirement 2).
5. The spec's Output section states that the target is checked again after its directories are created, so a directory swapped for a link leading outside the workspace during the write is refused.

## Design decisions

- Simulate the race by mocking `node:fs` with an `importOriginal` partial mock whose `mkdirSync` is a `vi.fn` passing through to the real one, and give the first call during the write a one-time implementation that removes the real directory, creates the symlink, and then performs the real `mkdirSync`. This reaches the window between the two checks without changing `src/tts/write-clip.ts` (backlog entry Proposal: "spying on `node:fs` `mkdirSync`"; [Assumption 4](#assumptions)).
- Arm the one-time implementation only after the test's own setup `mkdirSync` calls, because the test file imports the same mocked `mkdirSync`.
- Clear mock call history in `beforeEach`, because the file's `atomicWriteFile` mock is shared across tests and the new cases assert it was never called.
- Make no production change: the re-check already exists at `src/tts/write-clip.ts:53` ([Assumption 1](#assumptions)).

## Preserved behavior

1. An `--output` whose parent is already an outside symlink is refused by the first check, without creating a directory, pinned by `refuses an --output whose parent is a symlink to an outside directory` in `src/tts/write-clip.test.ts`.
2. A default target whose `.janissary/tts` is already an outside symlink is refused, pinned by `refuses a default target whose .janissary/tts is a symlink to an outside directory` in `src/tts/write-clip.test.ts`.
3. A missing nested `--output` directory is created and the clip written, pinned by `writes an --output target into a nested missing directory` in `src/tts/write-clip.test.ts`; the passthrough `mkdirSync` mock must not alter it.
4. A clip write failure resolves as a failure line, pinned by `returns a failure line naming the typed --output when the clip write fails` in `src/tts/write-clip.test.ts`.

## Assumptions

1. The second check runs after directory creation at `src/tts/write-clip.ts:53` (`const confirmed = check();`), and the directory is created at `src/tts/write-clip.ts:51` (`mkdirSync(path.dirname(planned.path), { recursive: true })`).
2. A typed `--output` is checked by `resolveTtsOutput` at `src/tts/output-path.ts:30`, whose refusal line quotes the typed path through `mutationFailureLine(target.reason, output)`.
3. The default target is checked by `createRequestedTargetCheck` at `src/file-read/policy.ts:96`, which resolves the real target with `canonicalPath(target)` on each call, so a swapped symlink is seen by the second check.
4. `src/tts/write-clip.ts:1` imports `mkdirSync` from `node:fs` as a named ESM import, so a `vi.mock('node:fs', async (importOriginal) => …)` partial mock, as in `src/atomic-write.test.ts:8`, is the way to intercept it.

## Existing functionality

1. The partial `node:fs` mock pattern at `src/atomic-write.test.ts:8` (`return { ...actual, renameSync: vi.fn(actual.renameSync), …}`) is reused for `mkdirSync`.
2. The `atomicWriteFile` passthrough mock at `src/tts/write-clip.test.ts:21` (`atomicWriteFile: vi.fn(actual.atomicWriteFile)`) is reused for the never-called assertion.
3. The `root` and `outside` temp directories at `src/tts/write-clip.test.ts:29` are reused for the fixtures.

## Implementation steps

1. In `src/tts/write-clip.test.ts`, add the partial `node:fs` mock with a passthrough `mkdirSync`, a `vi.clearAllMocks()` call in `beforeEach`, a small helper that arms the one-time swap of a given directory for a symlink to `outside`, and the two cases of requirements 1 to 4. Build command: `$janissary/scripts/run.mjs check-diff`.
2. In `product/specs/tts.md`, add the sentence of requirement 5 to the Output section. Build command: `$janissary/scripts/run.mjs check-diff`.

## Tests

- `src/tts/write-clip.test.ts`: `refuses an --output whose parent is swapped for an outside symlink while its directory is created` (requirements 1, 2) and `refuses a default target whose .janissary/tts is swapped for an outside symlink while it is created` (requirements 3, 4).
- Each new case must fail when `src/tts/write-clip.ts:53–54` is removed: confirmed once by temporarily deleting the re-check and running the file, then restoring it.
- The existing `src/tts/write-clip.test.ts` and `src/tts/run.test.ts` cases keep passing unchanged.

## Out of scope

- Any change to `src/tts/write-clip.ts` or the rest of the tts code.
- Reproducing real filesystem timing; the race stays simulated through the mock.
- The other entries in `product/backlog/pull-request.md`.

## Verification

Run `$janissary/scripts/run.mjs check-diff`; it must pass. Then delete lines 53–54 of `src/tts/write-clip.ts` (`const confirmed = check();` and its `if`), adjusting the final return to use `planned`, run `npx vitest run src/tts/write-clip.test.ts`, and confirm both new cases fail with a written clip path instead of the refusal line; restore the file and confirm `git diff src/tts/write-clip.ts` is empty.
