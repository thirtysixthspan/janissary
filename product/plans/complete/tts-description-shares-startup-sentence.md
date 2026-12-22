# Open the tts tool description with the shared tts startup sentence

**Complexity: 2/10** — ~3 added lines in 1 file, 6 requirements, 4 scenarios (p=4.14)

## Goal

The MCP server states the `tts` contract twice: once in the session-start instructions (`TTS_STARTUP_SENTENCE`) and again as the first line of the tool's advertised description (`TTS_DESCRIPTION`), each written by hand and worded differently. The `web` tool already avoids this by opening its description with `WEB_STARTUP_SENTENCE`. Make the `tts` description open with `TTS_STARTUP_SENTENCE` too, so an agent that defers tool descriptions and one that reads them are told the same thing, and a later change to the contract cannot update one surface and miss the other.

## Requirements

1. The first line of the `tts` tool's advertised description is exactly the tts startup sentence that ends the MCP startup instructions. From the entry: "make the tts tool description open with TTS_STARTUP_SENTENCE instead of a separately worded first line".
2. The description still says that action `file` reads a UTF-8 text file in the workspace. From the entry: "If the description should keep naming what the file action reads (a UTF-8 text file in your workspace) ... move it to the second line alongside 'It never plays audio and has no play field.'"
3. The description still says the tool has no `play` field. From the same proposal sentence.
4. The description keeps three lines and still ends with the one worked `text` call. From the entry: "Keep the worked text call as the last line."
5. The description still contains `WAV or MP3 file`, `path and duration`, and `never plays audio`. From the entry: "The tts-tool.test.ts test that checks for 'WAV or MP3 file', 'path and duration', and 'never plays audio' must still pass, so keep those phrases."
6. The MCP startup instructions are unchanged: the web sentence is next-to-last and the tts sentence is last, worded as today. From the caller: "Keep the MCP instructions' ordering (web sentence next-to-last, tts sentence last)".

## Design decisions

- `src/mcp/tts-tool.ts` imports `TTS_STARTUP_SENTENCE` from `./instructions.js` and puts it first in the `TTS_DESCRIPTION` array, exactly as `src/mcp/web-tool.ts` does with `WEB_STARTUP_SENTENCE` (Existing functionality 1).
- `TTS_STARTUP_SENTENCE` keeps its wording, because it already carries `WAV or MP3 file`, `path and duration`, and `never plays audio` (Assumptions 2), so the spec's quoted last startup sentence and the instructions tests stay valid.
- The file action's input moves to the second line, which becomes "Action `file` reads a UTF-8 text file in your workspace aloud, and the tool has no play field." The old second line's "It never plays audio" clause is dropped because the startup sentence now says it on line one.
- The startup sentence is not widened to name the UTF-8 file, because that would also lengthen the session-start instructions every harness reads, and the description is the place for per-field detail.

## Preserved behavior

1. The startup instructions still end with the web sentence and then the tts sentence; a regression would reorder or reword them. Pinned by `introduces the tts tool as the last startup sentence, after the web sentence` in `src/mcp/handler-schema.test.ts`.
2. The description's worked call stays a call the schema accepts; a regression would advertise an invalid example. Pinned by `describes a worked call the schema accepts` in `src/mcp/tts-tool.test.ts`.
3. The web description still opens with the web startup sentence. Pinned by `starts with the startup sentence and carries one worked example per action` in `src/mcp/handler-schema.test.ts`.

## Assumptions

1. `src/mcp/web-tool.ts:2` imports `import { WEB_STARTUP_SENTENCE } from './instructions.js';`, so a tool module importing from `instructions.ts` creates no cycle; `src/mcp/instructions.ts:1` imports only `../memory/tool.js`.
2. `src/mcp/instructions.ts:5` defines `TTS_STARTUP_SENTENCE` as "Use `tts` with action `text` or `file` to speak text into a WAV or MP3 file in your workspace; it answers with the written path and duration and never plays audio."
3. `src/mcp/tts-tool.test.ts:33` pins `has three description lines ending with one worked text call` with `expect(lines).toHaveLength(3)`.

## Existing functionality

1. `src/mcp/web-tool.ts:35` `export const WEB_DESCRIPTION = [ WEB_STARTUP_SENTENCE, ...` is the pattern to copy.
2. `src/mcp/handler-schema.test.ts:316` `expect(lines?.[0]).toBe(WEB_STARTUP_SENTENCE);` is the assertion to mirror for tts.

## Implementation steps

1. In `src/mcp/tts-tool.ts`, import `TTS_STARTUP_SENTENCE` from `./instructions.js`, replace the first `TTS_DESCRIPTION` line with it, and replace the second line with the file-action and no-`play` sentence from Design decisions. Build with `$janissary/scripts/run.mjs check-diff`.
2. In `src/mcp/tts-tool.test.ts`, assert the first description line equals `TTS_STARTUP_SENTENCE` and that the description names the UTF-8 text file. Build with `$janissary/scripts/run.mjs check-diff`.
3. Update `product/specs/mcp-server.md` (### The `tts` tool) to say the description opens with the tts startup sentence, as the web paragraph does, and `product/specs/tts.md` (### MCP tool) to say the same. `help/mcp.md` and `help/tts.md` do not quote the description, so they stay as they are.

## Tests

- `src/mcp/tts-tool.test.ts`: the three-line test also asserts `lines[0]` is `TTS_STARTUP_SENTENCE` (requirements 1 and 4); a new assertion that the description contains `UTF-8 text file` and `no play field` (requirements 2 and 3); the existing phrase test covers requirement 5.
- `src/mcp/handler-schema.test.ts`: unchanged instructions tests cover requirement 6.

## Out of scope

- Rewording `TTS_STARTUP_SENTENCE` or the startup instructions.
- Any change to the tts schema, validation, or executors.
- User and developer documentation under `documentation/`.

## Verification

Run `$janissary/scripts/run.mjs check-diff`. Then read `TTS_DESCRIPTION` in `src/mcp/tts-tool.ts` and confirm its first element is the imported `TTS_STARTUP_SENTENCE` constant rather than a string literal; a literal there means the two surfaces can still drift. Read the two spec paragraphs and confirm they describe the description as opening with the startup sentence.
