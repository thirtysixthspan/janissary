<!-- This file is for maintaining work items tied to a pull request and lives on a pull request's own branch while that pull request is open. It should be empty on master, holding no more than this comment and the heading. -->

# pull-request

* Remove the AI attribution line from the end of the pull request description, which the build playbook's no-attribution rule forbids.

Existing Issue: The pull request body ends with a "Generated with Claude Code" line, while `ai/tasks/feature/build-a-complex-feature.md` forbids generated-by lines in pull request text and the pull request automation guideline forbids AI attribution. Severity: 3/10

Existing Risk: 3/10 - The attribution can be carried into the merged commit message or release notes taken from the description, putting a line on `master` that the repository's own rules prohibit.

Proposal Risk: 1/10 - Only the description text changes, so the one remaining risk is an edit that accidentally drops a neighbouring section, which a reread of the body would show.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2674 "remove the AI attribution line from the pull request description". Edit the pull request body with `gh pr edit 2674 --body-file <file>`, starting from the current body from `gh pr view 2674 --json body`, and delete only the final "Generated with Claude Code" line and the blank line before it, leaving every other section (What, Known limitations, Behavior examples, Screenshots, How to verify) byte-for-byte unchanged. Check that the rule in `ai/shared/agents.md` "No AI attribution" and `ai/guidelines/pull-request-automation.md` is met by rereading the body afterwards with `gh pr view 2674 --json body`. No code, test, spec, or help file changes.


* Anchor each behavior example, screenshot claim, and How to verify expectation in the pull request description to the code or test that proves it.

Existing Issue: The description's Behavior examples transcript, its four Screenshots captions, and the Expect lines of its seven How to verify steps name no code path, line, or test assertion, so none of those claims can be checked against the implementation from the description alone. Severity: 3/10

Existing Risk: 3/10 - A reviewer approves the user-visible lines (`TTS: no provider configured.`, `Protected file: .janissary/hi.wav.`, `TTS: --play is not available in a remote tab.`, the `Wrote …` line) on trust, and a later change that alters one of them leaves the description silently stale.

Proposal Risk: 1/10 - Only the description gains references; the residual risk is an anchor that points at the wrong line, which a reviewer following it would notice at once.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2674 "anchor the description's behavior examples, screenshot claims, and How to verify expectations to code or tests". Edit the body with `gh pr edit 2674 --body-file <file>` and add, beside each Behavior examples line and each How to verify Expect line, the code path or test that proves it: the parser usage lines in `src/tts/command.ts` and `src/tts/command.test.ts`; the `--output` extension refusal in `ttsOutputRefusal` in `src/tts/output-path.ts` and its case in `src/tts/run.test.ts`; the protected-path refusal through `resolveTtsOutput` and its `.janissary` case in `src/tts/output-path.test.ts`; `TTS: no provider configured.` in `autoAttempts` in `src/tts/providers/resolution.ts` and `src/tts/providers/resolution.test.ts`; the remote `--play` refusal in `src/tts/tab-tts.ts` and `src/tts/tab-tts.test.ts`; the `Wrote …` line in `runTts` in `src/tts/run.ts`; the agent fenced block in `isTtsReplyLine` and the `tts` entry in `src/acp/tool-table.ts` with `src/acp/tool-table.test.ts`; and the MCP call in `validateTtsArgs` in `src/mcp/tts-tool.ts` with `src/mcp/tts-tool.test.ts`. For each screenshot caption, name the command row source (`COMMAND_FORMS` in `src/commands/forms.ts`, `NATIVE_ACP_COMMANDS` in `src/plugins/roles/shared.ts`, `DEFAULT_ROLES` in `src/plugins/roles/default-roles.ts`, `help/tts.md`). Cite paths and symbols, not counts or commit SHAs, and leave the claims themselves unchanged.


* Cover the write path's re-check after directory creation, which no test reaches, so the promised symlink-swap refusal is pinned where the plan places it.

Existing Issue: `writeTtsClip` in `src/tts/write-clip.ts` checks the target, creates the parent directory, and checks again, but every symlink test in `src/tts/write-clip.test.ts` and `src/tts/run.test.ts` is refused by the first check, so deleting the second check leaves the whole suite green. Severity: 4/10

Existing Risk: 5/10 - The second check is the only guard against a parent or `.janissary/tts` swapped for an outside symlink between the first check and `mkdirSync`, and a refactor that drops it would let a clip be written outside the workspace with no failing test.

Proposal Risk: 2/10 - The guard is pinned by a test, but the race it defends against stays narrow and real filesystem timing is still simulated rather than reproduced.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2674 "add a test that reaches writeTtsClip's re-check after creating the directory". In `src/tts/write-clip.test.ts`, add two cases that make the first check pass and then swap the target's parent for a symlink to the test's `outside` directory during directory creation: for a typed `--output` such as `link/hi.wav` (where `link` starts as a real directory) and for the default target's `.janissary/tts`. Do this by spying on `node:fs` `mkdirSync` (or by wrapping `runFileOperation` from `src/file-navigator/file-operation-result.js`) so that the first call removes the real directory, creates the symlink, and then performs the original call. Assert the result is `{ error: 'Outside the workspace: link/hi.wav.' }` or the `.janissary/tts/<default name>` line respectively, that `readdirSync(outside)` is empty, and that `atomicWriteFile` was never called. Do not change `src/tts/write-clip.ts`; the existing write-clip and run tests must keep passing unchanged.


* Pin requirement 21's promise that the `--output` and source-file refusals run before any provider is resolved.

Existing Issue: The refusal cases in `src/tts/run.test.ts` all use a tokenless fake provider that always counts as configured, so moving provider resolution ahead of the extension, confinement, and `tts file` checks in `prepare` in `src/tts/run.ts` would still pass every test. Severity: 3/10

Existing Risk: 4/10 - A reorder would make a user with no ElevenLabs token see `TTS: no provider configured.` instead of `TTS: --output must name a .mp3 file.` or `File not found: <path>.`, hiding the real mistake in the typed line, and nothing would catch it.

Proposal Risk: 1/10 - The order becomes a tested contract; the only remaining exposure is a new refusal added later without its own ordering case.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2674 "pin that tts refusals run before provider resolution". In `src/tts/run.test.ts`, extend the "refuses … before any provider call" cases (or add a sibling `it.each`) with a fake manifest that declares `token: 'elevenlabs'` and run it with empty tokens, so resolution would answer `TTS: no provider configured.`. Assert that each of the four inputs (a mismatched `--format`/`--output`, an `--output` outside the root, a `tts file` outside the root, and a missing `tts file`) still prints its own refusal line and that the provider's `activate` is never called; add the empty-file case (`TTS: nothing to speak in empty.txt.`) the same way. No source change in `src/tts/run.ts`; the existing ordering in `prepare` should already satisfy the new cases.


* Deliver the plan's "disable once and report once" test promise for every disable path in the TTS provider registry, not only the throwing one.

Existing Issue: In `src/tts/providers/registry.test.ts` only the throwing-`synthesize` case shows a single report across two attempts; the missing-`synthesize` and version-mismatch cases run one attempt, and the non-byte-output cases pass no reporter at all, although the plan's Tests section promises report-once coverage for all four. Severity: 3/10

Existing Risk: 3/10 - A regression that skips or repeats the `TTS provider "<name>" disabled: <reason>.` notification on one disable path would ship unnoticed, leaving a provider silently gone or flooding the notifications feed.

Proposal Risk: 1/10 - The four disable paths share one tested contract; the residual risk is a fifth disable path added later without its own case.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2674 "assert report-once for every TTS registry disable path". In `src/tts/providers/registry.test.ts`, change "disables a module whose provider has no synthesize" and "refuses a different provider API version without activating" to run `runAttempt` twice with the same `vi.fn()` reporter and assert `toHaveBeenCalledOnce()` plus the stored line from `resolveAttempts`; and give the `it.each` "disables a provider whose synthesize resolves to %s" a reporter, run two attempts, and assert one call with `('elevenlabs', 'provider failed: synthesize did not return bytes')`. Do not change `src/tts/providers/registry.ts` or the shared `createAttemptGuards` in `src/web/providers/attempt-guards.ts`.


* Tighten three new tts tests whose key assertions cannot fail, so each one tests what its title says.

Existing Issue: In `src/completion/tts.test.ts` "completes a file path that starts with a dash as a path" asserts no candidates for `tts file -` against a root with no dash-named file, in `src/remote/filesystem/tts-operation.test.ts` "decodes a full command to exactly its keys and rebuilds the voice" compares the decoded voice with a different object than the one it passed in, and in `src/mcp/tts-executor.test.ts` "forwards a remote tab whose entry is gone rather than running locally" asserts on its own `entryOf` fake, which the executor never calls. Severity: 2/10

Existing Risk: 3/10 - Routing `tts file`'s first argument away from path completion, or passing the remote voice object through by reference, would regress with these tests still green, and the titles tell a reader the behavior is pinned when it is not.

Proposal Risk: 1/10 - The three assertions become able to fail; the residual risk is only that a fixture change later makes one vacuous again.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2674 "tighten three tts tests whose assertions cannot fail". In `src/completion/tts.test.ts`, add a dash-named fixture file such as `-intro.txt` to the test root and assert that `tts file -` offers it, so path routing at argument index 2 in `completeTtsCommand` in `src/completion/tts.ts` is what makes the test pass. In `src/remote/filesystem/tts-operation.test.ts`, keep the voice object passed to `ttsOperation.decode` in a variable and assert `decoded.voice` equals it but is not the same object. In `src/mcp/tts-executor.test.ts`, drop the `managers.remote.entryOf('claude')` assertion (or replace it with one that the executor really consults, such as `mocks.withRemoteTabPort` being called with the tab label and prefix `tts`). Test files only; no source change.


* Pin requirement 43's clause that `tts` is not a native command, so `commands disable agent tts` is refused.

Existing Issue: Requirement 43 promises that `commands disable agent tts` answers `Not a native ACP command: tts.` while `commands disable agent tts text` succeeds, but no test anywhere asserts the `tts` refusal. Severity: 2/10

Existing Risk: 3/10 - A later edit that adds `tts` to `NATIVE_ACP_COMMANDS` or to the native rows would let an agent-access setting be written for a parent row that has no agent tool, with no test noticing.

Proposal Risk: 1/10 - The clause is pinned; the residual risk is the same gap for some future parentless builtin row.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2674 "test that commands disable agent tts is refused as not a native command". The refusal is produced by `runCommandsTopicAction` in `src/plugins/commands-topic.ts` when `resolveExactApplicationCommand` finds a row with no `nativeTool`. In `src/plugins/topics.test.ts`, beside "refuses agent access for a non-native command without calling edit", add a case that sends a `commands` topic `set` action with `name: 'tts'`, `setting: 'agentAccess'`, and expects `Not a native ACP command: tts.` with the settings `edit` spy never called, plus a companion case where `name: 'tts text'` reaches `edit`. Follow that existing test's `commandsFixture()` setup. No source change; the `tts` builtin row in `COMMAND_FORMS` in `src/commands/forms.ts` and the native rows from `NATIVE_ACP_COMMANDS` in `src/plugins/roles/shared.ts` should already produce this.
