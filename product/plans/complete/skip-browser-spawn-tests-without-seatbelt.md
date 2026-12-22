# Skip the confined browser spawn tests on hosts without Seatbelt

**Complexity: 1/10** — no production lines or files, 4 requirements, 2 test scenarios (p=3.12)

## Goal

Make the server suite pass on hosts without macOS Seatbelt, including the `ubuntu-latest` runner behind CI's `tests` job. Six tests in `src/sandbox/browser/spawn.test.ts` return early when `sandboxAvailable()` is false, so they run no `expect` and fail the runtime assertion check that `vitest.config.ts` now applies. They should be reported as skipped on those hosts and keep their full assertions on macOS.

## Requirements

1. On a host where `sandboxAvailable()` is false, each of the six tests is reported as skipped rather than failed or passed ("fails six sandbox browser spawning tests on any host without macOS Seatbelt").
2. On a host where `sandboxAvailable()` is true, the same six tests run with every assertion they have today.
3. The `vitest/no-conditional-in-test` baseline entry for `src/sandbox/browser/spawn.test.ts` is gone from `eslint-suppressions.json`, and lint exits 0.
4. `product/specs/testing.md` says that a test needing a missing host feature is skipped rather than returning early.

## Design decisions

- Replace each early return with `it.skipIf(!sandboxAvailable())`, the form `src/sandbox/index.test.ts` already uses for a single Seatbelt-dependent test ([assumption 1](#assumptions)). The six tests sit among four that run on every host, so a per-test skip keeps their titles, order, and shared setup, where a `describe.skipIf` group would move them.
- Skip rather than add an assertion for the unavailable case. The tests describe the confined spawn, which cannot exist without Seatbelt, and the unconfined spawn already has its own tests in the same file.
- Leave `expect.requireAssertions` on for the server and client projects.
- Remove the baseline entry with `npx eslint . --prune-suppressions`, since the six recorded `if` statements no longer exist.

## Preserved behavior

1. The server and client projects keep requiring an assertion. Regression to prevent: the failure is silenced by turning the option off. Pinned by `scripts/vitest-config.test.mjs`.
2. A browser spawn that cannot be confined still receives no credentials, on every host. Regression to prevent: the skip spreads to the tests of the unconfined path. Pinned by `src/sandbox/browser/spawn.test.ts` "hands a browser no credentials when the host cannot confine it".

## Assumptions

1. The per-test skip is an established form: `src/sandbox/index.test.ts:323` `it.skipIf(!sandboxAvailable())(`.
2. Availability is decided by platform and the presence of the binary, and is fixed for the process: `src/sandbox/confinement.ts:7` `process.platform === 'darwin' && existsSync('/usr/bin/sandbox-exec')`.
3. The six early returns are the only baselined violations in the file: `eslint-suppressions.json:1565-1569` `"vitest/no-conditional-in-test"` with `"count": 6`.

## Existing functionality

1. The host check the tests already import: `src/sandbox/index.ts:42` `export function sandboxAvailable(): boolean`.
2. The spec section this extends: `product/specs/testing.md:197` `### Runtime assertion check`.

## Implementation steps

1. In `src/sandbox/browser/spawn.test.ts`, change the six affected tests to `it.skipIf(!sandboxAvailable())` and delete their early returns, leaving their bodies otherwise unchanged. Run `npx eslint . --prune-suppressions` to drop the file's entry from `eslint-suppressions.json`. Build command: `$janissary/scripts/run.mjs check-diff`.
2. In the "Runtime assertion check" section of `product/specs/testing.md`, state that a test needing a host feature is skipped where that feature is missing. Build command: `$janissary/scripts/run.mjs check-diff`.

## Tests

No new tests. The change is to existing tests in `src/sandbox/browser/spawn.test.ts`:

- Requirement 1: with `process.platform` overridden to `linux` before the file loads and `expect.requireAssertions` on, the file fails six tests before the change and reports four passed and six skipped after it. CI's `tests` job confirms the same on a real Linux host.
- Requirement 2: on macOS the file reports ten passed and none skipped.

## Out of scope

- Other early returns or conditionals recorded in the lint baseline.
- The other findings recorded for the pull request.

## Verification

Run `$janissary/scripts/run.mjs check-diff`. Then:

1. Run `npx vitest run --project server src/sandbox/browser/spawn.test.ts` on macOS and expect ten passed. A skipped test means the condition is inverted.
2. Run the same file with `process.platform` overridden to `linux` from a scratch setup file and expect four passed and six skipped. A failure reading "expected any number of assertion, but got none" means an early return remains.
3. Run `npm run lint` and expect exit 0. Exit 2 means the baseline was not pruned.
4. After pushing, confirm the pull request's `tests` job passes.
