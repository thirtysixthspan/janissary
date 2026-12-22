# Add the TTS provider-disabled notice to the notifications spec

**Complexity: 1/10** — 0 production lines and files, 3 spec requirements, no test scenarios (p=2.56)

## Goal

`product/specs/tts.md` says a local `tts` that disables a provider posts `TTS provider "<name>" disabled: <reason>.` to the notifications tab and links `[[notifications]]` for it, but `product/specs/notifications.md` describes only the web provider line under its `plugin-failure` event. Bring the notifications spec up to date so it names the TTS line too, and make the tts spec name the event so the two specs point at each other. The change is spec prose only and describes only the typed-command behavior that exists on this branch.

## Requirements

1. The `plugin-failure` bullet in `product/specs/notifications.md` says a local `tts` that disables a provider reports through the event as `TTS provider "<name>" disabled: <reason>.`, attributed to the tab the command ran in, linking `[[tts]]`. Source: the backlog entry, "extend the `plugin-failure` bullet's sentence ... so it also says a local `tts` that disables a provider reports through this event".
2. The same bullet says a remote `tts` posts no such notification. Source: the backlog entry, "and that a remote `tts` posts none".
3. The Disabled providers section of `product/specs/tts.md` names the `plugin-failure` event for its notification. Source: the backlog entry, "consider naming the `plugin-failure` event in the Disabled providers section of `product/specs/tts.md`".

## Design decisions

- Extend the existing web-provider sentence rather than adding a new bullet, because both lines come from the same `reportProviderDisabled` callback and the same event (Assumption 1).
- Describe only the typed `tts` path through the tab service; the ACP and MCP paths added by later subplans describe their own notices in their own spec sections (Assumption 3).
- Keep the web-provider wording and its `[[web-search]]` link unchanged, so the web line stays as it was.

## Preserved behavior

1. The web provider notice stays `Web provider "<name>" disabled: <reason>.` on `plugin-failure`; the spec must not drop or reword it. `src/web/disabled-notice.test.ts` "returns a callback that posts the disabled-provider notice" pins it.

## Assumptions

1. `src/web/disabled-notice.ts:9` posts `` notify(managers, 'plugin-failure', label, `${subject} provider "${name}" disabled: ${reason}.`) `` with `subject = 'Web'` by default.
2. `src/tts/tab-tts.ts:17` sets `subject: 'TTS'` in `ttsRoute`, and `src/web/tab-route.ts:48` passes `reportProviderDisabled(managers, label, route.subject)` only on the local branch; the remote branch at `src/web/tab-route.ts:33` (`if (root === undefined)`) goes through `withRemoteTabPort` and posts nothing.
3. ACP and MCP TTS notice paths come later, in `product/plans/ready/tts-command-elevenlabs-16-acp-tts-tool.md` and `product/plans/ready/tts-command-elevenlabs-18-mcp-local-tts-executor.md`.

## Existing functionality

1. `product/specs/notifications.md:260` holds the `plugin-failure` bullet with the web-provider sentence `A local \`web search\` or \`web fetch\` that disables a provider also reports through this event`; it is extended here.
2. `product/specs/tts.md:67` holds the TTS notification sentence `When a local \`tts\` disables a provider, one notification`; it gains the event name.
3. `src/web/disabled-notice.test.ts` "posts the notice with the given subject" and `src/tts/tab-tts.test.ts:134` already pin the `TTS provider "elevenlabs" disabled: ...` line on `plugin-failure`.

## Implementation steps

1. In `product/specs/notifications.md`, extend the `plugin-failure` bullet after the web-provider sentence: a local `tts` that disables a provider reports as `TTS provider "<name>" disabled: <reason>.`, attributed to the tab the command ran in (see `[[tts]]`), and a remote `tts` posts none. Build command: `$janissary/scripts/run.mjs check-diff`.
2. In `product/specs/tts.md`'s Disabled providers section, say the notification is the `plugin-failure` event. Build command: `$janissary/scripts/run.mjs check-diff`.

## Tests

Documentation-only plan with no code changes; no new tests. The existing tests named under Existing functionality already pin the notice text and event, and the documents are verified by reading them.

## Out of scope

- The ACP workspace runner and local MCP executor notice paths (subplans 16 and 18), which document their own behavior.
- The second `product/backlog/pull-request.md` entry about workspaced-tab clip lifetime.
- Any code, test, help, or user and developer documentation change.

## Verification

Run `$janissary/scripts/run.mjs check-diff`. Then read the `plugin-failure` bullet in `product/specs/notifications.md` and the Disabled providers section of `product/specs/tts.md`: the TTS line must match `TTS provider "<name>" disabled: <reason>.` exactly as `reportProviderDisabled` builds it with subject `TTS`, both specs must link each other, the remote case must say none is posted, and the web-provider sentence must be unchanged. A missing remote clause, a differing line, or any mention of agent or MCP paths shows the edit is incomplete.
