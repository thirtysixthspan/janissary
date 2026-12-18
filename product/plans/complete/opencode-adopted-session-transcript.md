# Follow a delegated OpenCode child's pre-created session in its transcript

**Complexity: 5/10** — 10 production files touched by a threaded optional argument, 5 requirements, 7 test scenarios (p=5.39)

## Goal

A delegated OpenCode child launched with a model never gets a session transcript. After two minutes the notifications feed reports `no harness transcript found` for it, and `harness transcript` has nothing to open. Janissary creates that child's session through the OpenCode API before its TUI spawns, then launches the TUI attached to it with `-s <id>`. The transcript reader only accepts sessions created at or after the spawn instant, so the session the child actually uses is always too old. The fix hands the known session id to the transcript reader, so it follows that session no matter when it was created. The same gap exists on a remote host's delegated children, and the fix covers both paths.

## Requirements

1. A local delegated OpenCode child whose session was created before its TUI spawned collects that session's turns into its transcript. ("no harness transcript found reported for opencode")
2. A remote delegated OpenCode child whose session was created before its TUI spawned relays that session's turns to the near side's transcript, the same as requirement 1.
3. When the reader knows the tab's session id, it follows that session only. A newer top-level session in the same directory is not adopted in its place.
4. When the reader knows the tab's session id but the database has no row for it yet, the tab stays unresolved and keeps retrying until the existing resolution deadline. It does not fall back to discovering another session.
5. Subagent sessions whose parent is the adopted session are still discovered and labeled, as for a discovered session.

## Design decisions

- Thread the session id the launch already holds (`openCodeSessionId` locally, `sessionId` on the remote host) into the transcript source, instead of widening the time window the poller accepts. A window would still miss a slow spawn (a `-b` launch starts a browser between session creation and spawn) and could adopt a sibling's session.
- The id is an optional trailing argument all the way down: `createTranscriptSource`, `OpencodeTranscriptSource`, and `OpencodePoller`. Claude and Codex sources ignore it, so their construction is unchanged.
- `OpencodePoller.resolve` looks the known id up by primary key in the layout's session table and adopts it only if the row exists. With no id, it keeps today's directory-and-time query.
- The remote `followTranscript` callback gains an optional fourth `sessionId` parameter. The ordinary (non-delegated) spawn-frame follow in `src/remote/serve.ts` passes none.

## Preserved behavior

1. A tab with no known session id still resolves the newest top-level session in its directory created at or after spawn, and never an earlier one. Pinned by `src/harness/transcript/opencode.test.ts` "discovers a late database and child without replaying tied rows in the v2 schema".
2. The workspace-private OpenCode data home still wins over the ambient one. Pinned by `src/harness/transcript/sources.test.ts` "prefers workspace-private storage over a competing ambient data home".
3. A remote delegated Claude child is still followed with `(id, harness, dir)` from its run clone. Pinned by `src/remote/serve-mcp.test.ts` "follows the delegated child transcript from its run clone and forgets it when the child finishes".
4. A fatal OpenCode query error still reports once without resolving. Pinned by `src/harness/transcript/opencode.test.ts` "reports a broken v2 message query without resolving the source".

## Assumptions

1. The local session is created before the observers stamp spawn time: `src/harness/tab-spawn.ts:143` "`const sessionId = await this.createdSessionId(options);`" runs before `finishSpawn`, which calls `harnessRuntime`, which calls `createTranscriptSource(name, cwd, Date.now(), workspaceDir)` at `src/harness/observers.ts:68`.
2. The poller filters out earlier sessions: `src/harness/transcript/opencode-poll.ts:84` "`WHERE directory = ? AND time_created >= ?`".
3. The remote host creates the session the same way before spawning: `src/remote/serve-delegation-launch.ts:144` "`const sessionId = await createOpenCodeSessionIf(`", then follows at line 176 "`this.options.followTranscript?.(processId, harness, directory);`".
4. OpenCode 2.6.4 keeps the adopted session's id when the TUI is started with `-s <id>` ("Session ID to continue, or to create if it does not exist"), and writes its turns to `session_message` under that id. Observed in replication.

## Existing functionality

1. `HarnessObserverOptions` at `src/harness/observers.ts:31` carries per-tab launch facts into `harnessRuntime`; it gains the session id.
2. `discoverDescendants` at `src/harness/transcript/opencode-db.ts:19` already walks child sessions from `this.sessions`, so an adopted root gets subagent discovery for free.
3. `RemoteTranscriptFollow.follow` at `src/remote/serve-transcript.ts:20` builds the far side's source; it gains the optional id.

## Implementation steps

Land in one commit; each step keeps `$janissary/scripts/run.mjs check-diff` green.

1. `OpencodePoller` (`src/harness/transcript/opencode-poll.ts`) takes an optional `sessionId` constructor argument. `resolve` checks for that id by primary key when it is set and keeps the directory-and-time query otherwise. `OpencodeTranscriptSource` (`opencode.ts`) takes it as a trailing optional argument and passes it through. Add the regression tests in `opencode.test.ts`.
2. `createTranscriptSource` (`sources.ts`) takes a trailing optional `sessionId` and passes it to the OpenCode source only.
3. `HarnessObserverOptions` gains an optional `sessionId`. `harnessRuntime` passes it to `createTranscriptSource`. `TabSpawner.finishSpawn` (`tab-spawn.ts`) passes `options.openCodeSessionId`. Add the observer test.
4. `RemoteTranscriptFollow.follow` gains an optional `sessionId`. The `followTranscript` option type gains it in `serve-delegation-launch.ts`, `serve-delegation.ts`, and `serve-provision.ts`, and `serve.ts` forwards it. `serve-delegation-launch.ts` passes the created `sessionId`. Add the remote test.

## Tests

- `src/harness/transcript/opencode.test.ts`: requirement 1, a v2 session created before `spawnedAt` with its id given resolves and returns its user and assistant turns (the regression test; without the fix it returns `[]` and stays unresolved). Requirement 3, with the id given and a newer top-level session in the same directory, only the known session's turns are returned. Requirement 4, with an id absent from the database, the poll returns `[]` and stays unresolved. Requirement 5, a child of the adopted session is labeled as a subagent.
- `src/harness/transcript/sources.test.ts`: `createTranscriptSource('opencode', …, sessionId)` reads a pre-spawn session from the workspace data home.
- `src/harness/observers.test.ts`: `harnessRuntime` forwards `sessionId` to `createTranscriptSource`.
- `src/remote/serve-mcp.test.ts`: requirement 2, a remote OpenCode child launched with a model is followed with the created session id.

## Out of scope

- The two-minute resolution deadline for a tab whose user never submits a first prompt. The spec defines that behavior.
- Interactive (non-delegated) OpenCode launches, which never pre-create a session.

## Verification

Run `$janissary/scripts/run.mjs check-diff`. Then rerun the real-binary replication: create a session with `opencode api --standalone session.create` in a scratch data home under `./temp/`, record a spawn instant after it, run one turn with `opencode run --standalone -s <id>`, and poll `OpencodeTranscriptSource` with that spawn instant and the session id. Expect `user: …` and `assistant: pong` and `resolved: true`. Before the fix the same poll returns `[]` and `resolved: false`.

Live end-to-end check: not possible. The faulty path runs only when an agent issues an MCP `harness launch` of an OpenCode child with a model, and a scratch instance's isolated HOME holds no harness credentials for an agent to issue one deterministically.
