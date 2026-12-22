<!-- This file is for maintaining work items tied to a pull request and lives on a pull request's own branch while that pull request is open. It should be empty on master, holding no more than this comment and the heading. -->

# pull-request

* Add tts text and tts file to the roles help page's list of what the built-in tell role grants, which this commit extended.

Existing Issue: The roles help page lists everything the default `tell` role grants beyond `ask` (database create/delete, browser eval, file writing and editing, the multi-file patch, `subagent`, `notify`, and the memory changes) but not `tts text` and `tts file`, which this commit added to the built-in `tell` grants, while `help/tell.md` and the roles spec now list them. Severity: 2/10

Existing Risk: 3/10 - A user reading `help roles` to decide what a default `tell` agent can do won't learn that it can call a paid third-party speech provider and write audio files into the workspace once the TTS agent tool lands, so they won't think to remove the grant.

Proposal Risk: 1/10 - One help sentence changes. What could still go wrong is the next vocabulary change leaving this hand-maintained list behind again, and comparing it with `DEFAULT_ROLES` would show that.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2674 "list tts text and tts file among the built-in tell grants in help/roles.md". In `help/roles.md`, in the "Grant native commands to roles used by `ask` and `tell`" bullet, extend the sentence that begins "`tell` grants all of those plus" so it also names speaking text or a text file into an audio clip with `tts text` and `tts file`, placed after applying a multi-file patch to follow the vocabulary order in `NATIVE_ACP_COMMANDS` in `src/plugins/roles/shared.ts`. Keep the page free of source paths, links, and image tags, as the rest of it is. The grants come from the `tell` entry of `DEFAULT_ROLES` in `src/plugins/roles/default-roles.ts`, and `src/plugins/roles/roles-file.test.ts` already pins them, so no test changes. If the `help` page parity test in `src/commands.test.ts` covers `help/roles.md`, it must keep passing. Verify by reading the bullet next to the `tell` grant list in `help/tell.md`.
