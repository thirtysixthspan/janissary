# Rename remaining handler maps to camel case

**Complexity: 3/10** — ~15 added lines, 5 files, 3 requirements (p=4.44)

## Goal

Make every client RPC handler map export under a camel-case name matching the established maps, so the seven domain maps and their join in the dispatcher spell the same kind of object one way. This removes the constant-case split recorded in the pull-request backlog without changing any routing behavior.

## Requirements

1. The four remaining domain maps export camel-case tables: `fileNavigatorHandlers` in `src/message/file-navigator.ts`, `monitorHandlers` in `src/message/monitor.ts`, `scheduleHandlers` in `src/message/schedule.ts` and `sessionHandlers` in `src/message/sessions.ts`, replacing `FILE_NAVIGATOR_HANDLERS`, `MONITOR_HANDLERS`, `SCHEDULE_HANDLERS` and `SESSION_HANDLERS`. This comes from the recorded entry: "The four handler maps added for the remaining domains export their tables in constant case, unlike the three existing handler maps exported in camel case".
2. The joined dispatcher map exports as `rpcHandlers` in `src/message/handler.ts`, replacing `RPC_HANDLERS`, and still spreads all seven domain maps. This comes from the recorded entry: "and the joined map in the dispatcher is constant case too".
3. Every production and test importer of the five renamed exports uses the new names, with no compatibility alias left behind, so no `src/` reference to the five constant-case names remains.

## Design decisions

- Each new name is the direct camel-case conversion of its constant-case predecessor, preserving its stem word, which keeps the rename mechanical and searchable against the names it replaces.
- No re-export aliases are kept for the old names, following the imports guideline that a moved symbol is updated at its importers in the same change and left with no forwarding re-export.
- Handler bodies, controller arguments, `satisfies` checks and the join order in the dispatcher stay byte-for-byte the same apart from the identifiers, because naming has no runtime case and the recorded entry states every routing test passes under either spelling.
- Test describe titles that name the file-navigator map change to the new export name with the identifiers, so no test title keeps advertising the retired spelling.

## Preserved behavior

1. File-navigator routing through its map still calls the controller with the same arguments and returns its result, pinned by `routes reportFileNavigatorSelection through the controller façade` in `src/message/file-navigator.test.ts`, which must keep passing after the rename it performs.
2. Monitor, schedule and sessions routing through dispatch still reaches the controller as before, pinned by `routes runSuggestion to the controller`, `routes closeScheduleLaunch to the controller with no arguments` and `answers remoteSession with the refusal rather than a blanket ok` in `src/message/handler.test.ts`.
3. The joined map still names exactly the handled methods the client params decoders cover, pinned by `holds exactly one decoder per handled method` in `src/client-params/index.test.ts`.

## Assumptions

1. The established camel-case exports are `coreHandlers` at `src/message/core-rpc.ts:15` (`export const coreHandlers = {`), `editorHandlers` at `src/message/editor.ts:6` (`export const editorHandlers = {`) and `pluginHandlers` at `src/message/plugin.ts:6` (`export const pluginHandlers = {`), so lower camel case is the settled convention for a handler map.
2. The constant-case exports to rename are `FILE_NAVIGATOR_HANDLERS` at `src/message/file-navigator.ts:17` (`export const FILE_NAVIGATOR_HANDLERS = {`), `MONITOR_HANDLERS` at `src/message/monitor.ts:5` (`export const MONITOR_HANDLERS = {`), `SCHEDULE_HANDLERS` at `src/message/schedule.ts:5` (`export const SCHEDULE_HANDLERS = {`), `SESSION_HANDLERS` at `src/message/sessions.ts:5` (`export const SESSION_HANDLERS = {`) and `RPC_HANDLERS` at `src/message/handler.ts:14` (`export const RPC_HANDLERS = {`).
3. The only importers of the five names are `src/message/handler.ts`, `src/message/handler.test.ts`, `src/message/file-navigator.test.ts` and `src/client-params/index.test.ts`, which the recorded entry names for the test files and a search of `src/` confirms for production code.

## Existing functionality

1. The camel-case maps `coreHandlers`, `editorHandlers` and `pluginHandlers` in `src/message/core-rpc.ts`, `src/message/editor.ts` and `src/message/plugin.ts`, whose spelling the renamed maps adopt.
2. The seven-map spread in `rpcHandlers` in `src/message/handler.ts`, which already joins the three camel-case maps and needs only its identifiers renamed.

## Implementation steps

1. Rename the four domain exports in `src/message/file-navigator.ts`, `src/message/monitor.ts`, `src/message/schedule.ts` and `src/message/sessions.ts` to `fileNavigatorHandlers`, `monitorHandlers`, `scheduleHandlers` and `sessionHandlers`, changing no handler body. Build with `$janissary/scripts/run.mjs check-diff`, expecting the still-constant-case importers in `src/message/handler.ts` and the tests to be the only failures until step 2.
2. Rename the joined export in `src/message/handler.ts` to `rpcHandlers`, updating its four imports, its seven spreads and its two lookup uses in `handle`. Build with `$janissary/scripts/run.mjs check-diff`.
3. Update the test importers: `src/message/handler.test.ts` and `src/message/file-navigator.test.ts` (including its describe titles and the `wrongMoveReply` type) to the new domain names, and `src/client-params/index.test.ts` to `rpcHandlers`. Build with `$janissary/scripts/run.mjs check-diff`.

## Tests

- `src/message/file-navigator.test.ts`: the existing routing cases now call `fileNavigatorHandlers` and expect the same controller calls and results, and the `wrongMoveReply` compile-time check still rejects a wrong conflict shape (preserved behavior 1, requirement 1).
- `src/message/handler.test.ts`: the monitor, `closeScheduleLaunch`, `remoteSession` and file-navigator routing cases now call `monitorHandlers`, `scheduleHandlers`, `sessionHandlers` and `fileNavigatorHandlers` with unchanged expectations (preserved behavior 2, requirements 1 and 3).
- `src/client-params/index.test.ts`: the completeness case now compares decoder names with `Object.keys(rpcHandlers)` over the whole method set (preserved behavior 3, requirement 2).
- No new test case is added: the rename changes no behavior, and the existing cases above fail to compile against the old names, which is the regression signal for requirement 3.

## Out of scope

- Any handler body, controller argument, result type or dispatch behavior change.
- The other recorded pull-request backlog entries.
- Rewriting completed plan files that historically name the constant-case exports; they are records of work already landed.
- Spec and help updates: this is an internal identifier rename with no user-visible behavior change, and `product/specs/websocket-rpc.md` describes envelopes and replies without naming these exports.

## Verification

1. Run `$janissary/scripts/run.mjs check-diff` after each implementation step, and `npm --silent run check:diff -- --quiet` as the final gate.
2. Search `src/` for `FILE_NAVIGATOR_HANDLERS`, `MONITOR_HANDLERS`, `SCHEDULE_HANDLERS`, `SESSION_HANDLERS` and `RPC_HANDLERS`; none remains. Confirm the preserved-behavior cases named above pass under check-diff.
