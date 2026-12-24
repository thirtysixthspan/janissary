# Cover every shipped file in the task module fallback rule

**Complexity: 1/10** — ~1 added line, 1 edited file, 3 requirements (p=3.00)

## Goal

A task module that ships with Janissary often opens shared guidance and guidelines as well as its own files. The guideline's fallback reaches only files under `ai/tasks/`, so an author who follows it ships a module whose shared rules open nothing in another project. This fix widens the fallback to every file the module opens under `ai/`, and says which guidelines must never come from the installation.

## Requirements

1. The guideline gives `$janissary/<path>` as the fallback for any file under `ai/` that a shipped module opens, its own or shared (backlog entry: "The only fallback it tells an author to write is `$janissary/ai/tasks/<path>`").
2. The guideline says a guideline that describes the project comes from the project and never from the installation (backlog entry: "which guidelines must never come from the installation because they describe Janissary and not the project").
3. The guideline points to the review's `shared.md` as the example of both rules (backlog entry: "The guideline mentions neither point").

## Design decisions

- **Rewrite the existing bullet and keep it no longer than it was.** The guideline has grown with each repair, so the new rule replaces wording instead of adding to it.
- **Point to the review's `shared.md` instead of listing guidelines.** Its “Where instructions come from” section already names the ones that may come from the installation, and a second list would drift. See [Assumptions](#assumptions) 1 and 2.
- **Keep the link to Shortcuts for what `$janissary` is.** Its lookup rule covers only tasks, so the bullet no longer cites it for the whole fallback. See [Assumptions](#assumptions) 3.

## Preserved behavior

None found

## Assumptions

1. The review falls back for any path under `ai/`: `ai/tasks/feature/review-pull-request/shared.md:35` `read the installation's at $janissary/<path>, which exists only for paths under ai/`.
2. The review reads project guidelines from the project alone: `ai/tasks/feature/review-pull-request/shared.md:37` `Only the review's own rules come from the installation, never a guideline that describes a project`.
3. The Shortcuts lookup rule covers only tasks: `ai/guidelines/shortcuts.md:11` `If the project doesn't have that file, use $janissary/ai/tasks/<path>`.
4. The installed files are there to open: `package.json:98` `"ai"` ships the whole directory, and `ai/guidelines/shortcuts.md:9` `only $janissary/ai/ and $janissary/scripts/ are readable`.

## Existing functionality

1. The bullet to rewrite: `ai/guidelines/task-modules.md:19` `A module that ships with Janissary carries its own fallback`.

## Implementation steps

1. **Rewrite the bullet** in `ai/guidelines/task-modules.md` as the design decisions describe, following `ai/guidelines/human-writing-guidelines.md`. Keep its instruction for when neither place has the file, and leave its last sentence, on subagents, as it is. Build command: `$janissary/scripts/run.mjs check-diff`. Run `npm run lint:agents` as well, because the diff check selects nothing for Markdown files under `ai/`.

## Tests

None. This is a documentation-only change with no code, and files under `ai/` get no automated tests. It is checked by reading.

## Out of scope

- The other entries in the pull request backlog, including what a module does about the subagent limit and everything about running a module's script.
- Any change to `ai/guidelines/shortcuts.md` or to the review module.

## Verification

1. Run `$janissary/scripts/run.mjs check-diff` and `npm run lint:agents`. Neither may report an error, and the agent lint may not give a new warning.
2. Read the bullet beside the “Where instructions come from” section of `ai/tasks/feature/review-pull-request/shared.md`. A rule the review breaks means the bullet is wrong.
3. Compare the bullet with its previous version. It must be no longer, and its subagent sentence and the script bullet must be unchanged.
