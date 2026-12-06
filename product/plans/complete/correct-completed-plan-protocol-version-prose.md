# Correct completed-plan prose that still promises protocol version 51

**Complexity: 1/10** — 0 production lines or files, 6 plan acceptance requirements, 0 test scenarios and 0 new units, with no code change (p=2.95).

## Goal

Two completed plans still describe the remote wire as ending at protocol version 51, while the constant, the source changelog, the spec and the pinned test all say 52. A worker implementing a later fix from those promises could reinstate version 51, drop the harness's scoped credential from the spawn frame, and leave reattached harnesses refused after adoption. The goal is to make those two plans state the current contract: version 51 added launch identity and file-tool kind to `mcp-call`, version 52 added the harness's scoped MCP credential on the spawn frame and process state, and a version-51 peer is refused at the handshake.

## Requirements

1. The own completed plan's Assumption 5 states `REMOTE_PROTOCOL_VERSION = 52`, names the version 51 and version 52 bumps in that order, and states that a version-51 peer is refused at the handshake.
2. The own completed plan's Implementation step 4 finishes the wire changes at version 52 rather than 51 and carries the same two-bump ordering.
3. The own completed plan's Tests bullet verifies protocol version 52 and a version-51 peer refusal rather than version 51.
4. The remote-relay subplan's Requirement 5 states that the protocol becomes 52 after version 51, that a version-51 peer is refused, and that neither added field can be dropped by a mixed deployment.
5. The remote-relay subplan's design decision about the constant records both bumps in order — 50 to 51 for `mcp-call` identity, then 51 to 52 for the spawn-frame credential — and names the existing handshake refusal of a version-51 peer.
6. The remote-relay subplan's Verification connects a scratch remote harness on protocol 52 and confirms a version-51 peer is refused with the existing version-mismatch message.

## Design decisions

- Edit only `product/plans/complete/expose-the-existing-open-and-edit-commands-over-mcp.md` and `product/plans/complete/expose-the-existing-open-and-edit-commands-over-mcp-13-remote-relay-and-identity.md`, the two files named by the backlog entry. The pending subplan 15 in `product/plans/ready/` also mentions version 51 but belongs to that subplan's own work and stays byte-for-byte unchanged.
- Treat `src/remote/protocol.ts` and `product/specs/remote-server.md` as the source of truth. Both already describe 51 then 52 correctly, so neither is edited.
- State version 51 before version 52 in every corrected sentence and name the version-51 peer refusal, matching the committed changelog at `src/remote/protocol.ts:287`–`292` and the spec note at `product/specs/remote-server.md:364`.
- Refresh the `path:line` references inside the sentences being edited so they point at the current constant and handshake check, rather than leaving an edited sentence pointing at the old lines.
- Leave the constant, the handshake, the frame definitions and all tests unchanged. The test whose title still says 51 is a separate backlog entry and is out of scope here.

## Preserved behavior

1. The wire contract stays at version 52 and the exact-version handshake keeps refusing older peers. `src/remote/protocol.test.ts`'s `mentions the current version in the source changelog` test pins the changelog-to-constant agreement and must keep passing.
2. Launch identity on `mcp-call` and the harness-scoped credential on spawn and process state keep their implemented frames and refusal path. `src/remote/protocol.test.ts`'s `rejects a remote speaking older protocol version %i` test pins the handshake refusal and must keep passing.

## Assumptions

1. `src/remote/protocol.ts:293` declares `export const REMOTE_PROTOCOL_VERSION = 52;` and lines 287–292 hold the version 51 and version 52 changelog entries.
2. `src/remote/protocol.ts:386` rejects a mismatched version with a message naming both versions.
3. `product/specs/remote-server.md:364` states both bumps and the version-51 peer refusal.
4. `src/remote/protocol.test.ts:1433` asserts `expect(REMOTE_PROTOCOL_VERSION).toBe(52)`.
5. `product/plans/complete/expose-the-existing-open-and-edit-commands-over-mcp.md:77,106,121` and `product/plans/complete/expose-the-existing-open-and-edit-commands-over-mcp-13-remote-relay-and-identity.md:17,25,73` are the six stale sentences named by the backlog entry.

## Existing functionality

1. `src/remote/protocol.ts:287`–`292` carries the committed version history that names version 51's `mcp-call` fields and version 52's spawn-frame credential, with the version-51 peer refusal; reuse its wording rather than inventing a new description.
2. `product/specs/remote-server.md:364` already states the two bumps and the version-51 refusal in user-visible terms; reuse its ordering and terminology.

## Implementation steps

1. In `product/plans/complete/expose-the-existing-open-and-edit-commands-over-mcp.md`, rewrite Assumption 5, the last sentence of Implementation step 4, and the protocol-version clause of the Tests bullet. Each sentence names version 52, describes version 51's identity fields before version 52's scoped credential, and states that a version-51 peer is refused at the handshake; point the line references at the current constant and handshake check. Leave every other line of the plan untouched. Build and verify with `$janissary/scripts/run.mjs check-diff`.
2. In `product/plans/complete/expose-the-existing-open-and-edit-commands-over-mcp-13-remote-relay-and-identity.md`, rewrite Requirement 5, the design-decision bullet about `REMOTE_PROTOCOL_VERSION`, and the protocol-version clauses of Verification. Requirement 5 and the decision name both bumps in order and the version-51 peer refusal; Verification connects on protocol 52 and expects a version-51 peer to be refused with the existing mismatch message. Leave the subplan's historical Assumptions and Implementation steps untouched. Build and verify with `$janissary/scripts/run.mjs check-diff`.
3. Read all six edited sentences back against `src/remote/protocol.ts` and `product/specs/remote-server.md` and confirm no code, test, spec, help page, pending plan, PR title or PR description changed. Build and verify with `$janissary/scripts/run.mjs check-diff`.

## Tests

No automated test covers plan prose, and no test is added. The existing `src/remote/protocol.test.ts` version suite stays green unchanged: `is 51`'s literal `REMOTE_PROTOCOL_VERSION` assertion, `mentions the current version in the source changelog`, and `rejects a remote speaking older protocol version %i`. Verification is by reading the six edited sentences against the code and spec.

## Out of scope

- Changing `REMOTE_PROTOCOL_VERSION`, the handshake, `mcp-call` or spawn frames, or any source or test file.
- Renaming the `it('is 51')` test in `src/remote/protocol.test.ts`; that is a separate backlog entry.
- Editing the pending subplan 15 in `product/plans/ready/`.
- Editing functional specs or help pages; both already say 52 correctly.
- Editing the pull request title or description.

## Verification

Run `$janissary/scripts/run.mjs check-diff` and `npm --silent run check:diff -- --quiet`; both stay green. Read the three edited sentences in each completed plan and confirm each names version 52, gives version 51 before version 52, and states the version-51 peer refusal. Confirm `src/remote/protocol.ts`, `src/remote/protocol.test.ts`, `product/specs/remote-server.md`, the pending subplan 15, the PR title and the PR description are unchanged. An edit is incomplete if any of the six sentences still promises version 51 as the current wire or a version-50 peer as the mismatch.
