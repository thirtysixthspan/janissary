# Gate the remote-memory capability behind declaration and enabled state

**Complexity: 3/10** — ~4 added production lines in 1 file, 10 requirements and 7 scenarios (p=4.68); the guard is one inline expression, and the surrounding contract stays untouched.

## Goal

Give the SQL plugin's `openMemoryTarget()` capability the same two checks every other host capability has: a plugin that did not declare it must not receive a far-side store, and a plugin whose guarded call is no longer enabled must not keep reading one. The memory icon's remote-store route keeps working exactly as before for an active, declaring plugin.

## Requirements

1. "gate the new remote-memory capability the way the host gates its other plugin capabilities" — an enabled plugin that declares `openMemoryTarget` receives the guarded call's `origin.memory` unchanged.
2. "so it returns undefined when the plugin is disabled" — a plugin whose guarded call is no longer enabled answers `undefined` from `openMemoryTarget()` instead of the origin's memory.
3. "or has not declared it" — the capability's own guard answers `undefined` when the declaration omits `openMemoryTarget`.
4. "Keep the contract type in `src/plugins/api.ts`" — `openMemoryTarget` keeps its published signature `() => MemoryOpenTarget | undefined`.
5. "the capability name in `src/plugins/api-capabilities.ts`" — the name stays `openMemoryTarget` in the union and the capability table.
6. "and the SQL manifest's declaration in `src/plugins/sql/manifest.ts` unchanged" — the SQL plugin keeps declaring `openMemoryTarget` exactly as it does today.
7. "a plugin without the declaration gets no target" — a context built from a declaration that omits the capability grants no memory target through the host's declaration gate.
8. "while the SQL activation's declared capability still returns the origin's memory field" — a context built from the SQL declaration returns the exact `origin.memory` object.
9. "the capability-count documentation test ... must keep passing unchanged" — the developer-documentation capability-count test is not edited and still passes.
10. "and the SQL open tests must keep passing unchanged" — the SQL remote-store open tests are not edited and still pass.

## Design decisions

- Inline the two guards on the capability definition in `createPluginContext` rather than adding a new module: the object literal is where the other inline capabilities apply `isEnabled()`, and the change is one expression with no new abstraction.
- Leave `restrictToDeclared` and its `declaration.capabilities` argument untouched. It is the host-wide membership gate that turns an undeclared capability into a plugin-failure error; duplicating that behavior by moving the capability outside the wrapper would change the exact error text the declaration tests pin.
- Add the membership check to the capability itself as the proposal asks, so the capability's own answer is `undefined` when the declaration omits it, while the public context still refuses the call through `restrictToDeclared` as before.
- Keep `MemoryOpenTarget`, the `memory` field on `PluginFailureOrigin`, the API contract, the capability name, and the SQL manifest byte-for-byte unchanged; only the host implementation and its test change.
- Use the real SQL manifest's capability list for the declared test case, so the assertion covers the declaration the SQL plugin actually ships rather than a hand-written copy.
- No comments are added: the guard is the same shape as the neighbouring inline guards.

## Preserved behavior

1. An undeclared capability is still refused with `used capability "<name>" without declaring it`, which disables the plugin. Reject any change that makes the public context silently answer `undefined` for an undeclared `openMemoryTarget`. Keep `src/plugins/context.test.ts`, "refuses every capability when the declaration asked for none", passing.
2. The capability-count documentation pin still describes the shipped reference. Reject edits to `src/plugins/documentation.test.ts` or to the `openMemoryTarget` exclusion in its `DOCUMENTED_CAPABILITIES` filter. Keep `src/plugins/documentation.test.ts`, "documents every server capability the host actually supplies", passing.
3. Opening a remote memory store from the SQL plugin still binds the session, process, and store from the capability's answer. Reject changes to `open-sibling.ts` or `openDatabase`. Keep `src/plugins/sql/open-tab.test.ts`, "keys the tab by session and process and titles it with the bare store id", passing.
4. Other capabilities still answer their zero values after disablement. Reject changing the shared `isEnabled()` convention or `restrictToDeclared`. Keep `src/plugins/context.test.ts`, "turns side-effecting capabilities into no-ops once the plugin is no longer enabled", passing.

## Assumptions

1. `src/plugins/context.ts:210` defines `openMemoryTarget: () => origin.memory,` as the only place the host builds that capability, with no `isEnabled()` call.
2. `src/plugins/context.ts:116` wraps the capability object in `restrictToDeclared({ ... }, declaration.capabilities)`, and `src/plugins/context.ts:43` throws `used capability "${capability}" without declaring it` for any name the declaration omits.
3. The proposal's phrase "the `declaration.capabilities` membership check those builders use" rests on `restrictToDeclared`, not on the neighbouring builders: `src/plugins/project-capabilities.ts:27` and `src/plugins/remote-capabilities.ts:74` check only `isEnabled()`.
4. `src/plugins/failure.ts:7` defines `export type MemoryOpenTarget = { session: string; process: string; store: string };`, and line 17 declares `memory?: MemoryOpenTarget;` on `PluginFailureOrigin`.
5. `src/plugins/api.ts:334` declares `openMemoryTarget(): MemoryOpenTarget | undefined;`.
6. `src/plugins/api-capabilities.ts:36` lists `| 'openMemoryTarget'`, and line 91 registers `openMemoryTarget: true,`.
7. `src/plugins/sql/manifest.ts:33` lists `'openMemoryTarget',` in the SQL plugin's capabilities.
8. `src/plugins/documentation.test.ts:35` defines `const DOCUMENTED_CAPABILITIES = TAB_PLUGIN_CAPABILITY_NAMES.filter((name) => name !== 'openMemoryTarget');`.
9. `src/plugins/context.test.ts:38` defines `const origin = { label: 'janus', command: 'fixture' };`, so the new case must pass its own origin carrying a `memory` field.
10. `src/plugins/sql/open-sibling.ts:9` reads `const target = capabilities.openMemoryTarget();` and line 10 returns when it is `undefined`.

## Existing functionality

1. `src/plugins/context.ts:43` defines `restrictToDeclared`, the existing host-wide declaration-membership gate for every capability.
2. `src/plugins/context.ts:70` defines `topicActionCapability`, a gated capability builder that consults `isEnabled()` before doing work.
3. `src/plugins/project-capabilities.ts:27` answers `{ root: '', paths: [] }` when the plugin is disabled, the zero-value precedent this capability follows.
4. `src/plugins/documentation.test.ts:35` pins the documented capability count against the code while excluding this additive capability.
5. `src/plugins/sql/open-sibling.ts:10` already treats an `undefined` target as "no memory store to open".

## Implementation steps

1. In `src/plugins/context.ts`, replace the direct `openMemoryTarget: () => origin.memory,` with a guarded arrow that answers `undefined` when `isEnabled()` is false or `declaration.capabilities` does not include `'openMemoryTarget'`, and otherwise returns `origin.memory`. Keep `restrictToDeclared`, its call site, and the surrounding capability order unchanged; add no comment and no new module. Run `npm --silent run check:diff -- --quiet`, leaving the tree green.
2. In `src/plugins/context.test.ts`, add a focused `openMemoryTarget` describe block beside the existing capability tests. Build one context from `sqlManifest.capabilities` with an origin carrying a memory target and assert the capability returns that exact field; build one context from a declaration omitting the capability and assert the host grants no target; build one with `isEnabled()` false and assert the capability answers `undefined`. Leave `documentation.test.ts` and every SQL open test untouched. Run `npm --silent run check:diff -- --quiet`, leaving the tree green.
3. Read the changed files and confirm `context.ts` stays under the 200-line `max-lines` limit; extract a focused module instead of compacting if it does not. Run `npm --silent run check:diff -- --quiet`.

## User interface

1. No new surface. The harness Memory icon, the SQL tab, and every other visible control behave exactly as before for an active plugin that declares the capability.
2. A plugin that has been disabled or that never declared the capability gets no target, so no remote SQL tab opens from its guarded call.

## Tests

1. Requirements 1 and 8: `src/plugins/context.test.ts` asserts that a context built from `sqlManifest.capabilities` returns the exact `origin.memory` object from `openMemoryTarget()`.
2. Requirements 3 and 7: the same test file asserts that a declaration without `openMemoryTarget` grants no target through the host's declaration gate.
3. Requirement 2: the same test file asserts `undefined` once `isEnabled()` is false.
4. Requirements 4–6: pinned by reading the unchanged contract, capability table, and SQL manifest; no code in them changes.
5. Requirements 9 and 10: `src/plugins/documentation.test.ts` and the SQL open tests are left untouched and must keep passing unchanged.
6. Run `npm --silent run check:diff -- --quiet` after writing the tests; all must pass.

## Out of scope

- Changing the `openMemoryTarget` contract type, the capability name, the v3 API version, or the SQL manifest declaration.
- Editing `documentation/user-documentation/`, `documentation/developer-documentation/`, or any `ai/` file.
- Changing the declaration-failure text, `restrictToDeclared`, the SQL open path, or any later subplan behavior.
- Adding help pages for a command, flag, or key binding; none is changed.

## Verification

Run `npm --silent run check:diff -- --quiet` after each step; lint, typecheck, and the related server tests must all be green. Read `src/plugins/context.ts` around the new guard and confirm an enabled, declaring plugin still returns the origin's memory while a revoked or undeclaring one gets no target. In a running app, click the Memory icon of a harness with a ready remote store and confirm the SQL tab still opens the store with its session, process, and store id intact; disable the SQL plugin while a guarded call is in flight and confirm no remote store is handed to it. A target reaching a disabled or undeclaring plugin fails the check.
