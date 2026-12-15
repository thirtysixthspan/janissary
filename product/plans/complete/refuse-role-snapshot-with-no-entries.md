# Refuse a role launch whose resolved snapshot has no entries

**Complexity: 2/10** — about 5 added production lines across 2 files, 4 requirements (p=3.98)

## Goal

A role launch whose resolver returns a snapshot with no entries must be refused before any run record is published, instead of throwing after publication and leaving a provisioning record with no deadline armed. Direct callers of the role walker must likewise get a clear error for an empty entry list rather than an opaque TypeError from reading the first entry.

## Requirements

1. A role launch admitted through `admitLaunch` whose resolved snapshot has an empty `entries` list is refused with the `invalid_request` refusal shape, carrying the reason `Role "<name>" lists no models.` with the snapshot's stored name. (Source: the selected backlog entry's Proposal, "refuse a snapshot whose entries list is empty with the same invalid-request refusal shape the other admission checks return".)
2. That refusal is returned before any run record is created, so no record exists, no workspace is requested, no child is started, and no retry entry is recorded; a later valid launch under the same request ID is admitted afresh. (Source: the selected backlog entry's Proposal, "so no run record, retry entry, or child start is created".)
3. `createRoleWalk` called directly with an empty entries list throws an `Error` with the message `The role snapshot has no entries.`, never a `TypeError` from reading the first entry. (Source: the selected backlog entry's Proposal, "guard createRoleWalk against an empty entries list with the same clear error message the existing snapshot-entry guard in src/harness/delegation/local-service.ts uses".)
4. A snapshot with one or more entries is admitted and walked exactly as today, including the first attempt starting running and the role-run projection. (Source: preserved behavior below.)

## Design decisions

- Guard in admission, immediately after the resolver's refusal check and before the launch and snapshot are returned, because admission is the pure pre-record boundary and the run service publishes its record only after admission succeeds.
- Refuse with `invalidLaunch` and the reason `Role "<name>" lists no models.` using the snapshot's stored name, mirroring the existing refusal in `resolveRoleForLaunch` for the same caller-visible condition, so a caller sees one consistent text whether the resolver itself or admission catches the empty result.
- Guard `createRoleWalk` at entry, before copying entries or starting the first attempt, throwing `The role snapshot has no entries.` — the exact message `localLaunchOptionsFor` already uses — so the walker is safe for direct callers even if a future admission path misses the check.
- Change nothing in `resolveRoleForLaunch`, the run service's publish order, or `local-service.ts`; the two guards are the smallest change that closes both the admission hole and the direct-call hole.

## Preserved behavior

1. A present role with no enabled entries is still refused by `resolveRoleForLaunch` with `Role "<name>" lists no models.` and no other change; the regression that must never occur is that role gaining a second, divergent empty-role text. Representative test: `refuses a present role with no enabled entries using the stored spelling` in `src/commands/roles.test.ts`.
2. A role launch with a non-empty snapshot still publishes a record whose attempts project from the walker ledger and whose `servedBy` appears after a commit; the regression that must never occur is the empty guard refusing or altering a valid role launch. Representative test: `projects attempts from publication and servedBy after a walker commit only on role runs` in `src/harness/delegation/run.test.ts`.

## Assumptions

1. Admission currently returns the resolver's snapshot unchecked: `src/harness/delegation/admission.ts:194` — `const resolution = capabilities.resolveRole(request.role);`, followed at line 196 by returning it as the snapshot.
2. The run service publishes before it creates the walker and arms the deadline: `src/harness/delegation/run-service.ts:107` publishes the record, line 116 creates the walker at publish, and line 119 arms the deadline, so an empty snapshot throws between publication and arming.
3. The walker dereferences the first entry without a check: `src/harness/delegation/role-walk.ts:55` — `const attempts: RoleAttempt[] = [runningAttempt(snapshot[0])];`, and `copyEntry` reads `entry.harness` from that undefined entry.
4. The snapshot-entry guard whose message the walker must reuse lives in `src/harness/delegation/local-service.ts:15` — `throw new Error('The role snapshot has no entries.')`.
5. The resolver's own empty-role refusal is `src/commands/roles.ts:52` — `return invalidLaunch(\`Role "${matched.name}" lists no models.\`);`.

## Existing functionality

1. `invalidLaunch` in `src/harness/delegation/admission.ts:72` already builds the `invalid_request` refusal that every admission check returns; reuse it with a reason rather than inventing a new refusal shape.
2. The refusal shape itself is defined in `src/harness/delegation/refusals.ts:10` (`error`, `message`, optional single-line `reason`), and `refusal` drops an unsafe reason, so echoing the snapshot name in the reason follows the existing safety rule.
3. `localLaunchOptionsFor` in `src/harness/delegation/local-service.ts:12` already guards an empty snapshot's first entry with the exact message the walker guard reuses; copy the message, not the code path.
4. `resolveRoleForLaunch` in `src/commands/roles.ts:52` already refuses a catalog-filtered role with no models using the stored spelling; admission's new reason mirrors that text for resolvers that return the empty snapshot instead of refusing.

## Implementation steps

1. In `src/harness/delegation/admission.ts`, after the resolver refusal check in `admitLaunch`, refuse a snapshot whose `entries` list is empty with `invalidLaunch` and the reason `Role "<name>" lists no models.` from the snapshot's stored name, before the launch is returned. Build: `$janissary/scripts/run.mjs check-diff`.
2. In `src/harness/delegation/role-walk.ts`, throw `new Error('The role snapshot has no entries.')` at the top of `createRoleWalk` when the entries list is empty, before entries are copied or the first attempt is started. Build: `$janissary/scripts/run.mjs check-diff`.
3. Add the regression tests named under Tests, run the diff check after each file, and fix any failure before moving on. Build: `$janissary/scripts/run.mjs check-diff`.
4. Extend the delegated launch admission section of `product/specs/harness.md` with the empty-snapshot refusal: refused as `invalid_request` before any run exists, creating no run, child start, workspace request, or retry entry. Build: `$janissary/scripts/run.mjs check-diff`.

## Tests

- `src/harness/delegation/run.test.ts`: a run-service launch whose stub resolver returns `{ name: 'planning', entries: [] }` is refused with the `invalid_request` refusal and `Role "planning" lists no models.`; no record is listed, no workspace is requested, `startRun` is never called, and a later valid launch under the same request ID is admitted, proving no retry entry was recorded (Requirements 1 and 2).
- `src/harness/delegation/role-walk.test.ts`: `createRoleWalk` with an empty entries list throws `The role snapshot has no entries.` and not a `TypeError` (Requirement 3).
- The preserved-behavior tests named above keep passing unchanged (Requirement 4).

## Out of scope

- Rejecting snapshots whose entries are malformed in ways other than being an empty list; that ordinary risk is left as the backlog entry's Proposal Risk states.
- Changing `resolveRoleForLaunch`, the local resolver's catalog filtering, or the remote roles relay.
- Broader role-launch documentation in the specs and help, which the delegated feature's later subplan owns; only the empty-snapshot admission case is added here.
- The remaining backlog entry on this pull request, which is a separate work item left untouched.

## Verification

- Run `$janissary/scripts/run.mjs check-diff` (via `npm --silent run check:diff -- --quiet`) after each change; all lint, typecheck, and related tests must pass.
- Manual check: launch a role whose resolver returns an empty snapshot through the run service in the new test's scenario — the visible failure before the fix is a thrown `TypeError` after a record is published and listed; after the fix the caller gets the `invalid_request` refusal with `Role "planning" lists no models.`, the run list stays empty, and no child starts.
