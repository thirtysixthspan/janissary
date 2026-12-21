# Suppress the idle badge and escalation while a harness tab's delegated runs are outstanding

**Complexity: 7/10** — ~215 added lines across 11 edited files, 11 requirements and 22 test scenarios spanning local and far-side tracking (p=6.79)

## Goal

A caller at its own prompt can still be waiting for delegated runs or queued writes. The feature asks for "a way to prevent tabs using delegation from throwing the unread flag and triggering a notification if they are just waiting on agent responses and not completely done." Proposal 1, "Exempt outstanding delegation at the busy decision," makes the local and remote idle classifiers consult the run host before marking an ordinary prompt unread. When the final outstanding work clears, the caller can badge at its committed idle prompt or after the fresh debounce following delivery. Unanswered permission gates and human questions keep their immediate badge behavior.

## Requirements

1. A hidden harness tab whose caller incarnation owns at least one outstanding run is not badged when its working→idle transition commits; the dot still stops blinking. A run is outstanding while its status is non-terminal (`provisioning`, `running`, `waiting_for_input`, `waiting_for_usage_limit`), and also after it settles for as long as caller-bound events are still queued for it, undelivered and not dropped. (Proposal 1: "Suppress the badge … on the ready-commit branch while the tab is a caller with any non-terminal run"; user answer Q1: "Also wait for queued events".)
2. No `harness-idle` escalation is armed for a commit suppressed under Requirement 1. (Proposal 1: "Suppress the badge (and therefore the escalation)".)
3. A delegated child tab whose own run is non-terminal is not badged when its working→idle transition commits, and arms no escalation, except as Requirement 4 states. Queued caller-bound events do not extend a child's suppression; they concern only the caller. (Proposal 1: "or a child whose own run is non-terminal".)
4. A delegated child whose run is `waiting_for_usage_limit` with no pending continuation, meaning neither a native wait the harness holds nor a resume Janissary scheduled, is not suppressed. It badges and escalates as today, so the stuck child can be found, while its caller stays quiet under Requirement 1. (User answer Q2: "Keep badging the child".)
5. A run whose caller-routed question has been delivered into the caller's terminal and is still unanswered does not count as outstanding for that caller, so the caller's next idle commit badges and escalates as today. A caller-routed question still queued for delivery keeps the run outstanding, so no badge appears before the paste. (User answer Q3: "Badge the caller once delivered".)
6. An unanswered permission gate on a caller or child tab still badges it at once and arms the escalation, whatever its runs' statuses. (Proposal 1: "Keep the stuck permission gate … badging exactly as today".)
7. A pending human question on a caller or child tab still badges it as soon as the question is registered. (Proposal 1: "Keep … the human question panel badging exactly as today".)
8. When a caller's last outstanding run stops being outstanding and its tracker's most recent committed state is idle, a hidden caller tab is badged and the escalation armed, as a fresh commit would. For a run launched with `events: false` that moment is its settlement. For a run with events on it is when its last queued event, normally the terminal event, leaves the queue. A delivered event normally sets the caller working, so the badge then comes from the caller's ordinary idle commit after it handles the event, with no badge flashing up while the event prompt is being pasted. (Proposal 1: "When the last outstanding run settles, recheck the tab: if it is idle and hidden, raise the badge and arm the escalation then"; user answer Q1.)
9. A remote harness tab, whose busy tracking runs on the far host, follows Requirements 1–8 identically. (Proposal 1: "Thread the same predicate into the far-side detection builder so remote harness tabs behave identically".)
10. A run settling after its caller's session was replaced never badges the tab that now holds the caller's label. (Research Risks: "A run that settles while its caller tab has been replaced by a new incarnation must not badge the new tab".)
11. The harness spec states that a long-lived run suppresses idle badges for its whole life, so the silence is not read as a stuck tracker. (Research Risks: "should be called out in the spec so nobody reads the silence as a stuck tracker".)

## Design decisions

- The run host evaluates outstanding work by exact incarnation. A nested harness can qualify in either of its direct roles. The local handler resolves the current run service lazily, and the far-side detector reads its own process table's service. Missing or retired state leaves the normal badge rules in effect.
- The run registry and shared caller write queue together determine eligibility. A newly accepted run counts during provisioning, including with events off. The caller-only signal publishes once after the initial prompt, deadline, and receipt are ready and before startup. A matching retry gets the existing receipt, and refused or conflicting launches publish no signal. A caller-routed question counts through its queued write, and later progress adds outstanding work when it first makes the event queue nonempty. Replacing queued progress keeps the latest entry without another signal. Events-off progress adds no queued work. An unanswered question with empty delivery queues leaves the caller eligible if its other runs have cleared.
- Publish changes after the related state is readable. A caller question joins the queue before the waiting-for-input update reaches subscribers. An unreachable prompt restores running without exposing a false idle interval. Usage-limit updates publish the continuation and wait together, including changes at the same reset time, and repeated captures keep the original blocked event and schedule. Successful Enter marks delivery. A dropped write rechecks without restarting the debounce. Retired queues discard stale completions.
- A recheck evaluates the current committed ready state, including the Claude recap exemption. An ordinary idle prompt already reported unread stays deduplicated across delegation without delivery. Successful delivery clears staged and committed readiness while preserving the busy state and the prior report. An ordinary idle commit then needs two fresh consecutive ready captures. A busy capture restarts the debounce and clears any existing badge and escalation.
- Delivery preserves an unread badge and its deadline. If the user reads the badge before the next eligible post-delivery commit, that commit flags the tab and starts a fresh countdown. If another run suppresses the fresh commit, that commit keeps the badge and deadline in place. The later final settlement can flag the tab at the standing prompt and replace the deadline.
- An unanswered permission prompt still qualifies immediately. Across delivery, the same visible request keeps a cleared badge clear and an unread badge's deadline intact. A distinct request, including a new command with the same choices, is eligible on its first capture. A capture without an unanswered prompt resets the comparison. Claude, Codex, and OpenCode use the visible request details to determine prompt identity.
- The remote subplan originally limited protocol scope to the existing frame shape. The implementation extends the existing live `busy-transition` frame with optional `unreadIfClear: true` to preserve local and remote badge parity after delivery. The near side reads the badge at application time and preserves an existing escalation. The far side deduplicates against the classifier's decision. Older readers use the required `unread` boolean, which is true for a changed decision and false for a repeated decision. A repeated conditional request can therefore miss a fresh badge on an older reader.
- Attach retains its current-busy snapshot with `unread: false` and no conditional field, including at a permission prompt. A ready snapshot preserves an existing badge, and a busy snapshot clears it. The snapshot resets the far-side reporting baseline, so a standing idle prompt can report unread after delegation clears even without a new write. Held status applies in order, so a later live idle report wins over the busy snapshot. Detach discards live status. Readiness polling is passive and leaves the attach baseline alone.

## Preserved behavior

1. A tab parked on a scheduled resume goes not-busy and is never badged; the regression to prevent is a parked tab gaining a badge or escalation because the new observation reordered the branches. Pinned by `src/harness/busy-status.test.ts` › `BusyTracker` › "reports a parked tab as not-busy and never unread, whatever the stuck flag says".
2. An unanswered permission gate badges at once and arms the escalation; the regression to prevent is a delegating tab's stuck gate being silenced. Pinned by `src/harness/busy-status.test.ts` › `busyStatusHandler idle escalation` › "arms for an unanswered permission gate, which stops the dot without the debounce".
3. A tab with no delegated runs still badges on its debounced idle commit and notifies thirty seconds later; the regression to prevent is the new observation suppressing ordinary harness tabs. Pinned by `src/harness/busy-status.test.ts` › `busyStatusHandler idle escalation` › "notifies a hidden tab 30s after the debounced ready transition commits, and not before".
4. A claude `recap:` idle commit stays badge-exempt; the regression to prevent is the settlement recheck badging a recap commit the tracker had already exempted. Pinned by `src/harness/busy-status.test.ts` › `busyStatusHandler idle escalation` › "arms for nothing on a claude recap, which is badged-exempt".
5. A pending question badges a background tab while its query is still open; the regression to prevent is question badging being routed through the suppressed path. Pinned by `src/controller/create-managers.test.ts` › "marks a background tab unread for a pending question while its ACP query awaits an answer".
6. A remote harness's idle commit is reported as `busy-transition` with `unread: true`; the regression to prevent is far-side detection losing its badge for a tab with no runs. Pinned by `src/remote/serve-processes.test.ts` › "commits ready through the settle re-read when the harness goes quiet at its prompt".
7. A badged tab that turns busy again loses its badge and its pending escalation is cancelled; the regression to prevent is a badge raised by the settlement recheck surviving, or still notifying, after the caller goes back to work on a delivered event. Pinned by `src/harness/busy-status.test.ts` › `busyStatusHandler idle escalation` › "cancels when the harness goes back to work".

## Assumptions

1. The run host owns its registry, including remote callers and children on the far side. A local tab incarnation identifies a session, and the far-side process ID resolves to its current live detector.
2. Run events and caller-routed questions share the caller's serialized terminal write queue. Successful submission includes both paste and Enter.
3. Busy state and the last reported unread decision are tracked separately from the tab's current unread badge.

## Existing functionality

1. `BusyTracker` debounces a ready transition with two captures and handles parked resumes, unanswered permission prompts, and Claude recaps.
2. `applyBusyTransition` and the idle escalation scheduler apply badge changes and the 30-second countdown. Human questions use the separate question registration path.
3. The remote attach path sends status snapshots, and the near side applies busy transitions after registering the corresponding PTY session.

## Implementation steps

1. **Outstanding runs and writes.** `RunService.isOutstanding` uses `run-outstanding.ts` and the shared caller queues. The delegation bus publishes accepted provisioning before startup, relevant status and continuation changes, settlement, newly queued progress, and cleared write slots. Caller-question registration makes the write visible before notification, and the write completion callback distinguishes successful Enter from failure.
2. **Busy tracker.** Captures and rechecks share the committed-ready decision and report deduplication. Delivery resets readiness, capture compares the live badge when deciding whether to renew it, and the prompt identity helpers distinguish an unchanged permission screen from a replacement.
3. **Local tabs.** `busy-delegation.ts` queues rechecks by incarnation. The tab-owned callback verifies its current PTY and runtime before applying a transition. Harness manager disposal releases the subscription and makes queued rechecks inert.
4. **Remote tabs.** The far-side process table reads its delegation service and queues rechecks against the same live detector so an exited detector cannot update a replacement. Remote delivery polls `currentBusy()`; attach uses `snapshot()`. The near-side session decodes and applies conditional unread reports in order with other held status frames.

## UI design

No surface is added and none changes appearance; only the moments the existing signals fire change. The scope answer (Q5) left out any new indicator.

1. Tab strip unread badge (the flag beside the tab name, `product/specs/tabs.md` § Unread badge): a delegating caller or live child that goes idle shows the steady, non-blinking dot with no flag, exactly as a parked tab does today. The flag appears under Requirements 4, 5, 6, 7, and 8 with its existing look, placement, and dwell clearing. No key binding, focus, or accessible name changes.
2. Notifications feed and toast (`harness-idle`, `Agent '<tab>' is waiting`): the line keeps its wording and link and is simply not armed while a commit is suppressed. When the badge is raised later by the recheck, the line arrives thirty seconds after that badge, under today's escalation rules.

All state stays on the server, in the busy tracker and run registry (`ai/guidelines/architecture-principles.md` §1). No client code changes.

## Tests

- `src/harness/delegation/run-outstanding.test.ts` covers provisioning before startup with either events setting, retry/refusal behavior, nested and replaced incarnations, settlement through Enter, and native and scheduled continuations published with the wait state (Requirements 1, 3–5, 8, 10).
- `src/harness/delegation/delivery.test.ts` and `src/harness/input.test.ts` cover serialized writes, queued caller questions with events off, queued progress and replacement, and successful, failed, or stale write completion (Requirements 1, 5, 8).
- `src/harness/busy-status.test.ts` covers suppressed idle commits, settlement, recap and parked exemptions, repeat deduplication, the fresh debounce, clearing a badge before or during the debounce, overlapping runs, and permission prompt identity across delivery. It also guards against rechecks after tab replacement or disposal (Requirements 1–6, 8, 10).
- `src/controller/create-managers.test.ts` covers immediate human-question badging for a hidden caller or child (Requirement 7).
- `src/remote/serve-processes.test.ts` covers far-side outstanding state, dropped writes, passive readiness polling, detector replacement, prompt identity and the snapshot baseline. `src/remote/serve-mcp.test.ts` keeps the live detector in place for readiness overrides and exercises caller and human question routing (Requirements 5, 6, 8–10).
- `src/remote/pty-session.test.ts`, `src/remote/channel/sessions.test.ts`, and `src/remote/serve.test.ts` cover conditional reports, badge state when held frames apply, attach ordering, and discarding detached live status (Requirement 9).
- `product/specs/harness.md` documents the full run lifetime and idle clock. `product/specs/remote-server.md` defines the optional field, older-reader fallback, and attach baseline (Requirements 9, 11).

## Out of scope

- ACP tabs and the ACP `subagent` command: they already suppress the badge while a query is outstanding and keep their records in a different registry. (Research § Where a fix hooks in; user answer Q5 left the extra unchecked.)
- A tab-strip indicator, tooltip line, or dot style showing that a caller is idle while delegated runs are outstanding. (User answer Q5.)
- A configuration toggle for the suppression. (User answer Q5; research: "If a kill switch is wanted later, it belongs on top of Proposal 1, not instead of it.")
- Forcing a delegating tab busy (Proposal 2) and deferring only the notification (Proposal 3).
- New user-visible wording: the `harness-idle` notification text and the badge are unchanged; only when they fire changes.

## Verification

The four implementation units and their focused reviews are complete. The controlled verification used simulated PTYs and loopback transport. The scratch browser showed `planner` with a steady dot and no flag while an events-off run was outstanding, then an unread flag after cancellation settled the final run at the idle prompt. An isolated model-driven Claude run required login.

1. Run `$janissary/scripts/run.mjs check-diff`. For the badge and delivery cases, run `npm run test:server -- src/harness/busy-status.test.ts src/harness/delegation/run-outstanding.test.ts src/harness/delegation/delivery.test.ts`. The tests cover suppression while work is outstanding, immediate permission badging, settlement with events off, and the two fresh captures and timer after delivery.
2. Run `npm run test:server -- src/remote/serve-processes.test.ts src/remote/pty-session.test.ts src/remote/serve.test.ts src/remote/serve-mcp.test.ts`. The tests cover remote parity, a busy attach snapshot followed by a live idle report, passive polling, and dropped detached reports.
3. For a model-driven check, start a scratch instance on a fresh clone with an origin and run `harness claude -w as planner`. With Claude signed in, ask it to launch a child that runs `sleep 90` before completing with `done`, then return to its own prompt. Switch to another tab. Once the dot stops blinking, watch the background tab and notifications for 30 seconds. The flag and `Agent 'planner' is waiting` should stay absent while the run is outstanding.
4. With events on, let the child finish. The terminal event should arrive in `planner` without a flag during the paste. Once the caller returns to an ordinary prompt and its fresh debounce commits, expect the flag and, 30 seconds later if the tab stays hidden and unread, the notification. Repeat with `events: false`. The last settlement should flag the already-idle caller without a terminal event.
