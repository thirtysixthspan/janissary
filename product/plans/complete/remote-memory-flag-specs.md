# State in the harness, tabs, and sessions specs that a remote launch and a session attach carry the memory decision

**Complexity: 1/10** — three short spec paragraphs, no production code, no scenarios (p=2.84)

## Goal

A remote harness launch now records the memory decision for its tab, lights the Memory flag, and sends the decision to the far host on the spawn frame, and a session attach restores the recorded decision. The far host still mints no memory store, so the flag reports the launch decision and no store backs it. The harness spec's memory paragraph still reads as if only local launches have a memory decision, the tabs spec's launch-time Memory flag paragraph never mentions remote launches, and the sessions-tab spec's description of a restored harness tab names only the offline mode and MCP setting. A reader cannot learn from the specs that a remote tab shows a Memory flag with no store behind it. The goal is to state the current behavior and name the interim gap plainly.

## Requirements

1. The harness spec's memory paragraph states that a remote launch still mints no id and that the far host starts no store.
2. The same paragraph states that a remote launch records the same memory decision for the tab, so the tab shows the Memory flag.
3. The same paragraph states that a remote launch sends that decision to the far host with the spawn request.
4. The same paragraph states that `--no-memory`, `--no-mcp`, `--offline`, and a launch made while the local server is down send no memory and show no flag.
5. The tabs spec's memory flag paragraph states that a remote harness launch shows the flag from the moment the tab opens under the same conditions as a local launch.
6. The same paragraph states that the flag reports the launch decision, not whether the far host has a store.
7. The sessions-tab spec's restored-harness paragraph states that the restored tab keeps the recorded memory decision and shows the Memory flag only when the far harness was launched with memory.
8. The same paragraph states that a session recorded before the memory decision was persisted attaches with no Memory flag.

## Design decisions

- Each sentence replaces or extends the paragraph the entry names, so the specs read as one statement of current behavior rather than a changelog.
- The interim gap (flag lit, no far-side store, relayed memory calls refused) is named as the current state, because later subplans 15 to 21 deliver the far-side store; the sentences stay short so they are easy to revise then.
- The refusal of relayed memory calls is already stated in `product/specs/remote-server.md`, so the harness spec mentions it in one clause and the other specs do not restate it.

## Preserved behavior

1. A local launch mints a new id and records only that the launch had memory, while a remote launch mints none. It must not mint an id for a remote launch. Pinned by the existing tests in `src/harness/tab-spawn.test.ts`.
2. A session attach restores the recorded memory decision, and a record without one attaches with no Memory flag. It must not show the flag for an old record. Pinned by the existing tests in `src/sessions/attach.test.ts`.
3. The recorded memory decision round-trips through the session snapshot and store. It must not be dropped or invented. Pinned by the existing tests in `src/sessions/harness-roundtrip.test.ts`.

## Assumptions

1. A remote launch mints no id and records the decision for the tab and the spawn frame: `src/harness/tab-spawn.ts:38` "const mint = memory && options.remote === undefined && launch !== undefined".
2. The spawn frame carries `memory` only when true: `src/remote/pty-session.ts:126` "...(memory === true && { memory })".
3. An attach restores the recorded decision, defaulting to none: `src/sessions/attach.ts:126` "const memory = recorded?.memory ?? false".
4. The remote server spec already states that a relayed `memory` call is refused: `product/specs/remote-server.md:987` "A `memory` call is relayed and refused by the local side".

## Existing functionality

1. The harness spec's memory paragraph, whose last sentence is replaced: `product/specs/harness.md:450` "Launching on another host with `on <address>` does not yet mint an id".
2. The tabs spec's memory flag paragraph, extended: `product/specs/tabs.md:222` "The memory flag has one state".
3. The sessions-tab spec's restored-harness paragraph, extended: `product/specs/sessions-tab.md:98` "The restored harness tab keeps the offline mode and MCP setting".

## Implementation steps

Edit `product/specs/harness.md` to replace the memory paragraph's last sentence with the remote-launch behavior. Edit `product/specs/tabs.md` to extend the memory flag paragraph. Edit `product/specs/sessions-tab.md` to extend the restored-harness paragraph. No other file changes. Build command: `$janissary/scripts/run.mjs check-diff`.

## User interface

None. The change is spec prose describing an existing flag.

## Tests

The plan changes no application behavior and introduces no code, so no tests are added. The existing tests in `src/harness/tab-spawn.test.ts`, `src/sessions/attach.test.ts`, `src/sessions/snapshot.test.ts`, `src/sessions/store.test.ts`, and `src/sessions/harness-roundtrip.test.ts` must stay untouched and passing.

## Out of scope

- Any code change.
- The far-side memory store and launch sweeps, which later subplans deliver.
- User and developer documentation under `documentation/`.

## Verification

Run `$janissary/scripts/run.mjs check-diff`. Then read the memory paragraph in `product/specs/harness.md`, the memory flag paragraph in `product/specs/tabs.md`, and the restored-harness paragraph in `product/specs/sessions-tab.md` side by side: all three should say that a remote launch or attach shows the Memory flag from the recorded launch decision while the far host has no store, and `product/specs/remote-server.md` should still say relayed memory calls are refused. A spec that implies a remote harness has working memory, or that a remote launch never shows the flag, shows the change was not made correctly.
