# Point the running scripts guideline to the rule for module scripts

**Complexity: 1/10** — ~2 added lines, 1 edited file, 3 requirements (p=3.09)

## Goal

An agent that meets any script is sent to the running scripts guideline, which covers only `scripts/` and package scripts. It doesn't mention that a task module can hold a script of its own, or that such a script is run differently. This fix adds a short pointer there, so the agent finds the rule in the task modules guideline before it runs anything.

## Requirements

1. The running scripts guideline says a task module can hold its own script (backlog entry: "It neither mentions module scripts nor links to the new rule").
2. It says to run that script by the exact command its task gives, and never through `$janissary/scripts/run.mjs` (backlog entry: "finds only the runner rule").
3. It links to the section “Running a module's script” of the task modules guideline for the rest (backlog entry: "so the link runs one way").

## Design decisions

- **Add one paragraph of two sentences and copy no other rule.** The task modules guideline stays the owner of the details, so a later change to them has one place to go. See [Assumptions](#assumptions) 1.
- **Put the paragraph last.** The paragraphs before it describe the scripts in `scripts/`: where they load from, how to test a change to one, and that they are trusted. A module's script in the middle would seem to share those rules. See [Assumptions](#assumptions) 2.
- **Say nothing about trust or approval for a module's script.** The guideline's trust statement names only `scripts/`, and it stays that way.

## Preserved behavior

None found

## Assumptions

1. The task modules guideline already holds the full rules: `ai/guidelines/task-modules.md:23` `## Running a module's script`.
2. Only the scripts in `scripts/` are called trusted: `ai/guidelines/running-scripts.md:15` `are considered trusted`.
3. The guideline table sends an agent to this file for any script: `AGENTS.md:19` `Running any script, resolving a`.

## Existing functionality

1. The rule the new paragraph points to: `ai/guidelines/task-modules.md:26` `Its trust and permissions are`, which already links back to the running scripts guideline.

## Implementation steps

1. **Add the paragraph** at the end of `ai/guidelines/running-scripts.md` as the design decisions describe, following `ai/guidelines/human-writing-guidelines.md`. Leave every present line as it is. Build command: `$janissary/scripts/run.mjs check-diff`. Run `npm run lint:agents` as well, because the diff check selects nothing for Markdown files under `ai/`.

## Tests

None. This is a documentation-only change with no code, and files under `ai/` get no automated tests. It is checked by reading.

## Out of scope

- Any change to the script runner, an agent permission file, or the sandbox.
- Any change to `ai/guidelines/task-modules.md` or the guideline table in `AGENTS.md`, which already sends an agent to the right file.
- Any change to a spec, because no application behavior changes.

## Verification

1. Run `$janissary/scripts/run.mjs check-diff` and `npm run lint:agents`. Neither may report an error, and the agent lint may not give a new warning.
2. Read the new paragraph beside the section it links to. A claim that section contradicts, a rule copied from it beyond the two the requirements name, or a statement that a module's script is trusted means the edit is wrong.
3. Follow the link and confirm it lands on “Running a module's script”. Compare the file with its previous version. Every earlier line must be unchanged.
