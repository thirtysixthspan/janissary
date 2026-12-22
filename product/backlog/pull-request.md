<!-- This file is for maintaining work items tied to a pull request and lives on a pull request's own branch while that pull request is open. It should be empty on master, holding no more than this comment and the heading. -->

# pull-request

* Bring the TTS spec's commands-tab sentence up to date with the native tts text and tts file child rows this commit added, which change what disabling tts reports.

Existing Issue: The TTS spec still says the commands tab has only a parentless builtin `tts` row and that disabling it refuses every typed `tts` line with `Command is disabled: tts.`, but this commit added native `tts text` and `tts file` rows under that parent, so a disabled `tts` now refuses `tts text …` with `Command is disabled: tts text.` and `tts file …` with `Command is disabled: tts file.`, and each child can be disabled on its own. Severity: 3/10

Existing Risk: 3/10 - The feature's own spec contradicts the application-commands spec and the policy tests, so a later change or a review checked against the TTS spec could "fix" the child-row refusal back to `Command is disabled: tts.` or miss that each subcommand has its own Enabled and Agent access settings.

Proposal Risk: 1/10 - Only spec wording changes, so the remaining exposure is a new mismatch if the refusal wording moves again; a reader comparing the paragraph with the `tts rows` policy tests would see it.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2674 "update product/specs/tts.md for the native tts text and tts file child rows". In `product/specs/tts.md`, rewrite the paragraph after the Command grammar subsection that begins "The commands tab has a parentless builtin `tts` row" so it says: the commands tab has the parentless builtin `tts` row with the native `tts text` and `tts file` rows under it, each with its own Enabled and Agent access settings; disabling `tts text` refuses only typed `tts text` lines with `Command is disabled: tts text.` and leaves `tts file` running, and the reverse for `tts file`; disabling `tts` refuses a `tts text` or `tts file` line through its disabled child row, naming the child, and any other `tts` line (bare `tts`, `tts speak x`) with `Command is disabled: tts.`. Keep the `[[application-commands]]` link, and match the wording of the `tts text`/`tts file` paragraph in `product/specs/application-commands.md`, which is the source of truth. This is a spec-only change. The behavior is already pinned by the `tts rows` and `tts row` describes in `src/native-commands/policy.test.ts` and needs no test edit. Verify by reading the paragraph against those tests and against `disabledApplicationCommand` in `src/native-commands/policy.ts`.


* Add tts text and tts file to the roles help page's list of what the built-in tell role grants, which this commit extended.

Existing Issue: The roles help page lists everything the default `tell` role grants beyond `ask` (database create/delete, browser eval, file writing and editing, the multi-file patch, `subagent`, `notify`, and the memory changes) but not `tts text` and `tts file`, which this commit added to the built-in `tell` grants, while `help/tell.md` and the roles spec now list them. Severity: 2/10

Existing Risk: 3/10 - A user reading `help roles` to decide what a default `tell` agent can do won't learn that it can call a paid third-party speech provider and write audio files into the workspace once the TTS agent tool lands, so they won't think to remove the grant.

Proposal Risk: 1/10 - One help sentence changes. What could still go wrong is the next vocabulary change leaving this hand-maintained list behind again, and comparing it with `DEFAULT_ROLES` would show that.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2674 "list tts text and tts file among the built-in tell grants in help/roles.md". In `help/roles.md`, in the "Grant native commands to roles used by `ask` and `tell`" bullet, extend the sentence that begins "`tell` grants all of those plus" so it also names speaking text or a text file into an audio clip with `tts text` and `tts file`, placed after applying a multi-file patch to follow the vocabulary order in `NATIVE_ACP_COMMANDS` in `src/plugins/roles/shared.ts`. Keep the page free of source paths, links, and image tags, as the rest of it is. The grants come from the `tell` entry of `DEFAULT_ROLES` in `src/plugins/roles/default-roles.ts`, and `src/plugins/roles/roles-file.test.ts` already pins them, so no test changes. If the `help` page parity test in `src/commands.test.ts` covers `help/roles.md`, it must keep passing. Verify by reading the bullet next to the `tell` grant list in `help/tell.md`.
