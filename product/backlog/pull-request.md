<!-- This file is for maintaining work items tied to a pull request and lives on a pull request's own branch while that pull request is open. It should be empty on master, holding no more than this comment and the heading. -->

# pull-request

* Handle Claude limit notices whose reset clause ends without a full stop, so a real non-native stop can schedule its one fallback.

Existing Issue: The Claude limit observer joins the trailing rows with spaces and captures the reset clause up to the next full stop or semicolon anywhere in the window, so a notice such as "You've hit your limit · resets 3pm" above the `❯ ` composer yields the clause `3pm ❯`, which the time parser refuses, and no fallback is ever scheduled. Severity: 5/10

Existing Risk: 6/10 - A delegated Claude child that stops on a real limit sits in `waiting_for_usage_limit` with delivery blocked until the limit clears on its own or the 24-hour deadline settles it, because the fallback the plan promises only fires for notices that happen to end in a period, which is how every test fixture is written.

Proposal Risk: 2/10 - The clause stops at its own row, so a notice wording the parser still cannot read (an unfamiliar date form) keeps the run blocked without a fallback, as the spec already allows.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2438 "stop the Claude reset clause at its own row so real notices parse". In `src/harness/claude-continuation.ts` `observeClaudeLimit`, join the trailing rows with `;` (already a clause terminator in `CLAUDE_LIMIT_PATTERN`) instead of a space, so the bounded gap still spans rows but the captured clause ends at the notice's row; also exclude `(` from the clause character class so a trailing time-zone suffix such as `(America/New_York)` is dropped before `parseResetClause` in `src/harness/auto-resume.ts` reads it. Add `observeClaudeLimit` cases in `src/harness/auto-resume.test.ts` for "You've hit your limit · resets 3pm" with no trailing period above `❯ `, the same with a `(America/New_York)` suffix, and "5-hour limit reached ∙ resets 2am" followed by a non-period status row, each expecting a parsed `at` reset; add a `run continuation` case in `src/harness/delegation/delivery.test.ts` showing one of these screens schedules exactly one fallback. The existing `observeClaudeLimit` cases (native wait, duration reset, untrusted reset, scrolled-past notice, the rate-limiter and approaching-limit exclusions) must keep passing unchanged.


* Contain a waiting automated write whose paste throws, and a held-input replay that throws, so neither escapes the previous write's Enter timer.

Existing Issue: When a writer passes no `onDropped`, `typeIntoHarness` releases the lease and rethrows a paste failure, and `WriteBoundary.acquire` rethrows it too; for a queued write that start runs inside the previous write's `lease.release()` in the Enter timer's `finally`, so the error escapes a `setTimeout` callback, and a throwing replay of held human input escapes the same way. Severity: 4/10

Existing Risk: 5/10 - `send`, scheduled commands, and the far-side terminal adapter all write without `onDropped`, so one throwing PTY write queued behind a delegated write becomes an uncaught exception in a timer, which can take down the server process instead of dropping one prompt as the plan's "Contain a failed automated write" decision promises.

Proposal Risk: 2/10 - A failed queued write is now dropped silently for writers that have no `onDropped` channel, so a lost scheduled command is only visible through its missing effect.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2438 "keep a queued write or replay failure from escaping the Enter timer". In `src/harness/write-boundary.ts`, make the deferred start path (the `run` taken from `nextWaiting` inside `release`) report a thrown start through that entry's `dropped` callback and swallow it rather than rethrowing, since a queued start never runs on its caller's stack; keep the immediate path's rethrow so a synchronous caller still sees its own failure. In `src/harness/input.ts` `typeIntoHarness`, wrap the timer's `lease.release()` in a try/catch that reports through `onDropped?.()` and otherwise swallows, so a replay failure cannot escape the timer. Add cases to `src/harness/input.test.ts`: two writes typed with no `onDropped` where the second's paste throws, asserting `vi.advanceTimersByTime(ENTER_DELAY_MS)` does not throw and the boundary is free afterwards; and the same for a held-input replay that throws inside the timer. Existing cases in `src/harness/write-boundary.test.ts` (including "advances the waiting queue when a replay write throws") and `src/harness/input.test.ts` cover the release ordering that must not move; update the replay case only if it pins `release()` itself throwing from the deferred path.


* Write human typing that reaches a replaced PTY straight through instead of holding it behind the stale lease that will discard it.

Existing Issue: `WriteBoundary.invalidate` bumps the generation but leaves the stale lease as `holder`, so `hold()` keeps capturing keystrokes sent to the replacement PTY under the same id, and the stale lease's release then clears them as belonging to the old generation. Severity: 2/10

Existing Risk: 3/10 - After a remote PTY is re-registered under its recorded id while a delegated write is mid-flight, up to one Enter delay of the user's typing into the new terminal is silently lost, which contradicts requirement 42's replay to the same live PTY.

Proposal Risk: 1/10 - Typing during the stale window goes straight to the new PTY; if the replacement were itself mid-paste it would not be, but a new automated write takes a fresh lease that `hold()` still honors.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2438 "stop holding input for a replaced PTY behind a stale lease". In `src/harness/write-boundary.ts` `hold`, return false when `entry.holder.generation !== entry.generation`, so input for the current generation is written through by the caller while only the stale lease is outstanding; leave `release` clearing the stale span's held input as it does today. Add a case to `src/pseudoterminal-manager.test.ts` next to the existing `registerRemotePty` replacement tests: acquire a lease, replace the session under the same id, send human input before `lease.release()`, and assert it reaches `channel.send` immediately. Existing `src/harness/write-boundary.test.ts` cases for invalidation and held-input discard must keep passing.


* Make the background-child layer test assert keyboard focus, as its name and the plan's Tests item 7 promise.

Existing Issue: "leaves the current tab and keyboard focus alone until a normal tab switch focuses its terminal" in `HarnessTabLayer.test.tsx` mocks `HarnessTab` with a no-op `focus`, renders it visible, and asserts only the `active` prop, so nothing checks that a background child's terminal never takes focus on mount. Severity: 2/10

Existing Risk: 3/10 - The real guard is the hidden, `inert` wrapper around a non-current harness tab, since `HarnessTab` focuses its terminal on mount and on PTY change; a regression there would steal focus on every delegated launch while this test stays green.

Proposal Risk: 1/10 - The test then pins the wrapper the behavior depends on, though a future focus path outside that wrapper would still need its own test.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2438 "make the HarnessTabLayer background-child test assert focus". In `web/src/harness/HarnessTabLayer.test.tsx`, change the background-child case to render the non-current child with `visible` false and assert its `[data-tab-label="child"]` wrapper carries `inert` and is hidden, and have the `HarnessTab` mock record `focus()` calls through `useImperativeHandle` so the test asserts none happen before the switch. Rename the test if its final assertions differ from its name. The component `web/src/harness/HarnessTabLayer.tsx` is not changed; the other cases in that file must keep passing.


* Correct the pull request description's claim that the web UI changes the projected tab's focus behavior, since no web production code changes.

Existing Issue: The description's "What" section says "The web UI change is limited to the projected tab's focus behavior", while the only `web/` files in the diff are `HarnessTabLayer.test.tsx` and an unrelated `act()` fix in `ShellTab.test.tsx`. Severity: 2/10

Existing Risk: 2/10 - A reviewer looks for a client change to judge and either assumes one was missed or approves behavior that actually rests on existing, unchanged client code.

Proposal Risk: 1/10 - The description and diff agree; the only residual risk is a later client change landing without the description being updated again.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2438 "correct the description's web UI change claim". Replace that sentence in the PR body with one stating that no web production code changes and that a background child relies on the existing non-current tab handling in `web/src/harness/HarnessTabLayer.tsx`, pinned by the background-child case in `web/src/harness/HarnessTabLayer.test.tsx`. Verify with `git diff --name-only origin/master...HEAD -- web/` that only test files are listed.


* Correct the pull request description's fractional-wait anchor and its quoted retry-conflict text.

Existing Issue: How-to-verify step 8 credits the fractional `waitMs` refusal to `waitForRunResult` in `run-wait.ts`, while `validateHarnessArgs` in `tool.ts` refuses it before any lookup, and Behavior example 2 and How-to-verify step 6 quote the conflict as the bare default message although the reply appends the reason `The same requestId was used with different launch arguments.` Severity: 2/10

Existing Risk: 2/10 - A tester comparing exact text sees a mismatch and files a false bug, and a reader tracing the refusal to `run-wait.ts` looks in the wrong module.

Proposal Risk: 1/10 - The anchors and quotes match the code until either message or module moves again.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2438 "fix the description's waitMs anchor and conflict quote". In the PR body, change step 8's anchor to `validateHarnessArgs` in `src/harness/delegation/tool.ts` (with `isResultWaitMs` from `src/harness/delegation/run-wait.ts`), and in Behavior example 2 and How-to-verify step 6 quote the full conflict text built in `src/harness/delegation/run-retry.ts` or say the reply begins with the default message. Confirm each quoted string against `src/harness/delegation/refusals.ts` and `run-retry.ts`.


* Answer a malformed `harness` call with `invalid_request`, as the spec and requirement 34 promise, or qualify the spec.

Existing Issue: `harnessInputSchema` declares `action` as a strict `z.enum` and the other fields as strict `z.string()`/`z.number()`, so an unknown action or a mistyped field is refused by the MCP SDK with `Input validation error: …` and never reaches `validateHarnessArgs`, leaving `HARNESS_ERROR.action` and the type checks in `readLaunch` unreachable. Severity: 3/10

Existing Risk: 3/10 - A harness that keys on the stable `Invalid harness request.` message misreads these refusals, and the spec's "A malformed call is an `invalid_request`" is false for the most common malformed calls.

Proposal Risk: 1/10 - Either the tool or the spec changes to match the other; the remaining risk is the SDK changing how it reports schema mismatches.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2438 "route malformed harness calls to invalid_request". In `src/mcp/tools.ts` `harnessInputSchema`, wrap `action` and the typed optional fields in the existing `lenient(...)` helper the `question` schema already uses for `kind` and `audience`, so the advertised schema stays typed but validation is left to `validateHarnessArgs` in `src/harness/delegation/tool.ts`; then change "refuses an unknown harness action through the advertised schema" in `src/mcp/manager-http.test.ts` to expect `Invalid harness request.` with the action reason, and add a mistyped `timeoutMs` case. If keeping SDK validation is preferred instead, qualify the "Delegated run refusals" section of `product/specs/harness.md` and the harness tool section of `product/specs/mcp-server.md` to say schema type mismatches get the MCP layer's own error, as the `question` and `memory` sections already do. `src/mcp/handler.test.ts` "advertises exactly the nine actions and the documented fields" must keep passing.


* Check `waitMs` only for `result`, as the spec says `list` and the other actions read no such field.

Existing Issue: `validateHarnessArgs` validates `args.waitMs` before branching on the action, so `list` or `status` with an out-of-range `waitMs` is refused `invalid_request` although the spec says `list` reads no field and only `result` reads `waitMs`. Severity: 2/10

Existing Risk: 2/10 - A caller that passes a stray `waitMs` on a non-result action gets a refusal the spec says cannot happen, which is confusing but recoverable.

Proposal Risk: 1/10 - Non-result actions ignore the field; a typo meant for `result` on another action is silently ignored rather than reported.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2438 "validate waitMs only for result". In `src/harness/delegation/tool.ts`, move the `isResultWaitMs` check out of `validateHarnessArgs` into `readRun`'s `result` path, and copy `waitMs` into the request only for `result`. Add `src/mcp/handler.test.ts` cases showing `list` and `status` ignore an out-of-range `waitMs` and `result` still refuses a fractional one; the existing G3-style `result` refusal test must keep passing with the same text.


* Test rejected Host on the MCP harness tool and run resource paths, as the plan's Tests item 5 promises.

Existing Issue: The MCP suites test only a rejected `Origin` for the new harness tool and run-resource paths; no test in `src/mcp/` sends a rejected `Host`, so Tests item 5's "rejected Host and Origin" is half delivered. Severity: 2/10

Existing Risk: 3/10 - The run resource is new ingress, and a later change that reorders the guard for resource reads could drop the Host check with no MCP test failing.

Proposal Risk: 1/10 - Both halves of the boundary are pinned at the ingress that applies them.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2438 "pin rejected Host for the harness tool and run resource". In `src/mcp/guard.test.ts`, add fake-request cases (Node fetch cannot override Host, so follow the file's existing fake-request style) carrying a valid scoped bearer and `host: 'evil.com'`, one for a `tools/call` of `harness` and one for a `resources/read` of a `harness://runs/<runId>` link, each expecting 403 with the handler never invoked. No production change is expected; the existing Origin cases in `src/mcp/manager-http.test.ts` must keep passing.


* Cover the local caller-routed question through the executor, and resolve it before the panel-tab lookup it does not use.

Existing Issue: `createLocalExecutor` reaches the `audience: 'caller'` branch only after `resolveQuestionTab` and the `mcpUsed` flip, and no test drives a successful caller-routed question or its error outcome through the executor with a resolved identity, so the local formatting path is untested and an unknown `tab` returns `No tab named …` locally but not on the far side. Severity: 3/10

Existing Risk: 3/10 - The local half of the clarification flow could regress in its formatting or error mapping with every test green, and the two hosts already disagree on an unknown tab.

Proposal Risk: 1/10 - Both hosts route the same way and the local success and error paths are pinned.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2438 "test the local caller-routed question through the executor". In `src/mcp/executor.ts`, move the `request.audience === 'caller'` branch ahead of `resolveQuestionTab` so it matches the far side in `src/remote/serve-mcp-executor.ts`, or document the ordering in `product/specs/agent-questions.md` if the panel-tab check is intended. Add `src/mcp/executor.test.ts` cases that run `execute` for the question tool with `audience: 'caller'` and an identity `{ sourceId, incarnation }` against a local delegation service holding a run for that child, answer it through the `answer` action, and expect the formatted answer text; and one where the run settles first, expecting the error result. Existing "returns Question cancelled. when the user cancels in the panel" must keep passing.


* Correct the `mcp` help page's description of the `harness` tool and its token.

Existing Issue: `help/mcp.md` says the `harness` tool lets "a delegated child … ask its caller a question" though that is done with `question` and `audience: "caller"`, says the server-wide token is for "the existing tools" though every `harness` action is refused without a harness's scoped bearer, and does not mention the `harness://runs/<runId>` resource. Severity: 2/10

Existing Risk: 2/10 - A user reading in-app help tries the wrong tool for clarifications or the shared token for delegation and gets refusals the page does not explain.

Proposal Risk: 1/10 - The help matches the tools until the next tool change.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2438 "correct help/mcp.md's harness tool sentence". In `help/mcp.md`, reword the tool sentence so `harness` launches and manages delegated children and a child asks its caller with `question` and `audience` `caller`, add that `harness` answers only a harness's scoped bearer, and add one sentence naming the `harness://runs/<runId>` resource. Check the wording against `src/harness/delegation/tool.ts`, `src/mcp/tools.ts`, and the harness tool section of `product/specs/mcp-server.md`; `src/commands/mcp.test.ts` must keep passing.


* Make the readonly-identity and terminal-transition type checks in the delegation tests actually compile.

Existing Issue: `run.test.ts` pins readonly `runId` and `caller` and the refused terminal `transitionRun` with `@ts-expect-error`, but `tsconfig.json` excludes `src/**/*.test.*` and the server Vitest project runs no typecheck, so those directives are never checked (the file even contains an uncompiled type error in `launchService`'s default argument). Severity: 3/10

Existing Risk: 3/10 - The plan's "readonly identity" design decision and its Tests item 1 rely on these checks, so dropping `readonly` from `RunRecord` would pass every test.

Proposal Risk: 2/10 - The type checks run in CI; the plan already accepts that a cast can still bypass a modifier at runtime.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2438 "typecheck the delegation readonly-identity assertions". Move the `@ts-expect-error` assertions from `src/harness/delegation/run.test.ts` into a type test such as `src/harness/delegation/run-record.test-d.ts` using `expectTypeOf`, and enable Vitest's `typecheck` for `src/**/*.test-d.ts` in the server project of `vitest.config.ts` (or add a small tsconfig that includes that file and wire it into the `typecheck` and `typecheck:diff` scripts in `package.json`). Fix the `launchService` default in `run.test.ts` so it satisfies `RunServiceOptions`. Confirm the new check fails when `readonly` is removed from `runId` in `src/harness/delegation/run-record.ts`, then restore it.


* Cascade a deadline expiry to the run's descendants through direct caller links, as the plan's cancellation design promises.

Existing Issue: `RunLifecycle.expire` settles `timed_out`, aborts, cancels the workspace, and stops the child, but never calls `cascade`, while `cancelRun` and `cancelCaller` both do; descendants are reached only indirectly when the stopped child's tab close discards its caller session. Severity: 4/10

Existing Risk: 4/10 - When the timed-out child's tab never closes (a contained stop failure, or a remote child whose process outlives the stop), its own children keep running to their own 24-hour deadlines, contrary to "One cancellation token per run" and "Link nested launches by incarnation".

Proposal Risk: 1/10 - Expiry reaches descendants directly; the indirect discard still runs and finds them already settled.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2438 "cascade deadline expiry to descendants". In `src/harness/delegation/run-lifecycle.ts` `expire`, after a successful `settleRun`, call `this.cascade(record.runId, PARENT_RUN_ENDED_REASON, new Set([record.runId]))` as `cancelRun` does. Add a test to the deadline block of `src/harness/delegation/run.test.ts`: a parent with a short timeout and a nested run linked by `callerRunId`, advance timers past the deadline with no tab close, and expect the parent `timed_out` and the nested run `cancelled`. Existing deadline tests and "nested cancellation through recorded caller links" must keep passing; update `product/specs/harness.md` "Delegated run deadlines and result waits" to say expiry cascades.


* Deliver the plan's run projection of the latest progress and pending clarification, or amend the plan.

Existing Issue: The plan's UI design item 6 says "The run projection exposes the latest progress and pending clarification when present", but `projectRunStatus` and `projectRunResult` emit only `runId`, `status`, `reason`, `updatedAt`, `resumeAt`, `answer`, and `runLink`; only events carry `progress`, `questionId`, and `question`. Severity: 3/10

Existing Risk: 3/10 - A caller polling `status` on a `waiting_for_input` run cannot learn the `questionId` it needs to `answer`, so it depends entirely on an event written into its terminal arriving and being read.

Proposal Risk: 2/10 - The projection gains optional fields, so a caller that compared the exact shape sees new keys, which the spec must announce.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2438 "expose progress and pending clarification in the run projection". In `src/harness/delegation/run-status.ts`, extend `RunStatusView` and `projectRunStatus` with optional `progress`, `questionId`, and `question` taken from `record.progress` and `record.pendingClarification`, omitted when absent, and have `projectRunEvent` in `src/harness/delegation/tool.ts` rely on that instead of adding them itself. Update requirement-32 wording in the status shape section of `product/specs/mcp-server.md` and `product/specs/harness.md`, and add `src/harness/delegation/run.test.ts` and `src/mcp/handler.test.ts` assertions that `status` shows the pending `questionId` and the latest progress. If the narrower shape is intended, instead amend UI design item 6 in `product/plans/complete/harness-delegation.md` to say only events carry them.


* Remove the `RunService` wrappers and reasons that only tests reach.

Existing Issue: `RunService.pauseForUsageLimit`, `resumeFromUsageLimit`, `cancelCaller`, and `cancelDescendants` have no production caller, `CALLER_TAB_CLOSED_REASON` and `PARENT_RUN_ENDED_REASON` defaults are reached only through them, and the wrapper's `pauseForUsageLimit` requires `resumeAt` while the production `run-pause.ts` allows it to be omitted. Severity: 2/10

Existing Risk: 2/10 - Tests exercise a surface production never uses, so a change to the real pause path in `continuation.ts` can diverge from what the tests pin.

Proposal Risk: 1/10 - Tests target the production entry points; any wrapper still needed later must be added with a caller.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2438 "remove test-only RunService wrappers". In `src/harness/delegation/run-service.ts`, delete `pauseForUsageLimit`, `resumeFromUsageLimit`, `cancelCaller`, and `cancelDescendants` (keep any that `git grep` shows a production caller for), and point the `src/harness/delegation/run.test.ts` cases at `pauseForUsageLimit`/`resumeFromUsageLimit` in `src/harness/delegation/run-pause.ts` and `RunLifecycle` in `src/harness/delegation/run-lifecycle.ts` directly. Remove `CALLER_TAB_CLOSED_REASON` if nothing uses it after the change; keep `PARENT_RUN_ENDED_REASON` for the cascade. Every behavior those tests pin must keep passing against the production entry points.


* Resolve a projected child's caller from the far-side process id the frame actually carries, scoped to its own session.

Existing Issue: The far host sends `caller` as the caller's far-side process id (`record.caller.label` is `identity.sourceId`), while `RemoteChildTabs.callerTab` looks it up as a near-side tab label without checking the tab belongs to that remote entry, the projection tests in `attach.test.ts` use the tab label `work` that production never sends, and the remote spec says the frame carries the caller's label. Severity: 3/10

Existing Risk: 3/10 - The direct lookup is dead in production and only the `launchLabel` fallback works, so a nested child or a far host sending a name that matches another session's tab can attach the child to the wrong remote entry, mixing two sessions' state.

Proposal Risk: 1/10 - The lookup is scoped and tested with production-shaped ids; a far host can still pick which of its own processes is named, which only affects grouping inside its own session.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2438 "resolve projected child callers by process id within their session". In `src/remote/child-tabs.ts` `callerTab`, map the frame's `caller` process id to its owning tab through the near-side PTY registry for that entry, accept the tab only when `managers.remote` reports it belongs to the same entry, and otherwise fall back to `entry.launchLabel`. Change the `caller` values in the projection cases of `src/remote/attach.test.ts` to production-shaped process ids, and add a case where `caller` names another session's tab and the child lands in the launch tab's group. Update the child frame sentence in `product/specs/remote-server.md` to say the frame carries the caller's far-side process id. Existing projection, replay, and held-frame tests must keep passing.


* Test that a caller-supplied `memoryId` reaches a far-side delegated child.

Existing Issue: No remote test passes a `memoryId` to a far-side launch; the only far-side memory test asserts a freshly minted UUID, although the remote and MCP specs now promise the far host uses a supplied id. Severity: 3/10

Existing Risk: 3/10 - Requirement 11's memory handoff on a remote host could regress to minting a new store, splitting the caller and child memory, with every test green.

Proposal Risk: 1/10 - The handoff is pinned end to end on the far host.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2438 "pin the far-side supplied memoryId handoff". In the delegation block of `src/remote/serve-mcp.test.ts`, launch a child with a fixed lowercase UUID `memoryId` and assert the child's spawn environment carries it as `JANISSARY_MEMORY` and the process table's store lookup returns it, following the path through `src/remote/serve-delegation-launch.ts`, `src/remote/serve-processes.ts`, and `FarSideMcp.launch` in `src/remote/serve-mcp.ts`. No production change is expected; "launches a child here in a fresh run clone with this host's memory id" must keep passing.


* Qualify the remaining spec sentences that say the far host always mints the memory id and never mints a bearer.

Existing Issue: `product/specs/remote-server.md` says the far side mints the memory store id at spawn when the frame carries MCP and memory, `product/specs/agent-memory.md` says the remote host mints the store id when it starts the harness, and `product/specs/mcp-server.md` says the per-harness bearer is minted with the launch and the far side never mints a second one, but a far-side delegated child uses a supplied memory id and gets a bearer `FarSideMcp.launch` mints itself. Severity: 2/10

Existing Risk: 2/10 - A later change made from these absolute sentences could reintroduce minting over a supplied store or refuse the far host's own bearer for its children.

Proposal Risk: 1/10 - The specs agree with the delegated-runs section; only wording changes.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2438 "qualify far-side memory and bearer minting sentences". In the spawn-frame paragraph of `product/specs/remote-server.md`, the remote-host paragraph of `product/specs/agent-memory.md`, and the far-side endpoint paragraph of `product/specs/mcp-server.md`, qualify each sentence for a delegated child: the far host uses the caller-supplied memory id when given and mints one otherwise, and it mints the scoped bearer itself for a child it launches, linking to the remote spec's delegated-runs-on-the-far-side section. Verify against `src/remote/serve-mcp.ts` (`memoryId ?? randomUUID()` and `supplied ?? makeToken()`) and `src/remote/serve-delegation-launch.ts`. Spec-only; no tests change.


* Refuse a projected child frame whose process id is already registered to another tab.

Existing Issue: `RemoteChildTabs.created` passes the far-supplied `frame.id` as the projected tab's recorded PTY id, and `registerRemotePty` attaches and stores it with no check that the id is already live, so a `child-created` frame or inventory entry naming the caller's own process id replaces the caller tab's listener and PTY entry. Severity: 3/10

Existing Risk: 3/10 - A misbehaving or buggy far host can hijack a near-side tab's PTY registration through a new frame type, and closing the bogus child then kills the caller's own process.

Proposal Risk: 1/10 - The near side refuses colliding ids; a far host can still project children of its own, which is the intended surface.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2438 "refuse projected child ids that collide with a live PTY". In `src/remote/child-tabs.ts` `created`, before `managers.remote.attach` and `managers.harness.attachRemote`, refuse a frame whose `id` the near-side PTY manager (`src/pseudoterminal-manager.ts`) already has registered to a different tab, leaving existing tabs untouched. Add an `src/remote/attach.test.ts` case where a `child-created` frame reuses the caller's process id and assert no tab is created and the caller's PTY listener is unchanged. Existing projection, replay, and attach-inventory tests must keep passing.
