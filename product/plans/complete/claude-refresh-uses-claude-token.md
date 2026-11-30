# Claude model refresh falls back to the claude-token credential

**Complexity: 4/10** — ~25 added production lines, 1 file, 8 requirements, 7 scenarios, 1 new unit (p=4.91)

## Goal

The Models tab's Refresh reads the Anthropic model list only when `ANTHROPIC_API_KEY` is set in the Janissary process. A user who keeps a Claude credential in `.janissary/claude-token` sees `claude skipped: ANTHROPIC_API_KEY is not set.` even though a credential is configured. This change lets the Claude provider use the `claude-token` credential when no API key is set, so a configured token counts as a configured Claude credential for model refresh. The API key keeps priority, and the skip message changes to name both sources so it stops pointing at a single variable the user has already satisfied through the token file.

## Requirements

1. When `ANTHROPIC_API_KEY` is set and non-empty, the Claude provider sends the key in the `x-api-key` header, as it does today, regardless of whether `claude-token` is also set.
2. When `ANTHROPIC_API_KEY` is unset or empty and a non-empty `claude-token` value is loaded, the Claude provider lists models from `GET https://api.anthropic.com/v1/models` with an `Authorization: Bearer <token>` header and an `anthropic-beta: oauth-2025-04-20` header, alongside the existing `anthropic-version` header.
3. When neither `ANTHROPIC_API_KEY` nor a `claude-token` value is present, the Claude provider is skipped with the reason `neither ANTHROPIC_API_KEY nor claude-token is set` and calls no network endpoint.
4. The `claude-token` value used by the provider is the one `loadProjectTokens` read at startup, which is the project's `.janissary/claude-token` or, when the project has none, the user's `~/.janissary/claude-token`.
5. A whitespace-only `claude-token` file is treated as absent, as it already is for every token file.
6. Pagination, duplicate-id detection, cursor checks, HTTP status failures, and the 30-second timeout behave the same for the token path as for the key path.
7. A Refresh where the Claude provider is skipped reports the new reason in the `Models not refreshed:` or `Models refreshed:` line, following the existing skip format.
8. An HTTP rejection of the token path (for example 401) is reported as a Claude `failed` outcome with the status text, the same as an HTTP rejection of the key path. It is not reported as skipped.

## Design decisions

- The API key remains the first choice because it is the explicit provider setting and existing behavior depends on it. The token is consulted only when the key is absent. This follows the precedence already used by the harness token loader, where a project file is consulted before a home file.
- The `claude-token` value is sent as an OAuth bearer credential, not as `x-api-key`, because it is a subscription token from `claude setup-token` and is not an API key. This relies on Assumption 3.
- The provider reads the loaded token through the same accessor the rest of the process uses for project credentials, rather than reading the file again, so the refresh sees the same value the spawned harnesses receive. This matches how `ANTHROPIC_API_KEY` is read from the environment at the call site.
- The skip reason is changed to name both sources. This is a user-visible wording change and is recorded in the spec and the user documentation.
- No new notification event, toggle, or catalog field is added.

## Preserved behavior

1. An `ANTHROPIC_API_KEY` request sends `x-api-key` and `anthropic-version: 2023-06-01`, walks pages by `after_id`, and merges records in provider order. Negative assertion: the key path must not send an `Authorization` header and must not send the OAuth beta header. Test: `walks pages by last_id and sends the required headers` in `src/models/providers/anthropic.test.ts`.
2. Malformed pages, a non-advancing cursor, and a duplicate model id still fail the provider with no partial records. Negative assertion: no partial records are returned on any of these failures. Test: `fails malformed pages, non-advancing cursors, and duplicate ids without partial records` in `src/models/providers/anthropic.test.ts`.
3. HTTP status and timeout failures still report `503` and `timed out after 30 s`. Negative assertion: a failed request is never reported as skipped. Test: `reports HTTP status and timeout failures` in `src/models/providers/anthropic.test.ts`.
4. The refresh notification still starts `Models refreshed:` or `Models not refreshed:` and lists reached harnesses before skipped ones. Negative assertion: a skipped Claude provider must not suppress the other providers' lines. Test: the existing summary test in `src/models/groups.test.ts` around line 76.

## Assumptions

1. `src/models/providers/anthropic.ts:14` reads `const apiKey = options.apiKey ?? process.env.ANTHROPIC_API_KEY;` and `:15` returns `skipped` with `'ANTHROPIC_API_KEY is not set'` when it is empty.
2. `src/project/tokens.ts` `PROJECT_TOKENS` has a row `name: 'claude'`, `file: 'claude-token'`, `env: ['CLAUDE_CODE_OAUTH_TOKEN']`, and `getProjectTokens()` returns the loaded map, which `loadProjectTokens` fills at startup from the project directory first and the home directory second.
3. Anthropic accepts a `claude setup-token` subscription credential as a Bearer token with the `oauth-2025-04-20` beta header. This is not confirmed by Anthropic documentation for the `/v1/models` endpoint specifically. The fix is written so that if the endpoint rejects it, the outcome is a visible `failed` line with the HTTP status, not a silent skip, and the user can remove the token file to return to the key-only path.
4. `src/models/manager.ts` constructs the Claude fetcher as `options.providers?.claude ?? fetchAnthropicModels` and calls it with only an abort signal, so the provider module is the place that resolves credentials.
5. `src/models/groups.test.ts:76` and `:82` pin the skip string `ANTHROPIC_API_KEY is not set` in a summary test, and `src/models/providers/anthropic.test.ts:38-41` pins it in the skip test. Both change with this plan.

## Existing functionality

1. `getProjectTokens()` in `src/project/tokens.ts`, which returns the already-loaded `claude` credential without a second file read.
2. `fetchAnthropicModels(refreshSignal, options)` in `src/models/providers/anthropic.ts`, whose `options.apiKey` and `options.fetcher` injection points the tests already use. The new `oauthToken` option follows the same shape.
3. `readToken` and `loadProjectTokens` in `src/project/tokens.ts`, which already treat a whitespace-only file as absent.
4. `firstLine`, `isTimeout`, and `PROVIDER_TIMEOUT_MS` in `src/models/providers/result.ts`, used unchanged for failure reporting.
5. The `skipped`/`failed` outcome shape and `summarizeModelRefresh` in `src/models/groups.ts`, which carry the new reason without change.

## Implementation steps

1. In `src/models/providers/anthropic.ts`, extend `AnthropicFetchOptions` with an optional `oauthToken` value. In `fetchAnthropicModels`, resolve the API key first from `options.apiKey` then `process.env.ANTHROPIC_API_KEY`, and if it is empty, resolve the token from `options.oauthToken` then `getProjectTokens().claude`. Import `getProjectTokens` from `../../project/tokens.js`. If neither is present, return the skip with the reason `neither ANTHROPIC_API_KEY nor claude-token is set`. Build request headers from whichever credential was resolved: `x-api-key` for a key, or `Authorization: Bearer` plus `anthropic-beta: oauth-2025-04-20` for a token. Thread a credential object through `fetchAnthropicPages` and `fetchAnthropicPage` in place of the bare `apiKey` string. Keep the file under the 200-line limit; if it grows past it, move header construction into a sibling module such as `src/models/providers/anthropic-auth.ts` and import it with a `.js` extension.
2. Run `$janissary/scripts/run.mjs check-diff` after this step.
3. Update `src/models/providers/anthropic.test.ts` per the Tests section, changing the skip test to the new reason and adding the token-path tests.
4. Update `src/models/groups.test.ts` lines 76 and 82 to the new skip reason string.
5. Run `$janissary/scripts/run.mjs check-diff` after tests.
6. Update `product/specs/models-tab.md` Refresh section: the Claude bullet names the key first and the token second, and the two example lines use the new skip reason.
7. Update `help/models.md` line 26 to describe the token fallback and the new skip reason.
8. Update `documentation/user-documentation/tab-types/models.md` lines 29 and 33 to describe the same behavior and the new skip line.
9. Update `documentation/user-documentation/advanced-agents/tokens.md`: the `claude-token` row's "What it enables" column gains the model refresh, and the "Other providers" paragraph notes that a Claude token file also serves Refresh when no Anthropic API key is set.
10. Run `$janissary/scripts/run.mjs check-diff` after docs.

## User interface

1. The Models tab Refresh button and its spinner are unchanged.
2. The notification line for Claude, when no key and no token are configured, reads `claude skipped: neither ANTHROPIC_API_KEY nor claude-token is set.` in the skipped position of the existing order.
3. When only `claude-token` is configured and the endpoint accepts it, the Claude group is reached and its visible count appears in the `Models refreshed:` line in the reached position of the existing order.
4. When only `claude-token` is configured and the endpoint rejects it, the line reads `claude failed: 401 Unauthorized.` in the failed position of the existing order, and the catalog keeps its previous Claude entries.

## Tests

1. In `src/models/providers/anthropic.test.ts`, a test that with `apiKey` set and `oauthToken` also set, the request carries `x-api-key` and no `Authorization` header. Ties to Requirement 1.
2. In the same file, a test that with no `apiKey` and `oauthToken: 'sk-ant-oat01-test'`, the request carries `Authorization: Bearer sk-ant-oat01-test`, `anthropic-beta: oauth-2025-04-20`, and no `x-api-key` header, and the records are returned. Ties to Requirement 2.
3. In the same file, a test that with no `apiKey` and no `oauthToken`, the result is `skipped` with the reason `neither ANTHROPIC_API_KEY nor claude-token is set` and the fetcher is not called. Ties to Requirement 3.
4. In the same file, a test that with no `apiKey` and `oauthToken` set, a 401 response yields `failed` with reason `401 Unauthorized`, not `skipped`. Ties to Requirement 8.
5. In the same file, a test that with no `apiKey` and `oauthToken` set and a timeout, the result is `failed` with `timed out after 30 s`. Ties to Requirement 6.
6. In `src/models/providers/anthropic.test.ts`, a test that when `oauthToken` is absent from options, the provider reads the token from `getProjectTokens()` by seeding it through `loadProjectTokens` on a temporary directory. Ties to Requirements 4 and 5, and covers the whitespace-only case by a second seeded directory whose file holds only whitespace. Place the seeding helper following the write helper pattern in `src/project/tokens.test.ts`.
7. In `src/models/groups.test.ts`, the existing summary expectations at lines 76 and 82 use the new reason string. Ties to Requirement 7.

## Out of scope

- Changing how `claude-token` reaches spawned harnesses, the sandbox, or remote forwarding.
- Adding a separate Anthropic model-refresh credential setting or a new token file.
- Verifying against a live Anthropic account. The check below is by reading and by the mocked tests.
- Retrying a rejected token through the key path or any other fallback order.
- Changing the OpenCode or Codex providers.

## Verification

1. Run `$janissary/scripts/run.mjs check-diff`. It must pass lint, typecheck, and the server tests for `src/models` and `src/project`.
2. Reading check: open `src/models/providers/anthropic.ts` and confirm that the key is read before the token, that the token is read from `getProjectTokens().claude` when no option is passed, and that a skip is returned only when both are empty. Open `product/specs/models-tab.md`, `help/models.md`, and `documentation/user-documentation/tab-types/models.md` and confirm each describes the `claude-token` fallback and that the spec and user documentation name `neither ANTHROPIC_API_KEY nor claude-token is set` as the skip reason. A failure would be any remaining sentence that says Claude needs `ANTHROPIC_API_KEY` with no mention of the token.
3. Manual end-to-end check: with `ANTHROPIC_API_KEY` unset and `.janissary/claude-token` present, start Janissary, open the Models tab, press Refresh, and read the notification. It should not contain `ANTHROPIC_API_KEY is not set`. With both files and the variable absent, it should read `claude skipped: neither ANTHROPIC_API_KEY nor claude-token is set.` A failure looks like the old skip text while the token file is present.
