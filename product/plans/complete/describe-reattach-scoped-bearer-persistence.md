# Describe reattach scoped-bearer persistence in the pull request description

**Complexity: 1/10** — no production code, files, behavioral requirements, test scenarios, or new units; one sentence added to the PR description (p=1.578)

## Goal

The pull request description says each MCP-enabled harness gets its own scoped bearer, but never says that the value is stored with the harness session record and re-registered when a detached harness is reattached. A reviewer reading only the description cannot tell that a harness's file tools keep working across a restart and reattach. Add one sentence to the "What" section that states this behavior, so the stated intent covers the lifecycle and credential-storage change that ships with the pull request. This is a description-only correction: no application code, tests, specs, or help pages change.

## Requirements

1. Append exactly one sentence to the "What" section of the pull request body describing reattach persistence and re-registration of the scoped MCP value.
2. The sentence states that a harness's scoped MCP value is persisted with its session record.
3. The sentence states that the value is re-registered with the fresh local and far-side servers when the harness is reattached.
4. The sentence states that the harness's file tools keep working without a relaunch.
5. The sentence carries anchors to `src/sessions/attach.ts` and `src/remote/serve-adopt.ts`.
6. The remaining body — title, every behavior-example transcript and its anchors, the Screenshots paragraph, and every How to verify step — stays byte-for-byte unchanged.
7. The corrected paragraph contains no change-set statistics, commit SHAs, or AI attribution.

## Design decisions

- One appended sentence in "What" is enough; no other paragraph needs editing, because the existing scoped-bearer paragraph already introduces the credential this sentence continues.
- The anchors are the two files named by the work item's Proposal; each was verified in code before use.
- The sentence goes at the end of the "What" section, before the "Behavior examples" heading, so it extends the prose without disturbing any transcript.
- The body is written to `./temp/pr-body.md` and applied with `gh pr edit --body-file` only after the commit is pushed, so the live description never describes work that is not on the branch.

## Preserved behavior

1. The pull request title stays byte-for-byte unchanged; no automated test pins it, so verification is by re-reading `gh pr view --json title` and comparing before and after.
2. Every behavior-example transcript and its anchor lines stay byte-for-byte unchanged; there is no automated test, so verification is by diffing the body read before and after the edit.
3. The Screenshots paragraph stays byte-for-byte unchanged; verification is by the same body diff.
4. Every How to verify step stays byte-for-byte unchanged; verification is by the same body diff.
5. Every existing paragraph in the "What" section stays byte-for-byte unchanged; verification is by the same body diff.

## Assumptions

- `src/sessions/attach.ts:126` — `const mcpScope = mcp ? recorded?.mcpScope : undefined;` and line 141 `...(mcpScope !== undefined && { mcpScope })` — the scoped value is read from the persisted record and forwarded on a harness attach.
- `src/remote/serve-adopt.ts:8-9` — `restoreAdoptedScope` calls `mcp?.restoreScope(frame.id, frame.mcpScope)` — an adopted spawn re-registers its credential with the far-side server.
- `src/harness/tab-spawn.ts:158` — `this.managers.mcp?.registerScope(label, mcp.launch.scope)` — the adopted harness re-registers its credential with the local manager.
- `src/sessions/store.ts:44` — `mcpScope?: string` — the session record persists the scoped value across a restart.
- `src/sessions/harness-roundtrip.test.ts:265-277` — the round-trip test pins the saved record value, the local `registerScope` call, and the far-side `restoreScope` call together.

## Existing functionality

- The "What" section already states that each MCP-enabled harness gets its own scoped bearer carrying verified launch identity; the new sentence extends that paragraph with the lifecycle fact.
- `src/sessions/store.ts:44` and `src/sessions/snapshot.ts:91` already persist and carry `mcpScope` in the session record, so no new storage is needed.
- `src/harness/tab-spawn.ts:158` and `src/remote/serve-adopt.ts:9` already perform the local and far-side re-registration, so the description only has to name what the code already does.
- The pull request body is read with `gh pr view <reference> --json body` and written back with `gh pr edit <reference> --body-file ./temp/pr-body.md`, the mechanism used by this workflow for description corrections.

## Implementation steps

1. Read the current body with `gh pr view <reference> --json body` and save it verbatim to `./temp/pr-body.md`. Build command: `$janissary/scripts/run.mjs check-diff`.
2. Insert the single sentence at the end of the "What" section, immediately before the "Behavior examples" heading, using the wording and anchors from the work item's Proposal. Build command: `$janissary/scripts/run.mjs check-diff`.
3. Write the fix plan to `./product/plans/draft/`, rate it, move it to `./product/plans/ready/`, then promote it to `./product/plans/complete/` and remove the resolved entry from `./product/backlog/pull-request.md`, restoring the skeleton when it is the last entry. Build command: `$janissary/scripts/run.mjs check-diff`.
4. Commit the plan and backlog bookkeeping, push to the existing head branch, and only then apply the revised body with `gh pr edit <reference> --body-file ./temp/pr-body.md`. Build command: `$janissary/scripts/run.mjs check-diff`.

## Tests

This is a documentation-only change with no code changes, so no automated tests are added. Verify by reading: re-read the body with `gh pr view <reference> --json body` after the edit, confirm exactly one new sentence appears in the "What" section, confirm the anchors are correct, and confirm every transcript, anchor line, Screenshots paragraph, and How to verify step matches the pre-edit text exactly. Run `npm --silent run check:diff -- --quiet` after the bookkeeping change.

## Out of scope

- Application code, test code, specs, and help pages.
- The pull request title and any paragraph other than the appended sentence in "What".
- `documentation/user-documentation/` and `documentation/developer-documentation/`.
- Force-pushing, merging, closing, or replacing the pull request.

## Verification

Run `$janissary/scripts/run.mjs check-diff` (equivalently `npm --silent run check:diff -- --quiet`) and confirm it is green. Then re-read the pull request body with `gh pr view <reference> --json body` and compare it against the pre-edit copy: the only difference must be the one added sentence in "What", with the title, all behavior-example transcripts, the Screenshots paragraph, and every How to verify step unchanged. Confirm the pull request remains OPEN on the same head branch and that `headRefOid` matches `git rev-parse HEAD`.
