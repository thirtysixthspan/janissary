# Share the delegated remote child descriptor
**Complexity: 6/10** — ~65 added lines, 6 existing files, 7 requirements (p=5.78)

## Goal

Give the remote launch, retained child and projected tab one description of the child's launch. Named fields prevent a caller from swapping model and effort, and one list of options keeps the three views in sync.

## Requirements

1. Honor “The frame's JSON must stay the same” by sending the existing identity and launch fields, including explicit false flags.
2. Copy “only the fields that are present” and omit absent options entirely.
3. Keep “the field checks in `decodeChildCreated` explicit” and discard unrelated data.
4. “Keep the old caller when the new one is empty” while a child waits for placement.
5. “Keep the old directory when none is sent” on a retained child.
6. Clear “model, effort, role and keep-alive” when a newer description omits them.
7. Replace the five launch flags and “clear the ones the source lacks” on refresh.

## Design decisions

- Define ChildDescriptor in src/remote/child/descriptor.ts. Use the same option keys for copying and replacing fields so a new option reaches both paths.
- Group the keys by the tab fields they update. Keep the keep-alive setting separate from the live state, as required by assumption 1.
- Keep caller and directory fallback in parentage. Use the process inventory's working directory for placement as in assumption 2.
- Pass a named descriptor to announce using the spawn frame's options. Keep the run and process identifiers outside the descriptor.

## Preserved behavior

1. A new setting keeps the reported state. Resetting an active child to waiting would fail “replaces the keep-alive setting on a repeated frame and keeps the reported state”.
2. A repeated creation without a directory keeps the existing root. Switching to the caller's directory would fail “keeps a projected child's run directory on a repeated frame without one and updates it on one with one”.
3. An inventory entry projects its flags. Dropping them would fail “puts the five launch flags on a tab projected from the inventory”.
4. A role launch reports its entry model and effort. Swapping them would fail “announces a role-launched delegated child with its role beside the entry model and effort”.
5. A malformed setting rejects the frame. Accepting it would fail the “child-created with a malformed keep-alive setting” case in src/remote/protocol.test.ts.

## Assumptions

1. src/tab/harness-view.ts:49 stores the live state beside the setting in `keepAlive?: { setting: KeepAliveSetting; state: KeepAliveState }`.
2. src/remote/child/tabs.ts:58 passes `process.cwd` to creation separately from the launch options.
3. src/remote/serve/delegation/launch.ts:185 calls `this.attach.announce` after a successful spawn.

## Existing functionality

1. src/remote/child/parentage.ts:45 uses `mergeLaunchFlags` to delete omitted flags. Extend that rule to all optional fields.
2. src/remote/frame/decode/shared.ts:29 uses `decodeKeepAliveSetting` to validate and copy the setting.
3. src/remote/child/tab-options.ts:22 defaults `autoApprove` and the other required flags to false at creation.

## Implementation steps

1. Add ChildDescriptor, childOptionFields and replaceChildOptions. Compose ChildCreatedFrame and RetainedChild from the descriptor and their identities. Keep validation in decodeChildCreated and use the copy helper for validated options. Use the helpers in retainedChildOf, frameOfRetained and remember, preserving the caller and directory fallbacks. Run `$janissary/scripts/run.mjs check-diff`.
2. Use the shared options in RemoteChildTabs.reconcile, refresh and projectedChildOptions. A child with a new interval keeps its active state. Run `$janissary/scripts/run.mjs check-diff`.
3. Change RemoteChildAttach.announce and RemoteRunLaunch.spawnChild in src/remote/serve/delegation/ to pass a descriptor with named fields. Remove the duplicate flag type. Run `$janissary/scripts/run.mjs check-diff`.

## Tests

- In src/remote/protocol.test.ts, check a complete frame with mixed flags and unrelated fields against the exact decoded shape. Run the existing sparse and malformed cases for requirements 1–3.
- In src/remote/attach.test.ts, replay a sparse inventory while a child waits for its caller. Check parentage, directory, cleared settings and flags when the caller appears. Run the existing creation, inventory and refresh cases for requirements 4–7.
- In src/remote/serve/mcp.test.ts, run the existing launch cases for the directory, flags and role with model, effort and keep-alive for requirements 1–2.

## Out of scope

Session snapshots, process-state storage, protocol versions and changes to the tab layout.

## Verification

Run `$janissary/scripts/run.mjs check-diff` and `npm run test:server -- src/remote/attach.test.ts src/remote/protocol.test.ts src/remote/serve/mcp.test.ts`. Compare the emitted child creation with the decoded frame in the test fixtures. Check that the waiting child appears once under its caller with its original root and no stale settings. A duplicate tab, missing false flag or leaked process field fails the check.
