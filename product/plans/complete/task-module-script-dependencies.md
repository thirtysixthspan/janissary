# Say what a shipped task module's script can load

**Complexity: 1/10** — ~7 added lines, 1 edited file, 4 requirements (p=3.46)

## Goal

The task module guideline tells an author to give a shipped module's script an installed fallback. It doesn't say that the installed copy can't load packages or most other installation files from a sandboxed workspace. A script that works in the Janissary repository can then fail on its first import in another project. This fix states the limit, and gives the script rules a short section of their own because the one bullet that holds them is hard to scan.

## Requirements

1. The guideline says a script in a module that ships with Janissary relies only on Node built-ins, or its shell's own tools, and files in its own module (backlog entry: "The guideline never says that a shipped script must be self-contained or use only Node's built-in modules").
2. The guideline gives the reason, that a sandboxed workspace can't read `node_modules/` or most of the installation, and links to the guideline that owns that fact (backlog entry: "only `$janissary/ai/` and `$janissary/scripts/` are readable").
3. The script rules sit in their own section, `## Running a module's script`, as two to four bullets with one idea each (calling task: "Give scripts their own short section").
4. Every rule in the present script bullet is still in the guideline (calling task: "move the present rules into it without losing any").

## Design decisions

- **Put the section after “How the files refer to each other” and before “Moving a task into a module”.** The fallback rule it builds on comes just before it, and the present bullet leaves the earlier section.
- **Use four bullets:** the exact command, the script runner, the shipped module, and what happens when the script can't be run.
- **Put the new rule beside the script's fallback.** Both apply only to a module that ships with Janissary, and the limit comes from running the installed copy.
- **Limit what the script relies on, not the project files it works on.** A sandboxed workspace can read its own project, so a script may still read and change that. See [Assumptions](#assumptions) 3.
- **Link to Shortcuts instead of listing the readable directories.** Shortcuts owns that fact, and the sandbox allows a few more paths that a script shouldn't count on. See [Assumptions](#assumptions) 1 and 2.
- **Keep the section short.** The words on scripts grow by no more than about 25.

## Preserved behavior

None found

## Assumptions

1. The installation's `ai/` directory is readable in a sandboxed workspace, while its packages and most other files aren't: `src/sandbox/install-reads.ts:46` `while node_modules and the rest of the tree stay denied`.
2. Shortcuts already states the limit for agents: `ai/guidelines/shortcuts.md:9` `The rest of the installation, including`.
3. A sandboxed workspace can read its own files: `src/sandbox/profile.ts:137` `(subpath (param "WORKSPACE"))`.
4. Only the scripts in `scripts/` are called trusted: `ai/guidelines/running-scripts.md:15` `are considered trusted`.

## Existing functionality

1. The bullet that holds the present script rules: `ai/guidelines/task-modules.md:20` `Give the exact command wherever a script is run`.
2. The fallback rule for a shipped module's other files: `ai/guidelines/task-modules.md:19` `A module that ships with Janissary carries its own fallback`.

## Implementation steps

1. **Replace the script bullet with the new section** in `ai/guidelines/task-modules.md` as the design decisions describe, following `ai/guidelines/human-writing-guidelines.md`. Keep the exact command with the full project path, the `$janissary/` fallback, the rule against the script runner even by passing it a path, the stop and report rule, the subagent limit, the advice on scripts other tasks could use, and the note about the agent lint. Build command: `$janissary/scripts/run.mjs check-diff`. Run `npm run lint:agents` as well, because the diff check selects nothing for Markdown files under `ai/`.

## Tests

None. This is a documentation-only change with no code, and files under `ai/` get no automated tests. It is checked by reading.

## Out of scope

- The other entries in the pull request backlog, including the one about `ai/guidelines/running-scripts.md`.
- Any change to the sandbox, an agent permission file, or the script runner.
- Any change to a spec, because no application behavior changes.

## Verification

1. Run `$janissary/scripts/run.mjs check-diff` and `npm run lint:agents`. Neither may report an error, and the agent lint may not give a new warning.
2. Read the section beside `ai/guidelines/shortcuts.md`, `ai/guidelines/running-scripts.md`, and `src/sandbox/install-reads.ts`. A claim any of them contradicts, or a statement that a module's script is trusted or approved in advance, means the section is wrong.
3. Compare the section with the bullet it replaces. A missing rule, or growth well past 25 words, means the edit is incomplete. Every other line of the guideline must be unchanged.
