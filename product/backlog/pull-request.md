<!-- This file is for maintaining work items tied to a pull request and lives on a pull request's own branch while that pull request is open. It should be empty on master, holding no more than this comment and the heading. -->

# pull-request

* Pin requirement 43's clause that `tts` is not a native command, so `commands disable agent tts` is refused.

Existing Issue: Requirement 43 promises that `commands disable agent tts` answers `Not a native ACP command: tts.` while `commands disable agent tts text` succeeds, but no test anywhere asserts the `tts` refusal. Severity: 2/10

Existing Risk: 3/10 - A later edit that adds `tts` to `NATIVE_ACP_COMMANDS` or to the native rows would let an agent-access setting be written for a parent row that has no agent tool, with no test noticing.

Proposal Risk: 1/10 - The clause is pinned; the residual risk is the same gap for some future parentless builtin row.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2674 "test that commands disable agent tts is refused as not a native command". The refusal is produced by `runCommandsTopicAction` in `src/plugins/commands-topic.ts` when `resolveExactApplicationCommand` finds a row with no `nativeTool`. In `src/plugins/topics.test.ts`, beside "refuses agent access for a non-native command without calling edit", add a case that sends a `commands` topic `set` action with `name: 'tts'`, `setting: 'agentAccess'`, and expects `Not a native ACP command: tts.` with the settings `edit` spy never called, plus a companion case where `name: 'tts text'` reaches `edit`. Follow that existing test's `commandsFixture()` setup. No source change; the `tts` builtin row in `COMMAND_FORMS` in `src/commands/forms.ts` and the native rows from `NATIVE_ACP_COMMANDS` in `src/plugins/roles/shared.ts` should already produce this.
