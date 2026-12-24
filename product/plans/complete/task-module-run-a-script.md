# Say how an agent runs a script in a task module

**Complexity: 1/10** — ~1 added line, 1 edited file, 5 requirements (p=3.29)

## Goal

The task module guideline names a script as a reason to use a module, but never says how an agent runs it. The one rule for running scripts covers only `scripts/`. This fix gives authors one form to follow, so the first module with a script doesn't have to invent it.

## Requirements

1. The guideline says a module's text gives the exact command that runs its script, with the script's full project path (backlog entry: "An author is left to guess whether a module's script may be run directly with `node` or `bash`").
2. The guideline says a module that ships with Janissary gives the installed copy as the script's fallback (backlog entry: "which path to use when the module runs from the installation").
3. The guideline says the script runner, and the trust and permissions tied to it, are for `scripts/` only (backlog entry: "That guideline also calls only the scripts in `scripts/` trusted").
4. The guideline sends a script that other tasks could use to `scripts/`, where the runner runs it (backlog entry: "The repository's one rule for scripts doesn't cover a module").
5. The guideline says the agent lint doesn't check a script's path (backlog entry: "The agent lint wouldn't catch a wrong script path").

## Design decisions

- **One new bullet in “How the files refer to each other”,** directly after the fallback bullet, because it applies both the full path rule and the fallback to a script.
- **The command names its interpreter,** as in `node <path>`. It then works for the project's copy and the installed one, and doesn't depend on the file being executable. See [Assumptions](#assumptions) 3 and 4.
- **The rule against using the runner covers passing it a path.** The runner would run a module's script given that way, which would put the script under permissions meant for `scripts/`. See [Assumptions](#assumptions) 2.
- **Promise nothing about approval.** Whether the command needs approval depends on the agent's own permissions, so the bullet says only that it may. It links to `ai/guidelines/running-scripts.md`, which owns the rule for `scripts/`. See [Assumptions](#assumptions) 1.

## Preserved behavior

None found

## Assumptions

1. Only the scripts in `scripts/` are called trusted: `ai/guidelines/running-scripts.md:15` `are considered trusted`.
2. The runner resolves the name it is given against its own directory, and doesn't refuse a path that leads out of it: `scripts/run.mjs:24` `path.resolve(scriptsDir, c)`.
3. A sandboxed workspace can read the installation's `ai/` directory, so an interpreter can load a script from it: `src/sandbox/install-reads.ts:80` `(subpath (param "JANISSARY_AI_L"))`.
4. The published package includes everything under `ai/`, scripts too: `package.json:98` `"ai"`.
5. The agent lint recognizes only paths that end in `.md`: `agent-lint/src/markdown/referenced-paths.ts:39` `run.indexOf('.md', from)`.

## Existing functionality

1. The full path rule the bullet applies to a script: `ai/guidelines/task-modules.md:18` `Give the full project path in backticks wherever a file is opened`.
2. The fallback rule the bullet applies to a script: `ai/guidelines/task-modules.md:19` `A module that ships with Janissary carries its own fallback`.

## Implementation steps

1. **Add the bullet** to `ai/guidelines/task-modules.md` as the design decisions describe, following `ai/guidelines/human-writing-guidelines.md`. Build command: `$janissary/scripts/run.mjs check-diff`. Run `npm run lint:agents` as well, because the diff check selects nothing for Markdown files under `ai/`.

## Tests

None. This is a documentation-only change with no code, and files under `ai/` get no automated tests. It is checked by reading.

## Out of scope

- Any change to `ai/guidelines/running-scripts.md`, the script runner, or an agent permission file.
- Any change to the agent lint.
- The other entries in the pull request backlog: the `AGENTS.md` trigger and shared folders.

## Verification

1. Run `$janissary/scripts/run.mjs check-diff` and `npm run lint:agents`. Neither may report an error, and the agent lint may not warn about the guideline.
2. Read the bullet beside `ai/guidelines/running-scripts.md`, `ai/guidelines/shortcuts.md`, and `scripts/run.mjs`. A statement that differs from them, or one that calls a module's script trusted or approved in advance, means the bullet is wrong.
