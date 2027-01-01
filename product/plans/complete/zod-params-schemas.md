# Replace the WebSocket params decoders with Zod schemas that also give the protocol types

**Complexity: 7/10** — ~480 added lines (82 schemas and their moved comments), 21 edited files, 18 requirements counting preserved behaviors (p=7.69)

## Goal

Every browser request carries `params` that are described twice: as a type in `src/protocol/` and as a hand-written decoder in `src/client-params/`. The tables catch a method with no decoder, but not a decoder that disagrees with its type. Adding a value to `FileNavigatorDetail` compiles today while the server refuses it at run time. This plan gives each method one Zod schema that is both the validator and the source of the type, so the two can no longer drift. No wire or user-visible behavior changes. The later JSON-RPC 2.0 migration can reuse the schemas as validation middleware.

## Requirements

1. Each of the 82 client methods has exactly one params schema, in `src/protocol-schemas/<domain>.ts`. (Feature text: "with one Zod schema per method's params".)
2. The schemas apply no coercion, default or transform. (Feature text: "no coercion, defaults or transforms".)
3. Decoder tests cover `ptyResync`, `resetAcp`, `openRecordingFor`, `openMemoryFor` and `revealNotifications`, and pass against the current decoders before any schema replaces one. (Feature text: "add decoder cases for … which no decoder test names today, and get them passing against the current decoders".)
4. Decoder tests also cover `pluginTerminalAttach` and the `palette` field of `reportTerminalColors` at 15, 16 and 17 entries, against the current decoders first. (Feature text: "close the test gaps"; both gaps were found while planning.)
5. An answer record in `answerQuestion` or `updateQuestionDraft` whose own `__proto__` key holds a value that is neither a string nor a string list is refused, and one whose `__proto__` key holds a string is accepted. (Feature text: "wrap the existing check in `z.custom` and add a test for that key".)
6. Before the old decoders are deleted, the old and new decoders give the same answer on generated params for every method, starting from a valid example of each. (Feature text: "compare the old decoders with the new ones on generated params before deleting the old code".)
7. Each domain's `RpcCall` union is derived from its schema table, under its current name and export through `src/protocol.ts`. (Feature text: "keep their current names and exports through `src/protocol.ts`".)
8. Literal unions a schema checks have one definition: `FileNavigatorDetail`, the bulk conflict policy, the opener command and the paste mode are aliases of inferred types. (Feature text: "The schema owns every literal union it checks".)
9. Lint refuses a runtime import of `zod` or `src/protocol-schemas/` in `src/protocol.ts`, `src/protocol/`, `src/tab/types.ts`, `src/tab/file-navigator-view.ts` and `web/src/`, and allows a type-only one. (Feature text: "refuse runtime imports of `zod` and `src/protocol-schemas/` there and in `web/src/`".)
10. The web bundle built from the finished branch contains no Zod. This is confirmed once and not guarded by the build. (Feature text: "confirm that the built bundle contains no Zod"; user answer: "Lint plus a one-off check".)
11. The handler receives the message the client sent, with undeclared keys still in its params, and not a parsed copy. (User answer: protect "Original message is dispatched". No existing test pins this across the socket boundary, so this plan adds one.)
12. `AGENTS.md` lists `src/protocol-schemas/` in its project structure. (Feature text.)
13. A new guideline, `ai/guidelines/client-server-communication.md`, states the standards for web client to server messages as they stand after this change, and `AGENTS.md` lists it with a trigger. It names JSON-RPC 2.0 as the planned format and says that migration updates the guideline when it lands. (User answers: "guideline on web client to server communication standards using JSON RPC" and "Current rules, extended later".)

## Design decisions

- `src/protocol-schemas/` mirrors the seven RPC domains of `src/protocol/`: `core-rpc`, `editor`, `file-navigator`, `monitor`, `plugin`, `schedule` and `sessions`. Each file exports one table keyed by method name, named after its decoder table: `CORE_SCHEMAS`, `EDITOR_SCHEMAS`, `FILE_NAVIGATOR_SCHEMAS`, `MONITOR_SCHEMAS`, `PLUGIN_SCHEMAS`, `SCHEDULE_SCHEMAS` and `SESSION_SCHEMAS`. A shape that several methods share is one unexported constant in its file. Schema files import only `zod` and `src/value-guards.ts` at run time.
- The decoders call Zod's `.validate()`, which returns a boolean and never hands back a parsed copy, in place of the `safeParse(params).success` the backlog entry names. (User answer.) A probe of the installed 4.6.7 gave the same answers from both, refinements included. Sources: https://zod.dev/compile, https://newreleases.io/project/github/colinhacks/zod/release/v4.6.0, https://infoq.com/news/2026/10/zod-schema-compliation
- Each `src/client-params/` domain file becomes a table of boolean predicates over its schema table, built by one helper, `schemaDecoders` in `src/client-params/guards.ts`, that turns a schema table into a `ParamsDecoder` table with the same keys. The `ParamsDecoder` signature, the `satisfies` on the assembled `CLIENT_PARAMS_DECODERS` and `clientParamsValid` stay. The domain tables carry no annotation against their own `RpcCall` methods: each union is derived from the same schema table, so the check could never fail. A method left out of a table drops out of the union too, and a build fails only where something else still names it, such as `CLIENT_METHOD_CONTRACTS`, a dispatcher case or a caller. The comments in `src/client-params/` say so and claim no other build check. `guards.ts` keeps only `ParamsDecoder`, the `isRecord` export and `schemaDecoders`. `src/client/connection.ts` keeps dispatching the original message, never a parsed copy.
- `isPluginIntentParams`, `isPluginFailedParams` and `isEditorPluginFailedParams` stay exported predicates, because `src/message/plugin.ts` re-checks with them. Each wraps its schema's `.validate()` and narrows to the inferred params type, which replaces its hand-written shape.
- If a declared type and its current decoder disagree, the decoder wins. The schema copies what the server accepts today, the type changes to match, and any call site that stops compiling is fixed. (User answer.) The prototype found no such method.
- The work lands as one pull request, with the steps in order. (User answer.)
- `src/protocol-schemas/rpc-types.ts` holds two types and no runtime code: `RpcCalls`, which maps a schema table to its union of `{ method, params }` members through `z.infer`, and `RpcParams`, which gives one method's params. The per-method comments in the `RpcCall` unions, and the comments on the hand-written checks that explain a rule, move onto the matching schema entries. Comments elsewhere that pointed at the unions, such as the header of `src/protocol.ts`, name the schema tables or the RPC instead.
- Every named type that restates a method's params, or a literal union inside them, becomes an alias through `RpcParams` where it is declared today, so no importer changes. These are `OpenConnectionRecordParams`, `AcpRef`, `BulkConflictPolicy`, `FileNavigatorSelectionRecord`, `ServeDirectoryRequest`, `FileNavigatorDetail`, `LayoutSizes` and the `command` field of `FileOpenerChoice`. The four request types in `src/protocol/plugin.ts` are deleted instead, because only the union used them and an alias would be an unused export. `FileOpenerResolution` and `RemoteSessionAction` stay hand-written, because they describe results and views. `src/protocol/tab.ts` keeps its `AcpRole` import, which another type there uses.
- The paste mode had no named protocol type, so `PasteMode` is added to `src/protocol/file-navigator.ts` and exported through `src/protocol.ts`. The server's file navigator signatures use it, and the web client's `ClipboardMode` is an alias of it, imported as a type from `@shared/protocol`. The remote channel's frames and argument checks keep their hand-written values, because they describe a versioned contract between two installations that no params schema checks. A value added to the paste mode or conflict policy therefore stops the remote port compiling until the frames accept it.
- Whole numbers use `z.int()`, sizes use `z.number()`, optional fields use `.optional()`, and objects use `z.object()`. Methods without params use `z.object({})`. See Assumptions 1 to 4.
- `pluginIntent` declares `payload` as `z.unknown()`, which requires the key and accepts any value under it.
- The two answer records wrap the existing check in `z.custom`, because `z.record` skips a `__proto__` key. See Assumption 5.
- The ACP `role` check is a refinement on the trimmed length, because `.trim()` would transform the value.
- `palette` is an optional readonly array of exactly 16 strings, so its type stays `readonly`.
- Each arm of `reorderTabTo` declares the other arm's keys as absent. Those keys then appear in the inferred type, so the dispatch arm in `src/message/tabs.ts` tests `parentIdentity === undefined`, with the index move first, in place of `in`. The lint rule `unicorn/no-negated-condition` refuses the negated form when there is an `else`. See Assumption 7.
- `openConnectionRecord` uses the same form for its two arms, plus a refinement that a tab-scoped `label` equals `tab`. `OpenConnectionRecordParams` becomes an alias of the inferred type, so `src/controller/connection-records.ts` tests `recordId !== undefined` in place of `in`. See Assumption 6.
- The import rule is `@typescript-eslint/no-restricted-imports` with `allowTypeImports`, because the plugin boundary blocks already use the base rule and one block's options would replace another's. It matches `zod`, `zod/…` and any path containing `protocol-schemas/`, and not other packages whose names start with `zod`. It ignores `.test.ts` and `.test.tsx` files, which are never bundled.
- The decoder comparison uses `fast-check@4.11.1`, installed with `npm install --no-save --ignore-scripts` after the malicious-package gate, so `package.json` and `package-lock.json` don't change. The test starts from a valid example of each method and drops, replaces or adds fields. It builds inputs with `JSON.parse`, as the socket does, so `__proto__` becomes an own key and `1e400` becomes `Infinity`. A method with no example fails the test. (User answer: "fast-check, not saved".) Sources: https://www.innoq.com/en/blog/2023/02/testing-fast-check/, https://evryg.vercel.app/en/advanced-software-engineering/quality-and-testing/safe-refactoring-with-property-based-testing, https://fast-check.dev/blog/2023/09/21/detect-prototype-pollution-automatically
- Both comparisons run while the old decoders and types are still in place, so neither needs a frozen copy. The decoders are swapped one group of domains at a time, each group compared while its old decoders are live. The comparison test files are deleted before each commit and never committed, because CI has no `fast-check`.
- Before the hand-written unions are deleted, a temporary type test asserts that every method's derived `params` type equals the old one, with `expectTypeOf(...).toEqualTypeOf(...)`. The runtime comparison can't see a lost `readonly` or a literal widened to `string`. The `reorderTabTo` and `openConnectionRecord` differences above are its only exceptions. Sources: https://vitest.dev/guide/testing-types, https://github.com/mmkal/expect-type, https://github.com/colinhacks/zod/issues/372

## Preserved behavior

1. A known method with a bad field is answered with `Invalid <method> params` and its request `id`, and is not dispatched. It must never be dropped silently or reach the controller. Pinned by the case that expects `Invalid reportLayout params` in `src/index.test.ts`.
2. Keys a method does not declare are accepted. A schema must never refuse a request for an extra key. Pinned by `accepts an extra unknown key alongside well-typed fields` in `src/client-params/index.test.ts`.
3. The plugin dispatcher re-checks its own params. A malformed plugin intent or failure report must never reach the controller, even if the boundary let it through. Pinned by `refuses %s carrying params the guard rejects` in `src/message/plugin.test.ts`.
4. A `reorderTabTo` request carrying both forms is refused. It must never be read as either form. Pinned by `refuses a hybrid reorderTabTo params object carrying both forms` in `src/client-params/core.test.ts`.
5. `openConnectionRecord` names exactly one target, and a tab-scoped reference names the requesting tab. A request with both targets, a monitor-scoped reference or another tab's label must never be accepted. Pinned by the `openConnectionRecord` row of `rejects malformed %s params` in `src/client-params/core.test.ts`.

## Assumptions

1. `z.int()` accepts what the current whole-number check accepts, which is `Number.isSafeInteger(value)` at `src/client-params/guards.ts:27`. A probe of the installed 4.6.7 refused 1.5, 2^53 and NaN.
2. `z.number()` refuses `Infinity` and `NaN`, matching `Number.isFinite(value)` at `src/client-params/guards.ts:23`.
3. `.optional()` refuses `null`, matching `value === undefined || isString(value)` at `src/client-params/guards.ts:31`.
4. `z.object({})` accepts extra keys, matching `noParams` at `src/client-params/guards.ts:50`, and its inferred type refuses them, matching `params: Record<string, never>` at `src/protocol/core-rpc.ts:16`.
5. The current record check refuses a bad value under an own `__proto__` key, because it reads `Object.values(value)` at `src/client-params/core.ts:20`. The probe showed that `z.record` accepts it.
6. `if ('recordId' in params)` at `src/controller/connection-records.ts:24` stops compiling once both arms name `recordId`. A type probe confirmed it.
7. `if ('parentIdentity' in message.params)` at `src/message/tabs.ts:44` stops compiling for the same reason. A type check of the whole server and web client with both changes found no other broken call site.
8. Zod is already a pinned runtime dependency: `"zod": "4.6.7"` at `package.json:133`.
9. The browser loads `src/protocol.ts` at run time, because of `export { isAgentTerminalStatus` at `src/protocol.ts:22`.

## Existing functionality

1. The decoder tables, whose keys and exports are kept, such as `CORE_PARAMS` in `src/client-params/core.ts`.
2. The assembled table and its entry point, unchanged: `clientParamsValid` at `src/client-params/index.ts:30`.
3. The guards the `z.custom` answer check reuses: `isRecord` and `isStringArray` in `src/value-guards.ts`.
4. The type-test project that `npm run typecheck` runs: `"include": ["src/**/*.test-d.ts"]` in `tsconfig.type-tests.json`.
5. A precedent for type-only exceptions in lint: `allowTypeImports: true` at `eslint.plugin-boundaries.mjs:135`.

## Implementation steps

All steps land in one pull request, in this order. Each one ends with `$janissary/scripts/run.mjs check-diff` green.

1. **Close the test gaps.** Add rows to `CASES` in `src/client-params/core.test.ts` for `ptyResync`, `resetAcp`, `openRecordingFor`, `openMemoryFor`, `pluginTerminalAttach` and `reportTerminalColors`. Add `revealNotifications` to `NO_PARAMS_METHODS` in `src/client-params/index.test.ts`. Add the `__proto__` answer cases, and the socket test of Requirement 11 in `src/index.test.ts`. All of them pass against the current decoders.
2. **Swap the small domains.** Add the editor, monitor, plugin, schedule and sessions schemas and `schemaDecoders`. Compare old and new decoders, then rebuild the five domain tables and the three exported predicates.
3. **Swap the core domain.** Add `src/protocol-schemas/core-rpc.ts`, compare, and rebuild `CORE_PARAMS`.
4. **Swap the file navigator domain.** Add `src/protocol-schemas/file-navigator.ts`, compare, and rebuild `FILE_NAVIGATOR_PARAMS`. The comparison tries every value of each literal union. Delete the `guards.ts` helpers nothing imports any more, and rewrite the comments in `guards.ts` and `index.ts` that describe the old approach, giving no counts of domains or methods.
5. **Derive the unions.** Add `RpcCalls`, run the type comparison against the hand-written unions, then delete it. Replace each domain's `RpcCall` union, change the `in` test in `src/message/tabs.ts`, and drop the decoder table annotations.
6. **Alias the named types.** Add `RpcParams`, compare each alias's type with the hand-written one, then replace the named types and add `PasteMode`. Change the `in` test in `src/controller/connection-records.ts`.
7. **Guard the browser bundle.** Add one block to `eslint.config.mjs`, after the `src/serve-web/` block, for the files in Requirement 9. Then do the one-off bundle check in Verification.
8. **Write the guideline and update `AGENTS.md`.** `ai/guidelines/client-server-communication.md` covers: where a method's params schema lives and that its type is inferred; named types as aliases; no coercion, defaults or transforms; accepting undeclared keys; dispatching the original message; and type-only imports on the browser side, naming the paths lint covers. It lists what a new method needs: a schema entry, a reply mode in `CLIENT_METHOD_CONTRACTS`, a dispatcher case (and the domain dispatcher's list and `switch` when the case delegates), decoder test rows and, when the client reads a result, its reply shape. It says which omissions the compiler catches. Decoder rows go in the test file named after the domain's module in `src/client-params/`, created if the domain has none, except that monitor rows go in `MONITOR_CASES` in `editor.test.ts`. It links to `product/specs/websocket-rpc.md` for the envelope, reply modes and errors rather than repeating them. It closes with JSON-RPC 2.0 as the planned format. In `AGENTS.md`, add its row to the guideline table, triggered by adding or changing a client RPC method or its params, and add `src/protocol-schemas/` to the project structure.

## Tests

- `src/client-params/core.test.ts`: accepted and refused params for the six methods in step 1 (Requirements 3 and 4). For `palette`, 16 strings are accepted, and 15, 17, a list holding a number, `null` and a 16-character string are refused. A report with no palette is accepted, and one with a missing or non-string `id`, `fg` or `bg` is refused.
- `src/client-params/core.test.ts`: an answer record parsed from JSON with an own `__proto__` key is refused when its value is a number and accepted when it is a string, for both `answerQuestion` and `updateQuestionDraft` (Requirement 5).
- `src/client-params/index.test.ts`: `revealNotifications` accepts any object (Requirement 3). The comment above `holds exactly one decoder per contracted method` says that a domain table does not report a missing method, so this run-time comparison is not redundant.
- `src/index.test.ts`: an `openConnectionRecord` request with an undeclared key, sent over a real socket, reaches the controller method with that key still in its params (Requirement 11). Dispatching a parsed copy would fail it, because Zod strips undeclared keys.
- `src/remote/serve/index.test.ts`: the first shell output wait allows 10 seconds, like the other startup waits in that test, because a real pty shell can take longer than the default.
- Requirement 1 is held by the existing `holds exactly one decoder per contracted method`, because the decoder table is built from the schema tables.
- Requirements 7 and 8 are held by the type checker. A value missing from a schema's union stops its importers compiling, and a method missing from a table that something else still names stops compiling there.
- Requirement 2 is held by reviewing the schema files for `coerce`, `default`, `prefault`, `catch`, `transform`, `preprocess` and `trim`. The only `trim` is the string method inside the role refinement, whose result is discarded.
- Requirement 6 is met by the temporary comparison tests, and Requirement 10 by the check in Verification.
- The lint rule has no test of its own, since the repository keeps no ESLint tests. Requirement 9 is held by running lint.
- The guideline and `AGENTS.md` get no automated tests, as the testing guideline requires for `ai/`.

## Out of scope

- Result and event types. (Feature text.)
- The wire format. (Feature text.)
- Any use of Zod's parsed output. The JSON-RPC 2.0 item can decide whether to dispatch parsed params. (Feature text.)
- Changes to `product/specs/websocket-rpc.md`, which stays accurate as written. (Feature text.)
- The JSON-RPC 2.0 rules themselves in the new guideline. The JSON-RPC 2.0 item writes them when it changes the format. (User answer.)
- A permanent test that every method has a decoder case. (Offered and not chosen.)
- A new build check for a method left out of a schema table.
- The remote channel's frame types and argument checks, the `files with <mode>` command grammar, and the plugin contracts' own copies of `AcpRef`.
- A build step that guards the bundle, and lint on a literal `import()` or on other `src/` modules the browser loads.
- A `default` branch for `dispatchPluginMessage`, which has none, so a method listed there without a case compiles.

## Verification

1. Run `$janissary/scripts/run.mjs check-diff`.
2. Run `npm run build:web`, then search `web/dist/` for the text `$ZodError`. It must not appear. A trial build with one leaked schema did contain it, so the search finds a leak.
3. Start the app. Type in a shell tab, drag a tab to a new position, change the file navigator's detail column, answer an agent's question, and open a connection from the connections panel. Each works as before. Watch the WebSocket frames in the browser's developer tools meanwhile. A reply reading `Invalid <method> params` is a failure.
4. Check that `git status` shows no comparison tests, and that `package.json` and `package-lock.json` are unchanged.
