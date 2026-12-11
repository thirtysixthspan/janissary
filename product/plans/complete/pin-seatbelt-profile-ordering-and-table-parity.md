# Pin the Seatbelt profile's rule ordering and table-to-parameter parity in the normal gate

**Complexity: 2/10** — test-only change with 0 production lines or files, driven by 6 requirements and 5 scenarios (p=3.61).

## Goal

`src/sandbox/profile.ts` states that Seatbelt's last-matching-rule-wins ordering is load-bearing, and `src/sandbox/paths.ts` generates the profile clauses from the path tables, but the normal test gate asserts only parenthesis balance, the network variants, and one regex clause. A reorder, a shape change, or a dropped table entry would pass every unit check and surface only in a host-only live sandbox run. This plan adds plain string assertions over both exported profiles so the normal gate catches those changes, while the live sandbox tests remain the semantic proof of Seatbelt's own matching.

## Requirements

1. Over both `SANDBOX_PROFILE` and `SANDBOX_PROFILE_OFFLINE`, every secret-deny clause for the literal and real params in `SECRET_DENY_PARAMS` appears after the last carve-in clause in its operation family: the `file-write*` secret deny after the write carve-outs and write-prefix carve-outs, and the `file-read-data`/`file-read-xattr` secret deny after the read carve-ins and listing directories. Each secret param's last occurrence is also after the last read and write carve-in clause overall.
2. Over both exported profiles, every `LISTING_DIR_PARAMS` clause uses `(literal (param "…"))` and no listing-dir param appears in a `(subpath (param "…"))` clause.
3. Each of `SECRET_DENY_PATHS`, `HOME_WRITE_CARVEOUTS`, `HOME_READ_CARVEINS`, `HOME_READ_LISTING_DIRS`, and `HOME_WRITE_PREFIX_CARVEOUTS` produces exactly as many literal params and as many real params as it has entries in its paired `dualParams` table (`SECRET_DENY_PARAMS`, `WRITE_CARVEOUT_PARAMS`, `READ_CARVEIN_PARAMS`, `LISTING_DIR_PARAMS`, `WRITE_PREFIX_PARAMS`), which is the pairing `homeDParams` in `src/sandbox/harness-spawn.ts` indexes by entry position.
4. Over both exported profiles, each table's params appear with their generated clause shape the expected number of times: write carve-outs, read carve-ins, and write-prefix carve-outs once each (`subpath` for the first two, `prefix` for the last), listing dirs once each as `literal`, and secret denies twice each as `subpath` (once in the write deny, once in the read deny), so a dropped clause or a missing second deny fails the gate.
5. Expected param names are derived from the exported `dualParams` tables rather than hard-coded counts, so adding a table entry extends the assertions without editing them.
6. The `$HOME` content deny (`(deny file-read-data file-read-xattr (subpath (param "HOME")))`) stays before the read carve-ins and after the broad `(allow file-read*)`, pinning the stated broad-allow, `$HOME`-deny, carve-in, secret-deny order over both profiles.

## Design decisions

- Add the assertions to the existing `sandbox-profile constants` describe block in `src/sandbox/index.test.ts`, beside the parenthesis, network, and regex-clause checks they extend, rather than a new test file.
- Assert per operation family for secret-deny ordering, because the same secret clause text appears in both the write deny and the read deny: index the deny block headers for the family boundaries and use each secret param's last occurrence for the overall after-the-last-carve-in claim.
- Count occurrences of the full `(kind (param "NAME"))` clause text, including the closing quote and parenthesis, so a param index that is a string prefix of another (for example `WL1` inside `WL10`) cannot produce a false count.
- Leave `src/sandbox/live.sandbox.test.ts` and `src/sandbox/keychain.sandbox.test.ts` unchanged as the host-only semantic proof; these string assertions pin text and ordering only and cannot prove Seatbelt's matching semantics.

## Preserved behavior

1. Both exported profiles keep balanced parentheses, as pinned by `all harness profiles have balanced parentheses` in `src/sandbox/index.test.ts`; a malformed profile that breaks that check must keep failing it.
2. The offline variant keeps denying network while the default allows it, as pinned by `the offline variant denies network, the default variant allows it` in `src/sandbox/index.test.ts`.
3. The profile keeps the UUID-shaped Claude configuration regex clause and no `W`-param prefix clauses, as pinned by `allows only UUID-shaped temporary siblings for atomic Claude configuration writes` in `src/sandbox/index.test.ts`.
4. Live confinement behavior is unchanged, as pinned by `denies writing outside the workspace` in `src/sandbox/live.sandbox.test.ts`, which must keep passing on a host that can run it.

## Assumptions

1. The ordering statement in `src/sandbox/profile.ts:7` — "`default deny → broad read/write allow → `$HOME` read-deny → carve-in allows → secret denies last`" — describes the current profile text in `buildProfile`, so the new assertions pass against the unmodified profile.
2. The secret clause text is generated once by `clausesFor(SECRET_DENY_PARAMS)` at `src/sandbox/profile.ts:20` and interpolated into both deny blocks, so each secret param legitimately appears twice.
3. `homeDParams` at `src/sandbox/harness-spawn.ts:137` indexes `params.literal[i]` and `params.real[i]` for the `i`-th table entry, so equal literal, real, and table lengths are the parity that binding relies on.

## Existing functionality

1. `dualParams` in `src/sandbox/paths.ts:236` derives literal and real param names from a count, and the five exported tables at `src/sandbox/paths.ts:243` already pair each path table with its param names; the tests read those names instead of hard-coding them.
2. `clausesFor`, `literalClausesFor`, and `prefixClausesFor` in `src/sandbox/paths.ts:249` define the `subpath`, `literal`, and `prefix` clause shapes the assertions count.
3. The `sandbox-profile constants` describe block in `src/sandbox/index.test.ts:40` already asserts over both exported profiles, so the new cases extend it in place.
4. `parenDepth` in `src/sandbox/index.test.ts:31` is the existing plain-string helper style to match for the new occurrence and index helpers.

## Implementation steps

1. In `src/sandbox/index.test.ts`, import the five path tables and the five paired param tables from `./paths.js` alongside the existing profile import, keeping the `.js` extension the server's NodeNext imports require. Build command: `$janissary/scripts/run.mjs check-diff`.
2. Add small string helpers beside `parenDepth`: one returning the last index of a clause text in a profile and one counting non-overlapping occurrences. Build command: `$janissary/scripts/run.mjs check-diff`.
3. In the `sandbox-profile constants` describe block, add a case asserting requirement 3 (table-to-param parity for all five tables), a case asserting requirement 4 (per-param clause shape and occurrence counts over both profiles), a case asserting requirement 2 (listing dirs are `literal`, never `subpath`), and a case asserting requirements 1 and 6 (secret denies after their family's carve-ins, each secret param's last occurrence after the last carve-in overall, and the `$HOME` deny between the broad read allow and the read carve-ins). Build command: `$janissary/scripts/run.mjs check-diff`.
4. Run the diff check after the additions and fix any lint or type failure in the test file before moving on. Build command: `$janissary/scripts/run.mjs check-diff`.

## Tests

- `src/sandbox/index.test.ts`, in `sandbox-profile constants`: table-to-param parity over the five tables (requirement 3); per-param clause shape and occurrence counts over both profiles (requirements 2 and 4); secret-deny ordering per family and overall (requirement 1); `$HOME` deny placement (requirement 6).
- Existing cases in the same block (parenthesis balance, network variants, Claude regex clause) keep passing unchanged (preserved behaviors 1 to 3).
- `src/sandbox/live.sandbox.test.ts` stays untouched and host-only (preserved behavior 4); it is not part of the normal gate this plan adds to.

## Out of scope

- Any change to `src/sandbox/profile.ts`, `src/sandbox/paths.ts`, or the path tables themselves, including adding or removing entries.
- Proving Seatbelt's matching semantics, which stays with the live sandbox tests.
- The browser profile in `src/sandbox/browser/profile.ts`, whose parameters already have derived coverage in `src/sandbox/harness-spawn.test.ts`.

## Verification

Run `$janissary/scripts/run.mjs check-diff` and confirm it is clean. Then confirm mutation sensitivity by hand: temporarily move the read secret-deny block above the read carve-ins in `src/sandbox/profile.ts`, run the sandbox profile tests, and confirm the new ordering case fails; revert the temporary edit and confirm the tests pass again. Visible failure is a green run under the mutation, which would mean the assertions do not pin the order.
