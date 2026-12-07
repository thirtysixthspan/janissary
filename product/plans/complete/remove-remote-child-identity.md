# Remove the dead RemoteChildIdentity type

**Complexity: 1/10** — ~0 added lines, 1 production file, 3 requirements (p=3.37)

## Goal

`src/remote/frame/decode-child.ts` exports a hand-written `RemoteChildIdentity` that duplicates the identity fields of `ChildCreatedFrame` under different names (`processId` where the frame has `id`), and nothing imports it. Remove it so no consumer can pick up a shape that has already drifted from the frame it claims to describe. Removal, rather than derivation, is what the backlog's own decision rule selects: the alias has no consumer, so there is no named identity worth preserving.

## Requirements

1. `RemoteChildIdentity` no longer exists in `src/remote/frame/decode-child.ts`, so the only child identity shape in the tree is `ChildCreatedFrame`.
2. `ChildCreatedFrame` keeps its current fields (`type`, `id`, `runId`, `title`, `harness`, `caller`) and remains the member `RemoteChildFrame` unions and `protocol-frames.ts` composes into `ServerFrame`.
3. No other file changes: `git grep -n RemoteChildIdentity -- src` finds no occurrence, and the child projection codec tests in `src/remote/protocol.test.ts` and `src/remote/serve-mcp.test.ts` pass unchanged.

## Design decisions

- **Delete instead of derive.** The backlog proposal keeps `Omit<ChildCreatedFrame, 'type'>` only "if the projection still wants a named identity, or delete it outright when no consumer needs the alias". Reconnaissance finds no importer, so the condition for keeping a named identity is false. A derived alias would still be an unused export; deleting it removes both the drift and the dead name.
- **No reordering.** Because the alias is deleted rather than derived, `ChildCreatedFrame` does not have to move above it, so the edit is a pure removal.
- **No spec edit.** `product/specs/remote-server.md` documents the wire frames' payloads, not the TypeScript alias, and the frames' behavior does not change; describing an internal type would be an implementation detail the spec deliberately excludes.

## Preserved behavior

1. A `child-created` frame still decodes to exactly `{ type, id, runId, title, harness, caller }` and refuses a missing or empty id, runId, title, harness, or caller with the shared malformed-frame error. Representative existing test: `decodes a child-created frame with its identity fields` in `src/remote/serve-mcp.test.ts`.
2. The encoded key set stays `['caller', 'harness', 'id', 'runId', 'title', 'type']`, carrying no progress, question, or answer text. Representative existing test: `carries only the projection fields, never progress, question, or answer text` in `src/remote/protocol.test.ts`.

## Assumptions

1. `src/remote/frame/decode-child.ts:22` declares `export type RemoteChildIdentity = Readonly<{`; a repository-wide grep finds no importer, only that declaration and the backlog entry.
2. `src/remote/frame/decode-child.ts:30` declares `ChildCreatedFrame` with `id` where the alias has `processId`, so the alias already describes a shape the frame never carries.
3. `src/remote/protocol-frames.ts:16` imports only `RemoteChildFrame` from the module, so removing another export cannot break its imports.

## Existing functionality

1. `src/remote/frame/decode-child.ts:30` already owns the authoritative `ChildCreatedFrame`; the fix reuses it as the single identity shape by deleting the duplicate.
2. `src/remote/protocol.test.ts:433` and `src/remote/serve-mcp.test.ts:1141` already pin the frames' wire behavior, so a type-only removal needs no new test.

## Implementation steps

1. In `src/remote/frame/decode-child.ts`, delete the identity comment and the `RemoteChildIdentity` declaration at lines 20–28, leaving `ChildCreatedFrame` and the rest of the module untouched. No other file changes. Run `$janissary/scripts/run.mjs check-diff` as the checkpoint; the diff-scoped gate lints and typechecks the changed file and runs the related remote tests.

## Tests

No new tests. This is a type-only removal with no application behavior change: the `child projection codec` block in `src/remote/protocol.test.ts` and the `delegated child projection frames` block in `src/remote/serve-mcp.test.ts` already pin every wire-visible behavior, and the TypeScript build is what proves no consumer depended on the alias. `npm --silent run check:diff -- --quiet` must stay green.

## Out of scope

- Reworking the `ChildCreatedFrame` payload or renaming its `id` field; the wire contract in `product/specs/remote-server.md` stays as it is.
- Documentation under `documentation/`, which is owned by `update-documentation.md`.

## Verification

`$janissary/scripts/run.mjs check-diff` passes, then `git grep -n RemoteChildIdentity -- src` prints nothing, and the child projection codec cases in `src/remote/protocol.test.ts` and `src/remote/serve-mcp.test.ts` still pass unchanged.
