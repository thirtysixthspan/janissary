# Add the pure `tts` command parser and usage lines

**Complexity: 5/10** — ~140 added lines in one new module, 10 requirements, 34 test scenarios, 0 edited files (p=5.71)

## Goal

Every `tts` surface — the typed command, the remote operation, the ACP tool, and the MCP tool — shares one parsed command shape. This subplan adds the pure parser for `tts text <text>` and `tts file <path>` with their flags, the two usage lines, and the line predicates the command registry and the ACP tool use, following the `web search` query grammar. It performs no I/O and registers nothing, so no user-visible behavior changes yet.

This is subplan 7 of 19 decomposed from `product/plans/complete/tts-command-with-elevenlabs-provider.md`. It depends on `tts-command-elevenlabs-1-token-and-provider-contract.md`, which adds `TtsFormat` and `TTS_FORMATS` in `src/tts/format.ts` and `TtsVoice` in `src/tts/providers/contract.ts`; that subplan must land first or this one does not compile.

## Requirements

1. `tts text <text>` speaks the given text. The text is every word after `tts text` up to the first whitespace-separated word that starts with `--`, joined with single spaces, so it is trimmed with each run of whitespace collapsed to one space; quotes and letter case are kept as typed, and a word starting with a single `-` is a text word. (Source requirement 1: "The text is everything after `tts text` up to the first whitespace-separated word that starts with `--`, trimmed, with each run of whitespace collapsed to one space; quotes are kept as typed.")
2. `tts file <path>` speaks the contents of a UTF-8 text file; the path is the single word after `tts file`, kept as typed. This subplan only captures the path; reading the file is in `tts-command-elevenlabs-9-core-run.md`. (Source requirement 2.)
3. Both subcommands accept the optional flags `--provider <name>`, `--model <id>`, `--voice-name <name>`, `--voice-id <id>`, `--format <wav|mp3>`, `--output <path>`, and `--play`, after the text or path, in any order. `--play` takes no value. (Source requirement 4.)
4. The value of `--voice-name` is every word after the flag up to the next word that starts with `--`, joined by single spaces, so `--voice-name Brian Cox` gives `Brian Cox`. Every other valued flag takes exactly one word. (Source requirement 5.)
5. `--voice-name` and `--voice-id` together are malformed. (Source requirement 6: "mutually exclusive".)
6. These return that subcommand's usage line as the error: `tts text` with no text, `tts file` with no path, an unknown flag, a repeated flag (any of the seven, `--play` included), a valued flag with no value (end of line or a following `--` word), a `--format` other than `wav` or `mp3` matched case-insensitively, both voice flags, and a word after the flags that is not a flag's value (including a word after `--play`, and a second word after a `tts file` path). (Source requirement 7.)
7. Bare `tts`, and any `tts <word>` whose word is neither `text` nor `file`, return the `tts text` usage line followed by the `tts file` usage line, joined by one newline. (Source requirement 8.)
8. The usage lines are exactly `Usage: tts text <text> [--provider <name>] [--model <id>] [--voice-name <name> | --voice-id <id>] [--format wav|mp3] [--output <path>] [--play]` and `Usage: tts file <path> [--provider <name>] [--model <id>] [--voice-name <name> | --voice-id <id>] [--format wav|mp3] [--output <path>] [--play]`. (Source requirement 8: "Settled wording.")
9. `isTtsCommandLine(line)` is true for a line whose first word is `tts` in any letter case, alone or followed by whitespace, and false otherwise (`ttsx`, `text`). It is the registry's `match` and the agent refusal's predicate. (Source implementation step 6: "`match` on a first word of `tts`"; source requirement 56's refusal.)
10. `isTtsReplyLine(line)` is true only for a lowercase `tts text` or `tts file` line, with any run of whitespace between the two words, alone or followed by whitespace; `TTS text hi`, bare `tts`, `tts texts`, and `tts voices` are false. (Source requirement 41: "only a lowercase `tts` command counts"; source implementation step 4: "`isTtsReplyLine` for lowercase `tts text` or `tts file` lines".)

## Design decisions

- One new module, `src/tts/command.ts`, holds everything below; it is estimated at about 140 code lines, under the 200-line `max-lines` cap, so no extraction is planned. It imports `TtsFormat` and `TTS_FORMATS` from `./format.js`, `TtsVoice` from `./providers/contract.js`, and `flagValue` from `../web/flag-scan.js`; none of those imports `src/tts/command.ts`, so `import-x/no-cycle` is satisfied.
- `TtsCommand` is a source part, `{ kind: 'text'; text: string }` or `{ kind: 'file'; path: string }`, intersected with options `provider: string`, optional `model: string`, optional `voice: TtsVoice`, optional `format: TtsFormat`, optional `output: string`, and `play: boolean`. Optional fields that were not given are omitted from the object, never present with the value `undefined`, so the shape is plain JSON that the remote validator in `tts-command-elevenlabs-11-remote-tts-operation.md` and the MCP mapping in `tts-command-elevenlabs-17-mcp-tts-tool-schema.md` see the same way, and `format` stays absent when `--format` was not given so the inference in `tts-command-elevenlabs-8-output-path.md` can tell the difference. (Architecture principle 4: parse pure.)
- The module also exports `TTS_TEXT_USAGE`, `TTS_FILE_USAGE`, `TTS_USAGE` (text line, newline, file line), `TTS_DEFAULT_PROVIDER = 'auto'`, `parseTts(input): TtsCommand | { error: string }`, `isTtsCommandLine(line)`, and `isTtsReplyLine(line)`. These names and shapes are consumed by subplans 8, 9, 11 to 13, and 15 to 18; do not rename them.
- `parseTts` splits the trimmed input on `/\s+/` as `parseWebSearch` does. The command word and the subcommand are matched case-insensitively; a first word other than `tts` (including the empty input), a missing subcommand, or a subcommand other than `text` or `file` returns `{ error: TTS_USAGE }`. Every later error returns that subcommand's usage line. See [Assumption 1](#assumptions) and [Assumption 2](#assumptions).
- For `text`, the text is the words before the first word starting with `--`, found the way `parseWebSearch` finds `flagStart`; an empty text returns `TTS_TEXT_USAGE`. For `file`, the path is the first word after `file`; a missing path or one starting with `--` returns `TTS_FILE_USAGE`, and the flag scan starts at the word after the path, so a second non-flag word is malformed. See [Assumption 3](#assumptions).
- Flags are matched exactly (lowercase), as `web search` flags are. Values are kept as typed, except `--format`, whose value is lowercased and must be a member of `TTS_FORMATS`; the stored `format` is lowercase. `--provider` keeps the typed case because resolution in `tts-command-elevenlabs-5-provider-resolution.md` matches case-insensitively and echoes the typed name in its unknown-provider line. See [Assumption 4](#assumptions).
- The flag words are scanned by a local loop in `src/tts/command.ts`, keeping `scanFlagArguments`'s contract that any word where a flag is expected that does not start with `--` is malformed. The one-word flags (`--provider`, `--model`, `--voice-id`, `--format`, `--output`) take their value through `flagValue` and consume two words; `--play` consumes one word and sets `play: true`; `--voice-name` consumes itself plus every following word up to the next word starting with `--` or the end, and needs at least one. `scanFlagArguments` is not reused because its callback receives only the next word, so it cannot consume a multi-word value. See [Assumption 5](#assumptions) and [Assumption 6](#assumptions).
- Each flag may appear once; seeing a flag a second time is malformed, as the web scanners refuse an already-set field. A `--voice-id` value becomes `voice: { id }` and a `--voice-name` value becomes `voice: { name }`; seeing the second voice flag after the first is malformed whichever comes first.
- Defaults: `provider` is `TTS_DEFAULT_PROVIDER` when `--provider` is absent, and `play` is `false` when `--play` is absent.
- `isTtsCommandLine(line)` tests `/^tts(\s|$)/i`, the same form as `isWebCommandLine`. `isTtsReplyLine(line)` tests `/^tts\s+(text|file)(\s|$)/` without the `i` flag, the same form as `isWebSearchReplyLine`. Neither trims its input, matching the web predicates. See [Assumption 7](#assumptions) and [Assumption 8](#assumptions).

## Preserved behavior

None found. This subplan adds new files and edits no existing file.

## Assumptions

1. `parseWebSearch` splits the trimmed input on whitespace and matches the command and subcommand case-insensitively, returning the usage line otherwise: `src/web/search/command.ts:97` `const [command, subcommand, ...rest] = input.trim().split(/\s+/);` and `src/web/search/command.ts:98` `if (command.toLowerCase() !== 'web' || subcommand?.toLowerCase() !== 'search') return { error: WEB_SEARCH_USAGE };`.
2. The web parser's tests pin case-insensitive command matching with the query case kept: `src/web/search/command.test.ts:69` `it('parses the typed form case-insensitively and keeps the query case', () => {`.
3. The web query is the words before the first `--` word, joined with single spaces, and a single-dash word is a query word: `src/web/search/command.ts:99` `const flagStart = rest.findIndex((token) => token.startsWith('--'));`, with the single-dash case pinned at `src/web/search/command.test.ts:65` `it('treats a single-dash token as a query word', () => {`.
4. A web enum flag lowercases its value before checking, and a repeated flag is refused by checking the field is unset: `src/web/search/command.ts:63` `const depth = flagValue(value)?.toLowerCase();` followed by `|| scanned.depth !== undefined) return undefined;`.
5. `flagValue` refuses a missing value or one starting with `--`: `src/web/flag-scan.ts:2` `if (value === undefined || value.startsWith('--')) return undefined;`.
6. `scanFlagArguments` refuses a non-flag word where a flag is expected and passes its callback only the next word: `src/web/flag-scan.ts:14` `if (!word.startsWith('--')) return undefined;` and `src/web/flag-scan.ts:15` `const consumed = scanFlag(scanned, word, words[index + 1]);`.
7. The web command-line predicate is case-insensitive and is the registry `match`: `src/web/command-line.ts:5` `return /^web(\s|$)/i.test(line);`, used at `src/commands/web.ts:8` `match: isWebCommandLine,` and in the agent refusal at `src/agent/command-tools.ts:30` `|| isWebCommandLine(input)`.
8. The web reply-line predicate is case-sensitive and is the ACP tool's `isCommandLine`: `src/web/search/command.ts:114` `return /^web\s+search(\s|$)/.test(line);`, used at `src/acp/tool-table.ts:99` `isCommandLine: (line) => isWebSearchReplyLine(line) || isWebFetchReplyLine(line),`.

## Existing functionality

1. The `web search` query and flag grammar, the model for `tts text`: `src/web/search/command.ts:96` `export function parseWebSearch(`.
2. One-word flag value checking, reused for the five one-word flags: `src/web/flag-scan.ts:1` `export function flagValue(`.
3. The flag-loop contract the local scanner keeps: `src/web/flag-scan.ts:6` `export function scanFlagArguments<T>(`.
4. The line predicate forms to copy: `src/web/command-line.ts:4` `export function isWebCommandLine(`, `src/web/search/command.ts:113` `export function isWebSearchReplyLine(`.
5. The web parser's test file, the model for the new test's structure (exact usage-line test, reply-line accept and refuse groups): `src/web/search/command.test.ts:170` `describe('WEB_SEARCH_USAGE', () => {`.

## Implementation steps

1. **Parser.** Add `src/tts/command.ts` with the type, constants, `parseTts`, and the two predicates described above, and `src/tts/command.test.ts`. No existing file changes. Build: `$janissary/scripts/run.mjs check-diff`, which must pass on this commit alone with subplan 1 already landed.

Example parses (from tests):

```
tts text  Welcome to   "Janissary". --voice-name Brian Cox --play
→ { kind: 'text', text: 'Welcome to "Janissary".', provider: 'auto', voice: { name: 'Brian Cox' }, play: true }
tts file notes/intro.txt --format MP3 --output narration/intro.mp3
→ { kind: 'file', path: 'notes/intro.txt', provider: 'auto', format: 'mp3', output: 'narration/intro.mp3', play: false }
TTS Text hi --provider ElevenLabs --model eleven_v3 --voice-id JBFqnCBsd6RMkjVDRZzb
→ { kind: 'text', text: 'hi', provider: 'ElevenLabs', model: 'eleven_v3', voice: { id: 'JBFqnCBsd6RMkjVDRZzb' }, play: false }
tts text Hi --voice-id abc --voice-name George
→ { error: 'Usage: tts text <text> [--provider <name>] …' }
tts file a.txt b.txt
→ { error: 'Usage: tts file <path> [--provider <name>] …' }
tts speak
→ { error: 'Usage: tts text <text> …\nUsage: tts file <path> …' }
```

## Tests

`src/tts/command.test.ts`, colocated in the vitest `server` project:

- Exports: `TTS_TEXT_USAGE` and `TTS_FILE_USAGE` equal the two requirement 8 strings exactly; `TTS_USAGE` is the two joined by `\n`; `TTS_DEFAULT_PROVIDER` is `auto` (requirements 7, 8).
- Text grammar: whitespace collapse and trimming with quotes and case kept; a single-dash word stays in the text; a `--` word ends the text; defaults fill in `provider: 'auto'` and `play: false`, and the result has no `model`, `voice`, `format`, or `output` keys (checked with `toStrictEqual`) (requirement 1).
- File grammar: `tts file` takes one path word; a second word after the path is refused with the file usage line (requirements 2, 6).
- Flags: all seven parsed in two different orders for each subcommand; `--format` `WAV` and `Mp3` stored lowercase and `ogg` refused; `--play` with no value; a word after `--play` refused; multi-word `--voice-name` ending at the next flag and at end of line; `--provider` value case kept (requirements 3, 4).
- Malformed, each returning its own subcommand's usage line: `--voice-name` with no value; both voice flags in either order; a repeated `--provider` and a repeated `--play`; an unknown `--speed`; a valued flag at end of line; a valued flag followed by a `--` word; `tts text` with no text; `tts text --play` (no text); `tts file` with no path; `tts file --play` (requirements 5, 6).
- Subcommand dispatch: bare `tts`, `tts speak`, and the empty string return `TTS_USAGE`; `TTS TEXT hi` and `tts File a.txt` are accepted (requirement 7).
- `isTtsCommandLine` accepts `tts`, `TTS text`, and `tts\tfile a` and refuses `ttsx` and `text` (requirement 9).
- `isTtsReplyLine` accepts `tts text hi`, `tts  text`, `tts\tfile a.txt`, and `tts text` and refuses `TTS text hi`, `tts Text hi`, `tts`, `tts texts`, and `tts voices` (requirement 10).

## Out of scope

- Reading `tts file` text, UTF-8 checks, and the empty-file line (`tts-command-elevenlabs-9-core-run.md`).
- Format inference from `--output`, the extension rule, and output-path confinement (`tts-command-elevenlabs-8-output-path.md`).
- Matching `--provider` against the manifests (`tts-command-elevenlabs-5-provider-resolution.md`).
- Refusing `--play` for agents and remote tabs (`tts-command-elevenlabs-12-tab-tts-service.md`).
- Registering the command and its help (`tts-command-elevenlabs-13-typed-command-and-help.md`).
- The agent primer and the ACP tool entry that uses `isTtsReplyLine` (`tts-command-elevenlabs-16-acp-tts-tool.md`).

## Verification

1. Run `$janissary/scripts/run.mjs check-diff` and confirm it passes.
2. Nothing is registered yet, so the end-to-end check is in `tts-command-elevenlabs-13-typed-command-and-help.md`. Exercise the parser directly from the repository root: `npx tsx -e "import('./src/tts/command.ts').then(({ parseTts }) => { console.log(parseTts('tts text  Hello   there --voice-name Brian Cox --play')); console.log(parseTts('tts speak').error); })"`. Expect the object `{ kind: 'text', text: 'Hello there', provider: 'auto', voice: { name: 'Brian Cox' }, play: true }` (key order may differ) followed by the two usage lines of requirement 8, one per line. A `voice` of `{ name: 'Brian' }`, an error object for the first call, or a single usage line for the second is a failure.
