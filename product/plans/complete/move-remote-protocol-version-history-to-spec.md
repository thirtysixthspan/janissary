# Move the remote protocol's per-version rationale into the spec

**Complexity: 2/10** — ~9 added production lines, 3 production files, 4 requirements, 0 new test scenarios (p=3.81)

### Goal

The version-history comment above `REMOTE_PROTOCOL_VERSION` in `src/remote/protocol.ts` has grown to roughly three times the size of the codec below it, so every reader of the codec scrolls past hundreds of comment lines and every protocol bump appends to them. Move that history, verbatim, into a new protocol-versions section of `product/specs/remote-server.md`, where a maintainer diagnosing a version mismatch would actually look, and leave only the durable handshake invariant beside the constant.

### Requirements

1. The comment above `REMOTE_PROTOCOL_VERSION` is condensed to the durable invariant: the exact-version handshake exists because a peer that merely ignores a field looks healthy while doing the wrong thing, and a parked peer is refused at relay time by the version its peer record carries. It also points at the new spec section as the home for the next bump's entry.
2. Every per-version entry from the old comment, versions 1 through 57 and including the entries that note particular fields extended the history without moving the constant, appears verbatim in the new protocol-versions section of `product/specs/remote-server.md`, so the audit trail survives intact.
3. The spec's existing per-version discussion in its Failures section becomes part of that new section instead of a competing fragment: those paragraphs move there unchanged in wording, under a heading for the behavior each version carries, and Failures keeps a short pointer plus its non-version content (the refusal frame, stray-output handling, frame validation, and the narrower attach handshake).
4. No wire behavior changes: the constant, the handshake, the codec, and the frame shapes stay exactly as they are, and `src/remote/protocol.test.ts` and `src/remote/channel/index.test.ts` pass without modification.

### Design decisions

- The condensed comment keeps the exact string `Version 57` (see Assumptions), states the carries-not-shape invariant and the parked-peer relay refusal in a few lines, and names `product/specs/remote-server.md`'s protocol-versions section as the place the next entry goes, so this file does not regrow a changelog.
- The moved history keeps its original wording and line breaks with only the `//` markers stripped, and the spec paragraphs moved out of Failures keep their wording too, so no rationale or per-version behavior sentence is lost or rewritten; the section intro states the invariant once, the history records why each bump was needed, and the behavior paragraphs record what each version carries.
- The two comments that cite the old version-18 comment in `protocol.ts` are repointed at the version-18 entry in the new spec section, and the spec paragraph that cited "the comment above the protocol version" is updated to cite the history in the new section; these are comment-only pointer fixes with no behavior change.
- The new section sits immediately before Failures, since Failures opens with the version-mismatch refusal that the section explains, and Failures gains a one-sentence pointer to it.

### Preserved behavior

1. A mismatched protocol version is refused at the handshake naming both versions; the regression that must never occur is an older peer being admitted and silently dropping a field it should honor. Representative existing test: `rejects a mismatched protocol version, naming both versions` in `src/remote/protocol.test.ts` must keep passing.
2. Every older version from 1 to 56 is refused by `parseHandshake`; the regression is an older version slipping through after a comment-only change. Representative existing test: `rejects a remote speaking older protocol version %i` in `src/remote/protocol.test.ts` must keep passing.
3. The current version stays pinned at 57 and mentioned above the constant; the regression is the constant or its pin moving as a side effect of a comment move. Representative existing test: `is pinned at 57` in `src/remote/protocol.test.ts` must keep passing.
4. The frame codec round-trips and refuses malformed frames exactly as before; the regression is any frame shape changing while comments move. Representative existing test: `round-trips every client frame` in `src/remote/protocol.test.ts` must keep passing.

### Assumptions

1. `src/remote/protocol.test.ts:1737` asserts the source above the constant contains `Version ${REMOTE_PROTOCOL_VERSION}`, quoted as `` `Version ${REMOTE_PROTOCOL_VERSION}` ``, so the condensed comment must still contain the exact string `Version 57` for Requirement 4 to hold with the test unchanged.
2. `src/remote/protocol.ts:348` is `export const REMOTE_PROTOCOL_VERSION = 57;`, quoted as `REMOTE_PROTOCOL_VERSION = 57`, and stays untouched, as do the handshake and codec below it.
3. `product/specs/remote-server.md:378` says `The comment above the protocol version records these frames`, quoted as `comment above the protocol version`, which becomes false once the history moves and must be repointed.

### Existing functionality

1. The hand-copied per-version text in `src/remote/protocol.ts:7` onward, introduced by `// The contract's version, checked at the handshake.`, is the source to move; its wording is reused as the spec section's history.
2. The per-version paragraphs in `product/specs/remote-server.md` under Failures, starting `The protocol version covers what the frames carry, not only their shape.`, are the existing discussion to relocate into the new section.
3. The pinned-version and source-changelog tests in `src/remote/protocol.test.ts:1712` under `describe('protocol version', …)` pin the behavior the move must not disturb.

### Implementation steps

Land in one commit, keeping `npm --silent run check:diff -- --quiet` green after the move: first replace the version-history comment above `REMOTE_PROTOCOL_VERSION` in `src/remote/protocol.ts` with the condensed invariant and pointer (build command: `$janissary/scripts/run.mjs check-diff`); then add the `### Protocol versions` section to `product/specs/remote-server.md` before Failures, containing the invariant intro, the moved history verbatim, a `#### Behavior specified per version` heading, and the paragraphs moved out of Failures including the version-47 paragraph with its pointer sentence updated (build command: `$janissary/scripts/run.mjs check-diff`); then leave a one-sentence pointer to the new section in Failures where the moved paragraphs stood (build command: `$janissary/scripts/run.mjs check-diff`); finally repoint the version-18 comment citations in `src/remote/pty-session.ts` and `src/remote/serve/processes/detect.ts` at the new section (build command: `$janissary/scripts/run.mjs check-diff`).

### Tests

Documentation- and comment-only change with no code behavior to add tests for, so no new tests. `src/remote/protocol.test.ts` (including `is pinned at 57`, `mentions the current version in the source changelog`, and the per-version refusal cases) and `src/remote/channel/index.test.ts` must pass unchanged, covering Requirements 4 and the preserved behaviors above. Verify the move itself by checking that every non-empty line of the old comment, with its `//` marker stripped, appears in the new spec section in order, and that the paragraphs moved out of Failures still appear in the spec.

### Out of scope

- Any change to `REMOTE_PROTOCOL_VERSION`, the handshake line, the codec, or any frame shape.
- Rewriting, summarizing, or rewording the moved entries beyond stripping comment markers and updating the two stale pointers to the old comment's location.
- Changes to `help/` or `documentation/user-documentation/`, which describe the version-mismatch message but not where the rationale lives; that behavior does not change.
- The other items in `product/backlog/technical-debt.md`, which stay as they are.

### Verification

Run `$janissary/scripts/run.mjs check-diff` (via `npm --silent run check:diff -- --quiet`) and confirm it is clean, which runs lint, typecheck, and the tests for the changed paths including `src/remote/protocol.test.ts` and `src/remote/channel/index.test.ts`. By reading `src/remote/protocol.ts`, confirm the constant line and everything below it are unchanged and the comment above it is the short invariant ending in a pointer to the spec section. By reading the new protocol-versions section in `product/specs/remote-server.md`, confirm versions 1 through 57 each have their entry, including the entries noting fields that extended the history without moving the constant, and that the paragraphs formerly in Failures are present under the per-version behavior heading; the edit is incomplete if any old comment line is missing from the section or any moved paragraph still sits in Failures.
