# Align the protocol-version test title with the asserted version

**Complexity: 1/10** — no production lines or files changed, three acceptance criteria, no new scenarios or units (p=2.56)

## Goal

A test in `src/remote/protocol.test.ts` pins the remote protocol constant with a literal assertion but carries a title naming the previous version. A reader who trusts the name misstates the wire contract. Rename only the title to the version the body already asserts, leaving the assertion untouched.

## Requirements

1. The `describe('protocol version')` case currently titled `is 51` is titled `is 52`, matching its `expect(REMOTE_PROTOCOL_VERSION).toBe(52)` ("Change the title in `src/remote/protocol.test.ts` from `is 51` to `is 52`").
2. The literal assertion remains `toBe(52)` ("keeping the literal assertion on `REMOTE_PROTOCOL_VERSION` unchanged"); no source value, assertion, or other test changes.
3. No other version-named test in the same file has a title that disagrees with its body ("scan the same file for any other version-named test whose title disagrees with its body").

## Design decisions

- Edit only the `it(...)` title string, because the comment above the case already explains why the version is pinned as a literal and needs no change.
- Verify the rest of the file by reading titles against their bodies rather than renaming any further case, because the entry reports one stale title and forbids other test changes.
- Leave specs, help, and documentation alone: the change is a test-title correction with no runtime behavior change, and the spec already names both protocol bumps.

## Preserved behavior

1. The protocol constant stays pinned as a literal so a frame added without its version bump fails a test instead of two hosts agreeing on a number while disagreeing on its contract. The existing `it('is 51', ...)` case in `src/remote/protocol.test.ts` (renamed, still asserting `toBe(52)`) pins this and must keep passing.

## Assumptions

1. `src/remote/protocol.ts:293` declares `export const REMOTE_PROTOCOL_VERSION = 52;`, the authority for the corrected title.
2. `src/remote/protocol.test.ts:1432-1434` holds `it('is 51', () => { expect(REMOTE_PROTOCOL_VERSION).toBe(52); });`, the only case whose title disagrees with its body.
3. `product/specs/remote-server.md:364` already records version 51's identity fields and version 52's scoped credential in order, so no spec edit is needed.

## Existing functionality

1. `src/remote/protocol.test.ts:1430-1434` already pins the version via a literal assertion with an explanatory comment; the rename reuses that case without adding a test.
2. `src/remote/protocol.ts:293` is the single definition of the version constant that both ends check at the handshake.

## Implementation steps

1. In `src/remote/protocol.test.ts`, change the title of the `it` inside `describe('protocol version')` from `is 51` to `is 52`, leaving the assertion and the preceding comment byte-for-byte unchanged. Build command: `npm --silent run check:diff -- --quiet` (the workflow wrapper for `$janissary/scripts/run.mjs check-diff`).
2. Read the remaining version-named cases in the same file and confirm each title matches its body (for example `refuses a version 50 handshake` uses `version: 50` and `refuses a version-47 peer at the exact-version handshake` uses `version: 47`). Make no further edits. Build command: `npm --silent run check:diff -- --quiet`.

## Tests

No new automated tests: this is a test-title correction with no application behavior change. The renamed case itself remains the regression pin for the literal version, and `npm --silent run check:diff -- --quiet` runs it with lint and typecheck.

## Out of scope

No source, spec, help, or documentation changes. No changes to any assertion, to the version constant, or to any test other than the one title.

## Verification

Run `npm --silent run check:diff -- --quiet` after the edit; lint, typecheck, and the related server tests must pass. Manually read `describe('protocol version')` in `src/remote/protocol.test.ts` and confirm the title reads `is 52` with `expect(REMOTE_PROTOCOL_VERSION).toBe(52)` unchanged, and that `src/remote/protocol.ts:293` still declares version 52. An incomplete edit would show the old `is 51` title or a changed assertion.
