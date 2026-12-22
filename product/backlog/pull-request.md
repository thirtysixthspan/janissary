<!-- This file is for maintaining work items tied to a pull request and lives on a pull request's own branch while that pull request is open. It should be empty on master, holding no more than this comment and the heading. -->

# pull-request

* Plan fidelity: the tts help page sends readers to the MCP server user guide for the tts tool's fields, strict refusals, cancellation, and remote harnesses, but that guide says nothing about tts, so the MCP tool's refusal and cancellation lines are documented nowhere in the app.

Existing Issue: The MCP tool section of the tts help page ends by pointing to the MCP server user guide "for its fields, strict refusals, cancellation, and remote harnesses", yet that guide never mentions tts and neither help page lists `text must be a non-empty string for action text.`, `path must be a non-empty string for action file.`, `Pass voiceName or voiceId, not both.`, `Unauthorized`, or `TTS call cancelled.`, which leaves plan requirement 50's MCP tool coverage incomplete. Severity: 3/10

Existing Risk: 3/10 - A user or agent who follows the help page's pointer to learn why a tts MCP call was refused or cancelled finds no tts content at all, and in-app help never shows those exact lines.

Proposal Risk: 1/10 - Adding the lines to the help page and narrowing its cross-reference is a text-only change with no code path.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2674 "the tts help page points to the MCP server user guide for the tts tool's refusals and cancellation, but that guide has no tts content". In help/tts.md's MCP tool section, list the refusal lines `text must be a non-empty string for action text.`, `path must be a non-empty string for action file.`, `Pass voiceName or voiceId, not both.`, and `Unauthorized` for the server-wide bearer, say that an abort before or during a call that runs in the receiving process answers `TTS call cancelled.` and writes no file while a forwarded call has no caller-side cancellation, and reword the closing cross-reference so it no longer promises tts details the MCP server guide lacks, taking the wording from product/specs/tts.md's MCP tool section and src/mcp/tts-tool.ts and src/mcp/tts-executor.ts. Because the repair task may not edit documentation/, file the missing tts section of documentation/user-documentation/advanced-agents/mcp-server.md as a new entry in product/backlog/documentation.md instead.


* Plan fidelity: the tts spec and help page say each provider attempt may take 300 seconds, but the deadline is armed per HTTP request, so a `--voice-name` attempt can run far longer than 300 seconds.

Existing Issue: The Cancellation section of the tts spec says "Each provider attempt may take 300 seconds" and the help page says `timed out after 300 s` appears "since each attempt may take five minutes", while the ElevenLabs request helper arms a fresh 300-second deadline on every HTTP request and a `--voice-name` attempt makes up to fifty voice-page requests before the convert request, as the plan's design decision of a 300-second timeout per TTS request intends. Severity: 2/10

Existing Risk: 3/10 - A reader who sizes waits or remote timeouts from the documented 300-second attempt bound is wrong for a voice-name attempt, which can also outlast the ten-minute remote request deadline that plan requirement 38 assumes a single render fits inside.

Proposal Risk: 1/10 - Rewording the spec and help sentences to describe a per-request deadline changes only text and matches the code and the plan's design decision.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2674 "the tts spec and help page bound a provider attempt at 300 seconds, but the 300-second deadline is per HTTP request and a voice-name attempt makes several requests". In product/specs/tts.md's Cancellation section and in help/tts.md's failure list, say that each request to the provider may take 300 seconds and that a `--voice-name` lookup adds voice-list requests before the speech request, each with its own deadline, citing `TTS_PROVIDER_TIMEOUT_MS` in src/tts/providers/contract.ts, `elevenlabsRequest` in src/tts/providers/elevenlabs-request.ts, and `MAX_VOICE_PAGES` in src/tts/providers/elevenlabs-voices.ts; keep the per-request deadline in code, since the plan chose it.


* Technical debt: the native command policy tests add two adjacent tts describes whose parent-disabled cases overlap, with the second repeating the first's stronger assertions as weaker defined-checks.

Existing Issue: The native command policy tests add a `tts rows` describe and, right after it, a `tts row` describe whose first case disables the `tts` parent and checks `tts text hi` and `tts file a.txt` only with `toBeDefined()`, repeating what the third `tts rows` case already pins by exact command name. Severity: 2/10

Existing Risk: 2/10 - The duplicate case adds no coverage and its weaker assertions invite a future edit to one copy but not the other, so the two describes can drift apart.

Proposal Risk: 1/10 - Merging the two describes in one test file while keeping every distinct assertion changes no production code and loses no coverage.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2674 "two adjacent tts describes in the native command policy tests overlap, the second repeating the parent-disabled case with weaker defined-checks". In src/native-commands/policy.test.ts, fold the `tts row` describe into the `tts rows` describe: drop its parent-disabled case after moving its `TTS TEXT hi` letter-case check into the existing parent-disabled case as an exact `?.name` assertion, and keep the "allows a typed tts line with its default setting" and "keeps the tts and web rows apart" cases unchanged.
