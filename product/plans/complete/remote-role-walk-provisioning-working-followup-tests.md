# Add remote role walk tests for provisioning failure, a working-commit limit, and follow-ups queued across an advance

**Complexity: 2/10** — 0 production lines, 0 production files, 6 requirements, 5 scenarios (p=3.61)

## Goal

Pin the remote role walk's remaining sequencing paths with colocated tests in `src/remote/serve-mcp.test.ts`: a provisioning failure (run-clone creation or child spawn) advancing the walk as a startup refusal, a usage limit first observed after a busy working-child commit parking the same far child, and a caller follow-up queued across an advance reaching the next attempt exactly once behind the retained first prompt. The entry is recorded in `product/backlog/pull-request.md` on PR #2550; the work is tests only unless a new test exposes a defect, in which case the defect is fixed minimally and the test stays as its regression pin.

## Requirements

1. A remote role attempt whose run-clone creation fails records that error as its startup-refusal ending, the walk advances to the next entry under the same run ID, and no clone lease from the failed attempt stays tracked. (Source: the recorded entry's Proposal, first clause.)
2. A remote role attempt whose child spawn fails records that error as its startup-refusal ending, the walk advances to the next entry under the same run ID, and no clone lease from the failed attempt stays tracked. (Source: the recorded entry's Proposal, first clause, separately.)
3. A remote role attempt that has typed its first prompt and is then observed busy on a delivery tick — with no progress report — commits, so a usage-limit screen shown afterwards parks the same far child as `waiting_for_usage_limit` with `clones.create` still called once, and the same child resumes after the reset. (Source: the recorded entry's Proposal, second clause.)
4. A caller follow-up queued while the first remote role attempt is running but before it shifts its first prompt survives a forced advance: the next attempt receives the retained first prompt exactly once, ahead of the follow-up, with no duplicate delivery of the original prompt. (Source: the recorded entry's Proposal, third clause, first variant.)
5. A caller follow-up queued after the first remote role attempt has shifted its first prompt survives a forced advance: the next attempt receives the retained first prompt exactly once, ahead of the follow-up, with no duplicate delivery of the original prompt on that attempt. (Source: the recorded entry's Proposal, third clause, second variant.)
6. Production code is unchanged unless a new test exposes a defect in the driver, attach, or roles module; any such fix is minimal, is made in that module, and keeps the exposing test as its regression pin. (Source: the recorded entry's Proposal, closing sentence.)

## Design decisions

- All new cases live in the existing `delegation on the far host` describe in `src/remote/serve-mcp.test.ts`, reusing its `fixture`, `fakeRolesRelay`, `launchedRole`, `runView`, `childScreen`, `written`, `ptyAt`, and `exitChildAt` helpers in their current patterns, so the fake-timer harness is followed closely and each case is colocated with the remote walk cases it neighbours. (Requirements 1–5.)
- Clone-creation failure is driven through the fixture's `clones.create` mock returning an error result for the first attempt only, which is how the far host's clone service reports a failed clone; spawn failure is driven through the child spawn rejecting once (the separate PTY seam), leaving the caller's spawn unaffected. (Requirements 1 and 2.)
- The working-commit case mirrors the existing progress-commit parking case in the same file, except the commit is produced by the delivery loop observing a busy child terminal after the first prompt shifted — a follow-up queued to wake the loop, as the local walk's busy-commit case does — and never by a `progress` action; this pins the `onWorking` wiring through `src/remote/serve-delegation-terminal.ts` and `src/remote/serve-delegation-launch.ts` rather than the progress path. (Requirement 3.)
- The before-shift variant forces its advance with the Codex sign-in screen before any prompt is typed; the after-shift variant forces its advance with a pre-commit usage-limit screen (sign-in no longer ends an attempt once its first prompt has shifted). Both variants assert the next attempt's writes directly: the retained first prompt appears exactly once on that attempt and before the follow-up text. (Requirements 4 and 5.)
- The specs gain one sentence each for the newly pinned behaviour: `product/specs/harness.md` states the busy working commit and the follow-ups retained across an advance, and `product/specs/remote-server.md` states the provisioning-failure advance with no lease left behind; no help page changes, because no command, flag, or key binding changes.

## Preserved behavior

1. A remote role attempt ending on a sign-in screen before any prompt still advances and retries the next entry under the same run ID, with the sign-in error on the advanced attempt. The regression that must never occur is a sign-in ending settling the run or typing into the sign-in menu. Representative existing test: `walks a remote role launch through the relay, retrying an exact repeat entry` in `src/remote/serve-mcp.test.ts`.
2. A remote role limit first observed after a progress report still parks the same far child, resumes it, and leases and spawns nothing further. The regression that must never occur is the new working-commit case changing the progress-commit path into a fallback. Representative existing test: `parks the same far child on a limit first observed after a progress report commits the attempt` in `src/remote/serve-mcp.test.ts`.
3. A remote role limit observed after the task was typed but before any commit still advances to the next entry rather than parking. The regression that must never occur is typing alone becoming a commit, which would swallow the fallback. Representative existing test: `advances a remote role attempt on a limit after the task was typed but before any commit` in `src/remote/serve-mcp.test.ts`.

## Assumptions

1. The fixture's clone mock is the seam the far launch leases through, and a failed creation is reported as an error result rather than a directory. Anchored at `src/remote/serve-mcp.test.ts:1306` — `create: vi.fn(async (label: string) => {` — with the tracked set added only on success at `src/remote/serve-mcp.test.ts:1311`.
2. The remote walk driver converts a workspace-readiness or spawn rejection into a `startup-refusal` ending for the attempt. Anchored at `src/remote/serve-delegation-role-walk.ts:128` — `this.reportEnding(token, { kind: 'startup-refusal', error: errorText(error) });` for workspace readiness, and the same report at `src/remote/serve-delegation-role-walk.ts:149` for spawn.
3. On an advance the driver rebuilds the delivery queue before beginning the next entry. Anchored at `src/remote/serve-delegation-role-walk.ts:190` — `requeueRemoteRoleFirstPrompt(record, token.firstPromptShifted);` followed by `await this.begin();` at `src/remote/serve-delegation-role-walk.ts:191`.
4. The queue rebuild drops the still-queued original first prompt only when the attempt never shifted it. Anchored at `src/remote/serve-delegation-roles.ts:96` — `if (!firstPromptShifted` — with the offset test on the next line.
5. The busy working signal is reported by the delivery loop only on a tick after the first prompt shifted while the terminal is busy, and the loop ticks only while prompts are queued. Anchored at `src/harness/delegation/delivery.ts:132` — `private reportWorking(terminal: DeliveryTerminal | undefined): void {` — and the empty-queue stop at `src/harness/delegation/delivery.ts:148`.
6. The remote delivery wiring forwards the attempt reporter's working commit and first-prompt-shifted signals. Anchored at `src/remote/serve-delegation-launch.ts:197` — `onFirstPromptShifted: () => { token.firstPromptShifted = true; },` and `onWorking: () => { token.reporter.reportCommit('working'); }` at `src/remote/serve-delegation-launch.ts:198`, forwarded in `src/remote/serve-delegation-terminal.ts:42`.

## Existing functionality

1. The delegation fixture with separate PTYs, a tracked clone mock, a fake roles relay passed as `rolesRelay`, and child-screen helpers in `src/remote/serve-mcp.test.ts:1295` (`function fixture(`) and `src/remote/serve-mcp.test.ts:1362` (`function fakeRolesRelay(answer: () => string)`) — reused unchanged by every new case.
2. The existing remote walk cases in the same file (sign-in advance at `src/remote/serve-mcp.test.ts:2242`, typed-but-uncommitted limit advance at `src/remote/serve-mcp.test.ts:2289`, progress-commit parking at `src/remote/serve-mcp.test.ts:2319`) — their advance-and-settle and park-and-resume patterns are mirrored, not replaced.
3. The local walk's busy-commit case in `src/harness/delegation/run.test.ts:2980` (`commits on a busy terminal after the first prompt and then parks a later native limit`) — the remote working-commit case follows its send-a-follow-up, mark-busy, tick sequence.

## Implementation steps

1. Add the two provisioning-failure cases next to the existing remote walk cases: a role whose first entry's clone creation fails once, asserting the first attempt is recorded `advanced` with the provisioning error, the next entry runs under the same run ID, and the tracked clone set holds only the live attempt's lease; and a role whose first child spawn fails once, asserting the same ledger outcome, the same run ID, and that the failed attempt's lease was released so no stale lease stays tracked. Check: `$janissary/scripts/run.mjs check-diff` (run as `npm --silent run check:diff -- --quiet`).
2. Add the working-commit case mirroring the progress-commit parking case: launch a role, let the first prompt be typed with no `servedBy`, queue a follow-up and mark the child busy so a delivery tick commits it, then show the usage-limit screen and assert the same child parks with `clones.create` still called once, resumes after the reset, and carries the attempt as `served` throughout. Check: `$janissary/scripts/run.mjs check-diff` (run as `npm --silent run check:diff -- --quiet`).
3. Add the two follow-up-across-an-advance variants: queue a caller follow-up before the first prompt shifts and force a sign-in advance, and queue one after it shifted and force a pre-commit limit advance; in each, assert the next attempt receives the retained first prompt exactly once ahead of the follow-up text, and that the first attempt's own deliveries are not duplicated onto the next. Check: `$janissary/scripts/run.mjs check-diff` (run as `npm --silent run check:diff -- --quiet`).
4. If any new case exposes a defect, fix it minimally in the driver, attach, or roles module named by the failure and keep the case as the regression pin; otherwise change no production code. Add the two spec sentences named in the design decisions, then check the help pages and change none, since no command, flag, or key binding changes. Check: `$janissary/scripts/run.mjs check-diff` (run as `npm --silent run check:diff -- --quiet`).

## Tests

- `src/remote/serve-mcp.test.ts`: two provisioning cases (clone creation fails; child spawn fails) — Requirement 1 and Requirement 2.
- `src/remote/serve-mcp.test.ts`: one working-commit case (busy tick after the typed first prompt, no progress report, then a limit parks and resumes the same child) — Requirement 3.
- `src/remote/serve-mcp.test.ts`: two follow-up-across-an-advance cases (follow-up queued before the shift with a sign-in advance; follow-up queued after the shift with a limit advance) — Requirement 4 and Requirement 5.
- Preserved behavior 1–3 above: the named existing cases in the same file must keep passing unchanged.

## Out of scope

- Sharing the advance-boundary rebuild between the local and remote walks, and reusing the shared executor's launch-result mapping in the remote wrapper; both are separate recorded entries on this branch.
- Any change to the local walk, to delivery semantics, or to the driver beyond a defect fix exposed by a new case (Requirement 6).
- User or developer documentation under `documentation/`; help pages are touched only if a defect fix changes a command, flag, or key binding they describe.

## Verification

- `$janissary/scripts/run.mjs check-diff` — run as `npm --silent run check:diff -- --quiet` after each step; the new cases and their neighbouring remote walk cases must pass.
- Manual: read each new case against its requirement and confirm the visible failure it would produce if the behaviour regressed — a provisioning failure hanging or settling the walk, a working-commit limit restarting the task on the next entry (a second `clones.create`), or a follow-up delivered twice or lost at the advance (the next attempt's writes missing or doubling the follow-up text).
