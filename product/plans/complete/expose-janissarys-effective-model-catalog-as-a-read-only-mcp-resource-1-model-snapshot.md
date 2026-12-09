# Copy the model catalog used for local launch admission

**Complexity: 2/10** — one accessor and five isolation and update scenarios (p=3.83)

## Goal

Expose a detached snapshot of the local catalog that delegated launch admission already uses. This is work unit 1 of `product/plans/complete/expose-janissarys-effective-model-catalog-as-a-read-only-mcp-resource.md`.

## Requirements

1. Return a fresh copy of the current in-memory catalog from `ModelCatalogManager.snapshot()`, including record order and flags. The source plan requires the resource to read the same catalog as admission, “flags included” (requirements 3 and 4).
2. Read in-memory state without loading the override. An unprocessed file edit takes effect at the next existing reload point. The source plan says the accessor “reads nothing from disk and changes no state.”
3. Return the replacement catalog after reload, Delete, or a Refresh that changed the catalog. The source plan requires fresh reads “without a restart” (requirement 6).

## Design decisions

- Reuse `copyModelCatalog` for a copy of the catalog object, each harness array, and each record. See [Assumption 2](#assumptions).
- Read the same field used by admission and let the existing reload and mutation paths replace that field. See [Assumptions 1 and 3](#assumptions).

## Preserved behavior

1. A hidden enabled model remains launchable and a disabled model remains refused. The accessor must leave the admission decision unchanged even when its returned object is mutated. Pinned by `excludes disabled models from lookups while hidden enabled models stay launchable` in `src/models/manager.test.ts`.

## Assumptions

1. `src/models/manager.ts:54` `return knownModel(this.catalog, harness, id)` checks the manager's in-memory catalog.
2. `src/models/manager-catalog.ts:3` `copyModelCatalog` copies harness arrays and record objects.
3. `src/models/manager.ts:154` `this.catalog = copyModelCatalog(candidate)` replaces the effective catalog after a Refresh write.

## Existing functionality

1. `src/models/manager.ts:67` `this.catalog = next` updates the effective catalog after reload finds a change.
2. `src/models/manager.ts:91` `this.catalog = candidate` replaces the effective catalog after Delete sets both flags and saves successfully.
3. `src/models/manager.test.ts:18` `seed` writes an override to the per-test project before the manager reads it.

## Implementation steps

1. Add the public `snapshot()` accessor returning `ModelCatalog` beside `isKnownModel` in `src/models/manager.ts`. Add the following tests in `src/models/manager.test.ts`. Build and verify this checkpoint with `$janissary/scripts/run.mjs check-diff`.

## Tests

- `src/models/manager.test.ts`, `returns a catalog snapshot that later mutation cannot change`. Seed at least two ordered records, including a hidden enabled record and a disabled record. Mutate the returned object, a harness array, and a record, then check that a subsequent snapshot retains the initial order, IDs, and flags and that model admission still accepts the hidden enabled ID and refuses the disabled ID (requirement 1).
- `src/models/manager.test.ts`, `reflects a reload and a Delete in the next snapshot`. Edit the override after constructing the manager, verify a snapshot still shows its initial contents, and reload. Verify the next snapshot shows the replacement records, then delete an enabled record and verify another snapshot has both true flags (requirements 2 and 3).
- Extend `reports the provider summary and publishes a changed catalog after a successful write` in `src/models/manager.test.ts` to check that `snapshot()` holds the fetched replacement ID after Refresh completes (requirement 3).

## Out of scope

MCP registration, host wiring, notifications, and discovery are later work units. Preserve launch admission and existing catalog write behavior. The feature excludes effort and variant data and continuous override file watching.

## Verification

Run `$janissary/scripts/run.mjs check-diff` for the snapshot contract. For a live regression check, seed a visible, enabled Claude record in the scratch project's `.janissary/known-models.json`. Open the Models tab with `models`, confirm Delete on the record, and inspect the project override. The row disappears and the saved record carries both true flags. A visible row or a missing flag indicates a regression.
