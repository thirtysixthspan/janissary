# Preserve the local idle deadline across consecutive delegated deliveries

**Complexity: 2/10** — ~8 added lines, 2 production files, 4 requirements (p=4.25)

## Goal

A badged local caller that receives one delegated write under overlapping work commits its next ready prompt quietly, which records a false unread decision as the tracker's report baseline while the live badge stays up. A second delivered write then makes the next ready commit look like a fresh unread decision, and the local tab re-arms its idle escalation, delaying the notification for a badge the user never read. The remote path already applies the same post-delivery decision conditionally and keeps the deadline. This fix gives local tabs the same conditional treatment.

## Requirements

1. "Assert timer identity and the original notification deadline": a badged local caller that has one write delivered under overlapping work, commits ready quietly, and then has a second write delivered as its remaining work finishes keeps its original idle escalation timer and is notified at the original deadline.
2. "Cover the same sequence with a badge clear before the second commit": when the user clears the badge before the second ready commit, that commit badges the tab again and arms a fresh escalation.
3. "Preserve the explicit deadline replacement when events-off settlement follows a suppressed commit without another delivery": the existing last-settlement recheck still replaces the deadline.
4. "retain the existing … remote conditional-report cases": a remote report carrying `unreadIfClear` still badges only a tab that is not already badged.

## Design decisions

- The tracker keeps its report baseline as the classifier's last reported decision and never folds the live badge into it; the live flag only decides whether an eligible post-delivery report is conditional (Assumption 1).
- `reconcileUnreadAfterDelivery` treats a local `hasUnread: true` like `'remote'`: an eligible post-delivery decision is reported with `unreadIfClear` (Assumption 2).
- `applyBusyTransition` resolves `unreadIfClear` against the tab's current badge, so local and remote transitions share one conditional rule; `pty-session.ts` forwards the flag instead of resolving it itself (Assumption 3).

## Preserved behavior

1. The last events-off settlement after a suppressed delivery commit replaces the pending deadline; it must never keep the earlier one. Pinned by `replaces the pending idle deadline when the last run settles after a suppressed delivery commit`.
2. A read prompt after delivery is badged again with a fresh deadline; a cleared badge must never stay down. Pinned by `badges the first unanswered gate after delivery and keeps its escalation deadline`.
3. A continuing gate keeps its badge and deadline according to whether it was read. Pinned by `keeps a continuing gate badge and deadline tied to whether it was read`.
4. A remote conditional report does not re-arm an already badged tab. Pinned by the `unreadIfClear` case in `src/remote/serve.test.ts`.

## Assumptions

1. `src/harness/busy-status.ts:104` — `if (hasUnread === false && this.reported?.unread)` only lowers the baseline; the suppressed commit sets `reported` to `{ busy: false, unread: false }` through `report`.
2. `src/harness/busy-status.ts:107` — `return hasUnread === 'remote';` makes only remote reports conditional.
3. `src/remote/pty-session.ts:96` — `unreadIfClear === true ? managers.tab.byLabel(label)?.hasUnread !== true : unread` is the remote conditional rule.

## Existing functionality

1. `src/harness/busy-status.ts:121` — `report(decision, afterDelivery)` already builds the `unreadIfClear` transition; reused unchanged.
2. `src/harness/busy-status.ts:153` — `applyBusyTransition` is the shared apply point for local and remote transitions.

## Implementation steps

One step. In `BusyTracker.reconcileUnreadAfterDelivery`, return true for a local `true` as well as `'remote'`. In `applyBusyTransition`, when the transition carries `unreadIfClear`, badge only if the tab is not already badged. In `src/remote/pty-session.ts`, pass the received `unreadIfClear` through to `applyBusyTransition` rather than resolving it. Build with `$janissary/scripts/run.mjs check-diff`.

## Tests

In `src/harness/busy-status.test.ts` under `busyStatusHandler idle escalation`, add a case parameterized on whether the badge is cleared before the second commit: idle a delegating caller to badge it, launch two runs, deliver one caller question while the other run is still outstanding, commit ready quietly, then settle the other run and deliver a second question. Without a clear, assert the escalation is the same timer object and the notification fires at the original deadline. With a clear, assert the tab is badged again with a new timer that fires a full escalation period after the second commit. The existing final-settlement and remote conditional-report cases must keep passing.

## Out of scope

The other entries in the pull request backlog, and any change to the remote wire format.
