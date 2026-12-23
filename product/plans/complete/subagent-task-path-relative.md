# Name a subagent's task by a path its file commands accept

**Complexity: 5/10** — 6 requirements, 9 test scenarios, ~22 added lines across 5 edited files (p=5.27)

## Goal

"The task path a subagent's prompt now names is absolute, and every file command the subagent can use refuses an absolute path, even one inside its own workspace." A subagent that follows its prompt to a module's second file is refused with `Outside the workspace`, and can finish with part of its instructions unread. This fix makes the prompt name a task inside the run's workspace by its path relative to that workspace, which is the form the file commands take. The policy that refuses absolute paths does not change.

## Requirements

1. When the resolved task file is inside the run's workspace, the prompt's path line gives its path relative to the workspace root ("every file command the subagent can use refuses an absolute path").
2. A path built from the prompt's own path opens a module's second file through the subagent's workspace command ("None reads a module's second file with a subagent command").
3. The path is relative when the run's workspace directory is reached through a symlink ("For a named task, `taskPath` is the result of `realpathSync`").
4. On a remote run the relative path is the one worked out on the remote host ("The remote side uses the same function through `src/remote/serve-agent-resolution.ts`").
5. A task whose file is outside the workspace is still named by its absolute path. Its unreadable parts are a separate backlog entry.
6. A remote host that sends no relative path still gets a prompt, with the absolute path it resolved.

## Design decisions

- **The resolver works out the relative path.** `resolveAgentSnapshot` runs on the host that holds the files, for local and remote runs alike, so it can compare the task's real path with the workspace's real path. The launching host never resolves a remote path. See [Assumptions](#assumptions) 1 and 2.
- **The snapshot carries it as an optional field, `workspaceTaskPath`.** `taskPath` keeps its value, because run titles and records read it. The field is absent when the file is outside the workspace.
- **The remote frame carries the field without a protocol version bump.** A peer that never heard of it leaves the prompt as it is today, which is the rule earlier optional fields followed. See [Assumptions](#assumptions) 3.
- **The prompt prefers the relative path and falls back to `taskPath`.** The wording of the line does not change.

## Preserved behavior

1. The file commands refuse every absolute path and must never accept one inside the root. Pinned by "refuses an absolute path as outside the workspace" in `src/file-read/policy.test.ts`.
2. A run with no task file gets no path line, and must never gain a made-up one. Pinned by "names no task path when the context carries the whole assignment" in `src/subagent/integration.test.ts`.
3. The resolved `taskPath` stays the real absolute path, and must never become relative. Pinned by "prefers a clone task by basename over the main task" in `src/remote/serve-agent-resolution.test.ts`.

## Assumptions

1. The task path is a real path: `src/agent/task-resolution.ts:35` `realTarget = realpathSync(target)`. The workspace directory is not resolved: `src/workspace/index.ts:45` `path.join(workspaceDirectories.workspace, name)`.
2. A remote host resolves through the same function: `src/remote/serve-agent-resolution.ts:19` `resolveAgentSnapshot(frame.task, frame.skills, {`.
3. Optional fields extend the current protocol version: `src/remote/protocol.ts:311` "as optional fields, which extend this note without moving the constant".
4. The subagent's file commands take workspace-relative paths: `src/file-read/policy.ts:62` `if (path.isAbsolute(requested)) return 'Outside the workspace'`.

## Existing functionality

1. Containment of an absolute path in a root: `src/path-containment.ts:18` `export function containedAbsolute(`.
2. Decoding an optional string on the wire: `src/remote/frame/decode-agent.ts:2` `optionalNonEmptyString`.
3. The prompt's path line: `src/subagent/primer.ts:30` `Task (${task.taskPath}):`.

## Implementation steps

1. **Carry the relative path and name it.** Everything lands in one commit. Build command: `$janissary/scripts/run.mjs check-diff`.
   - Add the optional `workspaceTaskPath` to `AgentSnapshot` in `src/agent/types.ts`.
   - In `src/agent/task-resolution.ts`, have `resolveAgentSnapshot` set it when the task's real path is inside the workspace's real path.
   - In `src/remote/frame/decode-agent.ts`, decode the field, and refuse a snapshot whose value is present but not a non-empty string. Extend the protocol history comment in `src/remote/protocol.ts`.
   - In `src/subagent/primer.ts`, use the field in the path line and fall back to `taskPath`. A project module then reads `Task (ai/tasks/review/task.md):`.
   - Update the "Task prompt" section of `product/specs/subagent.md`, and say in `product/specs/remote-server.md` that the resolution reply carries the relative path.

## Tests

- `src/subagent/integration.test.ts`: a module launched by its bare name in a clone reached through a symlink is named by its relative path, and a `file read` of the second file, built from the path in the prompt, returns that file's text (requirements 1, 2 and 3).
- `src/subagent/primer.test.ts`: the exact path line with a relative path. The existing exact test covers the fallback (requirements 1, 5 and 6).
- `src/agent/task-resolution.test.ts`: a symlinked workspace gives the relative path, and an installed task gives none (requirements 3 and 5).
- `src/remote/serve-agent-resolution.test.ts`: the remote host answers with the path relative to a selected clone it reaches through a symlink (requirement 4).
- `src/remote/protocol.test.ts`: the field survives a round trip, and a value of the wrong type is refused (requirement 4).
- `src/subagent/remote.integration.test.ts`: the prompt uses the relative path the remote host sent, and the absolute path when it sent none (requirements 4 and 6).

## Out of scope

- An installed module whose files lie outside the workspace, the shared prompt template, and the inline placeholder, which have their own backlog entries.
- Run titles, which `task-modules-2-title-module-runs.md` changes.
- The ordinary agent prompt, which reads `taskPath` alone and whose agent uses native file tools.
- Any change to the file policy or the workspace runner.

## Verification

1. Run `$janissary/scripts/run.mjs check-diff`. It must report no error.
2. In a scratch project with a `research` role and a pushed `ai/tasks/demo/` holding `task.md` and `part.md`, run `subagent --role research --task demo` and open the run's record. The prompt must hold `Task (ai/tasks/demo/task.md):`, and a `file read ai/tasks/demo/part.md` step must return the part. An absolute path in the prompt, or `Outside the workspace` from the step, is a failure.
