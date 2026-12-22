# Add the `tts` ACP tool, primer, and workspace routing for granted agents

**Complexity: 6/10** — 10 requirements, 35 test scenarios across ten test files, ~90 added lines in 4 edited and 3 new files (p=6.31)

## Goal

Once subplan 15 adds `tts text` and `tts file` to the native vocabulary, a role that grants them should give its agent a working TTS tool. This subplan adds that tool. It adds a primer that tells the agent how to ask for speech, an ACP tool-table entry that owns granted `tts` lines and runs them on the workspace side, and the routing on every path that runs a workspace command. That covers the caller's `runWorkspace` for local sessions (including a local-fallback session on a remote tab and plugin-started prompts), and `runWorkspaceCommandIn` for remote-hosted loops and subagents. It mirrors the `web` agent tool. It also moves `webPrimer` out of `src/acp/tool-table.ts`, so the new entry fits under the 200-line cap. It records the tool in `product/specs/acp.md`, `product/specs/tts.md`, and the **Agent tool** section of `help/tts.md`.

This is subplan 16 of 19 decomposed from `product/plans/complete/tts-command-with-elevenlabs-provider.md`. It depends on `tts-command-elevenlabs-7-command-parser.md` (`parseTts`, `isTtsCommandLine`, `isTtsReplyLine`, `TTS_TEXT_USAGE`, `TTS_FILE_USAGE`), `tts-command-elevenlabs-9-core-run.md` (`runTts` returning a `TtsOutcome`), `tts-command-elevenlabs-12-tab-tts-service.md` (`runTtsInTab(managers, label, input, { caller, signal })`, whose required `caller` is `'user'` or `'agent'`, and the `subject` parameter of `reportProviderDisabled`), `tts-command-elevenlabs-13-typed-command-and-help.md` (creates `product/specs/tts.md`), and `tts-command-elevenlabs-15-acp-native-vocabulary.md` (`'tts text'` and `'tts file'` in `NATIVE_ACP_COMMANDS`, the `'tts'` native tool kind, and the native settings rows under `tts`). All of them must have landed before this subplan's first commit.

## Requirements

1. A granted line runs on the side that owns the tab. A local tab's agent runs it on the machine running Janissary, with that machine's tokens and the tab's workspace root. A remote tab's agent runs it on the remote host in that workspace, and that includes a local-fallback session. A remote-hosted loop and a subagent run it in their own workspace directory with that host's tokens. (Source requirement 40: "a remote tab's agent, including a local-fallback session, runs it on the remote host in that workspace; a remote-hosted loop and a subagent run it in their own workspace directory with that host's tokens".)
2. The agent asks for speech with exactly one `tts text` or `tts file` command inside a final fenced block whose info string is exactly `janissary`. Only a lowercase `tts` command counts, so `TTS text hi` or `Tts file a.txt` on a reply line is prose. (Source requirement 41: "only a lowercase `tts` command counts".)
3. The primer lists the granted subcommands with all their flags except `--play`. It says the command writes an audio file and answers with the `Wrote …` line, and it gives exactly one example. (Source requirement 41: "The primer lists the granted subcommands with their flags except `--play`, says each writes an audio file and answers with the `Wrote …` line, and gives one example.")
4. A role that grants neither subcommand gets no TTS tool and no TTS primer text, so a `tts` block in its reply is not a recognized command. (Source requirement 41: "A role granting neither subcommand receives no TTS tool, so a `tts` line stays prose.")
5. A granted agent `tts` that runs in the prompt's process is tied to that process's signal. For a local session that is the prompt's abort signal, for a remote-hosted loop the loop's controller, and for a subagent the run's abort controller. Cancelling aborts the request, tries no further provider, and writes no file. A `tts` that the caller forwards to a remote machine (a local-fallback session on a remote tab) has no cancellation on the caller's side; only its late result is suppressed. (Source requirement 42.)
6. An agent line carrying `--play` gets `TTS: --play is not available to agents.` and sends nothing. This holds on the caller side (through `runTtsInTab` with `caller: 'agent'`) and in the workspace runner. (Source requirement 35, agent half.)
7. A disabled or agent-off `tts text` or `tts file` row refuses that subcommand as an agent tool with `Command is disabled: <row>.`, and the other subcommand still runs. Disabling the parent `tts` row refuses both agent subcommands, each with its own row name (`Command is disabled: tts text.`, `Command is disabled: tts file.`), the same way disabling `web` refuses `web search`. (Source requirement 43, agent-tool half.)
8. A provider disabled during a subagent's local `tts` posts one `TTS provider "<name>" disabled: <reason>.` notification attributed to the subagent's caller tab, never the `Web provider …` wording. A remote-hosted loop's disable posts no notification. (Source requirement 29: "when the process is the local one, one notification `TTS provider "<name>" disabled: <reason>.` appears … A far-side disable posts no notification", applied to the requirement 40 paths this subplan adds.)
9. `product/specs/acp.md` adds the TTS tool beside the web tool, and `product/specs/tts.md` gains its Agent tool section. (Source requirement 52, `acp.md` part; source requirement 51, agent tool section.)
10. `help/tts.md` gains an **Agent tool** section matching the one in `help/web.md`. It covers the `tts text` and `tts file` grants, the built-in `tell` grant (and that `ask` grants neither), the lowercase fenced-block rule with one example, the disabled-row refusals, the `--play` refusal for agents, where the run happens, and cancellation. (Source requirement 50: "`help/tts.md` documents … modeled on `help/web.md`"; `help/web.md` has an **Agent tool** section, and `tts-command-elevenlabs-13-typed-command-and-help.md` leaves it out of scope.)

## Design decisions

- A new `src/tts/primer.ts` holds the TTS primer text, the same way `src/web/search/command.ts` holds `WEB_SEARCH_PRIMER` and imports `commandExample` from `../acp/command-example.js`. It exports six constants, and `ttsPrimer` joins them with `\n` as `WEB_SEARCH_PRIMER` does. See [Assumption 1](#assumptions).
  - `TTS_PRIMER_INTRO` is `To turn text into speech, put exactly one command inside a final fenced block whose info string is exactly \`janissary\`. Write the command without a \`janissary\` prefix; prose may follow the block.`
  - `TTS_TEXT_PRIMER_LINE` is `tts text <text> [--provider <name>] [--model <id>] [--voice-name <name> | --voice-id <id>] [--format wav|mp3] [--output <path>]`.
  - `TTS_FILE_PRIMER_LINE` is `tts file <path> [--provider <name>] [--model <id>] [--voice-name <name> | --voice-id <id>] [--format wav|mp3] [--output <path>]`.
  - `TTS_PRIMER_RESULT` is `The command writes an audio file and answers with one line: \`Wrote <path> (<seconds> s).\``
  - `TTS_TEXT_EXAMPLE` is `commandExample('tts text Welcome to the demo. --output narration/intro.wav')`.
  - `TTS_FILE_EXAMPLE` is `commandExample('tts file notes/intro.txt --output narration/intro.wav')`.
- The two grammar lines are written as literals rather than computed from the usage constants. A test pins each to its usage line with the leading `Usage: ` and the trailing ` [--play]` removed, so the primer cannot drift from the parser.
- A new `src/acp/tool-primers.ts` exports `webPrimer(allowed)` and `ttsPrimer(allowed)`. `webPrimer` moves there from `src/acp/tool-table.ts` with an unchanged body, and `tool-table.ts` drops its `WEB_SEARCH_PRIMER` and `WEB_FETCH_PRIMER` imports. `ttsPrimer(allowed)` returns `''` when `allowed` holds neither `tts text` nor `tts file`; the entry's primer is computed even when the owner is filtered out, so it must not throw. Otherwise it returns the lines in this order, joined with `\n`: the intro, `TTS_TEXT_PRIMER_LINE` when `tts text` is granted, `TTS_FILE_PRIMER_LINE` when `tts file` is granted, the result sentence, `Example:`, and then `TTS_TEXT_EXAMPLE` when `tts text` is granted or `TTS_FILE_EXAMPLE` otherwise. There is exactly one example, and it is always for a granted subcommand. See [Assumption 2](#assumptions).
- In `src/acp/tool-table.ts`, the `ownedTools` array gains an entry immediately after the `web` entry and before `subagent`: `owner: 'tts'`, with a tool of `primer: ttsPrimer(allowed)`, `match: (command) => nativeCommandTool(command) === 'tts'`, `isCommandLine: isTtsReplyLine` (imported from `../tts/command.js`), and `runsOn: 'workspace'`. The closing owner filter drops the entry when neither subcommand is granted, so `toolExtractor` reports a `tts` block as a whole-reply mistake. In this file the change adds two import lines and the nine-line entry and removes the six-line `webPrimer`, taking it from 191 to about 196 code lines, under the 200 cap. See [Assumption 3](#assumptions).
- `gateCoreCommand` is unchanged. It resolves the native name (`tts text` or `tts file`), refuses a row whose `effectiveEnabled` or `effectiveAgentAccess` is false with `Command is disabled: <native>.`, and then checks the grant. The settings manager already folds the parent row into each child's effective values, so disabling `tts` sets both children's `effectiveEnabled` to false (requirement 7). See [Assumption 4](#assumptions) and [Assumption 5](#assumptions).
- `gateAgentCommand` is unchanged. A `tts` line in an `agent` run is neither a workspace file line nor a web line, so it goes to the caller, where `runGrantedAgentCommand` refuses it (subplan 15). `src/agent/execute.ts`'s own `runWorkspace` only reads files and is not touched. See [Assumption 6](#assumptions).
- In `runWorkspace` in `src/acp/run-prompt.ts`, a new branch sits immediately after the existing `isWebCommandLine` branch and before the file branches. When `isTtsCommandLine(normalized)` holds, it returns `runTtsInTab(managers, label, command, { caller: 'agent', signal: request.abort.signal })`, passing the raw `command` as the web branch does. `runTtsInTab` sends a remote tab's line to the remote host with no signal, and a local tab's line to `runTts` with the signal. That covers requirement 1 for local sessions and for the local-fallback session, and requirement 5's forwarded half. The `active()` guard before the branch is already in place, and so is `dropLateRejection` in the drive loop, which settles a rejection after an abort as `''`. Plugin-started prompts (`promptAcp`, `promptAcpResult`) reach this same `runWorkspace` through `AcpSessionManager` and `runCorePrompt`. The change adds two lines to `run-prompt.ts`, taking it from 165 to 167 code lines. See [Assumption 7](#assumptions), [Assumption 8](#assumptions), and [Assumption 9](#assumptions).
- A remote ACP session never calls the caller's `runWorkspace`. `runToolLoop` hands the run to the far side, and `startRemoteLoop` runs workspace steps through `runWorkspaceCommandIn(workspaceDir, command, controller.signal, { tokens })`. Requirement 1's remote-session half therefore rides on the `runWorkspaceCommandIn` branch below. See [Assumption 10](#assumptions).
- A new `src/tts/workspace-run.ts` exports `runWorkspaceTtsCommand(dir, line, signal, options)`, returning `string | Promise<string>`. `options` is `{ tokens?: ProjectTokens; fetch?: typeof fetch; reportDisabled?: (name: string, reason: string) => void }`, declared and exported in that file as `TtsWorkspaceOptions`. The function runs these steps in order:
  1. It parses with `parseTts(line)`, and if the result is `{ error }` it returns the error string synchronously.
  2. If the parsed command has `play`, it returns `TTS: --play is not available to agents.` without calling `runTts`.
  3. Otherwise it awaits `runTts(dir, parsed, { tokens: options.tokens ?? getProjectTokens(), fetch: options.fetch ?? globalThis.fetch, signal, reportDisabled })` and returns the outcome's `text`. `reportDisabled` is included only when given.

  `runTts` reads the `tts file` text itself through `ttsText`, as subplan 9 settles, so this module never reads the file. A rejection from `runTts`, such as an abort, propagates unchanged, as `runWorkspaceWebCommand` lets `webSearch` reject. The module imports only `../project/tokens.js`, `./command.js`, and `./run.js`, never `Managers`, because the far-side `serve-acp-loop.ts` loads it. See [Assumption 11](#assumptions).
- `runWorkspaceCommandIn` in `src/acp/workspace-runner.ts` gains a branch immediately after the web branch: `isTtsCommandLine(normalized)` returns `runWorkspaceTtsCommand(dir, normalized, signal, { tokens: options.tokens, fetch: options.fetch, reportDisabled: options.reportTtsDisabled })`. `WorkspaceCommandOptions` gains an optional `reportTtsDisabled` with the same callback type as `reportDisabled`. The web `reportDisabled` is never handed to the TTS branch, because its callback posts the `Web provider …` wording. The change adds about five lines, taking the file from 76 to about 81 code lines. See [Assumption 12](#assumptions).
- `createSubagentAttemptHost` in `src/subagent/attempt-host.ts` adds `reportTtsDisabled: reportProviderDisabled(managers, run.caller.label, 'TTS')` to the options object it already builds, so a subagent's TTS disable is attributed to the caller tab with the TTS wording (requirement 8). The options object is renamed from `webOptions` to `workspaceOptions`. `startRemoteLoop` in `src/remote/serve-acp-loop.ts` stays as it is, passing only `{ tokens }`, so a far-side disable posts nothing. See [Assumption 13](#assumptions).
- No other dispatcher runs workspace commands. A grep for `runWorkspace:` and `runWorkspaceCommandIn` finds only `src/acp/run-prompt.ts`, `src/subagent/attempt-host.ts`, `src/remote/serve-acp-loop.ts`, and `src/agent/execute.ts` (agent-kind, file reads only). The implementer reruns that grep before landing, and any new caller must route `tts` too.
- `product/specs/acp.md` gets two edits:
  - The workspace-routing paragraph in `## Autonomous tool loop` (the one that begins "`browser …`, `question …`, and `db sqlite …` commands are caller-side") gains one sentence after its `web` sentence. A granted `tts text` or `tts file` goes to `runTtsInTab` on the tab locally with the prompt signal as an agent caller, so a local-fallback session on a remote tab runs it on the remote machine. On the far side and in a subagent it goes through `runWorkspaceCommandIn` to `runWorkspaceTtsCommand` with that workspace's tokens.
  - A new `### TTS tool` subsection follows `### Web fetch`. It states the grant and tool-inclusion rule, the exact primer text for both grants, the lowercase-only rule, the gate wording including the parent `tts` row, the routing and `--play` refusal, cancellation, and the disable notifications.
- `product/specs/tts.md` gains an `## Agent tool` section after its Tokens section and before any MCP tool section. It says the same things in the voice of `product/specs/web-search.md` § Agent tool, ending with the `agent`-run refusal that subplan 15 delivered.
- `help/tts.md` gets a new **Agent tool** section placed between **Tokens** and **Examples**, the same position it has in `help/web.md`, where it follows **Tokens**. Like the rest of the page it has no link, no `<img>` tag, and no source path or symbol. It is written in the voice of `help/web.md` **Agent tool** and has three paragraphs:
  - The first paragraph says an `ask` or `tell` agent or a subagent can speak text when its role grants `tts text` or `tts file`, that the built-in `tell` role grants both, and that the built-in `ask` role grants neither. To speak, the agent puts exactly one lowercase `tts text …` or `tts file …` command inside a final fenced block whose info string is exactly `janissary`. An answer that begins a sentence with `TTS …` stays prose, and so does a `tts` line when the role grants neither command. The paragraph is followed by the `tts text Welcome to the demo. --output narration/intro.wav` example in a `janissary` fence inside a `text` fence, as `help/web.md` shows its example.
  - The second paragraph covers refusals. A disabled or agent-off row refuses with `Command is disabled: tts text.` or `Command is disabled: tts file.`, and disabling the parent `tts` row refuses both. `--play` is refused with `TTS: --play is not available to agents.` and nothing is sent. An `agent` run refuses every `tts` line.
  - The third paragraph covers where the command runs and cancellation. A local tab runs it on the machine running Janissary in the tab's workspace. A remote tab runs it on the remote machine in that workspace, including when the tab's agent session fell back to a local one. A remote-hosted run and a subagent run it in their own workspace with that host's tokens. Cancelling the prompt or the run stops a request that runs in the same process, tries no further provider, and writes no file. A request the tab forwards to its remote machine has no cancellation on the caller's side.
- Existing tests that assert the full table for every grant are updated in this subplan so its commit builds green:
  - In `src/acp/tool-table.test.ts`, "keeps the existing table order and appends the canonical allow-list" gains `ttsPrimer(NATIVE_ACP_COMMANDS)` immediately after the web primer.
  - In the same file, "runs the file and web entries on the workspace and the others on the caller side" gains a third `'workspace'` after the web entry (ten entries).
  - In `src/subagent/attempt.test.ts`, "records a command in the feed when it starts, before a long-running command resolves" expects the options `{ reportDisabled: expect.any(Function), reportTtsDisabled: expect.any(Function) }`.
  - In `src/acp/native-commands.test.ts`, "recognizes every native command through both the name recognizer and the tool table" loses the `tts` exemption that `tts-command-elevenlabs-15-acp-native-vocabulary.md` adds. Subplan 15 widens the `database` branch condition to also accept `nativeCommandTool(name) === 'tts'`. This subplan narrows it back to exactly `nativeCommandTool(name) === 'database'`. The two `tts` names then fall to the ordinary `expect(owned).toHaveLength(1)` assertion, and the new `tts` entry is that one owner. If the exemption stayed, a missing or duplicate `tts` owner would go unnoticed.
- The vocabulary counts in `product/specs/acp.md` (36 → 38 commands, 34 → 36 `tell` grants) belong to subplan 15. This subplan's `acp.md` edits are only the routing sentence and the `### TTS tool` subsection, and they restate no count.

## Preserved behavior

1. A granted agent `web search` still runs through the tab search with the prompt signal. Regression to prevent: the new TTS branch in `runWorkspace` claiming `web` lines, or a `tts` branch placed before the web branch catching a line first. Test: `src/acp/run-prompt.test.ts` "runs a granted web search through the tab search with the prompt signal". (Source preserved behavior 8.)
2. The ACP table still builds one workspace web tool from a web search grant after the primer move. Regression to prevent: `webPrimer` losing a primer, a `tts` grant leaking into a web-only table, or the table changing order. Test: `src/acp/tool-table.test.ts` "builds one workspace web tool from a web search grant". (Source preserved behavior 9.)
3. A subagent's web provider disable keeps the web wording. Regression to prevent: the renamed options object losing `reportDisabled`, or `reportTtsDisabled` replacing it. Test: `src/subagent/attempt-host.test.ts` "attributes a web provider disable to the subagent caller".
4. The workspace runner still forwards the exact signal and injected dependencies to a web search. Regression to prevent: the new options field or branch changing what `webSearch` receives. Test: `src/acp/workspace-runner.test.ts` "normalizes search and forwards the exact signal and injected dependencies".

## Assumptions

1. The web primer is a list of lines joined with `\n` that ends in `Example:` and a `commandExample`: `src/web/search/command.ts:34` `export const WEB_SEARCH_PRIMER = [` and `src/web/search/command.ts:41` `commandExample('web search node.js permission model 2026 --results 5'),`, where `src/acp/command-example.ts:1` `export function commandExample(command: string): string {` wraps the command in a `janissary` fence.
2. `webPrimer` is a private helper at the end of the table module, which is at 191 code lines: `src/acp/tool-table.ts:154` `function webPrimer(allowed: readonly string[]): string {`.
3. The web tool entry runs on the workspace, and an entry is kept only when a granted command maps to its owner: `src/acp/tool-table.ts:95` `owner: 'web',` and `src/acp/tool-table.ts:150` `.filter(({ owner }) => allowed.some((command) => nativeCommandTool(command) === owner))`.
4. The core gate refuses a disabled or agent-off row by native name before the grant check: `src/acp/tool-table.ts:192` `if (row !== undefined && (!row.effectiveEnabled || !row.effectiveAgentAccess)) {`.
5. A child row's effective Enabled value includes its parent's: `src/native-commands/manager.ts:85` `return (value?.enabled ?? true) && (!parent || isEnabled(parent, seen));`.
6. An `agent` run sends every line except workspace file and web lines to the caller: `src/acp/tool-table.ts:205` `if (!workspaceFileCommand(input) && !isWebCommandLine(input)) return { runsOn: 'caller' };`.
7. `runWorkspace` routes web lines to the tab runner with the prompt's signal, after an active-prompt guard: `src/acp/run-prompt.ts:112` `if (!active()) throw new Error('ACP: prompt cancelled.');` and `src/acp/run-prompt.ts:114` `if (isWebCommandLine(normalized)) return runWebInTab(managers, label, command, request.abort.signal);`.
8. A workspace step's rejection after an abort settles as an empty string: `src/acp/drive-loop.ts:66` `function dropLateRejection(result: string | Promise<string>, signal: AbortSignal): string | Promise<string> {`.
9. Every local core prompt, plugin-started ones included, runs through `runCorePrompt`: `src/acp/manager.ts:150` `runCorePrompt(this.managers, label, runtime, request, attempt.nativeSettings, session,`.
10. A remote ACP session runs the loop on the far side, where workspace steps use the workspace runner with the merged tokens and the loop's controller: `src/acp/drive-loop.ts:123` `session.run(prompt, snapshot, host.runCaller, events);` and `src/remote/serve-acp-loop.ts:40` `runWorkspace: (command) => runWorkspaceCommandIn(workspaceDir, command, controller.signal, { tokens }),`.
11. The workspace web runner defaults tokens and fetch and passes the reporter only when given: `src/acp/workspace-runner.ts:35` `tokens: options.tokens ?? getProjectTokens(),` and `src/acp/workspace-runner.ts:38` `...(reportDisabled !== undefined && { reportDisabled }),`.
12. `runWorkspaceCommandIn` normalizes the line and routes web first: `src/acp/workspace-runner.ts:55` `const normalized = command.trim().replace(/^\//, '');` and `src/acp/workspace-runner.ts:56` `if (isWebCommandLine(normalized)) return runWorkspaceWebCommand(normalized, signal, options);`.
13. The subagent host runs workspace steps in its execution directory with the run's signal and a web-worded reporter: `src/subagent/attempt-host.ts:20` `const webOptions = { reportDisabled: reportProviderDisabled(managers, run.caller.label) };` and `src/subagent/attempt-host.ts:24` `return runWorkspaceCommandIn(executionDir, command, run.abortController.signal, webOptions);`.

## Existing functionality

1. The web agent tool entry and primer, the model for the TTS entry and primer: `src/acp/tool-table.ts:95` `owner: 'web',`, `src/acp/tool-table.ts:154` `function webPrimer(`, `src/web/search/command.ts:34` `export const WEB_SEARCH_PRIMER = [`.
2. Primer example fencing: `src/acp/command-example.ts:1` `export function commandExample(`.
3. Caller-side workspace routing: `src/acp/run-prompt.ts:114` `if (isWebCommandLine(normalized)) return runWebInTab(`.
4. The workspace runner's web branch, the model for `runWorkspaceTtsCommand`: `src/acp/workspace-runner.ts:30` `function runWorkspaceWebCommand(`.
5. The disabled-provider reporter with the `subject` parameter from subplan 12: `src/web/disabled-notice.ts:4` `export function reportProviderDisabled(`.
6. The gate test pattern for disabled rows: `src/acp/tool-table.test.ts` "refuses a disabled web search and an agent-inaccessible one"; the settings-to-gate integration pattern: `src/native-commands/feature.integration.test.ts` "persists Agent access off under subagent and agrees with restriction and gate".
7. The runner-routing test patterns: `src/acp/run-prompt.test.ts` `describe('runCorePrompt web routing'` (mocked tab runner, local-fallback case, aborted-prompt case) and `src/acp/workspace-runner.test.ts` `describe('runWorkspaceCommandIn web routing'` (spied core, exact options).

## Implementation steps

1. **Primer move.** Add `src/acp/tool-primers.ts` with `webPrimer` moved over unchanged and exported. In `src/acp/tool-table.ts`, import it from `./tool-primers.js`, delete the local copy, and drop the now-unused `WEB_SEARCH_PRIMER` and `WEB_FETCH_PRIMER` imports. No behavior changes. Build: `$janissary/scripts/run.mjs check-diff`, which must pass with preserved behavior 2 green.
2. **Tool and routing.** Make these changes together in one commit, because the table entry without the routing would send a granted `tts` line to `readFileInTab`:
   - Add `src/tts/primer.ts` and `ttsPrimer` in `src/acp/tool-primers.ts`.
   - Add the `tts` table entry.
   - Add the `runWorkspace` branch in `src/acp/run-prompt.ts`.
   - Add `src/tts/workspace-run.ts` and the `runWorkspaceCommandIn` branch with the `reportTtsDisabled` option.
   - Pass `reportTtsDisabled` from `src/subagent/attempt-host.ts`.
   - Update the enumerating tests listed in Design decisions and add the tests below.

   Build: `$janissary/scripts/run.mjs check-diff`.
3. **Specs and help.** Edit `product/specs/acp.md`, `product/specs/tts.md`, and `help/tts.md` as decided above, and extend the `help tts` test in `src/commands.test.ts`. Build: `$janissary/scripts/run.mjs check-diff`, which runs `src/commands.test.ts` because a help page changed.

Example agent exchange on a local tab:

````
agent reply:
```janissary
tts text Welcome to the demo. --output narration/intro.wav
```
tool result:
Wrote /home/me/project/narration/intro.wav (1.84 s).
````

Refusals the agent can receive:

```
tts text Hi --play                  → TTS: --play is not available to agents.
tts text Hi   (tts text row off)    → Command is disabled: tts text.
tts file a.txt (tts row off)        → Command is disabled: tts file.
tts text Hi   (role grants only tts file) → Command not allowed for role "<role>": tts text.
```

Primer for a role granting both subcommands (before the shared allow-list sentence):

````
To turn text into speech, put exactly one command inside a final fenced block whose info string is exactly `janissary`. Write the command without a `janissary` prefix; prose may follow the block.
tts text <text> [--provider <name>] [--model <id>] [--voice-name <name> | --voice-id <id>] [--format wav|mp3] [--output <path>]
tts file <path> [--provider <name>] [--model <id>] [--voice-name <name> | --voice-id <id>] [--format wav|mp3] [--output <path>]
The command writes an audio file and answers with one line: `Wrote <path> (<seconds> s).`
Example:
```janissary
tts text Welcome to the demo. --output narration/intro.wav
```
````

## Tests

All files are colocated in the vitest `server` project.

- `src/acp/tool-primers.test.ts` (new):
  - `ttsPrimer(['tts text', 'tts file'])` equals the primer above exactly, with exactly one `Example:` (requirement 3).
  - `ttsPrimer(['tts text'])` has the text line and the text example, and no `tts file` line (requirement 3).
  - `ttsPrimer(['tts file'])` has the file line and the file example, and no `tts text` line (requirement 3).
  - `ttsPrimer([])` and `ttsPrimer(['web search'])` are `''` (requirement 4).
  - No primer contains `--play` (requirement 3).
  - `TTS_TEXT_PRIMER_LINE` equals `TTS_TEXT_USAGE` with `Usage: ` and ` [--play]` removed, and the same holds for the file line (requirement 3).
  - `webPrimer` gives exactly `WEB_SEARCH_PRIMER`, exactly `WEB_FETCH_PRIMER`, or both joined by a blank line, for the three grants.
- `src/acp/tool-table.test.ts`:
  - The two enumerating tests are updated as decided.
  - A `tts text` grant builds one workspace tool whose primer is `ttsPrimer(['tts text'])` (requirement 3).
  - The tool's `isCommandLine` accepts `tts text hi` and `tts file a.txt` and refuses `TTS text hi`, `Tts file a.txt`, and `tts voices` (requirement 2).
  - `toolExtractor` on a table built from `['file read']` turns a `tts text hi` block into `{ kind: 'mistake', commands: 1 }`, and on a `tts text` table extracts it as a batch (requirements 2, 4).
  - `gateCommand` with grants `['tts text', 'tts file']` behaves as follows (requirement 7):
    - A disabled `tts text` row refuses `tts text hi` with `{ refusal: 'Command is disabled: tts text.', refused: 'disabled' }` and still gives `{ runsOn: 'workspace' }` for `tts file a.txt`.
    - An agent-off `tts file` row refuses that subcommand the same way.
    - A grant of only `tts file` refuses `tts text hi` with `Command not allowed for role "<role>": tts text.`.
  - "builds one workspace web tool from a web search grant" keeps passing (preserved behavior 2).
- `src/native-commands/feature.integration.test.ts`: set `tts` Enabled off through `runCommandsTopicAction`, build rows with `coreSnapshotRows(managers.nativeCommandSettings.current())`, and confirm `gateCommand` refuses `tts text hi` with `Command is disabled: tts text.` and `tts file a.txt` with `Command is disabled: tts file.` (requirement 7).
- `src/acp/run-prompt.test.ts`: add `vi.mock('../tts/tab-tts.js', …)` with a hoisted `runTtsInTab` mock beside the `runWebInTab` one, and a `describe('runCorePrompt tts routing')` modeled on the web routing block:
  - `host.runWorkspace('tts text hi')` resolves to the mock's text, and `runTtsInTab` is called with `(managers, 'shell', 'tts text hi', { caller: 'agent', signal: request.abort.signal })`, while `runWebInTab`, `readFileInTab`, and `dispatchNativeLine` are not called (requirements 1, 5, 6).
  - A local-fallback session on a remote tab (`tab: { remote: { host: 'far' } }`) routes through `runTtsInTab` (requirement 1).
  - An already-aborted prompt throws `ACP: prompt cancelled.` without calling it (requirement 5).
  - `web search x` does not call `runTtsInTab` (preserved behavior 1).
  - A disabled `tts text` row refuses through `deps.runCommand` with `Command is disabled: tts text.`, raises the `command-disabled` notification on `ranCommand`, and calls no runner (requirement 7).
  - A role granting only `file read` gets `{ kind: 'absent' }` from `deps.extractCommand('tts text hi')` (requirement 4).
  - "runs a granted web search through the tab search with the prompt signal" keeps passing (preserved behavior 1).
- `src/tts/workspace-run.test.ts` (new), mocking `./run.js` (requirements 1, 5, 6):
  - A line runs `runTts` with `(dir, parseTts(line), { tokens, fetch, signal, reportDisabled })` exactly as given, and returns the outcome's `text` for an `ok` and for a `failure` outcome.
  - With empty options it passes `getProjectTokens()` and `globalThis.fetch` and has no `reportDisabled` key.
  - `tts text hi --play` returns `TTS: --play is not available to agents.` and never calls `runTts`.
  - `tts text` and `tts speak` return `TTS_TEXT_USAGE` and `TTS_USAGE` synchronously without calling `runTts`.
  - A rejection from `runTts` propagates unchanged.
- `src/acp/workspace-runner.test.ts`, spying on `runWorkspaceTtsCommand` in `../tts/workspace-run.js` (requirements 1, 8):
  - ` /tts text hi ` reaches it as `(target, 'tts text hi', signal, { tokens, fetch, reportDisabled: reportTtsDisabled })`.
  - When only the web `reportDisabled` is given, the TTS call receives `reportDisabled: undefined`.
  - A `web search` line does not reach it, and a `tts` line does not reach `webSearch`.
  - "normalizes search and forwards the exact signal and injected dependencies" keeps passing (preserved behavior 4).
- `src/subagent/attempt-host.test.ts`, spying on `runTts` in `../tts/run.js` to call its `reportDisabled('elevenlabs', 'invalid response')` and return a failure outcome (requirements 1, 5, 8):
  - `host.runWorkspace('tts text hi')` runs in the clone directory with `run.abortController.signal`.
  - It posts exactly `plugin-failure` for `'caller'` with `TTS provider "elevenlabs" disabled: invalid response.`.
  - "attributes a web provider disable to the subagent caller" keeps passing (preserved behavior 3).
- `src/subagent/attempt.test.ts`: the updated options expectation described above.
- `src/acp/native-commands.test.ts`: "recognizes every native command through both the name recognizer and the tool table", with the `tts` exemption removed, proves `tts text` and `tts file` each have exactly one owning tool that is not the database fall-through (requirements 2, 4).
- `src/commands.test.ts`: the "prints the tts command page with its usage lines" test from `tts-command-elevenlabs-13-typed-command-and-help.md` also asserts that the page contains `**Agent tool**` before `**Examples**` and contains `TTS: --play is not available to agents.` (requirement 10). The existing page-per-row and no-link checks keep covering the page.

## Out of scope

- The MCP tool (`tts-command-elevenlabs-17-mcp-tts-tool-schema.md`, `tts-command-elevenlabs-18-mcp-local-tts-executor.md`, `tts-command-elevenlabs-19-mcp-tts-registration.md`).
- The `--play` refusal logic inside `runTtsInTab` and its remote routing, delivered by `tts-command-elevenlabs-12-tab-tts-service.md`. This subplan only passes `caller: 'agent'` and the signal.
- The `agent`-run refusal in `runGrantedAgentCommand`, delivered by `tts-command-elevenlabs-15-acp-native-vocabulary.md`.
- Granting `tts` to the built-in `ask` role, and migrating saved roles files.
- A caller-side cancel message for a forwarded remote `speak` request.

## Verification

1. Run `$janissary/scripts/run.mjs check-diff` and confirm it passes.
2. With a real ElevenLabs key configured, in a fresh scratch project with no saved roles file, run `tell Narrate the sentence "Welcome to the demo." into a WAV file.` in a local tab. Expect the agent's tool step to show a `tts text …` command and a `Wrote <project>/.janissary/tts/tts-<timestamp>.wav (<n> s).` result (or the `--output` path it chose), and the file to be present. Failure looks like a `Command not allowed` refusal, a correction for an unrecognized command block, a `Usage: file read …` result, or no file.
3. Cancel a `tell` prompt while its `tts` step is still running. Expect no new file under `.janissary/tts/` from that step and no further provider attempt in the transcript.
4. In the commands tab, turn off Agent access on `tts text` and repeat step 2. Expect the tool result `Command is disabled: tts text.` and a command-disabled notification. Turn it back on.
5. Run `ask Narrate the sentence "Hi" into a WAV file.` with the default `ask` role. Expect no `tts` tool step and no file, because `ask` grants neither subcommand.
6. Type `help tts` and read the **Agent tool** section beside `help web`'s. Confirm it sits between **Tokens** and **Examples** and names both grants, the `tell` default, the `--play` refusal line exactly, and the local, remote, fallback, remote-hosted, and subagent run locations. A missing item, a link, or a source path is a failure.
