# Refuse a remote host that predates serve-web at the handshake

**Complexity: 2/10** — ~6 added lines in 1 file, 5 requirements, 3 scenarios (p=4.07)

## Goal

A remote web server is now started as the far side's own `serve-web`, found on its install `bin/`. A remote host running the previous release has neither the program nor the install `bin/` on its spawn `PATH`, yet it still speaks protocol version 54 and passes the handshake, so every `serve web` from its shells opens a tab that closes at once with only a pty exec error. Moving the remote protocol version to 55 makes such a host fail the handshake with the existing "update janissary so both hosts match" message instead.

## Requirements

1. `REMOTE_PROTOCOL_VERSION` is 55 — from "raise `REMOTE_PROTOCOL_VERSION` from 54 to 55".
2. A peer announcing version 54 is refused at the handshake with the message naming both versions — from "a mismatched remote is refused at the handshake with the existing 'update janissary so the hosts match' message".
3. The changelog comment above the constant has a `Version 55` note saying a remote web server is started as the far side's own `serve-web` on its install `bin/`, so a version-54 peer, which has neither, is refused rather than admitted to fail at spawn — from "add a `Version 55` note to the changelog comment above it".
4. `product/specs/remote-server.md` has a paragraph beside the existing version-bump paragraphs stating the same reason — from "Add one paragraph to `product/specs/remote-server.md`".
5. `product/specs/serve-web.md` under **Where the server runs** says a remote host must run a Janissary with `serve-web`, which the protocol version enforces — from the entry's Proposal.

## Design decisions

- Bump the version rather than add a far-side capability check: the remote-server spec says "The protocol version covers what the frames carry, not only their shape", and the spawn frame's `launch.shell: 'serve-web'` is a value the far side must honor.
- Leave the frame shape, the serve plugin, and the handshake code unchanged; the existing exact-version comparison already produces the refusal.

## Preserved behavior

1. A mismatched handshake is still refused with a message naming both versions; pinned by `refuses a version 50 handshake` in `src/remote/protocol.test.ts`.
2. The changelog names the current version; pinned by `mentions the current version in the source changelog` in `src/remote/protocol.test.ts`.
3. A remote `serve web` still joins the origin's channel with the same launch; pinned by `joins a remote origin's channel and names its host in the URL, with no far-side check` in `src/plugins/serve/activate.test.ts`.

## Assumptions

1. The handshake compares versions exactly: `src/remote/protocol.ts:415` `if (version !== REMOTE_PROTOCOL_VERSION)`.
2. The remote serve launch names the program: `src/plugins/serve/command.ts:6` `const SERVER_PROGRAM = 'serve-web';`.
3. The far side puts its install `bin/` on spawn `PATH` only from this pull request: `src/sandbox/environment.ts:138` `export function withInstallBin`.

## Existing functionality

1. The version constant and changelog comment: `src/remote/protocol.ts:322` `export const REMOTE_PROTOCOL_VERSION = 54;`.
2. The literal pin: `src/remote/protocol.test.ts:1594` `it('is 54'`.

## Implementation steps

1. In `src/remote/protocol.ts`, add the `Version 55` note after the version-54 note and its extensions, and set `REMOTE_PROTOCOL_VERSION` to 55. In `src/remote/protocol.test.ts`, rename the pin to `is 55` and expect 55. Build: `$janissary/scripts/run.mjs check-diff`.
2. Add the version-55 paragraph to `product/specs/remote-server.md` after the version-54 paragraph, and the remote-host sentence to `product/specs/serve-web.md` under **Where the server runs**. Build: `$janissary/scripts/run.mjs check-diff`.

## Tests

- `src/remote/protocol.test.ts`: the `is 55` pin; a new case that a version-54 handshake is refused with a message naming 54 and 55; the existing changelog case now checks the `Version 55` note.

## Out of scope

- Any far-side probe for `serve-web`, any change to frame shapes or the serve plugin, and user or developer documentation.

## Verification

- `npm --silent run check:diff -- --quiet` passes.
- `npx vitest run src/remote/protocol.test.ts src/plugins/serve/activate.test.ts` passes.
