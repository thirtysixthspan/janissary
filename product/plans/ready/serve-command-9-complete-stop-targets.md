# Complete exact serve stop targets

**Complexity: 4/10** — ~71 added lines, 3 requirements and 13 test scenarios (p=5.09)

## Goal

Offer only active server directories and the all keyword in stop completion.

Canonical source: `product/plans/complete/serve-command.md`.

Dependencies: `serve-command-4-own-directory-server-lifecycle.md`, `serve-command-5-parse-serve-command.md`, `serve-command-8-publish-local-serve-command.md`.

## Requirements

1. After `serve stop`, “complete the directories of running servers and `all`” (29).

Source requirements: 29. The source plan is authoritative for quoted acceptance wording.

## Design decisions

- Use current registry snapshots. Deduplicate displayed directory paths and include `all` once. Use `quotedName` and `combineCandidates` where the generated token round-trips through `readToken`. Keep trailing backslashes outside a quoted token when needed for an exact round trip. Preserve text after the cursor, deduplicate exact displayed paths and use the standard longest-common-prefix behavior.
- Apply the existing enablement guard first. Recognize only the stop target slot, using the raw prefix to find its offset as one token when it contains whitespace. A fully quoted token still belongs to the target slot. Leave an unmatched quote unchanged, matching the existing files-command convention. When the stop slot is claimed and there are no matching grants, return unchanged without filesystem fallback.

## Preserved behavior

None found

## Assumptions

1. `src/completion/cursor.ts:3` `readCompletionCursor` splits on the latest whitespace even when it is in a quoted target, so the serve handler must compute the stop-target offset from the whole prefix.

## Existing functionality

1. `src/completion/index.ts:60` `completeCommandLine` routes command-specific handlers after its `policy.allows` check.
2. `src/controller/completion.ts:37` `completeCommandLine` receives providers sourced from current managers.
3. `src/completion/candidates.ts:11` `quotedName` and the adjacent candidate combiner own displayed and inserted candidate conventions.

## Implementation steps

1. Add `completeServeStop` in `src/completion/handlers.ts` and dispatch it through `src/completion/index.ts` after command-name matching and before generic filesystem fallback. Add an optional directory supplier to `completeCommandLine`, and wire the sole production caller in `src/controller/completion.ts` to `managers.directoryServers.list()`. Read only when completing a serve stop target. Update `help/keys.md` and `product/specs/serve.md`. Run `$janissary/scripts/run.mjs check-diff` for this checkpoint.

## UI design

1. Tab after `serve stop ` offers active directories and `all`. A directory with spaces appears as a usable quoted argument.

## Tests

`src/completion/handlers.test.ts` covers empty and partial slots, single and multiple candidates, no exact match, quoted paths and cursor suffixes, duplicate displayed paths, a literal directory with a quote or trailing backslash, and no match inside an incomplete quote. `src/completion/index.test.ts` covers the enablement guard, lazy supplier, absence of filesystem fallback in a recognized stop slot, and unchanged path completion for unrelated commands.

## Out of scope

Other serve argument completion and changes to the generic filesystem completer.

## Verification

Run `$janissary/scripts/run.mjs check-diff`. In a scratch app, serve a directory with spaces, type `serve stop ` and press Tab. Selecting that directory yields an executable exact stop.
