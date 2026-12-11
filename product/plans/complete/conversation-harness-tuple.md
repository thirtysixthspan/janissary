# Derive the conversation harness set from one declared tuple

**Complexity: 6/10** — ~40 added production lines across 9 existing files, 12 requirements, and 9 test scenarios (p=6.07)

## Goal

The two conversation harnesses, `claude` and `opencode`, are currently restated by hand in the wire type, the host and plugin model-pair guards, the server model enumeration, the web picker grouping, a plugin topic action, and the ACP launch helper. Widening the list in one place leaves the others behind, and a pair that slips past a guard reaches `acpLaunchFor`, which treats anything that is not opencode as Claude and runs the Claude adapter against another harness's model. This change declares the set once as a tuple on the host, mirrors that tuple in the import-free plugin contract with a parity test pinning the two copies together, derives every type, guard, enumeration, and grouping from a tuple, and makes the launch helper refuse a harness it has no adapter for instead of falling back to Claude.

## Requirements

1. A host leaf module declares `CONVERSATION_HARNESSES` as `['claude', 'opencode']` in that order, and the host `ConversationHarness` type is derived from it.
2. The protocol `ConversationHarness` and `ConversationModelPair` types derive from the host tuple, with no change to the wire values they accept.
3. The host `isModelPair` guard accepts exactly the harnesses in the host tuple.
4. `availableConversationModels` enumerates exactly the harnesses in the host tuple, in tuple order.
5. The conversations plugin contract declares its own `CONVERSATION_HARNESSES` tuple, derives its `ConversationModelPair` harness type and its internal model-pair guard from it, and stays import-free.
6. A parity test fails if the plugin contract tuple and the host tuple differ in members or order.
7. The web picker's `modelGroups` derives its harness type and its group order from the plugin contract tuple, and its grouping output for `claude` and `opencode` pairs is unchanged.
8. The conversations `selectModel` topic action carries the host-derived harness type instead of restating the two names.
9. `acpLaunchFor` returns a launch for `claude` and for `opencode` exactly as it does today, and returns `undefined` for any other harness name, never a Claude launch.
10. `ConversationSessions.session` refuses a pair whose harness has no launch: it reports `no ACP adapter for harness "<harness>".` through the caller's `onError` hook, throws an error with the same message, starts no ACP connection, and stores no session for that conversation.
11. No other caller of `acpLaunchFor` reads the launch without handling the `undefined` case.
12. The conversations functional spec states that a pair whose harness has no ACP adapter is refused with that message rather than run through another harness's adapter.

## Design decisions

- The host tuple lives in a new import-free leaf, `src/shared/conversation-harnesses.ts`, exporting the tuple and the derived `ConversationHarness` type, following the leaf shape of `src/shared/application-commands.ts`. Host modules import it directly with `.js` specifiers under NodeNext.
- The plugin contract copy stays in `src/plugins/conversations/shared.ts` and imports nothing, because a plugin `shared.ts` must stay import-free so server behavior and NodeNext resolution stay outside the browser graph. The two copies are therefore pinned by a parity assertion in `src/plugins/conversations/shared.test.ts` rather than by an import, and a short comment in each copy says the other copy exists and is pinned.
- The web picker reads the tuple from the plugin contract through `@shared/plugins/conversations/shared`, the runtime import path its plugin boundary already allows and its plugin entry already uses for `isConversationsPayload`, rather than from the host leaf.
- `PersonaHarness` in `src/acp/launch.ts` stops restating the two names: its `harness` field widens to `string`, so the new `AcpLaunch | undefined` return is reachable at the type level and the compiler forces every caller to handle it. Keeping the narrow union would make the `undefined` return dead code for typed callers and leave the runtime fallback in place for cast or decoded values.
- The refusal message reuses the existing `no ACP adapter for harness "<harness>".` wording from `src/acp/session-manager.ts`, so a conversation refusal reads the same as a role-session refusal.
- `ConversationSessions.session` calls `hooks.onError` and then throws the same message. The responder's `onError` handler fails the pending turn and deletes it from flight, and its catch block then sees the pending turn is gone and does not roll back a second time, so the failed turn stays visible with the refusal as its error and no session is prompted. Throwing without calling `onError` would instead roll the turn back as a startup failure; calling `onError` without throwing would leave the responder prompting a session that does not exist.
- The tuple keeps the existing `claude`, then `opencode` order used by the server enumeration and the picker grouping, so model ordering and group ordering do not change. No payload schema version changes, because the accepted harness strings are unchanged.

## Preserved behavior

1. An opencode pair launches the `opencode` ACP command with the bare model in its inline config, and a variant rides the model as `model#variant`. The regression to never occur is opencode picking up a Claude environment or a placeholder variant. Pinned by `maps opencode to its ACP command and model configuration` in `src/acp/launch.test.ts` and by `launches an opencode conversation with its bare model and no placeholder variant` in `src/conversations/sessions.test.ts`.
2. A claude pair launches the Claude ACP adapter with `ANTHROPIC_MODEL` and the named or default effort. The regression to never occur is a claude pair losing its effort default. Pinned by `maps claude to its ACP adapter and model environment` and `keeps claude at the default effort when no variant is named` in `src/acp/launch.test.ts`.
3. One live session per conversation is reused, and each session is confined to its own conversation workspace. Pinned by `connects lazily and reuses one session per conversation` and `confines each tool-less session to its own workspace` in `src/conversations/sessions.test.ts`.
4. A saved pair that is disabled or no longer catalogued falls back to the first available pair on the next query. Pinned by `falls back to the first available model when the remembered pair is retired` in `src/conversations/manager.test.ts`.
5. A conversation payload carrying a `claude` pair and a model is accepted, and malformed pairs are rejected. Pinned by the payload validation cases in `src/plugins/conversations/shared.test.ts`.
6. A send whose session setup fails is undone and reported, and a failed reply keeps its turn with its error. Pinned by `a send whose session fails to start is undone and reported` in `src/conversations/responder.test.ts`.

## Assumptions

1. `src/plugins/conversations/shared.ts` must stay import-free: `ai/guidelines/plugins-tabs.md:10` states of a plugin `shared.ts`, "`Forbid every import, including type imports.`" The contract copy therefore cannot import the host tuple.
2. The tuple order is `claude` before `opencode`: `src/conversations/view.ts:27` enumerates `(['claude', 'opencode'] as const)` and `web/src/plugins/conversations/model-pairs.ts:21` groups in the same order today.
3. A launch helper returning `undefined` for a harness without an adapter is an existing pattern in this file: `src/acp/launch.ts:48` declares `acpLaunchForEntry(entry: RoleEntry): AcpLaunch | undefined`.
4. The responder already tolerates `onError` firing before `session()` returns: `src/conversations/responder.ts:86` rolls back a startup throw only `if (this.inFlight.get(id) === pending)`.
5. The web plugin boundary allows a runtime import from its own shared contract: `web/src/plugins/conversations/index.tsx:20` already re-exports `isConversationsPayload` from `@shared/plugins/conversations/shared`.

## Existing functionality

1. `isModelPair` at `src/value-guards.ts:14` is the host guard to re-point at the tuple; its record check and model check stay as they are.
2. `acpLaunchForEntry` at `src/acp/launch.ts:48` already answers `undefined` for a harness with no adapter, and its caller at `src/acp/session-manager.ts:58` turns that into the `no ACP adapter for harness "<harness>".` error this change reuses.
3. `ConversationSessionHooks.onError` at `src/conversations/sessions.ts:6` is the existing refusal channel into the responder's turn-failure path.
4. The `@shared/plugins/conversations/shared` runtime import at `web/src/plugins/conversations/index.tsx:20` is the existing path by which the web picker can read the contract tuple value.

## Implementation steps

Each step ends with `$janissary/scripts/run.mjs check-diff` (run as `npm --silent run check:diff -- --quiet` in this checkout) green before the next step starts.

1. Add `src/shared/conversation-harnesses.ts` exporting `CONVERSATION_HARNESSES` and the derived `ConversationHarness` type, with no imports. In `src/protocol.ts`, derive the exported `ConversationHarness` from the host type and keep `ConversationModelPair` built on it. In `src/value-guards.ts`, rewrite `isModelPair` to test membership in the host tuple. In `src/conversations/view.ts`, enumerate the host tuple in `availableConversationModels`. In `src/plugins/api-topics.ts`, type the `selectModel` action's `harness` from the host type.
2. In `src/plugins/conversations/shared.ts`, declare the contract tuple with a comment naming the host copy and the parity test, derive the `ConversationModelPair` harness type and the internal model-pair guard from it, and leave the file import-free. In `web/src/plugins/conversations/model-pairs.ts`, import the tuple value and the pair type from `@shared/plugins/conversations/shared`, derive the `modelGroups` harness type from the tuple element type, and group by enumerating the tuple.
3. In `src/acp/launch.ts`, widen `PersonaHarness.harness` to `string`, make `acpLaunchFor` return the opencode launch for `opencode`, the Claude launch for `claude`, and `undefined` otherwise, and leave `acpLaunchForEntry` and its bundled-adapter branches unchanged. In `src/agent/execute.ts`, guard the `acpLaunchFor` result for `undefined` before reading its `env`, `command`, and `args`, throwing the adapter message for the pair's harness. In `src/conversations/sessions.ts`, check the launch before connecting: on `undefined`, call `hooks.onError` with the adapter message and throw an `Error` carrying the same message, storing nothing.
4. Add the parity assertion and the refusal cases named under Tests, then update the refusal sentence in `product/specs/conversations.md`. No `help/` or user-documentation page describes the harness list at this level, so none changes.

## Tests

1. `src/plugins/conversations/shared.test.ts` — a parity case asserting the contract tuple equals the host tuple member for member and in order (requirements 5 and 6).
2. `src/acp/launch.test.ts` — a case asserting `acpLaunchFor` returns `undefined` for a `codex` pair, so a codex model is never handed to the Claude adapter (requirement 9); the existing claude and opencode cases pin the preserved launches.
3. `src/conversations/sessions.test.ts` — a case asserting a `codex` pair is refused: `onError` receives `no ACP adapter for harness "codex".`, `session()` throws the same message, `connectAcp` is never called, and the conversation holds no session afterwards (requirement 10).
4. The existing suites that pin preserved behavior stay green unchanged: `src/conversations/manager.test.ts`, `src/conversations/responder.test.ts`, and `web/src/plugins/conversations/ConversationComposer.test.tsx`, plus the payload validation cases in `src/plugins/conversations/shared.test.ts`.

## Out of scope

- Adding a third conversation harness such as `codex` to the tuple. A future widening changes only the two tuple copies and the launch helper's adapter branch, and is exactly what the parity test protects.
- Changing the Claude adapter invocation in `acpLaunchFor` to the bundled-adapter binary that `acpLaunchForEntry` uses. That pre-existing difference between the two helpers is not this change's debt.
- Any wire, payload-schema, or stored-record change. The accepted harness strings and their order are unchanged.
- New tests for the web picker's grouping beyond keeping `ConversationComposer.test.tsx` green; grouping behavior is unchanged.

## Verification

Run `$janissary/scripts/run.mjs check-diff` (run as `npm --silent run check:diff -- --quiet` in this checkout) and confirm lint, typecheck, and the related server and client tests pass. Then confirm manually, by the refusal case in `src/conversations/sessions.test.ts`, that a `codex` pair reports `no ACP adapter for harness "codex".` with no connection attempted; the visible failure this guards against is a conversation silently running the Claude adapter on a codex model. Finally confirm by reading that no remaining production file restates the two harness names as a hand-written list or union for conversations: searching `src/` and `web/src/` for `'claude' | 'opencode'` and `['claude', 'opencode']` should find only the two tuple declarations.
