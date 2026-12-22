### tts

Speak text or a UTF-8 text file into a WAV or MP3 file through a configured provider, and print the file's path and duration. With `--play`, the clip is also queued in the audio tab. A local tab runs on the machine running Janissary. A remote tab runs on the remote machine, in that tab's workspace, and never falls back to the local machine. A typed `tts` has no cancellation: it runs until it answers or every provider it tries fails or times out.

**Usage**

`Usage: tts text <text> [--provider <name>] [--model <id>] [--voice-name <name> | --voice-id <id>] [--format wav|mp3] [--output <path>] [--play]`

`Usage: tts file <path> [--provider <name>] [--model <id>] [--voice-name <name> | --voice-id <id>] [--format wav|mp3] [--output <path>] [--play]`

For `tts text`, the text is every word after `tts text` up to the first word that starts with `--`, with each run of whitespace collapsed to one space. Quotes are kept as typed and spoken. For `tts file`, the path is one word, resolved against the workspace, and the file must be UTF-8 text. The flags follow the text or path in any order, each at most once.

- `--provider` names the provider to use and defaults to `auto`. Names are matched case-insensitively.
- `--model` is the provider's model ID. ElevenLabs defaults to `eleven_multilingual_v2`.
- `--voice-name` takes every word up to the next word that starts with `--`, and picks the voice whose display name matches exactly, ignoring case.
- `--voice-id` passes a voice ID to the provider as typed.
- `--voice-name` and `--voice-id` can't be used together. With neither, ElevenLabs speaks in its George voice.
- `--format` is `wav` or `mp3`, matched case-insensitively. Without it, the format is `mp3` when `--output` ends in `.mp3` and `wav` otherwise.
- `--output` names the file to write, inside the workspace, ending in the format's extension. Missing directories are created and an existing file is overwritten.
- `--play` takes no value. It queues the written clip in the audio tab.

**Output**

A clip that was written prints `Wrote <absolute path> (<seconds> s).`, with the duration to two decimal places and the path on the machine that wrote it. Without `--output`, the file is `audio/tts-<YYYYMMDD-HHMMSS>.<format>` under the workspace, stamped in that machine's local time, and the `audio` directory is created when it doesn't exist. When that name is taken, `-2`, `-3`, and so on are added before the extension. Clips already under the project's own `.janissary/tts/` are kept across launches and never swept.

A workspaced tab's workspace is its clone, so it writes the default clip and every `--output` inside that clone, and the clips go with it. On this machine, the clone is removed when the last tab using it closes, and any clone still there is cleared at the next launch. A remote workspaced tab's clips go when the remote machine removes its clone at the end of the ssh session. Copy a clip out of the clone before then to keep it.

An MP3 duration counts the encoder's padding, so it can read up to about 50 ms longer than the speech. Nothing is written when the command fails.

With `--play`, the clip is queued in the audio tab the same way `play <path>` queues one, which opens the tab when it isn't open yet. If playback is refused, the refusal prints on the line after `Wrote …`.

**Errors**

Bare `tts`, and any `tts <word>` whose word is neither `text` nor `file`, print both usage lines and send nothing. Every other malformed `tts text` or `tts file` line prints only that subcommand's usage line and sends nothing. That covers a missing text or path, an unknown or repeated flag, a flag with no value, both voice flags together, a `--format` other than `wav` or `mp3`, a word after `--play`, and a second word after the file path.

`tts file` prints the refusal `file read` would print for the path, such as `Outside the workspace: <path>.`, `File not found: <path>.`, or `Not a text file: <path>.`. A file holding only whitespace prints `TTS: nothing to speak in <path>.`.

`--output` refuses before anything is sent:

- `TTS: --output must name a .<format> file.` when `--format` is given and the path ends in another extension.
- `TTS: --output must name a .wav or .mp3 file.` when there is no `--format` and the path ends in neither.
- The refusal `file write` would print for the path, such as `Outside the workspace: <path>.` or `Protected file: <path>.`, so `--output` can't name a file under `.janissary/`.

A filesystem error while writing the clip prints the reason line `file write` prints, naming the typed `--output` or the default file's path under the workspace. Examples are `The disk is full; free some space, then try again: <path>.` and, when `audio` is a regular file, `The destination already exists; choose overwrite or another name: audio/<file>.`.

These lines report a provider that can't be used, and nothing is sent:

- `TTS: no provider configured.` when no provider has a token.
- `TTS: no configured provider serves <format>.` when no provider with a token serves the format.
- `TTS: unknown provider "<name>" (available: auto, elevenlabs).` when the name isn't a provider.
- `TTS: provider "<name>" is not configured.` when the named provider has no token.
- `TTS: provider "<name>" does not serve <format>.` when the named provider can't produce the format.

A failed attempt prints `TTS failed (<name>): <reason>.`. When several providers are tried and all fail, the output is `TTS: every provider failed.` followed by one `- <name>: <reason>` line per attempt, in order. A reason is one of:

- `timed out after 300 s`, since each attempt may take five minutes.
- `invalid response`, which also covers a clip that measures zero seconds.
- The first line of a network error.
- ElevenLabs' own `<code>: <message>`, or `HTTP <status> <status text>` when it gives none.
- `no voice named "<name>"` or `voice name "<name>" matches <n> voices; use --voice-id` from `--voice-name`.
- `invalid voice id "<id>"` for a voice ID of `.` or `..`.
- `provider failed: <first line>` when a provider plugin breaks.
- `requires provider API <n>` when a provider expects another provider API version.

On a remote tab, `--play` prints `TTS: --play is not available in a remote tab.` and sends nothing. `Remote connection unavailable.` appears when the tab has no live connection or its workspace is still being prepared. A connection that drops or stops answering prints `The remote connection ended.` or `The remote machine did not answer in time.`. A remote speech request may take ten minutes before it times out. Anything the remote side answers prints unchanged.

**Providers**

ElevenLabs is the only provider, and it serves both `wav` and `mp3`. `auto` uses the first provider, in order, that has a token and serves the format, and falls back to the next one when an attempt fails, printing only the eventual result. An explicit `--provider` uses only that provider and never falls back.

A provider that breaks is disabled until Janissary restarts. The TTS providers are tracked apart from the web providers, so a broken web provider doesn't disable a TTS one. `auto` skips a disabled provider, and an explicit `--provider` naming it prints its stored failure line without sending anything. On a local tab one notification, `TTS provider "<name>" disabled: <reason>.`, appears in the notifications tab, even when a later provider succeeds. A remote tab posts none.

**Tokens**

ElevenLabs reads its key from `elevenlabs-token`. Put the file in the project's `.janissary/` or in `~/.janissary/`; the project's file wins. A file holding only whitespace counts as absent. Token files are read once at startup, so a new file takes effect after a restart.

The speech runs in the Janissary process, which reads the key itself, so the key is never set in a workspaced shell, harness, or agent's environment. A remote tab uses its workspace's tokens, where a token forwarded from the local machine wins over a file on the remote machine.

**Agent tool**

An `ask` or `tell` agent or a subagent can speak text when its role grants `tts text` or `tts file`. The built-in `tell` role grants both, and the built-in `ask` role grants neither. A saved roles file is not migrated, so a saved role keeps the grants it lists. A tell role saved before `tts` existed, including the home `roles.json` that Janissary writes with the defaults on first use, needs `tts text` or `tts file` added to its commands. To speak, the agent puts exactly one lowercase `tts text …` or `tts file …` command inside a final fenced block whose info string is exactly `janissary`. An answer that begins a sentence with `TTS …` stays prose, and a bare `tts` line outside the block is prose that ends the turn. When the role grants neither command, a `tts` command in the block is not recognized and draws the shared correction instead of running.

````text
```janissary
tts text Welcome to the demo. --output narration/intro.wav
```
````

If a granted row is disabled or agent-off, the tool refuses with `Command is disabled: tts text.` or `Command is disabled: tts file.`. Disabling the parent `tts` row refuses both. An agent's `--play` is refused with `TTS: --play is not available to agents.` and nothing is sent. An `agent` run refuses every `tts` line.

A local tab runs the command on the machine running Janissary, in the tab's workspace. A remote tab runs it on the remote machine in that workspace, including when the tab's agent session fell back to a local one. A remote-hosted run and a subagent run it in their own workspace with that host's tokens. Cancelling the prompt or the run stops a request that runs in the same process, tries no further provider, and writes no file. A request the tab forwards to its remote machine has no cancellation on the caller's side.

**MCP tool**

A harness can speak text through the `tts` MCP tool. Set `action` to `text` and put the words in `text`, or set it to `file` and name a workspace text file in `path`. The optional `provider`, `model`, `voiceName` or `voiceId`, `format`, and `output` fields work like the typed flags. The tool never plays audio and has no `play` field, so a call that passes one is refused. On the local MCP server, paths and the default output resolve against the calling harness's workspace root, and the tool needs the calling harness's own scoped bearer. On a remote harness, the call runs on the remote host and resolves against the remote session's workspace directory. See [MCP server](/user-documentation/advanced-agents/mcp-server) for its fields, strict refusals, cancellation, and remote harnesses.

**Examples**

- `tts text Welcome to Janissary. --voice-name George --play` speaks a sentence in the George voice and plays it.
- `tts file notes/intro.txt --output narration/intro.mp3` speaks a text file into an MP3 file.
- `tts text Hi --format mp3 --output clips/hi.wav` is refused with `TTS: --output must name a .mp3 file.`.
