# Mark a run with no task file explicitly instead of by its path

**Complexity: 2/10** — ~6 added lines, 3 edited files, 2 requirements, 2 test scenarios (p=3.80)

## Goal

"The subagent prompt decides whether a run has a task file by comparing its task path with the magic string "inline", so a field typed as a path now also carries a control flag that the type doesn't show." Rewording the placeholder, or normalizing the path, would silently hand an inline subagent a line naming a file that doesn't exist. This refactor decides the question once, at launch, and carries the answer to the prompt as its own value. No prompt changes.

## Requirements

1. A run marked as having no task file gets its assignment with no path line and no note, whatever its task path says ("Rewording the placeholder for a better title at one site").
2. A run without the marker has its task path named in the prompt, even when that path reads `inline` ("a field typed as a path now also carries a control flag").

## Design decisions

- **The snapshot carries the marker.** `AgentSnapshot` gains an optional `inlineTask` that can only be `true`, with a comment saying what it means for the other fields. The snapshot already reaches the prompt, so no option has to pass through the executor and each attempt. See [Assumptions](#assumptions) 1.
- **`continueLaunch` is the only place that sets it.** It already knows whether the launch named a task, and it builds the inline snapshot itself.
- **The wire contract stays as it is.** An inline remote run never asks the remote host for a snapshot, and the decoder drops fields it doesn't know. A host therefore can't mark a task file as inline. See [Assumptions](#assumptions) 2 and 3.
- **The placeholder becomes a title again.** It moves back to `src/subagent/launch.ts` as a private constant, because nothing else needs it.

## Preserved behavior

1. An inline assignment must never gain a path line or a note. Pinned by "names no task path when the context carries the whole assignment" in `src/subagent/integration.test.ts`.
2. A task inside the workspace must never lose its relative path line. Pinned by "names a task inside the workspace by its workspace-relative path" in `src/subagent/primer.test.ts`.
3. A task outside the workspace must never lose its absolute path line or the note before it. Pinned by "says the files beside a task named by its absolute path may not open, then names the path directly above the text" in `src/subagent/primer.test.ts`.
4. The record of a run with no task file must never stop being titled `Subagent: inline`. Pinned by "uses the context as the task text with no task file and no resolution" in `src/subagent/launch.test.ts`.
5. An inline remote run must never ask the remote host for a snapshot. Pinned by "skips task resolution on a remote no-task run but still provisions and executes" in `src/subagent/launch.test.ts`.

## Assumptions

1. A run's copy of its snapshot keeps every field: `src/agent/run.ts:41` `...snapshot,`.
2. The launch builds the inline snapshot before it looks at the remote channel: `src/subagent/launch.ts:68` `if (inline) {`.
3. The decoder lists the fields it returns: `src/remote/frame/decode-agent.ts:20` `taskPath: snapshot.taskPath,`.

## Existing functionality

1. The one decision to reuse: `src/subagent/launch.ts:66` `const inline = task === undefined`.
2. The comparison to replace: `src/subagent/primer.ts:32` `task.taskPath === SUBAGENT_INLINE_TASK_PATH`.

## Implementation steps

1. **Carry the marker.** Everything lands in one commit. Build command: `$janissary/scripts/run.mjs check-diff`.
   - In `src/agent/types.ts`, add the optional marker to `AgentSnapshot`.
   - In `src/subagent/launch.ts`, set it on the inline snapshot in `continueLaunch`, and hold the title placeholder in a private constant.
   - In `src/subagent/primer.ts`, have `subagentTaskPrompt` read the marker, and delete the exported placeholder.

   An inline prompt still ends like this:

   ```text
   ... only the contents reach the caller.

   Investigate the parser
   ```

## Tests

- `src/subagent/primer.test.ts`: the exact inline prompt for a marked task whose path is not the placeholder (requirement 1). The old comparison would add a path line.
- `src/subagent/primer.test.ts`: an unmarked task whose path is `inline` is named by that path (requirement 2). The old comparison would leave the line out.
- The integration test under [Preserved behavior](#preserved-behavior) 1 runs a real launch through the run's copy of the snapshot, so it fails if the marker is not set or is lost in the copy.

## Out of scope

- How runs are titled, which `task-modules-2-title-module-runs.md` covers.
- Verbatim whitespace in the prompt tests, which has its own backlog entry.
- The wire contract, and any spec change, since the specs already describe the unchanged prompts and title.

## Verification

1. Run `$janissary/scripts/run.mjs check-diff`. It must report no error.
2. Search `src/` for `SUBAGENT_INLINE_TASK_PATH`. It must have no match. Then search `src/subagent/primer.ts` for `'inline'`, which must have no match either. A match means the prompt still depends on the placeholder.
3. In a scratch project with a `research` role, run `subagent --role research --context "Investigate the parser"` and open the run's record. It must be titled `Subagent: inline`, and its prompt must end with the assignment directly after the lead-in. A `Task (inline):` line is a failure.
