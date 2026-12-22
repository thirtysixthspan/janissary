# Share the MCP tools' other-action field check and string-argument helper

**Complexity: 2/10** — ~9 added lines, 2 files, 4 requirements (p=4.23)

## Goal

`src/mcp/tts-tool.ts` copies `hasAnyField` and `givenString` verbatim from `src/mcp/web-tool.ts`. The rule that refuses fields belonging to the other action, which both tools' strict schemas depend on, therefore has two independent definitions, and a later fix to how a present field is detected could land in one copy and not the other. This fix moves both helpers into one small module that both tools import, so the web and tts schemas cannot drift apart on which cross-action calls they refuse.

This repairs the remaining entry of `product/backlog/pull-request.md` on PR #2674, recorded against `tts-command-elevenlabs-17-mcp-tts-tool-schema.md`.

## Requirements

1. A new module `src/mcp/tool-args.ts` exports `hasAnyField(args, fields)` and `givenString(value)` with the bodies now duplicated in the two tools. (Backlog entry: "Create a small module such as `src/mcp/tool-args.ts` that exports `hasAnyField(args, fields)` and `givenString(value)` with the exact bodies now duplicated".)
2. Neither `src/mcp/web-tool.ts` nor `src/mcp/tts-tool.ts` defines its own `hasAnyField` or `givenString`; each imports both from `./tool-args.js` directly, with no barrel. (Backlog entry: "then delete both private copies and import the helpers directly (no barrel, per `ai/guidelines/imports-and-barrel-files.md`)".)
3. The web and tts tools' schemas, descriptions, validation results, and error text do not change, and each tool keeps its own field lists and refinement messages. (Backlog entry: "Keep each tool's own field lists (`SEARCH_ONLY_FIELDS`, `FETCH_ONLY_FIELDS`, `TEXT_ONLY_FIELDS`, `FILE_ONLY_FIELDS`) and refinement messages where they are"; caller: "The web and tts tools' schemas, descriptions, validation results, and error text must not change".)
4. A colocated `src/mcp/tool-args.test.ts` pins the shared rule: `hasAnyField` is true for a present key, including one whose value is `undefined`, and false for an absent key; `givenString` returns a string unchanged and `undefined` for a non-string value. (Backlog entry: "add a colocated `src/mcp/tool-args.test.ts` covering a present key, an absent key, and a non-string value so the shared rule has its own pin".)

## Design decisions

- Name the module `tool-args.ts` under `src/mcp/`, beside the two tools that use it, as the entry proposes. It holds only argument-reading helpers shared by MCP tool validators, so its name says what it holds.
- Move the bodies byte-for-byte, including `Object.hasOwn` key detection, so an explicitly present `undefined` key still counts as present (Assumption 1). Changing that rule is the kind of later fix the entry warns about, not part of this one.
- Leave `src/memory/validate.ts`'s own `givenString` alone (Assumption 4). It predates this change and belongs to the memory tool's module, and the entry asks to leave it unless trivially safe; keeping the change to the two copies this PR introduced keeps the scope narrow.
- Keep `nonBlankString` and `hasBothVoices` in `src/mcp/tts-tool.ts` and `givenNumber` in `src/mcp/web-tool.ts`: each has one user, so none is duplicated.
- No ready subplan names either helper (Assumption 5), so subplans 18 and 19 need no text edits.
- No spec or help page describes the helpers, which are implementation details, so no spec or help edit is needed.

## Preserved behavior

1. The web schema still refuses a fetch-only field on a search call and a search-only field on a fetch call. Losing the refinement would let a cross-action call through. Test: `web tool field-set enforcement` in `src/mcp/web-tool.test.ts`.
2. The tts schema still refuses `path` on a text call and `text` on a file call. Test: `refuses the other action field in %j` in `src/mcp/tts-tool.test.ts`.
3. The web validator still maps string arguments such as `provider` and `query`, defaulting the provider when it is absent. Test: `applies every omitted optional field default from its command module` in `src/mcp/web-tool.test.ts`.
4. The tts validator still maps `model`, `voiceName`, `voiceId`, `output`, and `provider` and sets no undefined keys. Test: the `tts tool mapped command` cases in `src/mcp/tts-tool.test.ts`.

## Assumptions

1. The web copy detects presence with `Object.hasOwn`: `src/mcp/web-tool.ts:43` `function hasAnyField(args: Record<string, unknown>, fields: readonly string[]): boolean {`.
2. The tts copy is identical: `src/mcp/tts-tool.ts:23` `function hasAnyField(args: Record<string, unknown>, fields: readonly string[]): boolean {`.
3. Both tools define the same string helper: `src/mcp/web-tool.ts:94` and `src/mcp/tts-tool.ts:70` `function givenString(value: unknown): string | undefined {`.
4. The memory tool has its own older copy: `src/memory/validate.ts:37` `function givenString(value: unknown): string | undefined {`.
5. `git grep` for `hasAnyField`, `givenString`, and `tool-args` in `product/plans/ready/` finds nothing.

## Existing functionality

1. `hasAnyField` in `src/mcp/web-tool.ts:43` and `givenString` in `src/mcp/web-tool.ts:94` are the bodies the new module takes over.

## Implementation steps

1. **Add the shared module and its test.** Create `src/mcp/tool-args.ts` exporting `hasAnyField` and `givenString` with the existing bodies, and `src/mcp/tool-args.test.ts` with the cases in Requirement 4. Build: `$janissary/scripts/run.mjs check-diff`.
2. **Switch both tools to it.** Delete the private copies from `src/mcp/web-tool.ts` and `src/mcp/tts-tool.ts` and import both helpers from `./tool-args.js` in each. Build: `$janissary/scripts/run.mjs check-diff`.

## Tests

- `src/mcp/tool-args.test.ts` (new): `hasAnyField` true for a present key, true for a present key holding `undefined`, false for an absent key, and false for an empty field list; `givenString` returns a string unchanged, including an empty one, and `undefined` for a number, `undefined`, and an object (Requirement 4).
- `src/mcp/web-tool.test.ts` and `src/mcp/tts-tool.test.ts` must pass unchanged (Requirement 3, Preserved behavior 1–4).

## Out of scope

- Replacing `src/memory/validate.ts`'s `givenString`.
- Changing how a present field is detected.
- Sharing `givenNumber`, `nonBlankString`, or `hasBothVoices`, which each have one user.

## Verification

1. Run `$janissary/scripts/run.mjs check-diff` and confirm lint, typecheck, and the related tests pass.
2. Run `git grep -n -e "function hasAnyField" -e "function givenString" -- src/mcp` and confirm the only hits are in `src/mcp/tool-args.ts`. A hit in either tool means a private copy remains.
