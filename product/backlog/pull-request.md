<!-- This file is for maintaining work items tied to a pull request and lives on a pull request's own branch while that pull request is open. It should be empty on master, holding no more than this comment and the heading. -->

# pull-request

* Fix the stand-alone run instructions, whose bare command fails in a fresh checkout because no default-config file ships in the package directory.

Existing Issue: The stand-alone section presents a bare `node dist/cli.js` run inside the package directory as the normal path and calls the `--config` form optional, but no `agent-lint.config.json` ships in that directory, so the bare run exits 2 with a config cannot-read error in a fresh checkout. Severity: 4/10

Existing Risk: 4/10 - A first-time stand-alone user follows the documented sequence, gets an exit 2 before any file is linted, and must reconstruct the intended invocation from the `--config` section instead of linting.

Proposal Risk: 1/10 - The corrected instructions still depend on the reader supplying or locating a config file, so a careless skim can still run the bare form first and meet the same exit 2, now with the reason stated beside it.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2522 "fix the stand-alone run instructions that fail without a shipped config". Rewrite the "Use it stand-alone" section of agent-lint/README.md to state that the bare `node dist/cli.js` form reads `agent-lint.config.json` from the current working directory and that the agent-lint package directory ships no such file, so from inside that directory in this repository the working form passes `--config` (for example the repository-root config one level up), or the tool is run from the repository root as the preceding section shows; replace the claim that the last command is optional with the condition under which it is. Do not change agent-lint/src/run-cli.ts or agent-lint/src/cli.ts: the default-config lookup, `--config` resolution against the working directory, and exit 2 on a missing config are pinned by agent-lint/src/run-cli.test.ts and must keep passing untouched. Verify by following the rewritten sequence from a clean checkout of agent-lint/: install, build, then the documented `--config` form produces no violation lines and exits 0 on the current tree, while the bare form's failure is the one the text now predicts.


* Document that destinations resolving outside the config file's directory are reported as not found even when they exist.

Existing Issue: The Rules section implies a destination is reported only when it names no existing file or directory and that an existing directory is valid, but a destination whose resolved path escapes the config file's directory is always reported with the plain not-found message without any existence or case check. Severity: 3/10

Existing Risk: 3/10 - A stand-alone config placed below the files it links to produces not-found violations for targets that exist, sending the user hunting for missing files the message wrongly says are absent.

Proposal Risk: 1/10 - The containment behavior itself remains, so links above the config directory still fail the lint by design; only the surprise is removed, and a user who needs those links accepted must still relocate the config.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2522 "document the config-directory containment limit for link destinations". Add a bullet to the "It reports" list in the `broken-relative-link` section of agent-lint/README.md stating, in resolved-path terms, that a destination whose resolved path lies outside the config file's directory is reported with the plain `Link target not found: <target>` message even when a file or directory exists there, so a `../` destination that re-enters the config directory is checked normally and one that stays outside is not. Do not change agent-lint/src/rules/broken-relative-link.ts or agent-lint/src/fs/exact-path.ts: the containment short-circuit and the plain message are pinned by agent-lint/src/rules/broken-relative-link.test.ts and agent-lint/src/fs/exact-path.test.ts and must keep passing untouched. Verify the new bullet's wording against those tests, including that an outside destination receives no case-differing hint.


* State which configuration keys are required, non-empty, and what an unlisted rule does in the Configuration section.

Existing Issue: The Configuration section marks `files` required and `ignores` optional but never says `rules` is required, that `files` must be non-empty, that an empty `rules` object lints with no rule running, or that a rule absent from `rules` never runs, so a minimal hand-written config can silently lint nothing and still exit 0. Severity: 3/10

Existing Risk: 3/10 - A user who writes an empty or partial `rules` object believing unlisted rules run by default gets exit 0 having validated nothing, believing the tree was checked.

Proposal Risk: 1/10 - The linter still exits 0 for an empty `rules` object by design, so documentation removes the misunderstanding but a user who never reads the section can still ship an empty-rules config.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2522 "document required config keys and unlisted-rule semantics". Amend the bullets in the Configuration section of agent-lint/README.md to state that `files` is required and must be a non-empty list of strings, that `rules` is required as an object mapping rule ids to severities with an empty object valid and running no rule, that a rule id absent from `rules` does not run, and that unknown top-level keys are ignored. Do not change agent-lint/src/config.ts or agent-lint/src/run-cli.ts: missing and empty `files`, missing and empty `rules`, unknown rule ids, and the ignored extra key are pinned by agent-lint/src/config.test.ts and must keep passing untouched. Verify each added statement against those pinned cases before finishing.
