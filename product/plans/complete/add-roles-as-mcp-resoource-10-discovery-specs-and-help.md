# Add the roles discovery sentence, the mcp resources line, and the spec and help updates

**Complexity: 2/10** — ~4 production lines across 2 files, 4 requirements, 3 scenarios (p=4.05)

Source plan: `./product/plans/complete/add-roles-as-mcp-resoource.md`. Depends on: `add-roles-as-mcp-resoource-5-local-endpoint-roles-wiring.md`, `add-roles-as-mcp-resoource-9-local-catalog-push-and-notice.md`.

## Goal

Tell harnesses and operators that the roles resources exist, and bring every spec and help page the feature changes into agreement with the shipped behavior. `MCP_INSTRUCTIONS` gains one sentence naming the roles resources directly after the catalog sentence, the `mcp` command's running output lists the two roles URIs at the end of its resources line, and the five specs plus `help/mcp.md` describe the roles resources, the relayed read, the far host's local catalog copy with its notifications, and the new feed line. No behavior changes in this subplan.

## Requirements

1. `MCP_INSTRUCTIONS` carries exactly this sentence directly after the `models://catalog` sentence and before the web sentence: `Read \`roles://catalog\`, or \`roles://catalog/<role>\` for one role, to choose the \`harness\`, \`model\`, and \`effort\` for \`harness\` \`launch\` by role.` (source requirement 24).
2. While the server runs, `mcp` prints the resources line as `resources: models://catalog, models://catalog/{harness}, harness://runs/{runId}, roles://catalog, roles://catalog/{role}`, with the two roles URIs appended at the end (source requirement 25).
3. `product/specs/mcp-server.md`, `product/specs/roles.md`, `product/specs/harness.md`, `product/specs/remote-server.md` and `product/specs/notifications.md` each describe the parts of this feature they own as the design decisions enumerate: the roles resources and their metadata, fallback, freshness and errors; the relayed far-side read with its grace and last-known listing rules; the far host's copy of the local catalog, its ready and change sends, its notifications and protocol version 54; and the `Model catalog sent to <host>.` line under `models-refresh` (source requirement 26, specs half).
4. `help/mcp.md` names the roles resources beside the catalog resources in its resources line and its resources paragraph, and its startup-instructions paragraph matches the new sentence order (source requirement 26, help half).

## Design decisions

- In `src/mcp/instructions.ts`, insert the requirement 1 sentence as its own array element directly after the catalog sentence at line 16 and before `WEB_STARTUP_SENTENCE` at line 17, keeping the one-sentence-per-element shape of the array. It is one sentence because Claude Code caps server instructions at 4,096 characters and re-sends them every turn, and the web sentence must remain last [Assumption 2].
- In `src/commands/mcp.ts`, import `ROLES_RESOURCE_URI` and `ROLE_RESOURCE_TEMPLATE` from `../mcp/roles-resource.js` beside the existing catalog constants import at line 5, and append both to the `RESOURCES` array at line 8 after `RUN_RESOURCE_TEMPLATE`, which yields requirement 2's line by the existing join. The constants are imported, never re-spelled, so the command and the registration cannot drift.
- Spec edits land at these verified anchors, each replacing the sentence that today asserts the far host reads its own catalog or sends no notifications: in `product/specs/mcp-server.md`, the startup-instruction paragraph at line 59 gains the roles sentence before its last-sentence claim; a roles-resources paragraph is added beside the catalog paragraph at line 79; the far-host sentences at line 81 and the last sentence of line 83 are replaced with the local-copy, ready-send, change-send and far-notification behavior; the `Remote relay` section at line 124 gains the `roles` relay name, its unadvertised status, the grace rules and the listing's last-known fallback; and the `mcp` output block at line 106 with its explanation at line 109 gains the two roles URIs. In `product/specs/roles.md`, the `Resolving a role by name` section at line 241 gains a pointer to the per-role resource's identical trim, case-insensitive, file-only matching. In `product/specs/harness.md`, lines 531, 533 and 535 are rewritten from own-catalog wording to the launching host checking and serving the local catalog copy on a far host, with far notifications. In `product/specs/remote-server.md`, line 1101 (far admission) and line 1111 (far resources and no notifications) are rewritten the same way, and a `Protocol version 54` paragraph is added after the version 53 paragraph at line 366 describing the optional provision catalog, the `models-catalog` frame on ready and on change, and the version-53 refusal. In `product/specs/notifications.md`, the `models-refresh` entry at line 140 gains the `Model catalog sent to <host>.` line with its attribution.
- In `help/mcp.md`, append the two roles URIs to the resources line at line 12 and extend the single long paragraph at line 26, which offers the catalog resources and then describes the startup instructions, with the roles resources beside the catalog offer and the roles sentence among its instructions clauses, keeping commands-table order and format untouched. Only specs and this help page are named as requirements; user and developer documentation pages are owned by the separate documentation update and are not edited by this feature's plans.
- Pinned tests move with the text in the same change: `RUNNING_OUTPUT` at `src/commands/mcp.test.ts:12` and the literal list in `prints the running block with tools and resources` gain the appended URIs, as does the same-file `advertises the catalog and run resource URIs` literal list, renamed to name the roles URIs it now also expects (required for green; same pinned list, rating unchanged), and the expected instruction tail in `names the catalog resource before the web sentence` at `src/mcp/handler-schema.test.ts:180` becomes the child, catalog, roles and web sentences in that order.

## Preserved behavior

1. Web sentence last: `WEB_STARTUP_SENTENCE` remains the final startup sentence after the roles sentence is inserted before it. The regression to guard against is the roles sentence being appended after the web sentence. Keep `introduces the web tool as the last startup sentence` in `src/mcp/handler-schema.test.ts` passing.

## Assumptions

1. The catalog sentence the roles sentence follows ends the instructions array's catalog clause: `src/mcp/instructions.ts:16` `'Read \`models://catalog\`, or \`models://catalog/<harness>\` for one harness, to choose a \`model\` for \`harness\` \`launch\`; a record marked \`disabled\` is refused.',` with `WEB_STARTUP_SENTENCE` as the next element at line 17.
2. The startup-instruction test pins the catalog sentence directly before the web sentence today: `src/mcp/handler-schema.test.ts:180` `` expect(instructions?.endsWith(`${childSentence} ${catalogSentence} ${WEB_STARTUP_SENTENCE}`)).toBe(true); ``.
3. The `mcp` command test pins the running output's resources line as one literal: `src/commands/mcp.test.ts:12` `const RUNNING_OUTPUT = 'status: running\nurl: http://127.0.0.1:43127/mcp\nport: 43127\ntools: question, memory, web, open, edit, harness\nresources: models://catalog, models://catalog/{harness}, harness://runs/{runId}';`.
4. The spec sentences this subplan replaces exist at the cited lines: `product/specs/mcp-server.md:81` `On a far host the endpoint reads its own effective catalog once when the remote session's run host is built`, `product/specs/harness.md:531` `The host that launches the child checks its own catalog, so a delegation on a remote host validates against that host's catalog, never the caller's.`, and `product/specs/remote-server.md:1111` `The far-side MCP endpoint also serves the read-only \`models://catalog\` and \`models://catalog/{harness}\` resources from the remote host's own effective catalog (see [[mcp-server]]).`.

## Existing functionality

1. `MCP_INSTRUCTIONS` and its array shape: `src/mcp/instructions.ts:5` `export const MCP_INSTRUCTIONS = [` with `WEB_STARTUP_SENTENCE` exported at line 3 and kept last by construction.
2. The `RESOURCES` list the `mcp` command renders: `src/commands/mcp.ts:8` `const RESOURCES = [CATALOG_RESOURCE_URI, HARNESS_CATALOG_TEMPLATE, RUN_RESOURCE_TEMPLATE];`.
3. The spec sections named in the design decisions, notably `product/specs/mcp-server.md:79` `The same endpoint also serves two read-only catalog resources, \`models://catalog\` and the per-harness template \`models://catalog/{harness}\`` as the paragraph the roles paragraph sits beside, and `product/specs/remote-server.md:366` `Protocol version 53 adds the delegated-child projection frames.` as the paragraph version 54 follows.

## Implementation steps

1. Discovery text: insert the roles sentence into `MCP_INSTRUCTIONS` in `src/mcp/instructions.ts` and append the two imported constants to `RESOURCES` in `src/commands/mcp.ts`, then update the pinned expectations in `src/mcp/handler-schema.test.ts` and `src/commands/mcp.test.ts` and add the new case below. Build: `$janissary/scripts/run.mjs check-diff`.
2. Specs and help: apply the enumerated edits to `product/specs/mcp-server.md`, `product/specs/roles.md`, `product/specs/harness.md`, `product/specs/remote-server.md`, `product/specs/notifications.md` and `help/mcp.md` exactly at the anchors the design decisions cite, replacing every own-catalog and no-far-notifications sentence those anchors name. Build: `$janissary/scripts/run.mjs check-diff`.

## UI design

1. **`mcp` transcript output.** The `resources:` line gains the two roles URIs at its end exactly as requirement 2 shows; a long line wraps in the transcript as it does today. Source: requirement 2.
2. **Harness startup instructions.** A connecting harness receives the roles sentence between the catalog sentence and the web sentence, so it can discover the roles resources unprompted; Janissary renders nothing for the sentence itself. Source: requirement 1.

## Tests

In `src/mcp/handler-schema.test.ts`:

- `names the roles resources after the catalog sentence`: the roles sentence appears exactly once in `MCP_INSTRUCTIONS`, directly after the catalog sentence and before `WEB_STARTUP_SENTENCE`, with the updated tail of `names the catalog resource before the web sentence` asserting child, catalog, roles and web in that order.
- `introduces the web tool as the last startup sentence` keeps passing unchanged (Preserved behavior 1).

In `src/commands/mcp.test.ts`:

- `prints the running block with tools and resources` expects requirement 2's exact resources line through the updated `RUNNING_OUTPUT` literal and its split-line expectation.

The spec and help edits are checked by reading them beside the code, as the Verification section describes; no automated test covers markdown prose in `product/specs/` or `help/` beyond the command table order test that already reads `help/`.

## Out of scope

- Any behavior change: the sentence, the line and the prose describe what the nine earlier subplans already shipped.
- Editing any page under the user or developer documentation trees: those pages are owned by the separate documentation update, so a gap there is a follow-up candidate for that update, not a requirement of this plan.
- Rewriting spec sections beyond the anchors enumerated, including the far-host catalog sentences in specs not named in requirement 3.

## Verification

Run `$janissary/scripts/run.mjs check-diff`; it must report lint, typecheck and the related tests passing.

Then read each edited spec paragraph beside the code it describes and confirm agreement: `mcp-server.md` against `src/mcp/roles-resource.ts`, `src/remote/serve-mcp.ts` and `src/mcp/instructions.ts`; `roles.md` against the matching rules in `src/mcp/roles-resource.ts`; `harness.md` and `remote-server.md` against `src/remote/serve-delegation.ts`, `src/remote/catalog-push.ts` and the version comment in `src/remote/protocol.ts`; `notifications.md` against `src/models/manager.ts` `report`. A spec sentence still claiming the far host reads its own catalog, sends no catalog notifications, or that the web sentence directly follows the catalog sentence is a failure.

Finally, end-to-end in a scratch instance: open a Claude harness tab with MCP enabled and list the `janissary` server's resources; read `roles://catalog` and compare with `roles list`; run `mcp` and expect requirement 2's line. For the remote path, start a remote harness on a second host whose `.janissary/known-models.json` differs from the local catalog, read `models://catalog` and `roles://catalog` far-side and expect both to match the local endpoint; delete a model locally and expect the far read to show it disabled, a far launch naming it refused, and one `Model catalog sent to <host>.` line; detach, delete a second model, reattach, and expect the far read updated with no new line. Any mismatch is a failure of this subplan's claim that the text now matches the behavior.
