# Pin the role-form keep-alive tokens through to each attempt

**Complexity: 1/10** — test-only pin: 0 production lines, 0 production files, 3 requirements (p=2.96)

### Goal

Close the test gap named in the pull-request backlog entry "The valid role-form keep-alive case passes even if the role parser drops the keep-alive tokens that each attempt re-reads." A role launch's keep-alive setting reaches each attempt only because `parseRoleLaunch` leaves the `--keep-alive` and `--keep-alive-limit` pairs in the returned `tokens` for `buildRoleAttemptLaunch` to re-read; no test currently fails if those pairs are dropped, so a role launch could silently open attempts with no keep-alive while the harness-name form still worked.

### Requirements

1. The valid role-form case in `src/harness/command-parse.test.ts` asserts the specific result, not only the role: the returned launch for `harness --role planning --keep-alive 5 --keep-alive-limit 30` carries `tokens` containing both flag pairs exactly (`--keep-alive`, `5`, `--keep-alive-limit`, `30`).
2. A typed role command parsed by `parseHarnessCommand` and fed unchanged into `buildRoleAttemptLaunch` yields an attempt launch carrying `keepAlive: { minutes: 5, limitMinutes: 30 }`, so dropping the pairs anywhere between the typed command and the attempt build fails a test.
3. No production behavior changes: refusals, role errors taking precedence, ordering, and flag parsing stay as they are.

### Design decisions

- Strengthen the existing valid-case assertion in place rather than adding a parallel parse-only case, because that assertion sits beside the refusal sentences it completes and its title already claims the role-form behavior.
- Add the chain case in `src/harness/role-tab-attempt.test.ts`, beside the existing hand-built-tokens keep-alive case, feeding a real `parseHarnessCommand` result into `buildRoleAttemptLaunch` so the seam the backlog names is the code under test.
- Change no production code, no spec text, and no help text: `product/specs/harness.md` already states both flags apply in the `--role` form, and this fix pins the mechanism that delivers that promise.

### Preserved behavior

1. A bad role-form keep-alive value is refused before any attempt opens, with the same sentences — a parser that started accepting or rewording them would silently change the typed-command contract. Representative test: "refuses a role launch for a bad value before any attempt opens, with the same sentences" in `src/harness/command-parse.test.ts`.
2. Existing role errors stay ahead of a keep-alive refusal — reordering them would change which error a user sees first. Representative test: "keeps the existing role errors ahead of a keep-alive refusal" in `src/harness/command-parse.test.ts`.
3. An attempt built from hand-supplied tokens still carries its keep-alive setting alongside the entry model, effort, and group — the parser-level pin must not disturb the attempt builder's own contract. Representative test: "carries the keep-alive setting from its tokens, alongside the entry model, effort, and group" in `src/harness/role-tab-attempt.test.ts`.

### Assumptions

1. `src/harness/command-parse.ts:217` — `const keepAlive = readKeepAliveFlag(rest);` validates the setting and discards it, so the tokens are the only channel carrying it to an attempt.
2. `src/harness/command-parse.ts:219` — `return { role, tokens: rest, remote, ... }` returns `rest` unchanged today (the behavior being pinned, not a decision to change it).
3. `src/harness/role-tab-attempt.ts:91` — `parseHarnessFlags(withoutUnsupportedPreferences(variant.tokens, entry.harness), ...)` re-reads the setting from `variant.tokens`, which is why dropped pairs would lose keep-alive silently.

### Existing functionality

1. `src/harness/command-parse.test.ts:575` — the valid role case asserts only `{ role: 'planning' }` via `toMatchObject`; extending that same assertion reuses the neighboring refusal cases' style.
2. `src/harness/role-tab-attempt.test.ts:144` — the hand-built-tokens keep-alive case already proves `buildRoleAttemptLaunch` reads the setting from tokens; the new case extends it with a parsed variant instead of replacing it.
3. `product/specs/harness.md:36` — the spec already promises both flags in either form, so no spec edit is needed for this test-only pin.

### Implementation steps

First, extend the valid role-form assertion in `src/harness/command-parse.test.ts` to check the exact returned `tokens`, since the refusal cases in the same test pin every other role-form outcome and this one pins the success channel. Run `$janissary/scripts/run.mjs check-diff`. Second, add the chain case in `src/harness/role-tab-attempt.test.ts`: parse `harness --role planning --keep-alive 5 --keep-alive-limit 30` with `parseHarnessCommand`, assert the role launch and its tokens, pass that result unchanged to `buildRoleAttemptLaunch` with a claude entry, and assert the attempt carries `keepAlive: { minutes: 5, limitMinutes: 30 }`. Run `$janissary/scripts/run.mjs check-diff`. Third, verify fault detection by temporarily removing the keep-alive pairs from the tokens `parseRoleLaunch` returns, confirming the new assertions fail, then restoring the source unchanged and re-running `$janissary/scripts/run.mjs check-diff` green. No production lines are kept from the mutation check.

### Tests

- `src/harness/command-parse.test.ts`, test "refuses a role launch for a bad value before any attempt opens, with the same sentences" (Requirements 1 and 3): the valid case now asserts the exact `tokens` array alongside the role, rejecting a parser that drops either pair.
- `src/harness/role-tab-attempt.test.ts`, new chain case (Requirement 2): a typed role command parsed by `parseHarnessCommand` builds an attempt launch carrying the keep-alive setting, rejecting a drop between parsing and attempt construction.
- Mutation check (Requirement 2): with the keep-alive pairs temporarily dropped from `parseRoleLaunch`'s returned tokens, both strengthened cases fail; restored, they pass.

### Out of scope

- The second pull-request backlog entry on safe-integer boundaries in `src/harness/keep-alive-setting.test.ts`; it stays for a later repair.
- Any production change to `parseRoleLaunch`, `readKeepAliveFlag`, or `buildRoleAttemptLaunch`.
- Spec, help, and user/developer documentation edits; none of the behavior or wording changes.

### Verification

Run `$janissary/scripts/run.mjs check-diff` from the project root; it must pass lint, typecheck, and the affected tests. Then run the two affected test files directly and confirm the strengthened valid-case and chain cases pass. Finally confirm the mutation check described under Implementation steps: temporarily drop the keep-alive pairs from the tokens `parseRoleLaunch` returns, watch both cases fail, restore the file byte-for-byte, and re-run `$janissary/scripts/run.mjs check-diff` green.
