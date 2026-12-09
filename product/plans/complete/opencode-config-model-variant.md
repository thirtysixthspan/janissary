# fix(harness): launch opencode with its model and variant in OPENCODE_CONFIG_CONTENT

**Complexity: 6/10** — 12 requirements, ~20 test scenarios, 8 production files across harness, dialog and ACP paths, ~60 added lines (p=6.40)

## Goal

The opencode harness tab passes its model on the command line as `--model <id>` and drops any requested effort. The installed opencode 2.x TUI no longer has a `--model` flag (`opencode --help` on v2.4.1 lists only `--standalone`, `--server`, `--auto`, `--continue`, `--session`, `--prompt`), so a model choice can't reach the binary that way. OpenCode reads both the model and its variant from configuration, and `OPENCODE_CONFIG_CONTENT` already carries Janissary's inline MCP config layer for the same launch. This fix moves the model, and the effort as the model's variant, into that one config layer for every opencode harness launch: the `harness` command, the New harness dialog, and MCP/delegated launches, which all share one command builder. The ACP launch paths that already use `OPENCODE_CONFIG_CONTENT` also carry the variant there, so a role entry's opencode effort takes effect instead of being dropped. The issue text: "update opencode harnesses to launch by specifying model and variant in the config instead of on the command line. then env variable OPENCODE_CONFIG_CONTENT can be used. update the janissary command, janissary dialog and janissary mcp as necessary." The user added during the run: "update acp codepaths if necessary as well".

## Requirements

1. An opencode harness launched with a model carries no `--model` argument; the model reaches opencode as the `model` key of an `OPENCODE_CONFIG_CONTENT` assignment that prefixes the command ("specifying model … in the config instead of on the command line").
2. An opencode harness launched with a model and an effort carries the effort as the model's variant, written `<model>#<effort>` in the config's `model` key ("specifying model and variant in the config").
3. An opencode harness launched with MCP and a model carries a single `OPENCODE_CONFIG_CONTENT` assignment that holds both the MCP server block and the model ("OPENCODE_CONFIG_CONTENT can be used").
4. An opencode harness launched with neither a model nor MCP carries no `OPENCODE_CONFIG_CONTENT` assignment.
5. An opencode harness launched with MCP and no model carries the same MCP-only config as before.
6. `harness opencode --effort <level>` without `--model` is refused with `OpenCode effort is a model variant and requires --model.` and no tab opens ("update the janissary command as necessary").
7. In the New harness dialog, the **Effort** dropdown is disabled while opencode is selected with no model, and its value is cleared to the default, so **Create** never submits an opencode effort without a model ("update the janissary dialog as necessary").
8. Picking a model for opencode in the dialog re-enables **Effort**; switching to claude or codex re-enables it regardless of the model.
9. An opencode role entry with an effort launches its ACP agent with `OPENCODE_CONFIG_CONTENT` whose `model` is `<model>#<effort>` ("update acp codepaths if necessary as well").
10. An opencode role entry with no effort launches with the bare model, as before.
11. A conversation's opencode ACP session launches with the bare model; no placeholder variant such as `default` reaches the opencode config.
12. The `agent` command's opencode ACP launch carries the bare model in its config and keeps selecting its effort through the provider's advertised `thought_level` option.

## Design decisions

- Build opencode's config layer in one new pure module, `src/harness/opencode-config.ts`, used by both the harness command builder and the ACP launch, so the `<model>#<variant>` form has one definition. See Assumptions 2 and 3.
- Use the string form `provider/model#variant` rather than the object form, because the opencode catalog ids are already `provider/model` strings and opencode parses the string into `providerID`, `model`, and `variant` itself (Assumption 3).
- `mcp-args.ts` exposes the opencode MCP block as data so the command builder merges it with the model into one JSON object. `mcpArgs('opencode')` keeps returning the same assignment for an MCP-only launch, so its existing tests pin it (Requirement 5).
- The config assignment keeps its place before the program, the same position the MCP-only assignment already takes (Assumption 4).
- The variant is forwarded without validation, like claude's and codex's effort (Assumption 6). Validating against opencode's variant list would need a variant catalog, which is out of scope.
- An effort with no model can't be expressed for opencode, because its config's `model` value must name a provider and model (Assumption 3). The command refuses it rather than silently dropping it, which matches the delegated launch's admission rule (Assumption 7). The dialog prevents building that command.
- The delegated (MCP `harness launch`) path needs no admission change: it already refuses an opencode effort, and its model now reaches the launch through the shared builder. The post-launch session selection still applies and measures the model (Assumption 7).
- `acpLaunchFor` takes the variant as optional. opencode adds it to the config only when given; claude keeps `CLAUDE_THINKING_EFFORT` with `default` when absent, so claude launches don't change.
- The `agent` command doesn't pass a variant to the opencode config because it already selects the effort through ACP `thought_level` with a validated error (Assumption 8). Putting `medium` into the config as well would apply the effort twice and could fail on a model without that variant. The redundant second `OPENCODE_CONFIG_CONTENT` override in `executeAgentRun` is dropped, because the launch env already holds the same value.

## Preserved behavior

1. claude and codex launches keep their `--model` and effort flags unchanged; regression: claude losing `--model` or codex losing `-c model_reasoning_effort`. Pinned by `src/harness/index.test.ts` "appends both --model and codex's effort override when both are given".
2. The opencode launch still probes for `--standalone`; regression: the probe disappears or moves after the config assignment's program. Pinned by `src/harness/index.test.ts` "probes opencode for --standalone even with no model or effort".
3. The opencode MCP-only config keeps its remote server, env-referenced URL and bearer, `oauth: false`, and seven-day execution timeout; regression: a literal token or a changed timeout. Pinned by `src/harness/mcp-args.test.ts` "passes an inline config layer with oauth off and a seven-day execution timeout".
4. An opencode role entry keeps its permission deny rule merged into the same config; regression: the denial overwrites the model or the model overwrites the denial. Pinned by `src/acp/launch.test.ts` "launches an opencode entry as an opencode persona with every permission denied" (updated to expect the variant).
5. An unknown `--model` is still refused before any effort check; regression: an unknown opencode model reported as an effort problem. Pinned by `src/harness/manager.test.ts` "rejects an unknown --model for a harness with a populated catalog before spawning".
6. The dialog's effort selection for claude still builds `--effort`; regression: effort disabled for non-opencode harnesses. Pinned by `web/src/harness/HarnessLaunchDialog.test.tsx` "selecting an effort level includes --effort in the built command".
7. Delegated opencode efforts stay refused at admission; regression: an unvalidated variant admitted. Pinned by `src/harness/delegation/run.test.ts` "refuses an OpenCode effort when no capabilities are supplied instead of skipping the variant check".

## Assumptions

1. `src/harness/index.ts:56` emits `--model ${shellQuote(model)}` for every harness, and `effortArg` at `src/harness/index.ts:19` returns undefined for opencode.
2. `src/harness/mcp-args.ts:46` returns `OPENCODE_CONFIG_CONTENT=${shellQuote(JSON.stringify(config))}` for opencode's MCP block.
3. opencode reads the config `model` as `provider/model` with an optional `#variant` suffix: the published schema's pattern is `^[^/#]+\/[^#]+(?:#[^#]+)?$`, and `OPENCODE_CONFIG_CONTENT='{"model":"anthropic/claude-sonnet-4-5#high"}' opencode debug config --standalone` on v2.4.1 reports `{"providerID":"anthropic","model":"claude-sonnet-4-5","variant":"high"}`.
4. `src/harness/index.ts:62` places the opencode MCP fragment before the program with `parts.unshift(fragment)`, so the command runs as an env-prefixed shell command, locally and on a remote host.
5. `src/acp/launch.ts:25` sets `OPENCODE_CONFIG_CONTENT: JSON.stringify({ model: harness.model })` and `src/acp/launch.ts:56` defaults `entry.effort ?? 'default'` before calling `acpLaunchFor`; `src/conversations/sessions.ts:31` passes `variant: 'default'`.
6. `product/specs/harness.md` says `--effort <level>` is "forwarded verbatim" with "no validation against any fixed set of levels".
7. `src/harness/delegation/admission.ts:128` refuses `'OpenCode effort is a model variant and requires a model.'`, and both hosts supply `variantsFor: () => {}` (`src/harness/delegation/local-service.ts:18`), so every delegated opencode effort is refused.
8. `src/agent/execute.ts:65-69` calls `acpLaunchFor({ harness: 'opencode', model: selected, variant: effort ?? 'medium' })` and then sets `OPENCODE_CONFIG_CONTENT: JSON.stringify({ model: selected })` again; the effort is applied by `selectAcpEffort` in `src/acp/index.ts:137`.
9. The dialog's derived state lives in `nextFields` in `web/src/harness/harness-launch-selection.ts`, and the **Effort** select is `web/src/harness/HarnessLaunchDialog.tsx:134-139`.

## Existing functionality

1. `shellQuote` in `src/shell/quote.ts` quotes the JSON config for the shell, as `mcp-args.ts` already does.
2. The opencode MCP block in `opencodeArgs` (`src/harness/mcp-args.ts:32`) is the data the merged config reuses.
3. The internal-tool denial (`src/acp/internal-tools.ts`, `opencodeDenial`) already merges into an existing `OPENCODE_CONFIG_CONTENT` by parsing it, so a role entry's variant survives that merge unchanged.
4. The fake-binary probe tests at `src/harness/index.test.ts:358` run a built command through real shells; they show what argv opencode receives and can show the env assignment a launch exports.
5. The dialog's disabled-control pattern (`autoApproveEnabled`, `harness-launch-check disabled`) in `HarnessLaunchDialog.tsx` is the precedent for disabling **Effort**.

## Implementation steps

1. Add `src/harness/opencode-config.ts` with a pure function that turns an optional model and optional variant into opencode's model reference (`<model>` or `<model>#<variant>`, undefined without a model), and a pure function that builds the `OPENCODE_CONFIG_CONTENT=<quoted JSON>` assignment from an optional model, optional variant, and an optional MCP block, answering undefined when the config would be empty. In `src/harness/mcp-args.ts`, export the opencode MCP block builder and have `opencodeArgs` keep producing the same string through the new assignment builder. In `src/harness/index.ts`, stop emitting `--model` for opencode; build the single assignment from model, effort, and the MCP block when `mcp` is set, and prefix it before the program. Update the existing opencode command tests that expected `--model`. Example: `buildHarnessCommand('opencode', 'opencode-go/deepseek-v4-pro', 'high')` → `OPENCODE_CONFIG_CONTENT='{"model":"opencode-go/deepseek-v4-pro#high"}' opencode $(…probe…)`. Build: `$janissary/scripts/run.mjs check-diff`.
2. In `src/harness/manager.ts` `run`, after the unknown-model check, refuse an opencode effort with no model with `OpenCode effort is a model variant and requires --model.` using a helper from `opencode-config.ts`. Build: `$janissary/scripts/run.mjs check-diff`.
3. In `web/src/harness/harness-launch-selection.ts`, add a predicate for whether effort is available (false for opencode with an empty model) and have `nextFields` clear `effort` when it isn't. In `HarnessLaunchDialog.tsx`, disable the **Effort** select when effort is unavailable. Build: `$janissary/scripts/run.mjs check-diff`.
4. In `src/acp/launch.ts`, make `variant` optional on `acpLaunchFor`; the opencode branch writes the model reference from `opencode-config.ts`; the claude branch uses `variant ?? 'default'`. `baseLaunchForEntry` passes `entry.effort` through for opencode. `src/conversations/sessions.ts` stops passing `variant: 'default'`. `src/agent/execute.ts` passes no variant and drops its duplicate `OPENCODE_CONFIG_CONTENT` override. Build: `$janissary/scripts/run.mjs check-diff`.
5. Update `product/specs/harness.md` (the `--model`/`--effort` opencode bullets and the delegated launch paragraph's "ordinary launch setting" wording if it now reads wrong), `product/specs/acp.md` (opencode entry launch carries the variant), `documentation/user-documentation/advanced-agents/harness.md` (`--model` passed via flag; opencode ignores effort), and `help/harness.md` if it describes opencode effort. Build: `$janissary/scripts/run.mjs check-diff`.

## UI design

1. New harness dialog, **Effort** dropdown: when the harness is opencode and the Model field is empty, the select is disabled, shown with the form's existing `select:disabled` styling, and reads `(default)`. Choosing a model enables it. Switching the harness to claude or codex enables it. Clearing the model for opencode resets it to `(default)`. No new keys or layout.

## Tests

- `src/harness/opencode-config.test.ts` (new): model only → `model` key without suffix (R1); model and variant → `#variant` suffix (R2); model plus MCP block → one object with both (R3); nothing → undefined (R4); variant without model → undefined.
- `src/harness/index.test.ts`: opencode with model emits no `--model` and prefixes the config assignment (R1); with model and effort carries `#effort` (R2); bare opencode is unchanged (R4); the fake-binary probe for opencode passes only `--standalone` as argv and exports the config with the model (R1).
- `src/harness/mcp-args.test.ts`: opencode with MCP and model holds one assignment containing both the MCP server and the model (R3); MCP-only stays equal to `mcpArgs('opencode')` (R5).
- `src/harness/manager.test.ts`: `harness opencode --effort high` is refused with the new message and opens no tab (R6); `harness opencode --model <known> --effort high` opens a tab (R2).
- `web/src/harness/HarnessLaunchDialog.test.tsx`: opencode with no model disables **Effort** (R7); picking a model enables it and the built command carries `--model … --effort …` (R8); switching to claude enables it (R8); clearing the model resets effort (R7).
- `src/acp/launch.test.ts`: opencode entry with effort → `#effort` in the model plus the deny permission (R9); opencode entry without effort → bare model (R10); `acpLaunchFor` opencode without variant → bare model (R11, R12); claude without variant keeps `CLAUDE_THINKING_EFFORT: 'default'`.
- `src/acp/manager-fallback.test.ts`: the built-in `ask` role's opencode entry at `medium` now launches with `#medium` (R9).
- `src/conversations/sessions.test.ts`: an opencode conversation launches with the bare model (R11).
- `src/agent/execute.test.ts`: the agent's local launch env holds only the bare model and its effort stays the ACP `medium` selection (R12).

## Out of scope

- Validating an opencode variant against the model's variant list, in the command, dialog, or delegated admission.
- Letting delegated (MCP) launches accept an opencode effort.
- Changing how the `agent` command selects effort.
- Removing the post-launch OpenCode session selection for delegated children.

## Verification

Run `$janissary/scripts/run.mjs check-diff`. Then, in a scratch Janissary, run `harness opencode --model opencode-go/deepseek-v4-pro --effort high`: the tab opens and opencode's model picker shows that model with the `high` variant, rather than the tab exiting on an unknown `--model` flag. Run `harness opencode --effort high`: the transcript shows `OpenCode effort is a model variant and requires --model.` and no tab opens. Open the dialog with bare `harness`, select opencode, and confirm **Effort** is disabled until a model is chosen.
