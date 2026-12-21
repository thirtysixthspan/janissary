# Apply delegation-aware idle tracking to local harness tabs

**Complexity: 6/10** — ~86 added lines across the capture and subscriber paths, with 23 test scenarios (p=6.28)

## Goal

Keep a hidden local harness quiet while it waits on delegated work. Source: `product/plans/complete/suppress-idle-badge-during-delegation.md`. Depends on `suppress-idle-badge-during-delegation-1-run-state.md` and `suppress-idle-badge-during-delegation-2-busy-tracker.md`.

## Requirements

1. A hidden local caller's dot stops blinking at its working-to-idle commit while any run or caller-bound write remains outstanding. Keep its flag down and its escalation unarmed (source Requirements 1–2, “Suppress the badge … on the ready-commit branch”).
2. The same suppression applies to a local child whose own run is non-terminal. Its settled run's caller-bound writes only count for the caller. If the child itself is also a caller, check that role independently (source Requirement 3, “or a child whose own run is non-terminal”).
3. A child paused on a usage limit with neither a native wait nor a scheduled resume still badges and escalates while its caller remains quiet (source Requirement 4, “Keep badging the child”).
4. A caller-routed question counts while its prompt is queued or in flight. Once delivered, an unanswered question makes the next idle commit eligible if no other work is outstanding (source Requirement 5, “Badge the caller once delivered”).
5. When the last run stops counting, recheck the hidden caller's committed idle level even without another capture. With events off this occurs at settlement. With events on it occurs after the final entry or in-flight write leaves its queue. A dropped write for a still-live caller can release suppression without restarting the debounce (source Requirement 8, “When the last outstanding run settles, recheck the tab”).
6. Successful delivery restarts the debounce. Two fresh ready captures are required, and a busy capture during handling interrupts them. If the harness never reacts, the two ready captures can still commit and badge (source Requirement 8, “with no badge flashing up while the event prompt is being pasted”).
7. An event for a stale incarnation cannot badge its replacement, even if the label is reused before the subscriber's queued work executes (source Requirement 10, “must not badge the new tab”).
8. Document local Requirements 1–8 of the source plan and how a long-lived run can suppress the badge for its whole life, up to its 24-hour deadline. Caller-bound entries may still count after settlement (source Requirement 11, “so nobody reads the silence as a stuck tracker”).

## Design decisions

- Read `delegationServiceFor(managers)?.isOutstanding(incarnation)` on every capture and recheck. An absent service or identity supplies no positive evidence of delegation. Preserve non-delegating capture decisions for an active harness that lacks a run service.
- Bind a handler to its tab incarnation when it is constructed and pass its PTY id from capture wiring. Validate against the live tab at use time so a late capture or old recheck cannot write to a replacement. Construction precedes `markRunning`, so do not require the PTY association at construction. Existing direct handler fixtures can omit the trailing id.
- Attach one `delegation` subscriber per `Managers` via `subscribeBusyDelegation` when the first supported handler is constructed. Resolve `callerIncarnation` and any distinct `childIncarnation` from the live tab runtimes inside a microtask. This ordering reads both the transition and the continuation recorded later in the same call stack. Only the caller receives the event's `delivered` flag. Ignore closing, terminated, replaced and unknown tabs. After disposal, queued callbacks are inert.
- Use `applyBusyTransition` and the existing `dotSnapshot` comparison for reported rechecks. Its visibility check decides whether to badge and its existing timer arms only when a badge is raised. Capture gate recording stays on the capture path. A suppressed idle decision or a recheck leaves an already-raised badge alone.

## Preserved behavior

1. An unanswered permission gate on a caller or child badges and arms escalation at once (source Requirement 6 and preserved behavior 2). Prevent suppression of the stuck gate. Keep `src/harness/busy-status.test.ts` › `busyStatusHandler idle escalation` › “arms for an unanswered permission gate, which stops the dot without the debounce” passing.
2. A tab without delegated runs badges on the debounced idle commit and notifies thirty seconds later. Prevent the new observation from suppressing an ordinary tab. Keep `src/harness/busy-status.test.ts` › `busyStatusHandler idle escalation` › “notifies a hidden tab 30s after the debounced ready transition commits, and not before” passing.
3. A pending human question badges a background caller or child when it is registered, while the query is still open (source Requirement 7 and preserved behavior 5). Prevent registration from being routed through busy suppression. Keep `src/controller/create-managers.test.ts` › “marks a background tab unread for a pending question while its ACP query awaits an answer” passing.
4. A badged tab going back to work clears unread and cancels escalation. Prevent a recheck badge from surviving or still notifying during work on an event. Keep `src/harness/busy-status.test.ts` › `busyStatusHandler idle escalation` › “cancels when the harness goes back to work” passing.

## Assumptions

1. `src/tab/runtime.ts:15` provides `tabIncarnation` for stable identity.
2. `src/harness/delegation/local-service.ts:56` returns the current service through `delegationServiceFor`.
3. `src/harness/delegation/continuation.ts:124` contains `blockNative`, which writes continuation after pausing.
4. `src/harness/tab-spawn.ts:201` calls `this.markRunning(label, id)` after installing the capture runtime.
5. `src/tab/close.ts:23` marks a closing tab through `runtime.closing = true`.
6. `src/harness/observers.ts:62` uses `channel ? undefined : captureWiring` to restrict that capture handler to the local host.

## Existing functionality

1. `src/harness/busy-status.ts:95` provides `applyBusyTransition` for both badges and escalation.
2. `src/harness/idle-notification.ts:102` supplies the subscription and cleanup pattern.
3. `src/controller/create-managers.ts:65` calls `markUnreadQuestion` independently of the tracker.
4. `src/harness/capture/wire.ts:30` constructs `busyStatusHandler` from the spawn's capture wiring, which already has its PTY id.
5. `src/harness/busy-status.ts:77` compares the visible dot, badge and gate through `dotSnapshot`.

## Implementation steps

1. Land the capture integration, subscriber, tests and spec together. Build and verify the checkpoint with `$janissary/scripts/run.mjs check-diff`.

   - In `src/harness/capture/wire.ts`, pass the PTY id to the existing handler. In `src/harness/busy-status.ts`, install `TabRuntime.recheckBusyDelegation(delivered)` for the constructed tracker, and feed capture and recheck decisions from the lazy lookup. Recheck verifies that the current incarnation still owns the handler and, when the production PTY id is supplied, the live running PTY. The capture handler makes the same ownership check before touching tab state. Use `BusyTracker.recheck(delegating, delivered)` and send changes through the same transition and dirty-state path as a capture.
   - In new `src/harness/busy-delegation.ts`, own the subscription and its disposer per manager. Resolve identities through the live runtime records and call the matching handles. Replace the existing `disposeLocalDelegation` call in `src/harness/manager.ts` with `disposeHarnessDelegation`. It releases the subscription before disposing the run service. This keeps the manager's import and disposer line count flat and retains the separate existing idle-timer disposal. Keep `src/tab/types.ts` under its 200-line ceiling by moving the existing `gateNeedsUser` and `idleEscalation` fields alongside the new optional handler in a type-only `HarnessTabRuntimeState` in `src/tab/harness-runtime-state.ts`. Compose `TabRuntime` from that shape and preserve its existing export. Use direct `.js` imports.
   - In `product/specs/harness.md`, add the local rule next to the scheduled auto-resume paragraph under Busy/ready status. Account for prompt delivery, caller versus child usage-limit behavior, the independent permission gate and human question, and a long run's deadline. In The idle escalation describe arming when a recheck actually raises the badge.

## UI design

1. A hidden delegating tab's idle dot stops blinking and the existing flag is absent until eligible. The flag uses the existing location and dwell. Focus, keys and accessible names stay as they are.
2. The existing feed and toast keep `Agent '<tab>' is waiting` and its tab link. The clock starts when the badge is actually raised.

## Tests

1. Extend `src/harness/busy-status.test.ts` › `busyStatusHandler idle escalation` using realistic run state and fake timers. Assert the dot stops and the flag and timer remain absent past thirty seconds on a waiting caller and a live child. Cover ordinary idle before a service exists and lazy lookup once a run service appears (requirements 1–2).
2. In the same suite, compare an idle child with a native continuation written after the same-stack transition, a scheduled continuation, and a usage-limit child with no continuation. Only the last child badges and escalates. Its caller stays quiet. Exercise a stuck permission gate with outstanding delegation for both caller and child and assert immediate badge and delayed escalation (requirement 3 and preserved behavior 1).
3. Drive a caller-routed question with its write held, then complete its write and supply two new ready captures. Verify no flag before delivery or on the first fresh capture, and a flag and timer on the second if the question is still unanswered and the caller does no work. Exercise another live run holding the badge down after the delivery (requirements 4 and 6).
4. Drive multiple events-off runs with a hidden idle caller. Settling one keeps the badge down, while settling the last badges and notifies thirty seconds later without new output. In an events-on case, hold the terminal event through queued and in-flight states, then deliver it. Assert the first fresh ready capture stays quiet, a busy capture interrupts debounce, and the eventual eligible commit badges and notifies. For a terminal write that throws and leaves the last slot, assert the existing idle level can badge without fresh captures. Let a caller badged by recheck turn busy and assert the badge clears and escalation is cancelled (requirements 5–6 and preserved behavior 4).
5. Verify a signal queued before same-label replacement does not affect the replacement when the microtask runs, and the old capture closure cannot update it. Check that disposal makes an already-queued recheck inert. Use the new disposer in test cleanup before clearing the bus (requirement 7).
6. In `src/controller/create-managers.test.ts`, exercise `questions.register` for each role, a background harness caller and a background delegated child. Confirm immediate unread while the outstanding run and the registered question are both pending (preserved behavior 3). Read the updated harness spec for the deadline note and notification conditions (requirement 8).

## Out of scope

Far-side detection belongs to the next work unit. ACP tabs and their `subagent` command are outside this feature. UI changes are limited to the timing of the existing dot, flag and notification. New indicators, tooltip lines, dot styles, wording, configuration toggles, force-busy behavior and deferring only the notification are excluded.

## Verification

Run `$janissary/scripts/run.mjs check-diff`. In a scratch app run `harness claude as planner` with MCP enabled. Ask `planner` to launch one Claude child with the `harness` tool, supplying `events: true` and a task that will take a few minutes, then return to its prompt. Switch tabs before `planner` returns. Its idle dot stops without a flag and the notification feed has no `Agent 'planner' is waiting` line after thirty seconds. A live child that reaches an idle capture also stays unbadged. As the terminal event is pasted, watch `planner` start working without a badge flash. Its next eligible idle commit badges and the notification follows thirty seconds later.

Repeat with two staggered `events: false` runs. The first settlement leaves the hidden caller quiet and the second raises the flag without new caller output. Verify the line arrives thirty seconds after the flag. A flag during either wait, a notification before the eligible flag, or an absent post-settlement flag indicates a failure.
