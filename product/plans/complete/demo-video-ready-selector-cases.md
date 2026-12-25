# Pin empty and non-string ready selectors failing before connecting

**Complexity: 1/10** — no production lines changed, 2 requirements and 2 scenarios (p=2.76)

## Goal

An `openSession` ready selector that is empty or not a string must fail before any browser connection, with the selector error naming it as needing to be a non-empty string, instead of connecting and only failing later inside the browser wait. The recorded entry ("No openSession case passes an empty or non-string ready selector, so the selector validation before connecting is never discriminated.") is a missing-discrimination gap: `resolveReady` in `scripts/e2e/session.mjs` already rejects those selectors before connecting, but no case in `scripts/e2e/session.test.mjs` passes one, so deleting the selector check would pass every case. Adding the two invalid-selector rows beside the existing invalid-ready rows pins the promised fail-fast behavior on each half of the check.

## Requirements

1. A ready selector that is an empty string fails with the selector non-empty-string error before connecting, with no connect or new-context call. (Backlog entry: "No openSession case passes an empty or non-string ready selector, so the selector validation before connecting is never discriminated.")
2. A ready selector that is not a string fails with the same selector error before connecting, with no connect or new-context call. (Backlog entry: "No openSession case passes an empty or non-string ready selector, so the selector validation before connecting is never discriminated.")

## Design decisions

- Make no production change: `resolveReady` in `scripts/e2e/session.mjs` already accepts a selector readiness only when `ready.selector` is a non-empty string, throwing a TypeError, and `openSession` resolves readiness before it reads the attached browser environment or connects. The remedy is the missing discrimination, not new logic, so the production file stays untouched and the fix is verified by mutation below.
- Add the two rows to the existing invalid-ready table in `scripts/e2e/session.test.mjs`, beside the both-targets, neither-target, unknown-load and timeout rows, reusing its assertions that the call rejects with the named message and that no connect or new-context call was recorded. Each row adds something: the empty string discriminates the empty half of the selector check and a number discriminates the non-string half, so removing either half fails exactly its own row while removing the whole check fails both.
- Clarify the timing section of `product/specs/demo-videos.md` so it states that an empty or non-string ready selector fails before connecting rather than opening a session that fails only inside the browser wait.

## Preserved behavior

1. A valid named selector still waits for that selector at its timeout and never for the default or a load state, guarded by the existing 'waits for a named selector at the given timeout and never for the tabstrip or a load state' test; the regression it must never allow is the new invalid rows weakening the valid selector path.
2. Omitting `ready` still waits for the default selector at the default timeout, guarded by the existing 'opens with exactly the 1280x800 default viewport, the tabstrip wait and the domcontentloaded navigation' test; the regression it must never allow is the selector check rejecting the omitted-ready default.
3. Naming both targets or neither, an unknown load state, and zero or negative timeouts still fail before connecting, guarded by the existing invalid-ready rows in 'fails before connecting on %s in ready'; the regression it must never allow is the new rows changing which invalid forms the exactly-one and timeout checks reject.
4. A `load` ready still waits for the load state and never for a selector, guarded by the existing 'waits for the load state at the given timeout and never for a selector' test; the regression it must never allow is the selector check being applied to a load readiness.

## Assumptions

1. `scripts/e2e/session.mjs:98` settles that a present selector — including an empty string or a non-string — counts as the selector target, in `"const hasSelector = ready.selector !== undefined;"`.
2. `scripts/e2e/session.mjs:104` settles that the timeout is validated before the selector, in `"if (typeof timeoutMs !== 'number' || !Number.isFinite(timeoutMs) || timeoutMs <= 0) {"`, so a row with no `timeoutMs` reaches the selector check on the default timeout.
3. `scripts/e2e/session.mjs:108` settles that the selector check has both halves, in `"if (typeof ready.selector !== 'string' || ready.selector === '') {"`.
4. `scripts/e2e/session.mjs:109` settles the promised error, in `"throw new TypeError('ready selector must be a non-empty string');"`.
5. `scripts/e2e/session.mjs:124` settles that readiness is resolved before connecting, in `"const readiness = resolveReady(ready);"`, ahead of the attached-browser read at `:125` and the connect at `:127`.
6. `scripts/e2e/session.test.mjs:232` settles that the invalid-ready table already asserts its message and no connect or new-context calls for each row, in `"it.each(["` with the assertions at `:244` and `:245`.

## Existing functionality

1. `scripts/e2e/session.mjs:91` `resolveReady` already owns the selector validation after the exactly-one-target and timeout checks and before `openSession` connects; the new rows drive that same check with an empty and a non-string selector, so no production mechanism is added.
2. `scripts/e2e/session.test.mjs:232` 'fails before connecting on %s in ready' pins both-targets, neither-target, an unknown load state, and zero and negative timeouts through the fake client boundary, asserting no connect or new-context calls; add the empty-selector and non-string-selector rows to that table through the same fake.
3. `scripts/e2e/session.test.mjs:180` 'waits for a named selector at the given timeout and never for the tabstrip or a load state' and `:128` 'opens with exactly the 1280x800 default viewport, the tabstrip wait and the domcontentloaded navigation' pin the valid and default selector paths the new rows must leave unchanged.
4. `product/specs/demo-videos.md:43` timing section is where the recorded-demo session behavior is stated; clarify that section so it names the fail-before-connecting selector rule.

## Implementation steps

1. In `scripts/e2e/session.test.mjs`, add the empty-selector and non-string-selector rows named in the Tests section to the invalid-ready table, reusing its reject-and-no-connect assertions and the selector message. Build command: `$janissary/scripts/run.mjs check-diff`.
2. In `product/specs/demo-videos.md`, clarify the timing section to state that an empty or non-string ready selector fails before connecting naming the non-empty-string requirement, instead of opening a session that fails only inside the browser wait. Build command: `$janissary/scripts/run.mjs check-diff`.

## Tests

- `scripts/e2e/session.test.mjs`: add to 'fails before connecting on %s in ready' an 'empty selector' row passing `{ selector: '' }` and a 'non-string selector' row passing `{ selector: 42 }`, each rejecting with the non-empty-string selector message and recording no connect and no new-context call (requirements 1 and 2, *Covers error and empty cases*, *Checks which error* and *Each case adds something*); the empty row fails if only the empty half of the check is removed, the non-string row fails if only the typeof half is removed, and both fail if the whole check is removed.
- The preserved-behavior tests named above must keep passing unchanged.

## Out of scope

- Any change to production session logic in `scripts/e2e/session.mjs`, including the order of the exactly-one, timeout and selector checks, the default readiness, and the valid selector and load paths.
- The other pull-request backlog entries, if any remain after this sole entry is removed: this fix removes only the ready-selector entry and leaves every other entry unchanged.
- Help pages and the user and developer documentation trees: no command, flag or key binding changes, and neither tree is edited by this fix.

## Verification

1. Run `$janissary/scripts/run.mjs check-diff`.
2. Mutation checks, each restored afterwards with the check green again: removing the whole selector check fails exactly the two new rows while the valid and default selector cases still pass; removing only the empty half fails exactly the empty-selector row; removing only the typeof half fails exactly the non-string-selector row. The change is incomplete if an empty or non-string selector connects, opens a context, navigates, or reaches the browser wait instead of failing before connecting with the selector error.
