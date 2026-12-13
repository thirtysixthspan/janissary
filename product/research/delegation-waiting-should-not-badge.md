# Delegation waiting should not badge

## Question

> need a way to prevent tabs using delegation from throwing the unread flag and triggering a notification if they are just waiting on agent responses and not completely done.

## High-level answer

Yes. A harness tab that has launched delegated runs and then returns to its own prompt looks idle on screen, so today's busy tracking badges it and, thirty seconds later, posts `Agent '<tab>' is waiting`. Nothing is waiting on the user in that state. The run records already say so: the runs are still provisioning, running, waiting for input, or waiting for a usage limit, and none has settled. The fix is to let the busy decision ask the delegation registry before it badges, the same way it already asks whether a tab is parked on a scheduled resume.

The same rule quiets delegated child tabs while their run is still live. A child opens in the background, stays `running` even when its screen looks idle, and closes when it completes, so an idle badge partway through adds noise without telling the user anything new. The exception matters: a permission gate nobody will answer and a question panel on the child's own tab still need the user, and those should keep badging at once. Other hosts draw the same line. cmux marks agent notifications with a `pending` flag when background work is still running and suppresses subagent completions by default [1]. Claude Code's agent view separates Working, Needs input, and Completed, and notifies only when a session needs input, finishes, or fails [2].

## Research

### How the badge and the thirty-second notification fire today

The badge means "this tab went idle" in the current code, not "this work is done". `BusyTracker.observe` turns each screen capture into a decision: a visible permission gate clears busy at once and badges when nothing will answer it, screen signals of work set busy again, and two consecutive ready captures commit the working-to-idle transition and badge a hidden tab [6]. `applyBusyTransition` is the one place that applies the decision, locally and for remote harnesses alike: going back to work clears the badge, and a newly raised badge on a hidden tab arms the thirty-second escalation [6]. The escalation in `idle-notification.ts` posts `Agent '<tab>' is waiting` only if the tab is still badged when the interval runs out, and it rechecks visibility before speaking [7]. Two exemptions already prove the pattern this question needs. A tab parked on a scheduled usage-limit resume goes not busy and not badged, because the app is about to bring it back itself [6]. A claude `recap:` line above its prompt also commits idle without a badge, because a recap alone is not new information [6]. The tracker takes no delegation input today, so a delegating caller gets neither exemption.

The conclusion is narrow but firm: the badge and its notification both follow a screen reading, and the screen cannot tell "finished and waiting for the user" from "idle while delegated children run". Any fix has to add that knowledge to the decision or to the escalation, because no later display rule can recover it.

### What waiting on a delegated run looks like

Delegation is background work by design. A launch answers with a receipt naming the run and its initial status before any workspace request or child start runs, so the caller holds a run ID while the child is still provisioning [10]. The child opens as an ordinary harness tab in the caller's group but in the background, and the caller keeps its active tab and keyboard focus [10]. From there the caller learns about the child through structured event prompts written into its own terminal: started, blocked, resumed, progress, and one terminal event [10][13]. Between those prompts the caller's screen sits at its own prompt. A launch may also pass `events: false`, which records no events and writes no prompts at all, so the caller can sit idle for the whole run and never receive a wake-up prompt [10].

Run status is the reliable signal here, and it already exists. Every run is either non-terminal (`provisioning`, `running`, `waiting_for_input`, `waiting_for_usage_limit`) or terminal (`completed`, `failed`, `cancelled`, `timed_out`) [12]. A child that has received its task stays `running` until it reports a terminal outcome, even while its screen looks idle [10]. Settlement changes status, reason, and timestamps on the same record, and the registry can list every record a caller incarnation owns or find the run for a child incarnation [11]. The question asks for exactly this distinction ("just waiting on agent responses and not completely done"), and the registry already tracks it without any screen inference.

### Caller tabs and child tabs

Two different tabs badge for the same underlying reason, and a fix should treat them separately.

The caller is the tab the question names. It used delegation, launched one or more children, and now waits. Its idle badge is a false claim that it needs the user, and the thirty-second `harness-idle` line repeats that claim in the notifications feed. The event is explicit by design: it has no configuration toggle and always fires once armed [9]. So the noise cannot be tuned away today; it can only be stopped before the badge arms the clock, or deferred at escalation time.

The child is a delegated harness tab running in the background. Its intermediate idle transitions badge it in the strip the user is least likely to be watching, and a successful completion closes the child tab outright, which makes a pre-completion badge even less useful [10]. Two child states are the real thing, though. A pending question on the child's own tab badges it at once so the tab that needs attention can be found, even while an ACP query is still open [8]. An unanswered permission gate on any harness tab badges it right away rather than waiting for the idle debounce [6]. Both must survive any suppression. A caller-routed question is different again: it is held on the run as `waiting_for_input` and written into the caller's terminal for the caller agent to answer, so the child tab does not need a badge for it either [10].

Nested delegation follows the same shape. A child that launches its own child is the direct caller of the grandchild run, and the cascade rules already follow those links [10]. Whatever predicate decides "this tab has live delegated work" should work at every depth by asking about the tab's own incarnation, not by walking ancestors.

### How other agent hosts draw the line

Other tools separate "the turn ended" from "the work is done or needs you", which is the distinction this question asks for.

cmux carries an `agent` object on notifications that originate from an agent completion signal. Its `category` is one of `turn-complete`, `needs-permission`, or `idle-reminder`; its `pending` flag is true when the turn ended with background work still running; and its `isSubagent` flag marks nested subagent sessions [1]. With no hooks configured, cmux's built-in subagent suppression drops subagent completion events before they reach user hooks, and the documented hook example silences the banner, sound, and pane flash for subagent completions while editing `effects` per notification [1]. The pattern is directly relevant: the event still happens, but delivery decisions get told whether background work is pending and whether the sender is a subagent.

Claude Code's agent view groups background sessions as Working, Needs input, Idle, Completed, Failed, and Stopped, and it sends a terminal notification when a local background session starts needing input, finishes, or fails [2]. Subagents and teammates a session spawns are not listed as separate rows [2]. The states a user sees never collapse "working through delegates" into "waiting on you".

VS Code takes the caller-centric view as well. Subagent activity is followed from the main conversation, subagent chats are read-only views, and follow-up instructions go to the main conversation [3]. Its sessions list separates an Inbox of work needing attention (questions, approvals, errors, completed responses to review) from a Working category for sessions whose agents are still working [4].

The viewpoints agree on the core point and differ on the mechanism. cmux suppresses by sender kind and pending flag, Claude Code by explicit session state, and VS Code by keeping subagents inside the caller's conversation. Janissary already has the state needed for the first two readings in its run records. What it lacks is a consumer at badge time.

### Where a fix hooks in, and what limits it

The local path is small because the precedent exists. `busyStatusHandler` already receives the managers and the tab label, reads whether an approver is stuck and whether a resumer is parked on each capture, and passes both into `BusyTracker.observe` [6]. `captureWiring` builds that handler beside the approver and resumer and runs the approver first so the busy decision reads fresh state [14]. A third observation of the same shape, "this tab has outstanding delegated runs", fits the same seam. The caller incarnation is available through `tabIncarnation` [11], and the local delegation service is one instance per managers object with a registry that lists a caller's records [11][15]. One ordering point matters: the parked case currently outranks the permission gate, but a gate the user must answer on the caller's own screen should still badge even while runs are outstanding. Delegation suppression should cover the ready-commit branch, not the stuck-gate branch.

The child case uses the registry's other lookup. `childRun(incarnation)` finds the run whose child tab is a given incarnation [11], and that run's non-terminal status is the suppression condition. The human question panel path stays outside the busy tracker entirely: pending questions badge through the transcript rule in `tabs.md`, so suppressing busy-driven badges does not touch it [8].

Two limits are real. First, settlement can strand an idle caller. If suppression ate the ready commit and the last run then settles with `events: false`, no new capture may arrive, and the caller would stay unbadged forever even though it is now genuinely waiting. The fix needs a settlement-time recheck: when a caller's outstanding count reaches zero, if its tracker is idle and the tab is hidden, badge and arm exactly as a fresh commit would. Second, remote tabs run the same tracker on the far host. `buildHarnessDetection` builds a `BusyTracker` per remote spawn and reports transitions over the wire, and it takes no delegation lookup today [16]. A local caller that delegates to a remote child has its runs owned by the far side, while its own detection runs locally, so a complete fix needs the outstanding predicate threaded to wherever each tracker lives, or a projected count carried to the caller side. That threading, not the local predicate, is the expensive part.

One adjacent surface should stay out of scope for the first change. ACP tabs already suppress the badge while a query is outstanding, with the pending-question exception [8], and the ACP `subagent` command delivers started and completion messages through its own queues [17]. The same principle applies there, but the records live in a different registry, and folding both into one change would blur two ownership models.

## Proposals

### Proposal 1: Exempt outstanding delegation at the busy decision

Add an outstanding-runs observation to `BusyTracker.observe`, computed by each caller from the delegation registry of the host that owns the runs. Suppress the badge (and therefore the escalation) on the ready-commit branch while the tab is a caller with any non-terminal run, or a child whose own run is non-terminal. Keep the stuck permission gate and the human question panel badging exactly as today. When the last outstanding run settles, recheck the tab: if it is idle and hidden, raise the badge and arm the escalation then. Thread the same predicate into the far-side detection builder so remote harness tabs behave identically.

**Value:** This removes both noises the question names, the flag and the notification, at the moment they would otherwise fire. It makes the badge mean "waiting on the user" again for delegating tabs, and it reuses the parked-resume exemption's shape instead of inventing a new signal.

**Implementation complexity:** Medium, about 6/10. The local predicate and tracker branch are small and mirror the parked case [6][14]. The cost sits in the settlement recheck and in threading the predicate to far-side detection [16].

**Pros:** The decision uses run records, which are exact, instead of screen guessing. Caller and child cases share one rule keyed by incarnation, so nesting works without ancestor walks [10][11]. Genuine needs-input states keep their current badges, including the question panel [8].

**Cons:** Two hosts can own the two sides of one delegation (a local caller, a remote child), so the predicate must exist on both sides or the fix lands in halves. The settlement recheck adds a second badge path that must agree with the dwell and escalation cancellation rules [7][8].

**Risks:** A run that settles while its caller tab has been replaced by a new incarnation must not badge the new tab; the incarnation check in the registry lookup guards this [11]. A long-lived run (deadlines run to 24 hours [10]) suppresses badges for its whole life, which is intended here but should be called out in the spec so nobody reads the silence as a stuck tracker.

### Proposal 2: Keep a delegating tab marked busy until its runs settle

Instead of suppressing the badge on an idle reading, never commit the idle transition while outstanding runs exist: the tracker reports busy, the dot keeps blinking, and no badge or escalation arises. A stuck gate still clears busy and badges. This mirrors the opencode case, where a running-subagent footer keeps the parent's dot blinking after the parent's own message finished [9].

**Value:** The strip shows at a glance that delegated work is in flight, not merely that nothing has been flagged. Users who scan for blinking dots to find live work get the right answer for caller tabs.

**Implementation complexity:** Medium-high, about 7/10. It needs the same registry predicate as Proposal 1 plus a busy override that interacts with capture classification, the settle capture, and both detection builders [6][16].

**Pros:** One visible state ("still working") covers the whole delegation, with no settlement recheck needed for the badge itself. It matches an existing in-product precedent for subagent work [9].

**Cons:** The dot would claim the harness is generating when its screen shows an idle prompt, which is the opposite mismatch from today's. More seriously, event and prompt delivery gate on the tab not being busy: `callerTerminal` reports `busy` from `managers.tab.isBusy`, and `canDeliver` refuses while busy [15][18]. A forced-busy caller would hold its own terminal events, and a caller-routed question from a child would wait behind the very state meant to describe it. The child side has the same gate for follow-up prompts [15].

**Risks:** Delivery stalls are the load-bearing risk, and they are structural rather than incidental. A run with `events: false` that settles without a capture would also leave the dot blinking until unrelated output arrives [10].

### Proposal 3: Keep the badge, defer only the notification

Leave the busy decision untouched. In the escalation path, recheck outstanding runs when the thirty-second interval runs out: if the tab's caller incarnation still owns non-terminal runs (or the tab is a live child), do not notify, and either cancel or re-arm for the next settlement. The badge remains as a quiet marker that the tab went idle.

**Value:** The false `Agent '<tab>' is waiting` line disappears, which is the half of the noise user reads in the feed. The change is contained in the escalation module and needs no tracker or protocol work for local tabs [7].

**Implementation complexity:** Low-medium, about 4/10 locally. The remote case still needs the predicate on the caller's host, since the escalation runs where the tab lives [7][16].

**Pros:** Smallest diff, no risk to delivery gating, and the badge still tells a user who looks at the strip that the tab's screen went idle. It can land first and retire once Proposal 1 arrives.

**Cons:** It leaves the unread flag the question explicitly asks to prevent. A fleet of delegating tabs would still accumulate badges, the exact clutter the escalation comment already warns about [7]. Re-arming on settlement also needs care so a tab the user dwelled on does not notify later from a stale arm [7][8].

**Risks:** Two badge lifetimes (dwell clear versus settlement) can disagree about cancellation, and a cancelled-then-rearmed escalation is easy to get subtly wrong. As a permanent answer it trades a feed problem for a strip problem.

A configuration toggle is not proposed on its own. cmux shows that per-user filtering can work [1], but `harness-idle` is explicit with no toggle by design [9], and an opt-in toggle would leave the default noise in place for everyone who does not find the setting. If a kill switch is wanted later, it belongs on top of Proposal 1, not instead of it.

## References

1. [cmux Notifications](https://cmux.com/docs/notifications) defines the agent notification context with `pending` for background work still running, `isSubagent` for nested sessions, built-in subagent suppression, and per-notification hook effects.
2. [Claude Code agent view](https://code.claude.com/docs/en/agent-view) separates Working, Needs input, Idle, Completed, Failed, and Stopped sessions, notifies only on needs-input, finish, or failure, and does not list subagents as separate rows.
3. [VS Code subagents](https://code.visualstudio.com/docs/agents/run/subagents) keeps subagent activity inside the main conversation as read-only views, with follow-ups sent to the main conversation.
4. [VS Code organize sessions](https://code.visualstudio.com/docs/agents/run/sessions/organize-sessions) separates an Inbox of work needing attention from a Working category in its sessions list.
5. [src/harness/busy-classify.ts](../../src/harness/busy-classify.ts) (`BUSY_TABLE` and `classifyBusy`) holds the per-harness screen signals that feed the busy decision.
6. [src/harness/busy-status.ts](../../src/harness/busy-status.ts) (`BusyTracker.observe` line 51, `applyBusyTransition` line 96, `busyStatusHandler` line 111) commits idle transitions, applies badges, arms escalations, and already exempts parked and recap cases.
7. [src/harness/idle-notification.ts](../../src/harness/idle-notification.ts) (`armHarnessIdleEscalation` line 35, `escalate` line 64) owns the thirty-second `harness-idle` escalation and its badge-lifetime cancellation.
8. [product/specs/tabs.md](../../product/specs/tabs.md) (Unread badge, line 91) defines badge eligibility, the outstanding-query suppression, the pending-question exception, and the three-second dwell.
9. [product/specs/harness.md](../../product/specs/harness.md) (Busy/ready status line 992, The idle escalation line 1071) specifies busy detection, the parked and recap exemptions, and the opencode subagent-footer rule.
10. [product/specs/harness.md](../../product/specs/harness.md) (Delegated run records line 462, Delegated child launch line 512, Delegated run events line 554) specifies run lifecycles, background child tabs, caller event prompts, and the `events: false` opt-out.
11. [src/harness/delegation/run-registry.ts](../../src/harness/delegation/run-registry.ts) (`ownedRecords` line 29, `childRun` line 41) and [src/tab/runtime.ts](../../src/tab/runtime.ts) (`tabIncarnation` line 15) provide the incarnation-keyed outstanding-run lookups.
12. [src/harness/delegation/run-record.ts](../../src/harness/delegation/run-record.ts) (`NON_TERMINAL_RUN_STATUSES` line 4) defines which run statuses count as not completely done.
13. [src/harness/delegation/events.ts](../../src/harness/delegation/events.ts) (`recordRunEvent` line 16, `EventDelivery` line 44) queues started, blocked, resumed, progress, and terminal prompts for the caller's terminal.
14. [src/harness/capture/wire.ts](../../src/harness/capture/wire.ts) (`captureWiring` line 27) wires the approver, resumer, and busy handler onto one capture stream in that order.
15. [src/harness/delegation/local-delivery.ts](../../src/harness/delegation/local-delivery.ts) (`deliveryTerminal` line 13, `callerTerminal` line 34) reports tab busy state to the prompt-delivery gates.
16. [src/remote/serve-processes-detect.ts](../../src/remote/serve-processes-detect.ts) (`buildHarnessDetection` line 49) runs the far-side tracker whose transitions reach the local tab over the wire.
17. [product/specs/subagent.md](../../product/specs/subagent.md) (Pending delivery queue line 41, Session-bound delivery line 45) describes the separate ACP subagent delivery queues that stay out of scope here.
18. [src/harness/delegation/delivery.ts](../../src/harness/delegation/delivery.ts) (`canDeliver` line 59) refuses prompt delivery to a terminal that is busy or waiting on input.
