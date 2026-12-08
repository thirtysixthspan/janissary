# harness delegation
**Complexity: 9/10** — About 1,390 added production lines across 30 existing files, with 50 test scenarios (p=8.84).

## Goal

Let a Janissary harness delegate work through MCP, continue working as soon as it receives a run ID, and manage the child through completion.

## Requirements

The selected flow is “MCP job with lifecycle controls.”

1. A caller harness starts a child through MCP with context and a task.
2. The caller receives a run ID immediately and can keep working while the child launches.
3. The caller can track the run by ID.
4. The caller can send follow-up instructions.
5. The caller can answer child clarifications.
6. The caller can cancel the run.
7. The caller can retrieve the outcome.

The selected launch scope is “Same host whether local or remote.”

8. OpenCode, Claude, and Codex harnesses can each be a caller or a child, including from an attached remote harness.
9. The child runs on the caller's host and uses that host's memory store. A remote caller starts its child on the remote machine.
10. Every child receives a fresh networked workspace and launches with E2E browser, MCP, memory, Auto-approve, and Auto-resume enabled.
11. The caller can select the child's model and effort and pass a memory ID.

The selected cancellation policy is “Follow the caller process and allow reconnect.”

12. Explicit caller close, caller process exit, or server shutdown cancels outstanding children, including children that are provisioning or paused.
13. A lost remote link or Detach gives outstanding runs the existing 60-second remote MCP reconnect window. They keep running if the original caller reconnects inside that window and are cancelled if it expires.

The selected settlement policy is “option 3 but 1 day.”

14. Only the child can complete its run successfully.
15. A provisioning failure or a child exit before explicit completion settles the run as failed.
16. Explicit and caller-lifecycle cancellations settle the run as cancelled.
17. A launch may specify a timeout up to 24 hours. The deadline starts at receipt, defaults to 24 hours, and continues through pauses.
18. Reaching the deadline settles the run as timed out and stops the child.
19. The first accepted terminal outcome wins a race among completion, failure, cancellation, and timeout.

The selected MCP vocabulary is “One harness MCP tool with named actions.”

20. The `harness` MCP tool advertises `launch`, `list`, `status`, `result`, `send`, `answer`, `cancel`, `progress`, and `complete`.
21. `launch` accepts `harness`, `context`, `command`, `model`, `effort`, `memoryId`, `timeoutMs`, and `requestId`. Actions that address an existing run use `runId`.

The selected extras are “Lifecycle events delivered to the caller,” “Bounded result wait,” and “Nested delegation.”

22. Queue started, blocked, resumed, and terminal events for the original caller. Deliver them when the harness can accept another prompt.
23. A `result` call can wait briefly for settlement and returns the current status if that wait expires.
24. A delegated child can launch its own children. The same ownership and lifetime rules apply at every level.

The selected admission policy is “Validate before accepting and support safe retries.”

25. A launch requires a nonblank `command` and permits omitted or blank `context`. Submit the task and its context in one first prompt.
26. Refuse an invalid harness, memory ID, explicit model/effort combination, timeout, or blank request ID before creating a run or provisioning a workspace. A supplied `memoryId` is used as given; an omitted one produces a fresh lowercase UUID on the caller's host, and readiness follows the store across every tab sharing it.
27. With an optional `requestId`, a matching retry by the same caller session returns the original receipt. Different arguments for the same session and `requestId` are refused. A call without `requestId` starts a distinct run.

The selected nested admission policy is “Use each run's own lifecycle limits.”

28. Delegation imposes no limit on depth or outstanding children. Each run has its own deadline. Closing a parent cascades cancellation to its descendants through their direct caller relationships.

The selected clarification flow is “Explicit caller routing on question.”

29. A delegated child can call the existing `question` tool with `audience: caller` to wait for a reply from its immediate caller. An `answer` can settle only the matching pending question.
30. Omitting `audience` uses the existing human question panel, including for delegated children.

The selected retention policy is “Retain it while the caller session lives.”

31. Keep the outcome and run link accessible after the child tab closes. Discard the run record when the original caller session ends.

The selected result contract is “One status shape with an optional 30-second wait.”

32. An empty `list` returns `runs: []`. List entries and `status` share `runId`, `status`, `reason`, `updatedAt`, and `resumeAt` when known.
33. `result` uses the same status shape and adds the final answer and run link when available. `waitMs` defaults to zero and accepts up to 30,000 milliseconds.

The selected refusal contract is “Stable error codes and concise messages.”

34. Invalid MCP requests report `invalid_request`. Unknown and inaccessible run IDs share `run_not_found`. A changed retry reports `request_conflict`, and an action that cannot apply reports `invalid_state`.
35. Repeated cancellation returns the record's existing terminal status without changing its result.
36. `send` accepts follow-up instructions throughout a live run. The run queues them after the first prompt and submits them in order as the child becomes ready.
37. A matching clarification answer settles the pending question directly so a child blocked on that request can continue.
38. Status uses `provisioning`, `running`, `waiting_for_input`, `waiting_for_usage_limit`, `completed`, `failed`, `cancelled`, and `timed_out`.
39. A terminal result includes a `harness://runs/<runId>` MCP resource link. The original caller can read the same snapshot as `result` through that link for the lifetime of its session.

The selected disconnect policy is “Refuse new launches and keep existing runs usable.”

40. During the remote reconnect window, refuse a new launch with `invalid_state` and `Remote caller is disconnected.` Existing runs remain readable, answerable, and cancellable on the same host.

The selected child-close outcome is “Cancelled with the reason Child tab closed.”

41. A person explicitly closing the child tab before settlement yields `cancelled` with `Child tab closed.`, during provisioning or after startup. An unexpected child process exit yields `failed`. A settled run keeps its original outcome.

The selected input policy is “Serialize keystrokes through the paste and submit.”

42. During the short automated paste-and-submit operation, hold human terminal input and replay it in order after submission to the same live PTY. Tear down the buffer if the PTY closes or changes before replay.

The selected payload policy is “Use the existing MCP transport limit.”

43. Use the existing MCP request envelope for text payloads. Each new progress update replaces the previous one. Return the final answer as submitted, including an empty answer and multiline text.

The selected error wording is “Short messages with a separate reason.”

44. The default messages for `invalid_request`, `run_not_found`, `request_conflict`, and `invalid_state` are `Invalid harness request.`, `Harness run not found.`, `Harness launch request conflicts with an earlier request.`, and `Harness action is unavailable in the current state.` respectively. Include a separate `reason` when safe to show. Preserve the specific disconnected error message in requirement 40 and the shared refusal for inaccessible run IDs.

## Design decisions

- Publish one run record before returning the receipt. Use that record for status and settlement, following the existing ACP subagent precedent. [Google AIP-151](https://google.aip.dev/151), [Azure Asynchronous Request-Reply](https://learn.microsoft.com/en-us/azure/architecture/patterns/asynchronous-request-reply), [AWS StartExecution](https://docs.aws.amazon.com/step-functions/latest/apireference/API_StartExecution.html), [AWS DescribeExecution](https://docs.aws.amazon.com/step-functions/latest/apireference/API_DescribeExecution.html).
- Give each result wait its own deadline and release its resources when the request ends. The background job has its own cancellation lifecycle. [Google long-running operation methods](https://docs.cloud.google.com/dotnet/docs/reference/Google.LongRunning/latest/Google.LongRunning.Operations.OperationsBase), [Temporal bounded polling](https://github.com/temporalio/temporal/blob/main/docs/architecture/workflow-update.md), [MCP cancellation](https://modelcontextprotocol.io/specification/2026-07-28/basic/patterns/cancellation), [Node abort listener cleanup](https://nodejs.org/api/events.html#eventsaddabortlistenersignal-listener).
- “Share a run service across both execution hosts.” The caller session owns its run state on the host running its PTY. Use `HarnessManager` for local launch and the remote process owner for remote launch. The existing remote channel carries child tab projections to Janissary.
- “Ordered updates on the caller's existing SSH channel.” Send child creation and terminal outcome with the stable process and run IDs. Reconcile the authoritative set of children on Attach and reuse the channel's existing PTY stream for their terminals.
- “Use existing observers plus an empty composer check.” Build on the local and remote harness observers, with a single delivery queue per terminal. Verify that the terminal is live, ready, unblocked, and has an empty composer before taking the next delegated prompt. Serialize its paste and submit with other Janissary prompt writes and replay human input after submit through the same terminal identity.
- “Keep one run service and defer the adapter.” Route ordinary MCP actions and resource reads to the same host-owned state.
- “Use native continuation and add a Janissary fallback.” Observe Claude's native wait and continuation on eligible sessions. For a recognizable non-native stop, schedule one Janissary continuation only when the reset and safe resume action are known. A native wait owns the resumption while active. [Claude Code interactive usage limits](https://code.claude.com/docs/en/interactive-mode#wait-for-a-usage-limit-to-reset), [Claude Code release changelog](https://raw.githubusercontent.com/anthropics/claude-code/main/CHANGELOG.md), [Claude Code native continuation report](https://github.com/anthropics/claude-code/issues/109455).
- “Select the variant through the private OpenCode session API.” Validate the installed capability and the requested model's supported variant list before provisioning. Apply the model and variant through the delegated child's private session before its first prompt, using the terminal attached to that same session. Neither the local nor the far host enumerates a model's variants today, so every OpenCode effort is refused at admission and a production launch applies only the model; the adapter's variant branch stays supported and is exercised through injected fakes. [OpenCode session API](https://opencode.ai/docs/build/api#session), [OpenCode model variants](https://opencode.ai/docs/models#variants).
- One record per run, with its identity fixed at publication. `RunRecord.runId` and `RunRecord.caller` are readonly, and the registry keys and every ownership filter use them, so no later producer can rewrite what the registry depends on. Settlement mutates only the state fields: status, reason, timestamps, progress, clarification, answer, child identity, and terminal latch.
- One status classification. `NON_TERMINAL_RUN_STATUSES` (`provisioning`, `running`, `waiting_for_input`, `waiting_for_usage_limit`) followed by `TERMINAL_RUN_STATUSES` (`completed`, `failed`, `cancelled`, `timed_out`) is the single source of `RUN_STATUSES`, so a status cannot become terminal by omission. `NonTerminalRunStatus` stays `Exclude<RunStatus, TerminalRunStatus>`.
- One settlement entry point. Every producer (launch, child completion, failure, cancellation, deadline, exit) reports through `settleRun`, which latches the first terminal outcome, clears the deadline timer, releases any pending clarification, withdraws the continuation, stops the delivery loop, notifies the settlement waiters, and then records the terminal event. A losing report changes neither status, reason, answer, nor the terminal event.
- Removable settlement subscriptions. The record exposes `settlementWaiters: Set<() => void>`; `settleRun` snapshots and clears it before invoking the callbacks, and a result wait deletes its own callback when settlement, its timer, or the request abort ends it. A polling caller therefore retains nothing on a long-lived run.
- One refusal factory. `refusals.ts` owns the four stable codes, their exact default messages, the optional single-line reason, and the disconnected reason. The reason filter drops C0 and C1 controls, DEL, and the Unicode line and paragraph separators (`\p{Cc}`, `\p{Zl}`, `\p{Zp}`), so a kept reason always renders on one line. `tool-result.ts` owns the one refusal envelope and the one projection envelope, shared by both halves of the tool so they cannot disagree.
- Validate before publishing. Admission normalizes and checks harness, command, context, memory ID, timeout, request ID, model, and effort in that order, and a refusal leaves no record, retry entry, or workspace request. A supplied timeout is a whole number of milliseconds from 0 to 24 hours, and a blank request ID is refused with its own reason.
- Refuse unchecked admissions. A launch that names a model or an OpenCode effort is refused when the launch surface supplies no capabilities, rather than skipping the check, and `RunService` cannot be constructed without capabilities.
- Copy what retries hand out. The retry index returns a fresh entry with a copied receipt, so a caller mutating a receipt cannot change what a later matching retry receives. The MCP schema carries `requestId` end to end, so the retry contract is reachable from the tool.
- Validate models against the host that launches. The local executor and the far host share one `knownModel` rule over their own project catalog, including the project `.janissary/known-models.json` override; the far host keeps the variant list empty so an OpenCode effort is refused identically on both hosts.
- One cancellation token per run. Every source (caller `cancel`, caller tab close, session end, shutdown, parent cascade, deadline) settles through the same path, which cancels a pending workspace clone, releases a clone that becomes ready late, stops the recorded child handle, clears a pending resume or clarification, and cascades through direct caller links. A workspace cancel or child stop that throws is contained and cannot leave the run unsettled or block the other runs.
- Link nested launches by incarnation. A launch from a delegated child's tab records that child's run as its `callerRunId`, resolved from the live tab incarnation through the registry's child lookup, so cancelling a parent reaches a grandchild without relying on a tab close.
- Finish spawn races. After `spawnChild` completes, provisioning rechecks the terminal latch and stops a handle registered too late; a PTY exit settles `failed` before the tab close it causes can settle `cancelled`, because the harness manager defers its close report by one microtask.
- Reuse the ordinary launch path in the background. `HarnessManager.openDelegated` opens an ordinary harness tab in the caller's group without taking the active tab or focus, with a fresh networked workspace, the full flag set, the provisioning placeholder, and an outcome object carrying the exact tab and PTY identities. The memory ID is the caller's supplied one or a fresh lowercase UUID, kept server-side; readiness follows the store ID across tabs, and a refused store open clears it on every tab sharing it.
- Map every launch outcome. A person close settles `cancelled` with `Child tab closed.`; a harness exit settles `failed` with `Child harness exited.`; a provisioning failure, a thrown launch, or a harness refusal settles `failed` with its own line, tearing down only the tab the launch actually created. A successful completion records the answer and run link and then stops the child through the same handle cancellation uses.
- Select the OpenCode session asynchronously and safely. Discovery retries for a bounded 10 seconds every 100 ms while the child terminal lives and the run is unsettled, accepts only the newest top-level session in the child workspace created since the run started, applies the model and variant, reads the measured effort back from the session itself, and settles `failed` on a refusal, mismatch, or rejection. A late result changes nothing, the rest of the app stays responsive, and the detached selection promise always has a rejection handler. The two host facts come through one small adapter: the local launch reads the child tab's terminal and working directory, while the far host reads its process table and the run clone recorded for the run, so the same selection withholds the first prompt on either host.
- One delegated write at a time. The child prompt queue and the caller event queue are plain record data drained by host-local loops. The gate needs the recorded child terminal to be running and still owned by the child tab, the harness ready, no panel or caller-routed question pending, no usage-limit resume pending, and the composer empty; only a settled capture taken after the submit releases the next prompt, and `writtenAt` is stamped when the paste actually reaches the PTY.
- Contain a failed automated write. When the paste or the delayed Enter throws, the child delivery loop and the caller write queue clear their in-flight latch and keep draining, so one dead write cannot stall the queue; the delayed Enter is caught inside its timer and reported through the existing `onDropped` channel, and a waiting write whose start throws is reported the same way instead of escaping a lease release. The failed prompt is dropped rather than retried, and the run's status is unchanged.
- Caller events keep their order and one replaceable progress slot. The progress entry stays replaceable until the shared write queue can start its write. A queue paused by a down link refuses the handoff too, so the progress entry stays replaceable until it resumes and only the latest report is delivered. A caller terminal that is gone for good (missing tab, ended session, reused label, exited harness) stops both retry loops and drops their queues instead of retrying for the life of the tab.
- One caller write queue per caller incarnation. Every run event and every caller-routed question prompt of that caller is serialized through it, and ending the session discards it. The MCP tab release keeps the bearer and port release synchronous and defers only the delegation discard to a microtask so the tab-close walk finishes writing first, and the local run service is disposed on application shutdown.
- Route clarifications to the immediate caller. `audience: caller` writes one structured prompt into that caller's terminal through the shared queue; a common wait helper owns the hold, delivery, abort guard, listener, and cleanup for both the local and far-side adapters. Answers validate exactly like the panel (including prototype-shaped batch ids), settle only the still-matching pending question, and are released on abort, child exit, or terminal settlement. Holding or clearing the pending entry goes through `setRunClarification`, so the run's update time stays current. Only a caller-routed question produces `waiting_for_input`; a question open on the child's own tab through the ordinary panel blocks delivery without changing the run's status, and the blocked event names only the start of a caller-routed answer wait or a usage-limit resume.
- One usage-limit continuation per run. While a limit is pending the run is `waiting_for_usage_limit` and delivery stays blocked. For Claude a native wait owns resumption; at most one fallback is scheduled for a recognizable non-native stop with a trusted reset and an empty composer, and it is keyed by the parsed notice so an unchanged screen never re-arms it after its entry fired. OpenCode and Codex mirror the tab's parked resume. On a remote host the run host continues its own child while an ordinary remote tab keeps the client-side resume. Settlement withdraws the continuation silently, queueing no resumed event.
- One MCP tool, one projection. `harness` is a Zod-defined tool with the nine-action enum and the launch fields (including `requestId`), routed through the shared dispatch and composed into both the local and far-side executors. The same projection feeds the JSON text and the MCP structured content. Identity is the scoped bearer's live incarnation; the shared token has none; each action has exactly one owner (caller or child), checked before acting and again after any await.
- The run resource is derived, not duplicated. Its URI template is `runLink('{runId}')`, it serves the same snapshot as `result` with no wait, it serves a refusal as plain text and a snapshot as JSON, and an unknown run, a foreign run, a discarded run, and no resolved caller identity all get the same `run_not_found` refusal.
- The remote host owns its runs. The same `RunService` runs beside `RemoteProcesses`; each delegated child leases a `RemoteRunClones` clone that is released only after the child stops; the far host answers `harness` actions, run-resource reads, and caller-targeted questions from its own record; memory stays on that host; and its own catalog validates models. Its MCP endpoint marks a process as needing input while a question call is in flight, so delivery never types into a harness holding a question open, and it applies the OpenCode model through the child's private session before the first prompt exactly as the local launch does.
- Child projections carry only identity and edges. The three frames carry the process ID, run ID, title, harness, caller label, one lifecycle edge, or the terminal status. The near side projects them into background tabs in the caller group, reconciles against the Attach inventory, holds them during an attach, hands unclaimed held child frames to the projection at settlement, nets created/closed pairs, reaps a PTY orphaned by a close during creation, detaches a directly closed tab, and updates rather than duplicates a replayed creation. The Attach inventory also names each child's run clone as its working directory, which the projection records on the child and sets on its tab; the remote file-tool port roots there instead of at the caller's workspace, and `open` or `edit` is refused with an explicit message while that directory is unknown or the far-side navigator cannot serve a session rooted there. Closing a projected tab is a deliberate end: the far host settles it `cancelled` with `Child tab closed.` while a process exit settles `failed`, and the first terminal outcome stays.
- Reuse the existing reconnect window. A lost link or a Detach starts the shared 60 seconds; reconnecting inside it resumes caller writes and reconciliation; expiry cancels every outstanding run, descendants included, and releases their clones. A launch during the outage is refused with `invalid_state` and `Remote caller is disconnected.` Run-clone lifetime prose in the remote spec agrees with this delegated-run exception.

## Preserved behavior

1. The New harness dialog submits its ordinary launch command. It must never submit the delegation action. Keep `Create submits the composed command and closes the dialog` in `web/src/harness/HarnessLaunchDialog.test.tsx` passing.
2. Ordinary launches reject unknown models before spawn. They must never create a tab for an unknown model. Keep `rejects an unknown --model for a harness with a populated catalog before spawning` in `src/harness/manager.test.ts` passing.
3. Ordinary workspaced launches show a provisioning placeholder. They must never start a PTY while the clone is pending. Keep `creates the tab immediately as a provisioning placeholder with no PTY while the clone is pending` in `src/harness/manager.test.ts` passing.
4. An ordinary launch with a prompt schedules it once on the new tab. It must never deliver it through the delegation result path or add a second schedule entry. Keep `sets one one-shot schedule entry carrying the prompt on the new tab` in `src/harness/manager.test.ts` passing.
5. Ordinary memory-enabled launches get distinct IDs and keep them server-side. They must never reuse an earlier launch's ID or send it in the view. Keep `retains a different memory store id on each fresh local launch and keeps it off the view` in `src/harness/tab-spawn.test.ts` passing.
6. Offline and MCP-disabled ordinary launches omit MCP configuration. They must never inject MCP variables or its launch fragment. Keep `passes no MCP variables or fragment with --offline` and `passes no MCP variables or fragment with --no-mcp` in `src/harness/tab-spawn.test.ts` passing.
7. Ordinary `--no-memory` leaves MCP enabled and the Memory flag unset. It must never mint a memory ID or turn off MCP. Keep `passes no memory id and leaves the tab flag unset with --no-memory, keeping MCP on` in `src/harness/tab-spawn.test.ts` passing.
8. A revoked scoped bearer fails before dispatch. Keep `refuses a revoked scoped bearer before dispatch` in `src/mcp/guard.test.ts` passing. An existing shared-bearer call must never acquire launch identity. Keep `leaves a shared-bearer request without a launch identity` in that file passing.
9. An ordinary MCP question reaches the human panel. Cancelling it must never leave the MCP call pending or return a delegation error. Keep `returns Question cancelled. when the user cancels in the panel` in `src/mcp/executor.test.ts` passing. Remote replay must never open a second question. Keep `attaches a re-sent call to the in-flight question instead of registering a second` in `src/remote/mcp-relay.test.ts` passing.
10. Closing a provisioning tab cancels its clone immediately. It must never leave the clone running or spawn a PTY after removal. Keep `cancels an in-flight clone immediately when closing a still-provisioning tab` in `src/tab/cleanup.test.ts` and `does not spawn a PTY once the tab has been removed before the clone resolves` in `src/harness/manager.test.ts` passing.
11. Closing a running harness releases its runtime before a PTY exit arrives. A late exit must never dispose the runtime twice. Keep `disposes nothing twice when the closed tab's PTY exits afterwards` in `src/harness/manager.test.ts` passing. Workspace release must remain deferred. Keep `removes the workspace clone in the background only when the tab has one` in `src/tab/cleanup.test.ts` passing.
12. Existing OpenCode and Codex Auto-resume still schedule a continuation at a recognized limit and respect the opt-out. An unchanged screen must never re-arm the same wait. Keep `schedules nothing for a screen redrawn unchanged` in `src/harness/auto-resume.test.ts` and `defaults opencode to auto-resume as well, and lets --no-auto-resume opt it out` in `src/harness/command-parse.test.ts` passing.
13. ACP subagent runs retain their independent lifecycles. An invoking ACP turn's abort must never terminate its subagent. Keep `leaves the run live when the invoking prompt aborts before or after launch` in `src/subagent/launch.test.ts` passing.

## Assumptions

1. Janissary's interactive harness names are Claude, OpenCode, and Codex. `src/harness/index.ts:6` defines `HARNESS_COMMANDS`.
2. An ordinary MCP launch generates a fresh memory ID when enabled. `product/specs/harness.md` § Memory store id documents `Memory store id`.
3. The ordinary command builder translates explicit effort for Claude and Codex and omits it for OpenCode. `src/harness/index.ts:19` defines `effortArg`.
4. The current Auto-resume registry covers OpenCode and Codex. `src/harness/auto-resume.ts:182` defines `supportsHarnessAutoResume`.
5. Local tab labels can be reused. `src/tab/types.ts:308` describes the `incarnation` that identifies a running tab across renames.
6. The baseline tool executor returns text and an error flag. `src/mcp/tools.ts:25` defines `ToolResult`.

## Existing functionality

1. `src/harness/manager.ts:72` defines `HarnessManager.run`, which parses a harness launch and validates an explicit model. Its launch path calls `spawnTab` and attaches the launch prompt through `oneShotRunEntry` at `src/harness/manager.ts:196`. `HarnessManager.openDelegated` at `src/harness/manager.ts:208` is the background launch the delegation reuses.
2. `src/harness/tab-spawn.ts:66` defines `spawnTab`, which opens the harness tab during provisioning and starts the PTY after workspace readiness. `src/harness/one-shot-run.ts:6` defines `oneShotRunEntry`, the existing mechanism for submitting the first prompt.
3. `src/mcp/handler.ts:21` defines `createHandler`, which validates calls and passes scoped identity and the request abort signal to the executor. `src/mcp/manager.ts:126` defines `registerScope`, which associates the launch credential with a label.
4. `src/subagent/launch.ts:89` defines `launchSubagent`. The existing ACP-backed subagent is a precedent for an immediate receipt, original-caller ownership, and later settlement, as described in `product/specs/subagent.md:87`.
5. `product/specs/workspaced-agent.md:219` describes the workspace lifecycle, including cancellation during provisioning and release when the last owning tab closes.
6. `product/specs/mcp-server.md:99` describes the remote host's MCP endpoint and its process-scoped bearer. `product/specs/agent-memory.md:121` describes remote memory calls answered by the harness host.
7. `src/remote/serve-provision.ts:101` creates `RemoteRunClones` on the execution host. Reuse its `create` and `release` entry points at `src/remote/serve-run-clones.ts:57` and `src/remote/serve-run-clones.ts:68` for each delegated remote workspace. `src/workspace/clone-depth.ts:9` sets `AGENT_CLONE_DEPTH` to `HARNESS_CLONE_DEPTH`.
8. `src/remote/serve-processes.ts:136` defines `linkChanged`. It already carries the loss timestamp from `RemoteServer` to `FarSideMcp`.
9. `src/remote/serve-processes.ts:237` defines `finish`, which releases a remote process and revokes its MCP scope. `src/tab/cleanup.ts:14` defines `closeTabResources`, the corresponding local cleanup entry point.
10. `src/schedule/manager.ts:238` and `src/commands/send.ts:23` call `typeIntoHarness` for existing prompt injection. Use the same transport and form a generation-aware write boundary for automated inputs.
11. `src/harness/tab-spawn.ts:46` uses `randomUUID()` for memory IDs. Use the same Node UUID generator for run and fallback memory IDs.
12. `package.json:120` pins `@modelcontextprotocol/server`. Use its resource templates on the existing listener and its Zod-backed tool registration already used by `createHandler`.
13. `src/mcp/question-tool.ts:178` defines `validateQuestionArgs` and `src/shared/question-batch.ts:33` defines `validateBatchAnswer`. Reuse their argument, batch, and single-answer validation in the caller route.

## Implementation steps

1. **Run core and settlement.** `src/harness/delegation/run-record.ts` owns the record: fixed identity, classified statuses, the child/caller identities, deadline, abort controller, settlement waiters, clarification, delivery and event queues, continuation state, and the host-local handles that are never projected. `run-status.ts` owns the status, result, and list projections plus `runLink` and the derived `RUN_RESOURCE_TEMPLATE`. `run-settlement.ts` is the one settlement, transition, progress, clarification, and child-attach entry point. `run-registry.ts` owns the owner-local map, the caller-session discard, child-tab retirement, and the incarnation-to-run child lookup. `run-lifecycle.ts` owns cancellation and provisioning, `run-pause.ts` the usage-limit transitions, `run-wait.ts` the bounded result wait, `run-ownership.ts` the action-owner table, `refusals.ts` the refusal factory, and `tool-result.ts` the shared envelopes. Build and verify a green checkpoint with `$janissary/scripts/run.mjs check-diff`.
2. **Admission, retries, and the service boundary.** `admission.ts` normalizes a launch and refuses it before anything is published; `run-retry.ts` keys entries by caller incarnation plus request ID and copies receipts on lookup; `run-service.ts` is the launch and action boundary that wires both, queues the child start after the receipt, arms the deadline, and seeds the first prompt; `run-action.ts` is the run-addressed dispatch, acknowledgement projection, and run-resource read. Build with `$janissary/scripts/run.mjs check-diff`.
3. **Local launch and environment.** `local-launch.ts` opens the background child through `HarnessManager.openDelegated` and maps every launch outcome onto the record; `opencode-session.ts` and `opencode-api.ts` select and verify the OpenCode session asynchronously; `local-service.ts` owns the one run service per `Managers` and its shutdown disposal. Thread the launch through `src/harness/manager.ts`, `tab-spawn.ts`, `spawn-options.ts`, `command-parse.ts`, `launch-name/local.ts`, and `src/tab/runtime.ts`. Build with `$janissary/scripts/run.mjs check-diff`.
4. **Delivery, events, questions, continuation, and input serialization.** `delivery.ts` owns the child gate and drain loop, `local-delivery.ts` the local terminal adapters, `events.ts` the caller event queue and drain, `caller-writes.ts` the shared caller write queue, `caller-question.ts` the caller-routed question lifecycle, and `continuation.ts` the usage-limit state machine. `src/harness/claude-continuation.ts` splits the Claude observer out of `auto-resume.ts`, and `src/harness/write-boundary.ts` with `input.ts` serializes every automated writer and holds human input; `src/pseudoterminal-manager.ts` and `src/controller/tab-adapter.ts` wire the hold and invalidation. Build with `$janissary/scripts/run.mjs check-diff`.
5. **MCP surface.** `tool.ts` registers the tool, validates its arguments, and projects every reply; `src/mcp/tools.ts`, `dispatch.ts`, `executor.ts`, `handler.ts`, `manager.ts`, and `guard.ts` carry the schema, the identity, the dispatch, and the run resource on the existing listener; `src/mcp/instructions.ts` names the accepted calls. Build with `$janissary/scripts/run.mjs check-diff`.
6. **Remote host, dispatch, projection, and reconnect.** `src/remote/serve-delegation.ts` owns the far-side run host and its link window, with `serve-delegation-launch.ts` for the lease and child launch and `serve-delegation-terminal.ts` for the terminal and continuation adapters. `serve-pending-questions.ts` counts question calls per process; `serve-processes*.ts` carries the process table, its reads and writes, and its disposal; `child-tabs.ts` owns the near-side projection; `run-clone-frames.ts`, `protocol-frames.ts`, `frame/decode-child.ts`, `base64-fields.ts`, and the channel modules carry the frames; `entry-factory.ts`, `manager.ts`, and `protocol.ts` (version 53) wire them. Build with `$janissary/scripts/run.mjs check-diff`.
7. **Specs and instructions.** Update `product/specs/harness.md`, `product/specs/mcp-server.md`, `product/specs/remote-server.md`, `product/specs/agent-questions.md`, and `product/specs/agent-memory.md` for the tool, background launch, scoped resource, waits, question routing, memory readiness, and remote teardown, and correct the `mcp` command's tool list in `help/mcp.md`. Build with `$janissary/scripts/run.mjs check-diff`.

Keep each checkpoint green independently. Use NodeNext `.js` imports under `src/` and keep the shared client contract in `src/protocol.ts` if the projection changes it. Every production module stays under the 200-line limit, which is why the run service is split across `run-service.ts`, `run-lifecycle.ts`, `run-ownership.ts`, `run-pause.ts`, and `run-action.ts`, and why the remote wiring is split across `serve-delegation.ts`, `serve-delegation-launch.ts`, and `serve-delegation-terminal.ts`. Place remote payloads with their wire definitions and decoding under `src/remote/frame/`. Keep caller credentials, memory IDs, and run records on the server. Comments in the delegation modules name the module or symbol that owns the behavior today; no reference to a build subplan remains.

## UI design

1. “Background tab in the caller's group.” Open the child in the caller's tab group, using the ordinary `HarnessTab` terminal and `HarnessTabMeta` styling. Keep the active tab and keyboard focus where they are. A human can switch to the child with the existing tab strip or switching shortcuts, which focus the terminal when it is ready. The standard harness provisioning and failure treatments still apply. See `product/specs/harness.md:668` and `src/harness/tab-spawn.ts:66`.
2. The MCP surface uses “Queue until the child can accept a prompt.” A follow-up is accepted during provisioning, active work, a question, or a usage-limit pause. It waits in the run's queue until delivery. Clarification answers settle the pending question directly. See `src/mcp/handler.ts:21` for how tool results reach the caller.
3. The existing question panel can present a question from a harness and return an answer through MCP. See `product/specs/agent-questions.md:52`.
4. “Structured MCP state and events.” Render the existing terminal and flags in the child tab. Expose run states through the tool response and deliver each lifecycle event as a single structured prompt in the original caller's terminal. Each terminal handles overflow through its existing wrapping and scrollback.
5. “An MCP resource for the caller.” Return the run link through the tool and terminal-result event. Reading the link uses MCP. The existing shortcuts, focus order, and question panel accessibility behavior apply. Escape follows the existing focused surface's behavior.
6. The launch receipt carries `runId` and the initial status. Use `message` for follow-up and progress text, `questionId` and `answer` to answer a clarification, and `answer` for the completed response. The run projection exposes the latest progress and pending clarification when present. A clarification block event includes the matching `questionId` and question arguments. Each event carries `runId`, `event`, and the corresponding status snapshot. Put the final answer and `runLink` on the terminal event and `result`. Encode timestamps as UTC ISO 8601 strings.
7. A run in `waiting_for_input` or `waiting_for_usage_limit` stays blocked even if its tab looks idle. A ready child waiting for a command stays `running` until a terminal outcome is recorded. Remove an aborted pending clarification and reject a late answer with `invalid_state`. Keep settled result retrieval independent of whether an event has been delivered.

## Tests

1. `src/harness/delegation/run.test.ts` covers the record and settlement rules (receipt before provisioning, distinct simultaneous launches, matching and conflicting retries, copied retry receipts, a wait that times out while the job stays live, release of settlement waiters on expiry, abort, and settlement, nested cancellation through recorded caller links, per-run cancellation isolation, manual child close, early process exit, empty and multiline results, first terminal transition winning each race, readonly identity, status classification, refusal reasons including Unicode separators, model/effort admission, OpenCode selection, clarification answers, and child ownership refusals).
2. `src/harness/delegation/delivery.test.ts` covers the delivery gates and queues (empty and occupied composers, a pending panel question and its unchanged run status, caller-routed questions, event order, progress replacement and its index, a paused caller queue keeping one progress entry, settled post-submit captures, human input held and replayed after submit, cancellation or PTY replacement during the write, dropped writes releasing their turn, usage resets, Claude observer and fallback exclusivity, and explicit OpenCode model/effort support).
3. `src/harness/write-boundary.test.ts`, `src/harness/input.test.ts`, and `src/pseudoterminal-manager.test.ts` cover boundary serialization, held-input replay, invalidation from every PTY lifecycle path, idempotent release, lease release when a paste or submit throws, the contained delayed-submit failure reported through `onDropped`, and a waiting boundary write whose paste throws reported without escaping the release.
4. `src/harness/manager.test.ts` and `src/harness/tab-spawn.test.ts` cover background focus, the fresh workspace and flags, exact memory UUID handoff, memory readiness sharing, child launch failure, refused launch settlement, cancellation before PTY start, child identity recording and retirement, completion teardown, and ordinary launch preservation. `src/harness/index.test.ts`, `src/harness/auto-resume.test.ts`, and `src/harness/screen.test.ts` cover command translation, the unchanged-screen rule, and capture observers.
5. `src/mcp/handler.test.ts`, `src/mcp/manager-http.test.ts`, `src/mcp/executor.test.ts`, `src/mcp/dispatch.test.ts`, `src/mcp/manager.test.ts`, and `src/mcp/manager-close.integration.test.ts` cover schemas, result/resource agreement, missing or invalid bearer, shared bearer and revoked scoped bearer refusals, rejected Host and Origin, invalid or inaccessible run ID errors, scope surviving a caller rename, a reused label never acquiring an old run, caller-routed and panel questions, the harness tool's launch, retry, list, status, progress, completion, and refusal paths, and the deferred discard during a tab close.
6. `src/remote/serve-mcp.test.ts`, `src/remote/serve-processes.test.ts`, `src/remote/protocol.test.ts`, `src/remote/attach.test.ts`, `src/remote/channel/sessions.test.ts`, and `src/remote/channel/pending.test.ts` cover correlated child projections, same-host memory, no duplicate child on replay, refusal to launch while disconnected, progress and settlement during a lost link, live continuation inside the grace window, cancellation after it, lease release, far-side model validation, far-side continuation, far-side OpenCode selection before the first prompt, projected-child close and exit, a projected child's run-clone cwd and file-tool root with its explicit refusal, held frames, and the codec refusals.
7. `src/controller/events.test.ts`, `src/controller/memory.test.ts`, `src/controller/tab-adapter.test.ts`, and `web/src/harness/HarnessTabLayer.test.tsx` cover shared-store readiness and refusal, human input routing, and a background child leaving the current tab and keyboard focus where they were before receiving focus on a normal tab switch.

## Out of scope

- Optional MCP Tasks interface.
- Patch, commit, or exported artifact handoff.
- Additional human-facing run management controls.
- Run records that survive their caller session or app restart.
- Child placement on a host other than the caller's.
- Runtime immutability beyond readonly identity fields, such as freezing the record: a cast can still bypass a modifier.
- Retrying or reporting a dropped automated write as a run failure; the drop releases the turn and leaves retry policy to the caller.
- Reordering the re-entrant claim of a child frame around PTY registration.
- Reworking the OpenCode session adapter into a second discovery mechanism.
- Threading a per-session root into the far-side file navigator so it can genuinely serve a projected child's run clone; until then a session rooted outside the navigator's workspace is refused with an explicit message rather than resolved against the caller's workspace.

## Verification

Run `$janissary/scripts/run.mjs check-diff`. In a scratch project, start an MCP-enabled Codex tab and call `harness` with `action` set to `launch`, `harness` set to `claude`, and `command` set to `Use question with audience caller to ask me which greeting to use. Return my answer through harness complete.` Delay the scratch clone to check that the receipt arrives while the child is provisioning and that focus stays in the original tab. Read `list` and `status`, wait for the child to ask its caller, then call `harness` with `action` set to `answer`, the reported `runId` and `questionId`, and `answer` set to `hello`. Verify that the child completes, its tab and workspace close, the original caller receives one terminal event, and `result` and `harness://runs/<runId>` return `hello` after close. A duplicate child, changed focus, repeated terminal event, or unreadable retained result fails the check.

Repeat with an attached remote caller. Drop the SSH channel before completion and reconnect within 60 seconds to verify the same run resumes visibility. Drop the link again for longer than 60 seconds with another child still outstanding to verify cancellation and workspace release. Run the basic scenario from each caller type and against each child type. On a near side attached to a far host, open a projected child's tab and confirm a file call answers the explicit run-clone refusal instead of reading the caller's workspace. Use observer fixtures for long usage-limit waits and verify that each provider actually selects the requested model and effort before its first child prompt.
