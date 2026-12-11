# Route Claude trust writes through the shared atomic-write helper

**Complexity: 2/10** — 3 added production lines in 1 file, 5 requirements, 4 test scenarios (p=4.03)

## Goal

The Claude configuration writes in `src/workspace/index.ts` use a private `writeJsonAtomically` that reimplements the temp-file-plus-rename sequence already owned by `src/atomic-write.ts`, with its own permission handling and cleanup. Routing both writes through the shared private writer removes the duplicate so crash cleanup and file-mode guarantees for the Claude configuration cannot drift from every other private write in the codebase.

## Requirements

1. `trustWorkspace` on a missing Claude configuration creates it with the workspace trusted (`hasTrustDialogAccepted: true` under `projects[workspaceDir]`), serialized as two-space JSON with a trailing newline.
2. `trustWorkspace` preserves unrelated fields and existing per-workspace settings while adding the trust entry.
3. Both `trustWorkspace` and `untrustWorkspace` replace the Claude configuration with an owner-only file (mode `0600`), including when the existing file had a wider mode.
4. A failed replacement rename leaves the existing configuration byte-for-byte unchanged and leaves no temporary sibling file behind.
5. Malformed JSON and invalid root, `projects`, or matching-project shapes still fail or no-op exactly as today, leaving the file unchanged.

## Design decisions

- Use `atomicWritePrivateFile(file, content)` from `src/atomic-write.ts` for both call sites, passing the same `${JSON.stringify(data, null, 2)}\n` content the private copy wrote. The generic `atomicWriteFile` would preserve an existing file's wider mode (`existingMode(file) ?? createMode` at `src/atomic-write.ts:24`), whereas the private writer forces owner-only mode regardless of the existing file, matching the local copy's unconditional `0600` and the backlog proposal.
- Keep the read-modify-write in `readClaudeConfig`, `trustWorkspace`, and `untrustWorkspace` — including every parse and shape error and the untrust no-op paths — exactly as they are. Only the write call changes.
- Delete the local `writeJsonAtomically` function and drop the now-unused `writeFileSync` import from `src/workspace/index.ts`; `randomUUID` and `renameSync` stay because provisioning paths elsewhere in the file still use them.
- Force the failed-rename case end-to-end in `src/workspace/index.test.ts` by wrapping `node:fs` `renameSync` in a `vi.mock` factory that delegates to the real function by default, the same shape `src/atomic-write.test.ts` uses, so a one-shot throwing rename exercises the shared writer's cleanup through `trustWorkspace`.
- Update `product/specs/workspaced-agent.md` to state that successful trust and untrust rewrites leave the configuration owner-only; no `help/` or user-documentation page states the file's mode, so none changes.

## Preserved behavior

1. A missing configuration is created with the workspace trusted. The regression to never occur is provisioning failing to record trust for a new clone. Pinned by `creates a missing configuration with the workspace trusted` in `src/workspace/index.test.ts`.
2. Unrelated fields and existing per-workspace settings survive a trust write. The regression to never occur is a trust write dropping settings Claude or the user stored. Pinned by `preserves unrelated fields and existing workspace settings` in `src/workspace/index.test.ts`.
3. Malformed JSON and invalid shapes leave the file byte-for-byte unchanged. The regression to never occur is a failed trust write truncating or rewriting a configuration it refused to parse. Pinned by `leaves malformed JSON byte-for-byte unchanged` and `leaves an invalid %s shape unchanged` in `src/workspace/index.test.ts`.
4. Untrust removes only the one workspace entry and leaves invalid configurations untouched without throwing. The regression to never occur is removal touching other workspaces' entries or throwing during clone cleanup. Pinned by `removes only the injected workspace trust entry` and `leaves a configuration with %s untouched without throwing` in `src/workspace/index.test.ts`.
5. Clone removal still proceeds when rewriting the configuration fails. The regression to never occur is a configuration write failure blocking workspace deletion. Pinned by `still removes the clone and its scratch dir when rewriting the configuration fails` in `src/workspace/index.test.ts`.

## Assumptions

1. The shared private writer is the intended owner-only behavior for this path: `src/atomic-write.ts:29` exports `atomicWritePrivateFile(file, content)` and `src/atomic-write.ts:33` applies `OWNER_ONLY_FILE_MODE` with `fchmodSync`, unlike the local copy's creation-mode-only `0600` at `src/workspace/index.ts:78`.
2. The local helper has exactly two call sites to reroute: `src/workspace/index.ts:101` in `trustWorkspace` and `src/workspace/index.ts:227` in `untrustWorkspace`, both calling `writeJsonAtomically(claudeJson, data)`.
3. Serialization is unchanged by construction: the local copy writes `` `${JSON.stringify(data, null, 2)}\n` `` at `src/workspace/index.ts:78`, and the shared writer takes that string verbatim.
4. Mocking `renameSync` through a `vi.mock('node:fs', ...)` factory is an established pattern in this codebase: `src/atomic-write.test.ts:8` wraps the real `renameSync` and forces a one-shot failure with `mockImplementationOnce` at `src/atomic-write.test.ts:82`.

## Existing functionality

1. `atomicWritePrivateFile` at `src/atomic-write.ts:29` is the shared writer to reuse; it writes a uniquely named temporary sibling, forces owner-only mode, renames it into place, and removes the temporary file on failure (`src/atomic-write.ts:10`).
2. `OWNER_ONLY_FILE_MODE` at `src/atomic-write.ts:4` is the `0o600` constant the shared writer applies, and `src/sessions/store.ts:212` and `src/mcp/manager.ts:74` already route private JSON writes through `atomicWritePrivateFile` with a directly imported path.
3. `readClaudeConfig` at `src/workspace/index.ts:57` is the read and parse step whose errors and unchanged-file guarantees stay untouched.

## Implementation steps

Each step ends with `$janissary/scripts/run.mjs check-diff` (run as `npm --silent run check:diff -- --quiet` in this checkout) green before the next step starts.

1. In `src/workspace/index.ts`, import `atomicWritePrivateFile` from `../atomic-write.js`, delete `writeJsonAtomically`, drop the unused `writeFileSync` import, and replace the `trustWorkspace` and `untrustWorkspace` call sites with `atomicWritePrivateFile(claudeJson, `${JSON.stringify(data, null, 2)}\n`)`. No read, parse, shape-check, or error text changes.
2. In `src/workspace/index.test.ts`, add the `node:fs` `renameSync` mock wrapper delegating to the real function, then add the owner-only and failed-rename cases named under Tests. The mock wrapper must leave every other test's rename behavior on the real implementation.
3. Update `product/specs/workspaced-agent.md` so the trust and removal paragraphs state that the replaced configuration file is owner-only. Check `help/` and `documentation/user-documentation/` for any statement of the configuration file's mode or write mechanism that this change alters; `documentation/user-documentation/advanced-agents/workspacing.md` already describes the temporary-file-and-rename outcome, which is unchanged, so no documentation edit is expected.

## Tests

1. `src/workspace/index.test.ts` — a case seeding an existing configuration with mode `0644`, trusting a workspace, and asserting the written file's mode is `0600` with the expected parsed content (requirements 1 and 3); this also fails against the generic `atomicWriteFile`, which would preserve `0644`.
2. `src/workspace/index.test.ts` — a case forcing the replacement rename to throw once, asserting `trustWorkspace` throws, the seeded configuration bytes are unchanged, and no `.tmp` sibling for the configuration remains in its directory (requirement 4).
3. The existing `trustWorkspace`, `untrustWorkspace`, and `removeWorkspace` suites in `src/workspace/index.test.ts` stay green unchanged, pinning requirements 1, 2, and 5 and the preserved behaviors above.

## Out of scope

- Changing `src/atomic-write.ts` itself, including its cleanup-on-error-only behavior after a successful rename (the temporary path no longer exists once renamed).
- Any change to which configurations are trusted, the read-modify-write logic, error messages, or untrust no-op behavior.
- Documenting the configuration file's mode in `help/` or user documentation, where it is not currently stated.

## Verification

Run `$janissary/scripts/run.mjs check-diff` (run as `npm --silent run check:diff -- --quiet` in this checkout) and confirm lint, typecheck, and the related server tests pass. Then confirm manually through the two new cases in `src/workspace/index.test.ts`: after a trust write over a `0644` configuration, `statSync(config).mode & 0o777` is `0o600`; after a forced rename failure, the configuration reads byte-for-byte as seeded and its directory holds no `<config>.<uuid>.tmp` sibling. The visible failures this guards against are a wider-than-owner-only `~/.claude.json` after provisioning and a stranded temporary file beside it after an interrupted write.
