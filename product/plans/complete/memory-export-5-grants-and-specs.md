# Make memory export a grantable native command

**Complexity: 2/10** — 2 production files, 2 requirements, 7 scenarios (p=3.98).

## Goal

Add `memory export` to the published native vocabulary so roles can grant it and the Commands inventory shows its row while keeping it out of every default role. Bring the five affected specs in line with the shipped behavior. Depends on `memory-export-3-command-line-form.md` for the command form and `memory-export-2-checked-export-action.md` for the shared action. The canonical source is `./product/plans/complete/memory-export.md`.

## Requirements

1. "Make export grantable" as a native ACP command.
2. "Keep it out of the default roles."

## Design decisions

- Add `memory export` to `NATIVE_ACP_COMMANDS` in `src/plugins/roles/shared.ts` beside the other memory forms. The inventory, prompt snapshots, allow-list, policy, and Roles picker all derive from that list, so no second registration is written.
- Extend the `isMemoryCommandLine` regex in `src/memory/command.ts` with `export`, keeping its case-insensitive flag and trailing word boundary; `src/acp/tool-table.ts:123` uses that predicate for the memory tool owner. Add `memory export` to the existing `memoryContentRule` condition beside `memory search` and `memory get` so an export-only grant reuses the same guidance text rather than a second copy.
- Leave `DEFAULT_ROLES` in `src/plugins/roles/default-roles.ts` byte-for-byte unchanged: `ask` keeps 24 grants and `tell` keeps 34, with no export grant. An existing saved roles file also keeps its list, so export becomes available only when a role is edited. `src/plugins/roles/roles-file.ts` needs no edit.
- The native row is derived from `NATIVE_ACP_COMMANDS` in `src/application-commands.ts:49`; it sits beside the builtin `memory export` form that `src/commands/forms.ts:15` already carries, with `memory` as its parent. Do not add a second registration in `src/commands/forms.ts`.
- Update every exact-vocabulary assertion in the same subplan: the vocabulary list in `src/acp/native-commands.test.ts`, the 36-command count and tell comparison in `src/plugins/roles/roles-file.test.ts`, the memory rows in `src/application-commands.test.ts` and `src/native-commands/policy.test.ts`, and the primer snapshots in `src/acp/tool-table.test.ts`. No additive three-step transition is needed because all consumers are updated together.
- Update the five named specs only for the sixth action, eighth command form, missing-store lifecycle exception, Commands row, and vocabulary/grants. Do not add pages under `documentation/user-documentation/` or `documentation/developer-documentation/`.

## Preserved behavior

None found. User-documentation follow-ups belong to the report, not to this plan.

## Assumptions

1. `src/plugins/roles/shared.ts:3` defines `NATIVE_ACP_COMMANDS`, and `src/plugins/roles/default-roles.ts:54` defines the `tell` role with its existing grants.
2. `src/memory/command.ts:35` defines `isMemoryCommandLine` as `/^memory\s+(record|search|get|update|remove|list)\b/i`.
3. `src/memory/command.ts:58` defines `memoryContentRule`, which currently returns no guidance unless `memory search` or `memory get` is granted.
4. `src/application-commands.ts:49` derives one native Commands row per entry in `NATIVE_ACP_COMMANDS`, with `memory` as the parent from the first word.
5. `src/acp/tool-table.ts:50` builds the allowed tool list from the same vocabulary and `memoryPrimer`, and `src/acp/tool-table.ts:123` uses `isMemoryCommandLine` as the memory owner's extraction predicate.
6. `src/plugins/roles/roles-file.test.ts:108` currently asserts `expect(NATIVE_ACP_COMMANDS).toHaveLength(35)` and line 104 compares tell against the vocabulary minus `tab`.
7. `src/commands/forms.ts:15` already lists the memory builtin forms; the earlier command-form subplan added `memory export` there.

## Existing functionality

1. `src/plugins/roles/shared.ts:3` (`NATIVE_ACP_COMMANDS`) is the single published vocabulary.
2. `src/memory/command.ts:35` (`isMemoryCommandLine`) is the memory owner's extraction predicate in `src/acp/tool-table.ts:123`.
3. `src/memory/command.ts:67` (`memoryPrimer`) builds the grant-specific primer from `AGENT_MEMORY_FORMS`.
4. `src/application-commands.ts:49` already derives native rows and their parents; `src/native-commands/dispatch-policy.ts` already applies Enabled and Agent access.
5. `src/plugins/roles/default-roles.ts:3` (`DEFAULT_ROLES`) supplies the shipped grants that must stay unchanged.

## Implementation steps

1. Add `memory export` to `NATIVE_ACP_COMMANDS` in `src/plugins/roles/shared.ts`, extend `isMemoryCommandLine` and `memoryContentRule` in `src/memory/command.ts`, and update the exact-vocabulary tests in `src/acp/native-commands.test.ts` and `src/plugins/roles/roles-file.test.ts`. Also update `web/src/plugins/roles/RolesTab.test.tsx`: it pins the exact vocabulary count and the trailing offsets, so 35 becomes 36 and the offsets shift by one. Also update `src/memory/command.test.ts`: it pins `isMemoryCommandLine` rejections, so `memory export` moves from the rejected list to the recognized forms. In `roles-file.test.ts` change the count to 36, compare `tell` against the vocabulary minus both `tab` and `memory export`, and keep `ask` at 24 and `tell` at 34. Checkpoint: an export-only primer carries the untrusted-content rule. Build with `$janissary/scripts/run.mjs check-diff`.
2. Update `src/application-commands.test.ts`, `src/native-commands/policy.test.ts`, `src/acp/tool-table.test.ts`, and `src/application-commands.claims.test.ts` for the new row. Also update `src/plugins/commands/domains.test.ts`: it pins the exact count of native memory rows, which grows from six to seven. it inherits the `memory` parent, its own Enabled and Agent access settings, and the memory tool owner. In `src/acp/tool-table.test.ts:1136`, list all seven memory commands including `memory export` and restore line 1138's `toBe(MEMORY_PRIMER)` equality that the command-form subplan temporarily narrowed. Confirm a disabled export row is refused as `Command is disabled: memory export.` and an ungranted one as the role refusal. Build with `$janissary/scripts/run.mjs check-diff`.
3. Update `product/specs/agent-memory.md` for the sixth action, eighth command form, and missing-store lifecycle exception; `product/specs/mcp-server.md` for the advertised sixth action; `product/specs/application-commands.md` for the native row; and `product/specs/roles.md` and `product/specs/acp.md` for the vocabulary and default grants. Keep the out-of-scope note accurate for direct-to-file export and import. Build with `$janissary/scripts/run.mjs check-diff`.

## UI design

1. Show the canonical label `memory export` in the Commands inventory and the Roles command picker, in vocabulary order beside the other memory forms.
2. A disabled row dims the grant in the Roles tab as it does for the other native commands; no new control or picker is added.
3. The agent-facing primer shows the export syntax line and worked example only when the role grants it.

## Tests

- `src/acp/native-commands.test.ts`: the vocabulary contains `memory export` exactly once and recognition accepts a typed export line.
- `src/plugins/roles/roles-file.test.ts`: 36 native commands, default `ask` at 24 and `tell` at 34, with `tell` compared against the vocabulary minus `tab` and `memory export`.
- `src/application-commands.test.ts` and `src/native-commands/policy.test.ts`: the export row has parent `memory` and native tool `memory`; disabling it or its parent refuses the typed line; agent access is independent of the parent.
- `src/acp/tool-table.test.ts`: an export-only grant includes the memory tool, extracts export lines, and carries the untrusted-content guidance; the full-grant assertion uses all seven memory forms and equals `MEMORY_PRIMER`.

## Out of scope

No change to shipped or saved role grants, no `memory open` grant, no `memory export` over MCP `list`, no direct-to-file export, no export control on the Memory indicator, and no import of exported JSON.

## Verification

Run `$janissary/scripts/run.mjs check-diff`. Then read `src/plugins/roles/default-roles.ts` and `src/plugins/roles/roles-file.test.ts` and confirm no default role grants `memory export`, and read `product/specs/agent-memory.md`, `mcp-server.md`, `application-commands.md`, `roles.md`, and `acp.md` to confirm the sixth action, eighth form, missing-store exception, native row, and 36-entry vocabulary agree with the code.
