# Text to speech

`tts` speaks text or a UTF-8 text file into a WAV or MP3 file through a configured provider and prints the file's path and duration. With `--play` it also queues the clip in the audio tab. The typed command runs on the side that owns the tab: the machine running Janissary for a local tab, and the remote machine for a remote tab. ElevenLabs is the only provider. Providers follow TTS provider API version 1.

### Command grammar

`tts text <text> [--provider <name>] [--model <id>] [--voice-name <name> | --voice-id <id>] [--format wav|mp3] [--output <path>] [--play]`

`tts file <path> [--provider <name>] [--model <id>] [--voice-name <name> | --voice-id <id>] [--format wav|mp3] [--output <path>] [--play]`

For `tts text`, the text is every whitespace-separated word after `tts text` up to the first word that starts with `--`, joined with single spaces. Quotes are kept as typed. For `tts file`, the path is exactly one word, resolved against the workspace. The flags follow the text or path in any order, each at most once.

`--provider` names the provider, matched case-insensitively, and defaults to `auto`. `--model` is passed to the provider as typed; ElevenLabs defaults to `eleven_multilingual_v2`. `--voice-name` takes every word up to the next word that starts with `--` and matches a voice's display name exactly, ignoring case. `--voice-id` passes an ID through as typed. The two voice flags exclude each other, and with neither ElevenLabs uses its George voice. `--format` is `wav` or `mp3`, matched case-insensitively. `--output` names the file to write. `--play` takes no value.

The command claims every line whose first word is `tts` in any letter case, and no line whose first word only starts with `tts`. Bare `tts`, and any `tts <word>` whose word is neither `text` nor `file`, print the `tts text` usage line followed by the `tts file` usage line and send nothing. These are `Usage: tts text <text> [--provider <name>] [--model <id>] [--voice-name <name> | --voice-id <id>] [--format wav|mp3] [--output <path>] [--play]` and `Usage: tts file <path> [--provider <name>] [--model <id>] [--voice-name <name> | --voice-id <id>] [--format wav|mp3] [--output <path>] [--play]`. Any other malformed line prints only its subcommand's usage line and sends nothing. That covers a missing text or path, a path that starts with `--`, an unknown or repeated flag, a flag with no value, both voice flags, a `--format` outside its two values, a word after `--play`, and a second word after the file path.

The commands tab has a parentless builtin `tts` row with the native `tts text` and `tts file` rows under it, each with its own Enabled and Agent access settings. Disabling `tts text` refuses only typed `tts text` lines, with `Command is disabled: tts text.`, while typed `tts file` lines keep running; disabling `tts file` is the mirror case. Disabling `tts` disables both: a typed `tts text` or `tts file` line is refused through its disabled child row and names the child, and any other `tts` line, such as bare `tts` or `tts speak x`, is refused with `Command is disabled: tts.`; see [[application-commands]].

### Completion

The command bar completes `tts` to `text` and `file`, the flags not yet used after the text or path, and the values of `--provider` and `--format`. Once either voice flag is used, neither is offered again. The `tts file` path and the `--output` value complete against the tab's workspace in a local tab and get nothing in a remote tab. The text and the `--model`, `--voice-id`, and `--voice-name` values get no candidates, and no `tts` line falls back to filesystem names. Each subcommand completes only while its commands-tab row is enabled; see [[tab-completion]] for the detail.

### Where a typed command runs

A local tab's `tts` runs on the machine running Janissary, with that machine's tokens, and reads and writes files in the tab's workspace there. A remote tab's `tts` runs on the remote machine, in that tab's workspace, with that workspace's merged tokens, and writes the clip there. It never falls back to the local machine. The remote `tts` operation arrived in remote protocol version 56. See [[remote-server]] and [[workspaced-agent]] for the remote workspace and connection.

A remote tab refuses `--play` with `TTS: --play is not available in a remote tab.` before any request is sent. A remote tab with no live connection, or whose workspace is still being prepared, prints `Remote connection unavailable.`. A connection that drops or stops answering prints `The remote connection ended.` or `The remote machine did not answer in time.`. Anything the remote side answers, a `Wrote …` line or a failure line, prints unchanged.

While it runs nothing is printed. When it finishes, the input and its output are added to the tab's transcript.

### Cancellation

A typed `tts` has no cancellation. It runs until it answers or every provider it tries fails or times out. Each provider attempt may take 300 seconds. A request sent to a remote machine waits up to ten minutes for the answer before printing `The remote machine did not answer in time.`.

### Provider selection

Provider names are matched case-insensitively, and `auto` is reserved for auto-selection. `auto`, the default, keeps the providers that have a token, then those that serve the format, then drops disabled ones, and tries them in order. When an attempt fails, it falls back to the next and prints only the eventual result. An explicit `--provider` uses only that provider and never falls back.

`auto` with no provider token prints `TTS: no provider configured.`, and with no configured provider serving the format prints `TTS: no configured provider serves <format>.`. An explicit provider is checked in this order: an unknown name prints `TTS: unknown provider "<name>" (available: auto, elevenlabs).` with the name as typed, a disabled provider prints its stored failure line, a provider with no token prints `TTS: provider "<name>" is not configured.`, and a provider that can't produce the format prints `TTS: provider "<name>" does not serve <format>.`. None of these sends anything. Providers are checked only after `--output` and the `tts file` source pass their own checks, so a refusal of either prints in place of these lines.

### Formats and durations

The format is `--format` when given. Otherwise it is `mp3` when `--output` ends in `.mp3`, in any letter case, and `wav` otherwise. ElevenLabs serves both. WAV audio is requested at 24 kHz and MP3 at 44.1 kHz and 128 kbps.

The duration is measured from the returned audio. WAV audio is measured from its header and data size. MP3 audio is measured by walking its frames, after one optional leading ID3v2 tag, and the count includes encoder padding frames, so an MP3 duration can read up to about 50 ms longer than the audible speech. Audio that can't be measured, or that measures zero seconds, fails the attempt with `invalid response`, so `auto` falls back.

### Output

A written clip prints `Wrote <absolute path> (<seconds> s).`, with the duration to two decimal places and the path on the host that wrote it.

`--output` names a file inside the workspace that ends in the format's extension. When `--format` is given and the path ends in another extension, the command prints `TTS: --output must name a .<format> file.`; when there is no `--format` and the path ends in neither `.wav` nor `.mp3`, it prints `TTS: --output must name a .wav or .mp3 file.`. The path is otherwise confined exactly as `file write` confines one, with the same refusal lines naming the typed path, so it can't name a file under `.janissary/` or `.git/`. These checks run before anything is sent. Missing directories are created and an existing file is overwritten.

Without `--output`, the file is `audio/tts-<YYYYMMDD-HHMMSS>.<format>` under the workspace, stamped in the writing host's local time, and the `audio/` directory is created when missing. When that name is taken, `-2`, `-3`, and so on are added before the extension. The name is chosen and the directory created only after the audio has been measured. Clips already written under the project's own `.janissary/tts/` are kept across launches and never swept; see [[state-directory]].

A workspaced tab's workspace is its clone, so its default clip and every `--output` are written inside that clone and are removed with it. A local clone is removed when the last tab using it closes, and any clone still present is cleared at the next launch. A remote workspaced tab's clips go when the remote server removes that clone, when its ssh session ends. See [[workspaced-agent]] for clone lifetime.

`tts file` reads the file as `file read` does and prints the same refusal lines, such as `Outside the workspace: <path>.`, `File not found: <path>.`, and `Not a text file: <path>.`. A file holding only whitespace prints `TTS: nothing to speak in <path>.`. Nothing is written when the command fails. The target is checked again after its directories are created, so a directory swapped for a link leading outside the workspace during the write is refused with `Outside the workspace: <path>.`. A filesystem error while writing prints `file write`'s reason line for the typed `--output` or the default file's workspace-relative path.

### Playback

With `--play` on a local tab, a written clip is queued in the audio tab the same way `play <path>` queues one, which opens the tab in the active tab's group when it isn't open yet (see [[audio-tab]]). A playback refusal prints on the line after the `Wrote …` line. A failed command queues nothing. A remote tab refuses `--play` before speaking, as described above.

### Failures

A failed attempt prints `TTS failed (<name>): <reason>.`. When more than one provider was tried and all failed, the output is `TTS: every provider failed.` followed by one `- <name>: <reason>` line per attempt, in order.

A reason is `timed out after 300 s`, `invalid response`, or the first line of a network error. ElevenLabs reports its own error as `<code>: <message>`, or `HTTP <status> <status text>` when the body carries none. `--voice-name` adds `no voice named "<name>"` and `voice name "<name>" matches <n> voices; use --voice-id`, and a voice ID of `.` or `..` fails with `invalid voice id "<id>"` before any speech request. A provider plugin that breaks reports `provider failed: <first line>`, and one written for another provider API version reports `requires provider API <n>`.

### Disabled providers

A provider that fails to load is disabled. A missing synthesis function reports `provider failed: module has no synthesize`. A response that contains no byte array reports `provider failed: synthesize did not return bytes`. An HTTP error during synthesis leaves the provider available for the next request.

A provider that breaks is disabled for the rest of the server process. The TTS providers have their own disabled set, apart from the web providers. `auto` skips a disabled provider, and an explicit `--provider` naming it prints its stored `TTS failed (<name>): <reason>.` line without sending anything. When every configured provider serving the format is disabled, `auto` prints those stored lines without trying any. No command re-enables a provider; a restart does.

When a local `tts` disables a provider, one `plugin-failure` notification, `TTS provider "<name>" disabled: <reason>.`, appears in the notifications tab, attributed to the tab the command ran in (see [[notifications]]), even when a later provider succeeds. A remote `tts` posts none, because the provider is disabled in the far-side process.

### Tokens

ElevenLabs reads its key from `.janissary/elevenlabs-token`, the project's own file first and `~/.janissary/` second. A file holding only whitespace counts as absent. Tokens are read once at startup, so a new file takes effect after a restart. The command runs in the Janissary process, which reads the key itself, so the key is never set in a workspaced shell, harness, or agent's environment.

On a remote tab, `tts` uses the workspace's merged tokens: a token forwarded from the local machine wins over the remote machine's own file.

### Agent tool

An ACP `ask` or `tell` session or a subagent can speak text when its role grants the native command `tts text` or `tts file`. The built-in `tell` role grants both, the built-in `ask` role grants neither, and a saved roles file is not migrated, so a saved role keeps the grants it lists. The grammar is the typed command's without `--play`, and the output is the same `Wrote <path> (<seconds> s).` line or failure line the typed command prints. [[acp]] states the exact primer an agent is given and the gate's refusal messages.

The agent asks for speech by putting exactly one `tts text` or `tts file` command inside a final fenced block whose info string is exactly `janissary`. Only a lowercase command in that block counts, so `TTS text hi` or `Tts file a.txt` is prose. A role granting neither subcommand receives no TTS tool, so a `tts` command inside that block is not a recognized command and draws the shared correction instead of ending the turn. A bare `tts` line outside the block is prose that ends the turn, whatever the role grants.

A disabled or agent-off `tts text` or `tts file` row refuses that subcommand with `Command is disabled: <row>.`, and the other subcommand still runs. Disabling the parent `tts` row refuses both, each naming its own row. An agent line carrying `--play` answers `TTS: --play is not available to agents.` and sends nothing.

A granted `tts` runs on the side that owns the tab. A local tab's agent runs it on the machine running Janissary, with that machine's tokens and the tab's workspace. A remote tab's agent runs it on the remote host in that workspace, including a local-fallback session. A remote-hosted loop and a subagent run it in their own workspace directory with that host's tokens. Cancelling the prompt or the run aborts a request that runs in the same process, tries no further provider, and writes no file; a request the tab forwards to its remote machine has no cancellation on the caller's side, and only its late result is suppressed. A subagent's local provider disable posts `TTS provider "<name>" disabled: <reason>.` attributed to the subagent's caller tab, and a remote-hosted loop's disable posts none. An `agent` run refuses every `tts` line; see [[agent-command]].

### MCP tool

A harness can speak text through the `tts` MCP tool (see [[mcp-server]]). Its `tools/list` description opens with the same sentence that ends the server's startup instructions, so the two cannot drift, and includes a worked `text` call. The advertised fields, their descriptions, and validation behavior are defined by the advertised input schema `ttsInputSchema` in `src/mcp/tts-tool.ts`. `action` is `text`, with the words in `text`, or `file`, with a workspace text file in `path`, and the optional `provider`, `model`, `voiceName` or `voiceId`, `format`, and `output` fields follow the typed command's flags. The schema is strict, so a `play` field or any other undeclared field is refused before anything runs. The tool never plays audio and never opens the audio tab, on either endpoint. The result text is the typed command's `Wrote <path> (<seconds> s).` line or failure line, and every failure or refusal is an error result.

On the local endpoint the tool needs the calling harness's scoped bearer, and a call with the server-wide token is refused with `Unauthorized`. A local caller's `path`, `output`, and default output resolve against the calling harness's workspace root, the root the `open` and `edit` tools use, or the launch directory when the caller has none. When the caller's tab is remote, the call is forwarded to that tab's remote machine and runs in the remote tab's workspace, as a typed line in a remote tab does, and never on the local machine. A call that runs on the local machine is tied to the request: an abort before or during the attempt returns `TTS call cancelled.`, tries no further provider, and writes no file. A forwarded call has no cancellation on the caller's side. A local provider disable posts `TTS provider "<name>" disabled: <reason>.`, attributed to the calling harness's tab.

A remote harness reaches the same tool on its own far-side endpoint. The call runs on the remote host with the session's workspace directory as its root and that workspace's merged tokens, and it is answered there rather than relayed, so it keeps working through a link outage. The far side checks no caller identity, as far-side `web` does, so the endpoint's shared token and a scoped bearer get the same answer. An abort before or during the attempt returns `TTS call cancelled.`, tries no further provider, and writes no file. A provider disabled during a far-side call stays disabled for the rest of that remote serving process, and no notification is posted. A delegated child running in its own run clone on the remote host writes and reads against the session workspace, not its clone. That is a deliberate ceiling; the upgrade path is to resolve the caller's run clone from its identity, as the local file tools do. A remote harness launched with `--offline` is given no MCP endpoint and therefore no `tts` tool.
