# Qualify far-side memory id and bearer minting sentences for delegated children

**Complexity: 1/10** — spec-only wording, 0 production lines and 0 files, 4 requirements (p=2.71)

## Goal

Three spec sentences still state as absolutes that the far host always mints a remote harness's memory store id and never mints a per-harness bearer. A far-side delegated child breaks both: it uses the caller-supplied memory id when one is given, and its scoped bearer is minted by the far host because no near-side spawn frame carries one. The backlog entry asks to "qualify the remaining spec sentences that say the far host always mints the memory id and never mints a bearer", so a later change made from those sentences does not reintroduce minting over a supplied store or refuse the far host's own bearer for its children. This is a spec-only wording fix.

## Requirements

1. The spawn-frame paragraph of `product/specs/remote-server.md` says the far side uses a caller-supplied memory store id for a delegated child and mints one otherwise, linking the delegated-runs-on-the-far-side section ("the far host uses the caller-supplied memory id when given and mints one otherwise").
2. The `## Remote` paragraph of `product/specs/agent-memory.md` says the remote host uses the caller-supplied store id for a delegated child that was given one and mints it otherwise ("qualify each sentence for a delegated child").
3. The far-side endpoint paragraph of `product/specs/mcp-server.md` says the per-harness bearer arrives with the spawn frame for a harness the near side launches, and that the far host mints the scoped bearer itself for a delegated child it launches ("it mints the scoped bearer itself for a child it launches").
4. Each qualified sentence links the remote spec's delegated-runs-on-the-far-side section.

## Design decisions

- Keep each existing sentence and add the delegated-child exception beside it instead of rewriting the paragraph, so the near-side launch rules stay worded as they are.
- Link with `[[remote-server]]` plus the section name in prose, matching the `[[filename]]` cross-reference convention in `ai/guidelines/developer-documentation.md`; inside `remote-server.md` itself, name the section in prose.

## Preserved behavior

None found. No code or test changes; the edits only qualify spec wording.

## Assumptions

1. `src/remote/serve-mcp.ts:95` mints a scoped bearer only when none is supplied: `const scope = supplied ?? makeToken();`.
2. `src/remote/serve-mcp.ts:98` uses a supplied memory id and mints otherwise: `memory: memoryId ?? randomUUID()`.
3. `src/remote/serve-delegation-launch.ts:134` passes the caller's store through to the child spawn: `...(launch.memoryId !== undefined && { memoryId: launch.memoryId })`, and the frame it builds carries no scoped bearer, so `FarSideMcp.launch` mints one.

## Existing functionality

1. `product/specs/remote-server.md:1103` already states the delegated-child memory rule: "the far host mints a fresh store id at launch unless the caller supplied one". The qualified sentences point at this section.
2. `product/specs/agent-memory.md:13` already states the supplied-or-minted rule for a remote child: "that host mints the id unless the caller supplied one".

## Implementation steps

1. Edit `product/specs/remote-server.md` line 423 so "The far side mints the memory store id at spawn only when the frame carries both `mcp` and `memory`" adds that a delegated child given a store id uses it instead (see Delegated runs on the far side). Build command: `$janissary/scripts/run.mjs check-diff`.
2. Edit `product/specs/agent-memory.md` line 125 so "The remote host mints the store id when it starts the harness" adds the supplied-id exception for a delegated child, linking `[[remote-server]]`'s delegated-runs-on-the-far-side section. Build command: `$janissary/scripts/run.mjs check-diff`.
3. Edit `product/specs/mcp-server.md` line 115 so "That per-harness value is minted with the launch and carried with the spawn frame; the far side does not mint a second one" is limited to a harness the near side launches, and adds that the far host mints the scoped bearer itself for a delegated child it launches. Build command: `$janissary/scripts/run.mjs check-diff`.

## Tests

Documentation-only plan with no code changes. No tests are added or changed; verify by reading the three edited paragraphs.

## Out of scope

- Any code change to `src/remote/serve-mcp.ts` or `src/remote/serve-delegation-launch.ts`.
- User and developer documentation under `documentation/`.
- The other open entry in the pull-request backlog.

## Verification

Run `$janissary/scripts/run.mjs check-diff`. Then read the spawn-frame paragraph of `product/specs/remote-server.md`, the `## Remote` paragraph of `product/specs/agent-memory.md`, and the `### Remote relay` paragraph of `product/specs/mcp-server.md`, and confirm none still says the far host always mints the memory id or never mints a bearer, and each agrees with the delegated-runs-on-the-far-side section. An absolute sentence left in any of them shows the edit is incomplete.
