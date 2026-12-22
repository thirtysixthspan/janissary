# Add the `tts` MCP tool's strict schema, description, and argument validation

**Complexity: 4/10** — ~75 added lines in one new module, 8 requirements, 18 test scenarios, 0 edited files (p=5.21)

## Goal

Harnesses reach Janissary's capabilities through its MCP server, and speech is exposed there as a `tts` tool with `text` and `file` actions and the same options as the typed command, without playback. This subplan adds the tool's definition module: its name, its description with one worked call, its strict input schema, and the validator that maps a call's arguments to the shared `TtsCommand`. Registration and execution follow in later subplans.

This is subplan 17 of 19 decomposed from `product/plans/complete/tts-command-with-elevenlabs-provider.md`. It depends on `tts-command-elevenlabs-7-command-parser.md` (`TtsCommand` and `TTS_DEFAULT_PROVIDER` in `src/tts/command.ts`), which itself depends on `tts-command-elevenlabs-1-token-and-provider-contract.md` (`TTS_FORMATS` in `src/tts/format.ts`, used here for the `format` enum). Both must have landed or this subplan does not compile.

## Requirements

1. The tool's schema accepts the actions `text` and `file` and the optional fields `provider`, `model`, `voiceName`, `voiceId`, `format` (`wav` or `mp3`, lowercase exactly), and `output`; `text` carries the field `text` and `file` carries the field `path`. (Source requirement 45: "with actions `text` and `file` and the optional fields `provider`, `model`, `voiceName`, `voiceId`, `format` (`wav` or `mp3`), and `output`.")
2. A `text` call without `text`, or whose `text` is empty or only whitespace, is refused with `text must be a non-empty string for action text.`; a `file` call without `path`, or whose `path` is empty or only whitespace, is refused with `path must be a non-empty string for action file.`. (Source requirement 45: "`text` requires the field `text`; `file` requires the field `path`.")
3. Passing both `voiceName` and `voiceId` is refused. (Source requirement 45.)
4. A field belonging to the other action (`path` on `text`, `text` on `file`) is refused. (Source requirement 45.)
5. Any other field, including `play`, is refused; the tool has no counterpart to `--play`. (Source requirement 45: "or any other field, including `play`, is refused by the strict schema. The tool never plays audio.")
6. An empty string for `provider`, `model`, `voiceName`, `voiceId`, or `output`, a `format` other than `wav` or `mp3`, and a non-string value for any string field are refused by the schema, because the typed grammar can never produce them.
7. The description introduces the tool, says it writes a WAV or MP3 file and answers with the written path and duration, says it never plays audio, and includes one worked `text` call, as `WEB_DESCRIPTION` does. (Source UI design 6: "a description that introduces the tool and includes one worked `text` call, as `WEB_DESCRIPTION` does.")
8. A valid call maps to a `TtsCommand` whose `kind` is the action, with `text` or `path` exactly as given (not trimmed or collapsed), `voiceName` as `voice: { name }`, `voiceId` as `voice: { id }`, `provider` defaulting to `TTS_DEFAULT_PROVIDER` (`auto`), absent optional fields left absent (no key with the value `undefined`), and `play: false`. (Source design decision: one core function serves every side.)

## Design decisions

- A new `src/mcp/tts-tool.ts` exports `TTS_TOOL = 'tts'`, `TTS_DESCRIPTION`, `ttsInputSchema`, `TtsRequest` (the type `z.infer` gives for `ttsInputSchema`), `TTS_TEXT_REQUIRED`, `TTS_PATH_REQUIRED`, `TTS_VOICE_CONFLICT`, and `validateTtsArgs(args: Record<string, unknown>): TtsCommand | { error: string }`. Subplans 18 and 19 consume these names; do not rename them. It is modeled on `src/mcp/web-tool.ts`. See [Assumption 1](#assumptions).
- **Schema shape.** `ttsInputSchema` is one flat `z.strictObject` with `.refine` checks, exactly the shape of `webInputSchema`, imported from `zod` (4.6.7). It is not a `z.discriminatedUnion` and not a raw shape:
  - A raw shape is wrapped by the MCP server in a plain `z.object`, which strips unknown keys instead of refusing them and cannot carry a refinement, so `play` would be silently dropped. See [Assumption 3](#assumptions).
  - A discriminated union is advertised as a top-level `oneOf` with no `properties`, which loses the per-field descriptions that `tools/list` tests read and which many harness clients refuse as a tool input schema.
  - A zod 4 `.refine` returns the same `ZodObject` with an added check, so the server still advertises an object schema with `additionalProperties: false` and every property's description, and it still runs the refinement when it validates a call. The refinement itself is not expressible in the advertised JSON Schema and is lost from `tools/list`, exactly as the web tool's cross-action refinement is; call-time validation enforces it. See [Assumption 2](#assumptions), [Assumption 4](#assumptions), and [Assumption 5](#assumptions).
- **Fields.** `action` is `z.enum(['text', 'file'])` and is the only required key, so the advertised `required` is `['action']`, as for `web`. `text` and `path` are optional `z.string()` fields; their presence and non-blankness are checked by the validator (requirement 2), as `validateWebArgs` checks `query` and `url`. `provider`, `model`, `voiceName`, `voiceId`, and `output` are optional `z.string().min(1)`. `format` is optional `z.enum(TTS_FORMATS)`, so `MP3` is refused as `MARKDOWN` is for the web `format`. Every property has a `.describe(...)`: `action` says which field each action needs; `text` is the text to speak, `text` action only; `path` is a UTF-8 text file in the workspace, `file` action only; `provider` is a provider name or `auto`, defaulting to `auto`; `model` is a provider model ID; `voiceName` is a voice display name matched case-insensitively, not with `voiceId`; `voiceId` is a provider voice ID, not with `voiceName`; `format` is `wav` or `mp3`, inferred from `output` when omitted and otherwise `wav`; `output` is a workspace-relative file path ending in the format's extension, defaulting to a new file under `.janissary/tts/`.
- **Refinements.** Two chained `.refine` calls, in this order. First, the other-action check, written like the web one with a `hasAnyField` helper over `TEXT_ONLY_FIELDS = ['text']` and `FILE_ONLY_FIELDS = ['path']`, message `Fields belonging to the other action are not allowed.` (the web wording). Second, the voice check, refusing when both `voiceName` and `voiceId` are own keys, with the message `TTS_VOICE_CONFLICT = 'Pass voiceName or voiceId, not both.'`. Unknown keys, `play` included, are refused by `strictObject` itself before either refinement runs.
- **Validator.** `validateTtsArgs` reads fields with `typeof` checks as `validateWebArgs` does with `givenString`, because `ToolDefinition.validate` and the dispatch's `validated` helper pass it `Record<string, unknown>`; see [Assumption 6](#assumptions). It branches on `args.action === 'text'`, otherwise treating the call as `file`, as `validateWebArgs` branches on `search`. Its refusals, in order: missing or blank (`trim() === ''`) `text` → `{ error: TTS_TEXT_REQUIRED }`, or missing or blank `path` → `{ error: TTS_PATH_REQUIRED }`; both voice fields → `{ error: TTS_VOICE_CONFLICT }` (a defensive repeat of the schema check, so a caller that skips the schema still cannot send both). It never reads `play` and always sets `play: false`. It builds the command by adding each optional key only when its value is a string, so the result passes a `toStrictEqual` check with no `undefined` keys, as `tts-command-elevenlabs-7-command-parser.md` requires of every `TtsCommand`.
- **Error wording.** The two required-field texts follow the memory validator's `<field> must be …` form rather than reusing `TTS_TEXT_USAGE` and `TTS_FILE_USAGE` as the web tool reuses its usage lines, because the `tts` usage lines advertise `[--play]`, which this tool refuses. See [Assumption 7](#assumptions).
- **Description.** `TTS_DESCRIPTION` is three lines joined with `\n`, as `WEB_DESCRIPTION` is:
  1. `Speak text into a WAV or MP3 file in your workspace with action text (the text to speak) or file (a UTF-8 text file in your workspace to read aloud); it answers with the written file's path and duration.`
  2. `It never plays audio and has no play field.`
  3. `text example: {"action":"text","text":"Welcome to the demo.","format":"mp3","output":"narration/intro.mp3"}`
- **Placement and limits.** The module imports `z` from `zod`, the `TtsCommand` type and `TTS_DEFAULT_PROVIDER` from `../tts/command.js`, and `TTS_FORMATS` from `../tts/format.js`; none of those import `src/mcp/`, so `import-x/no-cycle` is satisfied. It has no executor and is not in `TOOLS`; nothing outside its test imports it until `tts-command-elevenlabs-19-mcp-tts-registration.md`. It is estimated at about 75 code lines, far under the 200-line cap.

## Preserved behavior

None found. This subplan adds a new module and its test, edits no existing file, and does not register the tool, so no existing MCP behavior changes.

## Assumptions

1. The web tool's definition module is the model, with the same four exports this module mirrors: `src/mcp/web-tool.ts:32` `export const WEB_TOOL = 'web';`, `src/mcp/web-tool.ts:34` `export const WEB_DESCRIPTION = [` (lines joined by `].join('\n');` at line 38), and `src/mcp/web-tool.ts:125` `export function validateWebArgs(args: Args): WebRequest | Refusal {`.
2. The web schema is a flat strict object with one chained refinement for other-action fields: `src/mcp/web-tool.ts:47` `export const webInputSchema = z.strictObject({` and `src/mcp/web-tool.ts:78` `}).refine(`, with message `'Fields belonging to the other action are not allowed.'` at line 80; zod is pinned at `package.json:133` `"zod": "4.6.7"`.
3. The MCP server (`@modelcontextprotocol/server` 2.4.0, `package.json:123`) wraps a raw shape in a plain object, accepts any Standard Schema, and refuses a non-object advertised schema: `node_modules/@modelcontextprotocol/server/dist/src-DdvbAHrR.mjs:7614` `if (isZodRawShape(schema)) return z.object(schema);` and line 5406 `MCP tool and prompt schemas must describe objects`.
4. `tools/list` advertises the JSON Schema converted from the registered schema, and `tools/call` validates the arguments against the full schema, refinements included, before the handler runs: `node_modules/@modelcontextprotocol/server/dist/mcp-oHn3ureC.mjs:1594` `inputSchema: tool.inputSchema ? convertListedInputSchema(name, tool.inputSchema) : EMPTY_OBJECT_JSON_SCHEMA,` and line 1642 `Input validation error: Invalid arguments for tool ${toolName}`. The web refinement is pinned through the real handler at `src/mcp/handler-schema.test.ts:260` `{ label: 'a search carrying url', ...`.
5. In zod 4 a refinement is a check added to a clone of the same schema type, so the refined schema stays an object schema: `node_modules/zod/v4/classic/schemas.cjs:176` `refine(check, params) {` returning `this.check(refine(check, params))` at line 177. The web tests read the advertised object through `z.toJSONSchema`: `src/mcp/web-tool.test.ts:45` `const advertised = (): WebSchema => z.toJSONSchema(webInputSchema) as WebSchema;`, with `'closes the object to unknown keys'` and `'requires only action'` at lines 227 and 231.
6. A tool definition's validator takes `Record<string, unknown>` and returns a record without `error` or `{ error }`, and the dispatch calls it before the typed executor: `src/mcp/tools.ts:109` `validate: (args: Record<string, unknown>) => (Record<string, unknown> & { error?: never }) | { error: string };` and `src/mcp/dispatch.ts:9` `function validated<A extends object>(`. `TtsCommand` is a type-alias intersection in `tts-command-elevenlabs-7-command-parser.md`, so it is assignable to that return type as `WebRequest` is.
7. The memory validator's refusal texts use the `<field> must be …` form: `src/memory/validate.ts:26` `const ID_ERROR = 'id must be a whole number.';`.

## Existing functionality

1. The `web` MCP tool definition, the model for the module's exports, schema style, refinement, description lines, and validator: `src/mcp/web-tool.ts:47` `export const webInputSchema`.
2. The `hasAnyField` helper pattern for the other-action check, copied locally (it is not exported): `src/mcp/web-tool.ts:43` `function hasAnyField(args: Record<string, unknown>, fields: readonly string[]): boolean {`.
3. The `givenString` reading pattern for the validator: `src/mcp/web-tool.ts:94` `function givenString(value: unknown): string | undefined {`.
4. The web tool's tests, the model for the new test's groups (action and field sets, field-set enforcement, mapped record, advertised schema): `src/mcp/web-tool.test.ts:47` `describe('web tool action and field sets', () => {`.

## Implementation steps

1. **Tool definition.** Add `src/mcp/tts-tool.ts` as described in the design decisions and `src/mcp/tts-tool.test.ts`. No existing file changes. Build: `$janissary/scripts/run.mjs check-diff`, which must pass on this commit alone with subplans 1 and 7 already landed.

Example validations (from tests; each call is parsed by `ttsInputSchema` first):

```
{"action":"text","text":"Hello"}
→ { kind: 'text', text: 'Hello', provider: 'auto', play: false }
{"action":"file","path":"notes/a.txt","voiceName":"George"}
→ { kind: 'file', path: 'notes/a.txt', provider: 'auto', voice: { name: 'George' }, play: false }
{"action":"text","text":"  Two\n\nlines "}
→ { kind: 'text', text: '  Two\n\nlines ', provider: 'auto', play: false }
{"action":"text","text":"   "}
→ { error: 'text must be a non-empty string for action text.' }
{"action":"text","text":"Hello","play":true}                     → schema refusal (unknown key)
{"action":"text","text":"Hi","voiceName":"George","voiceId":"abc"} → schema refusal (Pass voiceName or voiceId, not both.)
{"action":"file","path":"a.txt","text":"Hi"}                     → schema refusal (other-action field)
```

## Tests

`src/mcp/tts-tool.test.ts`, colocated in the vitest `server` project, structured like `src/mcp/web-tool.test.ts`:

- Names and description: `TTS_TOOL` is `tts`; `TTS_DESCRIPTION` split on `\n` has three lines, the third is exactly the worked-call line, and it contains `never plays audio` (requirement 7).
- Schema accepts: a minimal `text` call and a minimal `file` call parse to themselves; a full call with every optional field for each action parses to itself; `format` `wav` and `mp3` are accepted (requirement 1).
- Schema refuses, each via `safeParse(...).success === false`: `format` `ogg` and `MP3`; an empty `provider`, `model`, `voiceName`, `voiceId`, and `output`; a numeric `text`; a missing or unknown `action`; both voice fields; `path` on `text` and `text` on `file`; `play: true`, `play: false`, and an unknown `surprise` field (requirements 3 to 6).
- Validator refusals, after a successful parse: a `text` call with no `text`, with `''`, and with whitespace only returns exactly `{ error: TTS_TEXT_REQUIRED }`; the same for `file` and `path` with `TTS_PATH_REQUIRED`; `validateTtsArgs` called directly with both voice fields returns `{ error: TTS_VOICE_CONFLICT }` (requirements 2, 3).
- Mapped record, checked with `toStrictEqual`: a minimal call has only `kind`, its source field, `provider: 'auto'`, and `play: false`; `voiceName` maps to `voice: { name }` and `voiceId` to `voice: { id }`; a given `provider`, `model`, `format`, and `output` are copied; `text` with surrounding spaces and newlines is kept exactly (requirement 8).
- Advertised schema, through `z.toJSONSchema(ttsInputSchema)` as the web test reads it: `type` is `object`, `additionalProperties` is `false`, `required` is `['action']`, there are exactly nine properties and each has a description, and `format`'s `enum` equals `TTS_FORMATS` (requirements 1, 5).

## Out of scope

- The local executor (`tts-command-elevenlabs-18-mcp-local-tts-executor.md`).
- Registering the tool in `TOOLS`, the dispatch entry, the far-side executor, the `MCP_INSTRUCTIONS` sentence, and the tests through the real handler (`tts-command-elevenlabs-19-mcp-tts-registration.md`).
- The spec and help text for the MCP tool (`tts-command-elevenlabs-19-mcp-tts-registration.md`).

## Verification

1. Run `$janissary/scripts/run.mjs check-diff` and confirm it passes.
2. The tool is not advertised until `tts-command-elevenlabs-19-mcp-tts-registration.md`, so check the schema directly from the repository root: `npx tsx -e "import('./src/mcp/tts-tool.ts').then(({ ttsInputSchema, validateTtsArgs }) => { console.log(ttsInputSchema.safeParse({ action: 'text', text: 'Hi', play: true }).success); console.log(validateTtsArgs(ttsInputSchema.parse({ action: 'text', text: 'Hi', voiceId: 'abc' }))); })"`. Expect `false` followed by `{ kind: 'text', text: 'Hi', provider: 'auto', voice: { id: 'abc' }, play: false }` (key order may differ). A `true` on the first line, or an `undefined`-valued key or a `play: true` on the second, is a failure.
