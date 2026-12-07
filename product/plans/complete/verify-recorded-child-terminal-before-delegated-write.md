# Verify the recorded child terminal before a delegated write

**Complexity: 1/10** — ~1 added production line, 1 file, 2 requirements, 1 scenario (p=3.06)

## Goal

Delegated prompt delivery writes to the PTY recorded on the run as `childProcessId`, but `deliveryTerminal` only checks that *some* terminal is still attached to the child tab. If the recorded child PTY is gone while another terminal remains on that tab, the gate reports live, the write and its submit go to a dead id, and the tab's capture can make the loop believe the write landed, draining queued follow-ups silently. The fix makes the liveness check exact: the recorded PTY must still be running and still belong to the child's tab, the same scoped guard the system and launch shells already use before writing to a recorded terminal.

## Requirements

1. Before a delegated write, the gate must require that the terminal recorded on the run is still running and still owned by the child tab's label, not merely that the tab has some terminal.
2. When that check fails, no prompt is written and the queued prompts are retained for a later tick.

## Design decisions

- Reuse `managers.pty.isRunningFor(ptyId, [label])` rather than adding a new ownership check; it reads the session registry that `closeTab` reaps, so its answer cannot drift from the terminal's actual owner.
- Replace the `terminalIdFor(label) === undefined` check instead of adding beside it: `isRunningFor` already answers for the recorded id, which is the id the write targets, while `terminalIdFor` only answers for whichever terminal the label currently holds.
- Keep the change inside `deliveryTerminal`; the drain loop, gate predicate, and write path are unchanged.

## Preserved behavior

1. The first delegated prompt is still written once through the shared input path when the recorded terminal is live, pinned by `delivery.test.ts` "writes the first prompt once through the shared input path".
2. Closing the child tab still cancels the run and discards its queue, pinned by `delivery.test.ts` "discards the queue and leaves no pending write".
3. A pending question on the child tab still blocks delivery until it clears, pinned by `delivery.test.ts` "blocks the first delegated prompt while a question is pending on the child tab".
4. OpenCode session selection still runs before the first prompt, pinned by `run.test.ts` "writes the first OpenCode prompt only after the session selection resolves".

## Assumptions

1. `src/harness/delegation/local-delivery.ts:11` reads `const ptyId = record.childProcessId;`, the exact id the write uses.
2. `src/pseudoterminal-manager.ts:67` defines `isRunningFor(ptyId: string, labels: readonly string[]): boolean`, answering only for a registered session owned by one of the labels.
3. `src/system-shell.ts:19` and `src/launch-shell.ts:23` already guard recorded-terminal writes with `isRunningFor(ptyId, [label])`.
4. `src/harness/delegation/delivery.ts:121` reads the terminal through `this.deps.terminal()` on every tick, so a transient false answer simply delays the write rather than ending the loop.

## Existing functionality

1. `deliveryTerminal` in `src/harness/delegation/local-delivery.ts:9` is the single adapter that projects the local tab into the gate's `DeliveryTerminal`; the check belongs there and nowhere else.
2. `Delivery.tick` in `src/harness/delegation/delivery.ts:115` re-evaluates the gate each tick and re-arms while prompts remain, so returning `undefined` retains the queue without a new mechanism.
3. `PseudoterminalManager.isRunningFor` at `src/pseudoterminal-manager.ts:67` is the existing scoped ownership check, already covered by `pseudoterminal-manager.test.ts`.

## Implementation steps

1. In `src/harness/delegation/local-delivery.ts`, replace `if (managers.pty.terminalIdFor(label) === undefined) return undefined;` with a guard that returns `undefined` unless `managers.pty.isRunningFor(ptyId, [label])` is true. Keep the surrounding tab, harness, and capture reads unchanged. Checkpoint: `$janissary/scripts/run.mjs check-diff`.
2. In `src/harness/delegation/delivery.test.ts`, give the `localLaunch` fake a controllable `isRunningFor` (defaulting to true so existing cases keep delivering) and add a delivery case where it reports false: assert it was called with the recorded id and child label, that no input was written, and that the queue still holds the first prompt. Checkpoint: `$janissary/scripts/run.mjs check-diff`.
3. In `src/harness/delegation/run.test.ts`, add `isRunningFor: () => true` to the OpenCode local launch fake's `pty`, and in `src/harness/manager.test.ts` add it to the shared `makeManagers` pty fake so delegated-launch tests that advance past a delivery tick keep passing. Checkpoint: `$janissary/scripts/run.mjs check-diff`.

## Tests

- `src/harness/delegation/delivery.test.ts`: new case "keeps the queue and writes nothing when the recorded child terminal is no longer the tab terminal" — `isRunningFor` returns false, so no write reaches the PTY and `record.delivery.prompts` still contains the first prompt. Existing tab-close, question-panel, and drain cases stay green with the default true fake.
- `src/harness/delegation/run.test.ts`: existing OpenCode selection cases stay green with the completed pty fake.
- `src/harness/manager.test.ts`: delegated-launch cases that advance timers past a delivery tick stay green with the completed pty fake.

## Out of scope

- Changing when a write is considered landed; the capture-based check in `Delivery.writeLanded` is unchanged.
- Any change to `terminalIdFor` or to the other callers that use it.
- Help pages and user/developer documentation; no command, flag, or binding changes.

## Verification

Run `$janissary/scripts/run.mjs check-diff`, then read the new delivery case and confirm it fails against the old guard: with `terminalIdFor` still returning a terminal, the old code would write the prompt while the new code retains it. The tab-close and question-panel cases in the same file must keep passing to show the queue is still discarded on settlement and still blocked by a pending question.
