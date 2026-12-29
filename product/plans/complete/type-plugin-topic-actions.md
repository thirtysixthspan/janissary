# Type each plugin topic handler by its action
**Complexity: 5/10** — About 110 added lines, 4 requirements and 12 scenarios (p=5.42)

## Goal

Make TypeScript reject a handler registered under the wrong topic. Give conversation, session and database actions dedicated modules so a maintainer can find each handler by name.

## Requirements

1. “Tie each plugin topic to its own action type” means the compiler must reject a sessions handler in the conversations row.
2. “Move the inline action handlers” means conversation, session and database actions each have a dedicated module. Keep the tabs focus handler next to the table.
3. “Delete the topic checks” means the dispatcher selects the row once. Keep the checks for valid targets, verbs and runscript names.
4. “The session handlers act only through the row that authorizes them” requires tests for opening a diff from an eligible live row and refusing the same action on a parked row.

## Design decisions

- Use a mapped table of generic topic sources and extract each action from the existing union. Keep the generic lookup private and derive its key from the action itself.
- Move the handlers with their existing comments and leave the remote database helpers private to the database module.
- Keep the existing return adapters for void handlers and the public overloads. The commands and models adapters already handle both synchronous and awaited actions.

## Preserved behavior

1. Conversation verbs must reach their own manager. “reads the manager view and routes every action” guards against lost requests.
2. A row must offer the requested session verb. “refuses close on a parked row, which that row does not offer” guards against closing an unrelated tab.
3. Local database actions must publish once. “emits the change signal once per action, whatever the action was” guards against duplicate signals.
4. Remote database failures must preserve the request ID. “records one refusal under the plugin request id when the remote session is gone” guards against a missing reply.
5. A closed tab must stay unfocused. “does nothing for a label with no open tab” guards against a stale focus request.
6. Schedule and connection results must stay synchronous. “keeps existing schedule and connection action results synchronous” guards against wrapping them in promises.
7. Invalid runscript names must have no effects. “does nothing for the invalid name %j on the four named actions” guards against unchecked file operations.
8. Command edits must return a promise. “awaits one toggle, publishes the edited snapshot, and returns undefined” guards against early success.
9. Model deletion must deliver refusals asynchronously. “returns and awaits the Models Delete refusal through the declared topic capability” guards against losing the error.
10. Plugins must declare a topic before acting. “throw for a topic the declaration never named” guards against bypassing the manifest.

## Assumptions

1. The host checks the manifest before dispatch in src/plugins/context.ts:82, “requireDeclaredTopic”.
2. The test suite calls the runscript handler directly with runscript actions in src/plugins/runscript-topic-actions.test.ts:444, “const actions”.
3. The two awaited actions are defined in src/plugins/api/topic-action-capability.ts:5, “AwaitedTabPluginTopicAction”.

## Existing functionality

1. Use the discriminated union at src/plugins/api/topics/index.ts:104, “TabPluginTopicAction”, for all nine rows.
2. Reuse the action filter in src/plugins/schedule-topic-actions.ts:4, “ScheduleAction”.
3. Keep the authorization lookup in src/sessions/manager.ts:121, “offers”, for session actions.
4. Keep remote replies on the existing publication path in src/plugins/topic-actions.ts:46, “publish”.

## Implementation steps

1. In src/plugins/topics.ts, parameterize TopicSource by topic and map TOPIC_SOURCES over the notification topics. Use a generic lookup in runTopicAction and keep its overloads. Narrow the tabs, schedule and runscript handlers and use the commands, models and connections adapters directly. Check with $janissary/scripts/run.mjs check-diff.
2. Move actOnConversations and the session handlers to src/plugins/conversation-topic-actions.ts and src/plugins/session-topic-actions.ts. Rename src/plugins/topic-actions.ts to src/plugins/database-topic-actions.ts and move actOnDatabases there. Use the narrowed database action to distinguish a remote target. Check with $janissary/scripts/run.mjs check-diff.
3. Add the session diff cases and narrow the runscript test fixture. Check with $janissary/scripts/run.mjs check-diff.

## Tests

Use src/plugins/topics.test.ts to verify that a live session offering diff opens the workspace diff once and a parked row leaves it closed. Run the existing routing, authorization and return-value checks there and in src/plugins/runscript-topic-actions.test.ts. Run src/eslint-plugin-boundaries.test.ts and scripts/import-cycles.test.mjs for the new imports.

## Out of scope

The public plugin contract, topic payloads, notification delivery and session permissions stay as they are.

## Verification

Run $janissary/scripts/run.mjs check-diff using npm --silent run check:diff -- --quiet. In a temporary compiler check, substitute the session handler for the conversation handler. Expect a type error on that row. A successful compilation would expose the original defect. Restore the correct handler and verify the diff again.
