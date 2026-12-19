# Share the restorable-plugin rule between Detach's early close and Attach's restore

**Complexity: 2/10** — ~8 added lines across 2 production files, 4 requirements, 1 new test scenario (p=3.95)

## Goal

Session Detach closes, before parking, every held plugin tab that owns a host-spawned terminal Attach cannot bring back, so the close kills that terminal's far-side process while the transport is still up. Today Detach decides "cannot bring back" by comparing the tab's plugin id against its own `REATTACHED_PLUGIN = 'shell'` constant in `src/sessions/actions.ts`, while `restoreSessionTabs` in `src/sessions/restore-tabs.ts` separately hard-codes the same `'shell'` in its `managers.plugins.reattach('shell', …)` call. The two must be found and changed together whenever restoration widens, and a plugin later restored on Attach would keep having its far-side processes killed on every Detach until someone found the second literal. This fix makes Detach read the restorable plugin from the one module that restores it, so the plan's rule (Detach closes early the tabs of any plugin Attach does not reattach) has a single source.

## Requirements

1. `src/sessions/restore-tabs.ts` names the plugin Attach reattaches in one place, and `restoreSessionTabs` reattaches through that name rather than a literal ("Export one constant or predicate from `src/sessions/restore-tabs.ts` naming the plugin(s) `restoreSessionTabs` reattaches … and use it both there and in `closeUnrestorable`").
2. Detach's early close in `src/sessions/actions.ts` decides which plugin tabs Attach can restore through that shared rule, and `REATTACHED_PLUGIN` is removed ("removing `REATTACHED_PLUGIN`").
3. When the shared rule counts a plugin as restorable, Detach closes none of that plugin's tabs before parking: they close after `park` like the shell's, leaving their far-side processes running for Attach ("A future plugin given `reattach` and restored on Attach would have its far-side processes killed on every Detach").
4. The comment above the early-close helper points at the shared source ("Update the comment above `closeUnrestorable` to point at the shared source").

## Design decisions

- Share a predicate, `restoredOnAttach(pluginId)`, exported from `src/sessions/restore-tabs.ts` beside a private constant naming the restored plugin, rather than checking whether the plugin's activation declares `reattach`. Attach restores only what `restoreSessionTabs` reattaches, and that function reads shell-specific process records (Assumption 1). A plugin that declared `reattach` without `restoreSessionTabs` restoring it would then survive Detach and never come back, leaking its far-side process until the parked session expires: the rule that keeps Detach and Attach in step is "what `restoreSessionTabs` reattaches", which is what Detach's early close exists to complement. The activation check would also make synchronous Detach depend on a lazily loaded activation (Assumption 3). For every bundled plugin both readings agree today: shell is restored and declares `reattach`, serve does neither (Assumption 4).
- The predicate lives in `restore-tabs.ts`, the module that owns restoration, so widening restoration and widening Detach's exemption are one edit in one file.
- Behavior is unchanged for every existing plugin, so the functional spec keeps its rule; its wording in `product/specs/remote-server.md` § Lifecycle and cleanup is aligned to say Detach closes first the plugin tabs Attach cannot bring back, which is the rule the code now reads from one place.

## Preserved behavior

1. Detach of a session holding a shell tab and a server tab closes the server tab before parking and the shell after, so the server's far-side process is killed and the shell's survives. Regression that must never occur: the shell tab closed before `park` (killing its far-side shell) or the server tab closed after it. Pinned by `src/sessions/actions.test.ts` "closes a terminal-owning plugin tab Attach cannot restore before parking, and the shell after" (`['close serve', 'park', 'close claude']`).
2. Detach pressed on the server tab parks the session by the shell's label. Pinned by `src/sessions/actions.test.ts` "parks the session when Detach is pressed on the server tab it closes first".
3. Detach is refused with a reason when only server tabs hold the session. Pinned by `src/sessions/actions.test.ts` "refuses with a reason and closes nothing when only server tabs hold the session".
4. Attach reopens the recorded shell processes through the shell plugin's `reattach`. Pinned by `src/sessions/shell-roundtrip.test.ts`, which resolves `restoreSessionTabs` to `['main', 'scratch-2']`.

## Assumptions

1. `restoreSessionTabs` restores only shell processes: `src/sessions/restore-tabs.ts:36` `entry.kind === 'shell'` and `src/sessions/restore-tabs.ts:39` `await managers.plugins.reattach('shell', {`.
2. Detach's early close uses its own literal: `src/sessions/actions.ts:95` `const REATTACHED_PLUGIN = 'shell';` and `src/sessions/actions.ts:100` `tab.plugin.id !== REATTACHED_PLUGIN`.
3. Activations load lazily and asynchronously: `src/plugins/host.ts` `private async ensureActive(` and `src/plugins/reattach.ts` `if (!activation?.reattach) return;`, while `detach` in `src/sessions/actions.ts` is synchronous.
4. Only the shell plugin declares `reattach`: `src/plugins/shell/activate.ts:43` `reattach: (record, capabilities) => {`, and `src/plugins/serve/activate.ts:7` "No `reattach`".
5. `src/sessions/attach.test.ts:15` mocks `./restore-tabs.js` with only `restoreSessionTabs`; `src/sessions/attach.ts` does not import `actions.ts`, so a new export does not reach that mock.

## Existing functionality

1. `unrestorable` in `src/sessions/actions.ts:97` already selects the held plugin tabs that own a terminal (`ownsTerminal(tab, managers.pty)`); only its plugin test changes.
2. The `detachFixture` in `src/sessions/actions.test.ts:87` builds a shell tab and a server tab that both own a terminal and records close and park order; the new test reuses it.

## Implementation steps

1. In `src/sessions/restore-tabs.ts`, add a private constant naming the restored plugin (`'shell'`) and an exported `restoredOnAttach(pluginId: string): boolean`, and pass the constant to `managers.plugins.reattach` in place of the literal. In `src/sessions/actions.ts`, import `restoredOnAttach` from `./restore-tabs.js`, use it in `unrestorable` in place of the `REATTACHED_PLUGIN` comparison, delete `REATTACHED_PLUGIN`, and rewrite the comment above `unrestorable` to say the plugins Attach brings back are the ones `restoredOnAttach` in `restore-tabs.ts` names. Build: `$janissary/scripts/run.mjs check-diff`.
2. Add the test below and align the spec wording. Build: `$janissary/scripts/run.mjs check-diff`.

Example, unchanged from today: a remote session holding shell `alpha` and server tab `serve` → **Detach** → the server's far-side python3 is gone, `alpha`'s shell still runs on the far side, and **Attach** reopens `alpha` only.

## Tests

- `src/sessions/actions.test.ts` `runSessionAction detach`: mock `./restore-tabs.js` so `restoredOnAttach` wraps the real predicate. New case: when `restoredOnAttach` also counts `serve` as restorable, Detach closes nothing before parking, and the close order is `['park', 'close claude', 'close serve']` (requirements 2 and 3). The existing cases keep the real predicate and their `['close serve', 'park', 'close claude']` ordering (requirement 1 via preserved behavior 1).

## Out of scope

- Reading `reattach` from a plugin's activation, and widening `restoreSessionTabs` to restore any plugin other than shell.
- User and developer documentation.

## Verification

Run `$janissary/scripts/run.mjs check-diff`. Then read `src/sessions/actions.ts` and `src/sessions/restore-tabs.ts` and confirm the literal `'shell'` that decides restoration appears only once, in `restore-tabs.ts`, and that `REATTACHED_PLUGIN` is gone; a second `'shell'` comparison in `actions.ts` would show the duplication remains. A live remote Detach needs an ssh host and is not run here; the unchanged detach ordering test stands in for it.
