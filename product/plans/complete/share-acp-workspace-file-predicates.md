# Share ACP workspace file command predicates
**Complexity: 2/10** — About 17 added production lines in one existing file, with 3 requirements and 6 scenarios (p=4.22).

## Goal

Keep file reply recognition and agent routing consistent as file commands evolve. An agent's run must keep workspace file operations inside the existing read-only grant boundary.

## Requirements

1. Use “one predicate list” for file reply recognition and the agent workspace gate. A recognized file command other than `file read` receives its existing agent refusal.
2. Keep the “existing `file` grant check” and route an allowed read to the execution workspace. A missing grant produces the existing refusal.
3. Leave web recognition and refusal separate. A line neither workspace predicate claims remains subject to the caller's existing authorization.

## Design decisions

- Define the ordered list of eight file predicates in `src/acp/tool-table.ts`. Reuse it for the file entry's reply recognition and in the agent gate.
- Keep normalization, native command ownership, the refusal text, and the downstream caller's grant checks.
- Verify the recognized native file vocabulary through the existing public table and gate functions. Adding a native file name must also account for it in the file reply grammar and enforce the agent's restriction.

## Preserved behavior

1. A granted agent read runs in its execution workspace. `tool-table.test.ts` pins this in “runs a granted agent file read on the workspace.”
2. Agent reads with leading slash and mixed case still use the existing grammar. `tool-table.test.ts` pins it in “matches agent file read case-insensitively and after a leading slash.”
3. The core role's granted `file ls` still routes to the workspace under its canonical grant. `tool-table.test.ts` pins it in “extracts the file ls alias and gates it as file list.”
4. A caller-side choice still goes through the agent invocation policy. `tool-table.test.ts` covers an ordinary caller command, and the agent dispatcher tests pin the grant and settings checks.

## Assumptions

1. `src/acp/tool-table.ts:165` chooses the runner-specific gate from the same snapshot before caller dispatch.
2. `src/acp/tool-table.ts:85` uses different web reply predicates from the agent web refusal.
3. `src/acp/native-commands.ts:19` classifies native command names separately for registry ownership and includes the canonical file vocabulary.

## Existing functionality

1. Reuse the existing `isFileReadCommandLine` and other file predicates imported by `src/acp/tool-table.ts:9`.
2. Reuse `NATIVE_ACP_COMMANDS` from `src/plugins/roles/shared.ts` to derive coverage for all canonical file names.

## Implementation steps

1. Replace the duplicate file predicate expressions with a shared matcher and simplify the agent gate while keeping its grant and refusal decisions. Run `$janissary/scripts/run.mjs check-diff`.
2. Pin the same recognition and refusal policy for the native file vocabulary and its alias. Update the workspace command routing paragraph in `product/specs/agent-command.md`. Run `$janissary/scripts/run.mjs check-diff`.

## Tests

1. In `src/acp/tool-table.test.ts`, verify each native file form and the `file ls` alias are recognized by the file tool. For an agent snapshot, only a read with a `file` grant routes to the workspace. Every other form must return the original refusal even when `file` is granted.
2. Keep existing gate tests for read without the grant, web refusals, ordinary caller-side commands, and core role settings.

## Out of scope

The native command registry, allowed grants, far-side RPC policy, and web reply grammar.

## Verification

Run `$janissary/scripts/run.mjs check-diff`. Verify a granted agent's `file read a.md` uses the execution workspace, a `file list docs` request returns the whole-line refusal, and a granted caller-side action follows the caller's policy.
