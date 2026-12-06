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
21. `launch` accepts `harness`, `context`, `command`, `model`, `effort`, `memoryId`, and `timeoutMs`. Actions that address an existing run use `runId`.

The selected extras are “Lifecycle events delivered to the caller,” “Bounded result wait,” and “Nested delegation.”

22. Queue started, blocked, resumed, and terminal events for the original caller. Deliver them when the harness can accept another prompt.
23. A `result` call can wait briefly for settlement and returns the current status if that wait expires.
24. A delegated child can launch its own children. The same ownership and lifetime rules apply at every level.

The selected admission policy is “Validate before accepting and support safe retries.”

25. A launch requires a nonblank `command` and permits omitted or blank `context`. Submit the task and its context in one first prompt.
26. Refuse an invalid harness, memory ID, explicit model/effort combination, or timeout before creating a run or provisioning a workspace. An omitted `memoryId` produces a fresh lowercase UUID on the caller's host.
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
- “Select the variant through the private OpenCode session API.” Validate the installed capability and the requested model's supported variant list before provisioning. Apply the model and variant through the delegated child's private session before its first prompt, using the terminal attached to that same session. [OpenCode session API](https://opencode.ai/docs/build/api#session), [OpenCode model variants](https://opencode.ai/docs/models#variants).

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
2. An ordinary MCP launch generates a fresh memory ID when enabled. `product/specs/harness.md:452` documents `Memory store id`.
3. The ordinary command builder translates explicit effort for Claude and Codex and omits it for OpenCode. `src/harness/index.ts:19` defines `effortArg`.
4. The current Auto-resume registry covers OpenCode and Codex. `src/harness/auto-resume.ts:180` defines `supportsHarnessAutoResume`.
5. Local tab labels can be reused. `src/tab/types.ts:306` describes the `incarnation` that identifies a running tab across renames.
6. The baseline tool executor returns text and an error flag. `src/mcp/tools.ts:18` defines `ToolResult`.

## Existing functionality

1. `src/harness/manager.ts:72` defines `HarnessManager.run`, which parses a harness launch and validates an explicit model. Its launch path calls `spawnTab` and attaches the launch prompt through `oneShotRunEntry` at `src/harness/manager.ts:165`.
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

1. Add a host-independent run service in a new `src/harness/delegation/` directory. Keep one owner-local map of run records keyed by `runId` and one owner-local retry index. Use `crypto.randomUUID()` for new run and memory IDs, the existing request abort signal for result waits, and the same terminal settlement path for every producer. Install cancellation before the workspace request and discard late readiness after settlement. Use the existing tab close and remote process disposal paths. Exercise them with a fake child before exposing the tool. Build and verify a green checkpoint with `$janissary/scripts/run.mjs check-diff`.
2. Wire local launch through `HarnessManager`, `HarnessTabSpawn`, `src/harness/spawn-options.ts`, and the workspace manager. Share the typed launch path and keep the command's parser and default focus behavior. Add a background launch outcome that carries the exact tab and PTY identities, provisioning errors, and cancellation handle. Pass the explicit validated memory UUID through the existing MCP launch environment. Validate harness capabilities and model/effort before receipt and provisioning. Use `src/harness/index.ts` for Claude and Codex launch translation and a focused OpenCode session selection adapter under `src/harness/delegation/`. Keep the OpenCode provider process private to the delegated workspaced launch and verify the selected model/variant before the first prompt. Build with `$janissary/scripts/run.mjs check-diff`.
3. Wire the `harness` MCP tool and `harness://runs/{runId}` through `createHandler` and the installed SDK's resource-template API. Use the existing Zod tool definition and dispatch route in `src/mcp/tools.ts`, `src/mcp/executor.ts`, and `src/mcp/dispatch.ts`. Return MCP structured content and a JSON text representation from a single projection. Resolve the credential to a live session incarnation at authenticated ingress. A run ID, a label, and the shared server token confer no delegation access. The authenticated caller owns read, send, answer, and cancel. The authenticated child owns progress and completion for its own run. Add explicit caller routing through `src/mcp/question-tool.ts` and reuse the existing request and answer validators. The human path continues through `createLocalExecutor` and the remote question relay as pinned in Preserved behavior. Recheck session ownership after an awaited operation before exposing data. Cancel the request's waiter on MCP abort. The job observes its own deadline and lifecycle cancellation. Register remote handlers when the remote host adapter is wired in step 5. Build and verify a green checkpoint with `$janissary/scripts/run.mjs check-diff`.
4. Integrate first-prompt, follow-up, and lifecycle-event delivery with `src/harness/input.ts`, `src/harness/busy-status.ts`, and `src/harness/auto-resume.ts`. Distinguish a blocked run from a PTY marked idle. Track pending clarifications by ID and release them on terminal settlement. Observe Claude's native continuation before considering the Janissary fallback. Record the final answer and run link before closing the child through the existing tab lifecycle. Build with `$janissary/scripts/run.mjs check-diff`.
5. Attach the same service to `RemoteProcesses` and the far-side executor in `src/remote/serve-mcp-executor.ts`. Use `RemoteRunClones` for the workspace lease. Cancel an unfinished reservation on teardown and release a ready lease after stopping the child. Dispatch `harness`, run-resource reads, and caller-targeted questions on the remote owner. Ordinary questions still use the existing relay. Extend `src/remote/protocol-frames.ts`, its frame decoders under `src/remote/frame/`, and `src/remote/channel/sessions.ts` together. Send only the child identity, title, and lifecycle edges needed to create and close the projected tab. Add those identifiers to the existing Attach inventory. Deliver output through the existing PTY stream. Keep progress, questions, and run result state on the execution host. Place the projected child in its caller's group without selecting it. Build and verify a green checkpoint with `$janissary/scripts/run.mjs check-diff`.
6. Update `product/specs/harness.md`, `product/specs/mcp-server.md`, `product/specs/remote-server.md`, `product/specs/agent-questions.md`, and `product/specs/agent-memory.md` for the tool, background launch, scoped resource, waits, and remote teardown. Add the accepted tool calls to the existing MCP instructions at `src/mcp/instructions.ts` so harnesses can discover how to hand in results and ask their caller. Build and verify a green checkpoint with `$janissary/scripts/run.mjs check-diff`.

Keep each checkpoint green independently. Use NodeNext `.js` imports under `src/` and keep the shared client contract in `src/protocol.ts` if the projection changes it. Extract delegation handling from `RemoteProcesses` and split the Claude branch from `src/harness/auto-resume.ts` to stay under the 200-line production limit. Place remote payloads with their wire definitions and decoding under `src/remote/frame/`. Keep caller credentials, memory IDs, and run records on the server.

## UI design

1. “Background tab in the caller's group.” Open the child in the caller's tab group, using the ordinary `HarnessTab` terminal and `HarnessTabMeta` styling. Keep the active tab and keyboard focus where they are. A human can switch to the child with the existing tab strip or switching shortcuts, which focus the terminal when it is ready. The standard harness provisioning and failure treatments still apply. See `product/specs/harness.md:668` and `src/harness/tab-spawn.ts:66`.
2. The MCP surface uses “Queue until the child can accept a prompt.” A follow-up is accepted during provisioning, active work, a question, or a usage-limit pause. It waits in the run's queue until delivery. Clarification answers settle the pending question directly. See `src/mcp/handler.ts:21` for how tool results reach the caller.
3. The existing question panel can present a question from a harness and return an answer through MCP. See `product/specs/agent-questions.md:52`.
4. “Structured MCP state and events.” Render the existing terminal and flags in the child tab. Expose run states through the tool response and deliver each lifecycle event as a single structured prompt in the original caller's terminal. Each terminal handles overflow through its existing wrapping and scrollback.
5. “An MCP resource for the caller.” Return the run link through the tool and terminal-result event. Reading the link uses MCP. The existing shortcuts, focus order, and question panel accessibility behavior apply. Escape follows the existing focused surface's behavior.
6. The launch receipt carries `runId` and the initial status. Use `message` for follow-up and progress text, `questionId` and `answer` to answer a clarification, and `answer` for the completed response. The run projection exposes the latest progress and pending clarification when present. A clarification block event includes the matching `questionId` and question arguments. Each event carries `runId`, `event`, and the corresponding status snapshot. Put the final answer and `runLink` on the terminal event and `result`. Encode timestamps as UTC ISO 8601 strings.
7. A run in `waiting_for_input` or `waiting_for_usage_limit` stays blocked even if its tab looks idle. A ready child waiting for a command stays `running` until a terminal outcome is recorded. Remove an aborted pending clarification and reject a late answer with `invalid_state`. Keep settled result retrieval independent of whether an event has been delivered.

## Tests

1. New `src/harness/delegation/run.test.ts` covers receipt before provisioning, distinct simultaneous launches, matching and conflicting retries, a wait that times out while the job stays live, nested cancellation, manual child close, early process exit, empty and multiline results, and the first terminal transition winning each race.
2. `src/harness/manager.test.ts` and `src/harness/tab-spawn.test.ts` cover background focus, the fresh workspace and flags, exact memory UUID handoff, child launch failure, cancellation before PTY start, and ordinary launch preservation.
3. `src/mcp/handler.test.ts` and `src/mcp/manager-http.test.ts` cover schemas, result/resource agreement, missing or invalid bearer, shared bearer and revoked scoped bearer refusals, rejected Host and Origin, invalid or inaccessible run ID errors, scope surviving a caller rename, and a reused label never acquiring an old run.
4. `src/mcp/executor.test.ts` covers default human clarification and explicit caller routing, an answer for the wrong or already settled question, and release when a waiting child exits.
5. New `src/harness/delegation/delivery.test.ts`, plus `src/harness/auto-resume.test.ts` and `src/harness/index.test.ts`, cover empty and occupied composers, event order, human input held and replayed after submit, cancellation or PTY replacement during the write, usage resets, Claude observer and fallback exclusivity, and explicit OpenCode model/effort support. Confirm measured effort in the actual OpenCode session rather than reading it back solely from Janissary launch metadata.
6. `src/remote/serve-mcp.test.ts`, `src/remote/serve-processes.test.ts`, `src/remote/channel/sessions.test.ts`, and `src/remote/attach.test.ts` cover correlated child projections, same-host memory, no duplicate child on replay, refusal to launch while disconnected, progress and settlement during a lost link, live continuation inside the grace window, and cancellation after it.
7. `web/src/harness/HarnessTabLayer.test.tsx` covers a background child leaving the current tab and keyboard focus where they were, then receiving terminal focus on a normal tab switch.

## Out of scope

- Optional MCP Tasks interface.
- Patch, commit, or exported artifact handoff.
- Additional human-facing run management controls.
- Run records that survive their caller session or app restart.
- Child placement on a host other than the caller's.

## Verification

Run `$janissary/scripts/run.mjs check-diff`. In a scratch project, start an MCP-enabled Codex tab and call `harness` with `action` set to `launch`, `harness` set to `claude`, and `command` set to `Use question with audience caller to ask me which greeting to use. Return my answer through harness complete.` Delay the scratch clone to check that the receipt arrives while the child is provisioning and that focus stays in the original tab. Read `list` and `status`, wait for the child to ask its caller, then call `harness` with `action` set to `answer`, the reported `runId` and `questionId`, and `answer` set to `hello`. Verify that the child completes, its tab and workspace close, the original caller receives one terminal event, and `result` and `harness://runs/<runId>` return `hello` after close. A duplicate child, changed focus, repeated terminal event, or unreadable retained result fails the check.

Repeat with an attached remote caller. Drop the SSH channel before completion and reconnect within 60 seconds to verify the same run resumes visibility. Drop the link again for longer than 60 seconds with another child still outstanding to verify cancellation and workspace release. Run the basic scenario from each caller type and against each child type. Use observer fixtures for long usage-limit waits and verify that each provider actually selects the requested model and effort before its first child prompt.
