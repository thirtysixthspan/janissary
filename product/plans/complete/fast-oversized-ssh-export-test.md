# Compare the oversized ssh config natively in the export test

**Complexity: 1/10** — test-only change, 0 production lines, 0 production files, 2 requirements (p=2.61)

## Goal

The test `refuses an oversized target with manual hosts and leaves its bytes unchanged` timed out at Vitest's 5000ms limit. It should finish quickly without a longer timeout and without checking less.

## Requirements

1. The oversized-target test finishes in milliseconds, with no timeout override. From the request: "fix this test so it doesnt timeout or run long".
2. The test still fails if any byte of the oversized target changes. From the hosts spec: a config that is too large "is left exactly as it was".

## Design decisions

- Compare the two file reads with `Buffer.equals` and assert the result is `true`. Vitest's `toEqual` walks a Buffer element by element, which took about one second for this 1 MiB file on an idle machine. `Buffer.equals` compares the same bytes natively.
- Keep the fixture's size, because it must exceed the reader's limit (see Assumptions 1).

## Preserved behavior

1. An oversized target is refused with `file is too large`, is never written, and must never lose or change a byte. Pinned by `refuses an oversized target with manual hosts and leaves its bytes unchanged`.

## Assumptions

1. The reader rejects files over 1 MiB: `src/plugins/hosts/ssh-config-file.ts:5`, `const MAX_BYTES = 1024 * 1024`.

## Existing functionality

1. Byte comparison with `Buffer.equals` in tests: `src/file-write/edit.test.ts:49`, `readFileSync(file).equals(Buffer.from(before))`.

## Implementation steps

In `src/plugins/hosts/export-ssh.test.ts`, replace the deep-equality assertion on the oversized file with a `Buffer.equals` assertion. Build with `$janissary/scripts/run.mjs check-diff`.

## Tests

`src/plugins/hosts/export-ssh.test.ts` covers both requirements through the existing oversized-target test. No new test is needed because application behavior does not change.

## Out of scope

Production code, the 1 MiB limit, the global test timeout, and `toEqual` comparisons of small Buffers in other tests.

## Verification

Run `$janissary/scripts/run.mjs check-diff`. Then run `npx vitest run --project server src/plugins/hosts/export-ssh.test.ts --reporter=verbose` and confirm that the oversized-target test passes in well under 100ms. A duration near one second means the slow comparison is still in place.
