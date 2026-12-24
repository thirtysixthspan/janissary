# Say how a task module's script finds its own files

**Complexity: 1/10** — ~1 added line, 1 edited file, 2 requirements (p=2.80)

## Goal

The task module guideline lets a shipped module's script depend on files in its own module, and gives the script an installed fallback. It doesn't say how the script finds those files. An installed copy runs while the working directory is the user's project, so a script that opens a sibling asset by its project path fails there with a missing file, although it works in the Janissary repository. This fix adds the missing rule.

## Requirements

1. The guideline says a script finds its module's own files from its own location, and names `import.meta.url` as the way to do that in Node (backlog entry: "doesn't say how the script finds them when the installed copy runs from another project's directory").
2. The guideline says only the project files a script works on are found from the working directory, which is the user's project (calling task: "Only the project files it works on are found from the working directory").

## Design decisions

- **Add one short sentence to the bullet on a module that ships with Janissary,** right after the sentence that lets the script depend on files in its own module. That sentence raises the question, and the installed fallback in the same bullet is the case that fails. See [Assumptions](#assumptions) 1.
- **Name `import.meta.url` as an example and not as the only way.** The section also allows shell scripts, which find their own location differently.
- **State the rule here instead of linking to Running scripts.** That guideline describes the same split only for the scripts in `scripts/`, and it sends readers of a module's script back to this section. See [Assumptions](#assumptions) 2.
- **Leave the rule about full project paths alone.** It is about the paths agents open, and the new sentence is about what a script does.

## Preserved behavior

None found

## Assumptions

1. A shipped module's script may run from the installation: `ai/guidelines/task-modules.md:27` `gives a script the same`.
2. Installed scripts already act on the user's project as their working directory: `ai/guidelines/running-scripts.md:11` `The scripts load from the installation but act on your working directory`.

## Existing functionality

1. Checked-in scripts already find their own files this way: `scripts/run.mjs:11` `path.dirname(fileURLToPath(import.meta.url))`.

## Implementation steps

1. **Add the sentence** to the shipped module bullet of “Running a module's script” in `ai/guidelines/task-modules.md`, as the design decisions describe, following `ai/guidelines/human-writing-guidelines.md`. Build command: `$janissary/scripts/run.mjs check-diff`. Run `npm run lint:agents` as well, because the diff check selects nothing for Markdown files under `ai/`.

## Tests

None. This is a documentation-only change with no code, and files under `ai/` get no automated tests. It is checked by reading.

## Out of scope

- The other entry in the pull request backlog, about a project that has no copy of a guideline.
- Any change to `ai/guidelines/running-scripts.md`, the script runner, or the sandbox.
- Any change to a spec, because no application behavior changes.

## Verification

1. Run `$janissary/scripts/run.mjs check-diff` and `npm run lint:agents`. Neither may report an error, and the agent lint may not give a new warning.
2. Read “Running a module's script” beside `ai/guidelines/running-scripts.md`. The edit is incomplete if a reader could still open a module's asset from the working directory, or if the two guidelines disagree about what the working directory is.
3. Confirm that the new sentence is the only change to the guideline.
