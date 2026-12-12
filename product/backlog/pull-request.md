<!-- This file is for maintaining work items tied to a pull request and lives on a pull request's own branch while that pull request is open. It should be empty on master, holding no more than this comment and the heading. -->

# pull-request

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
