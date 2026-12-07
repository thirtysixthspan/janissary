# Validate delegated models against the far host's catalog

**Complexity: 5/10** — ~15 added production lines across 5 files, 6 requirements and 5 scenarios (p=5.01).

## Goal

The far-side delegated run host builds its `RunService` with a capability set that answers `isKnownModel` with `true` for every name, so a delegated launch on a remote host admits any model while the local executor refuses one the project catalog does not know. A typo, or a model that the far host has disabled, starts a child with an invalid `--model` after the caller already holds a receipt. This plan gives the far host the same catalog check the local executor applies, read from the far host's own project catalog, while keeping the empty variant list so an OpenCode effort is refused identically on both hosts.

## Requirements

1. A delegated launch on the far host that names a model present and enabled in that host's catalog is admitted.
2. A delegated launch on the far host that names a model absent from that host's catalog is refused with the `invalid_request` refusal before a run record, a run clone, or a child process exists.
3. A model marked `disabled` in the far host's catalog is refused exactly as an unknown model is.
4. The far host reads its own project catalog, including a project `.janissary/known-models.json` override; the near side's catalog is never consulted for a far-side launch.
5. The far host keeps `variantsFor` empty exactly as the local executor keeps it, so an OpenCode effort is refused on both hosts instead of being validated from a partial catalog.
6. The local executor and the far host share one definition of a known model, so the two hosts cannot drift on which catalog records count.

## Design decisions

- **Read the far host's catalog from its settled project root, not `process.cwd()`.** The backlog proposal suggested `process.cwd()` because that is `ModelCatalogManager`'s default, but on a far host `janus remote-serve` is started by `ssh -t … '$SHELL -ic "janus remote-serve"'` and its root is resolved later from the first provision frame; the process never changes directory. `process.cwd()` is therefore the ssh login directory, and an override there would be missed or a wrong one read. The settled root is the `WorkspaceManager`'s project directory (`src/remote/serve-root-settle.ts:78-85`), so `RemoteDelegation` receives it from `provisionRemoteWorkspace` and defaults to `process.cwd()` only for callers that have no root.

- **Read once at construction.** `RemoteDelegation` lives for the provisioned workspace session, the far-side process has no model manager to reload a changed catalog, and a constructor read mirrors `ModelCatalogManager`'s own constructor read. An override edited mid-session applies on the next provision; per-launch reads would instead warn on stderr for every launch while an override is malformed.

- **Share the enabled-model rule.** Add one `knownModel(catalog, harness, id)` function to `src/models/catalog-file.ts` that matches a catalog record by id while excluding `disabled` records. `ModelCatalogManager.isKnownModel` and the far-side capability both call it, so requirement 6 holds by construction rather than by two matching filters.

- **Keep the empty variant list with its reason beside it.** `variantsFor` stays `() => {}` in both the local executor and the far host, with a short comment saying an OpenCode effort is a model variant and is refused on both hosts rather than half-validated.

## Preserved behavior

1. A delegated launch that names no model still launches: `admitLaunch` consults no capability when `model` is undefined. The regression to never allow is a catalog read or capability call that breaks or refuses a model-less launch. Pinned by `launches a child here in a fresh run clone with this host's memory id` in `src/remote/serve-mcp.test.ts`.
2. The far-side run host still leases a clone, spawns the child in it, and releases the lease once after exit. Pinned by `releases a ready lease exactly once after its child stops` in `src/remote/serve-processes.test.ts`.
3. The local delegated model selection is unchanged. Pinned by `admits a known model with a supported effort for each harness` and `refuses an unknown model before a record or workspace request exists` in `src/harness/delegation/run.test.ts`.

## Assumptions

1. `readCatalog(projectDirectory)` falls back to the bundled catalog when no override exists, and a valid override replaces the bundled catalog entirely for that project. `src/models/catalog-file.ts:70-88`, `readCatalog`.
2. `RunService.launch` runs `admitLaunch(request, this.capabilities)` before it publishes a record, leases a workspace, or starts a child. `src/harness/delegation/run-service.ts:99-101`, `const admission = admitLaunch(request, this.capabilities);`.
3. A named model is only refused through `capabilities.isKnownModel`, and a missing capability refuses it rather than skipping validation. `src/harness/delegation/admission.ts:99-112`, `checkModel`.
4. The far-side project root is settled before provisioning and is the directory the `WorkspaceManager` was constructed with. `src/remote/serve-root-settle.ts:78-85`, `settleRoot`; `src/remote/serve.ts:198-200`, `this.workspaces = (this.options.settle ?? settleRoot)(root);`.
5. The far-side server never changes its working directory; it resolves the project root separately. `src/remote/serve-root.ts:99-104`, `resolveRemoteRoot`; no production `process.chdir` exists under `src/`.
6. The local executor already supplies the real catalog check and an empty variant list. `src/mcp/executor.ts:36-39`, `isKnownModel: (harness, model) => managers.models.isKnownModel(harness, model)`.

## Existing functionality

1. `src/mcp/executor.ts:36-39` wires the local `RunService` capabilities from the model manager, with `variantsFor: () => {}`. The far host reuses the same shape with its own catalog.
2. `src/models/manager.ts:47-55` defines `modelsFor` and `isKnownModel`; `modelsFor` drops `disabled` records and `isKnownModel` checks membership of its ids. The shared helper replaces the membership check.
3. `src/remote/serve-delegation-launch.ts:89-96` builds the child spawn frame from the admitted launch with `buildHarnessCommand(launch.harness, launch.model, launch.effort, true)`, so a validated model reaches the child's command.
4. `src/remote/serve-mcp.test.ts:1186-1214` already constructs a `RemoteDelegation` over fake processes, clones, and frames; the new cases extend that fixture.

## Implementation steps

1. Add `knownModel(catalog, harness, id)` to `src/models/catalog-file.ts`: return whether the harness's record list contains an entry with that id whose `disabled` flag is not true. Change `ModelCatalogManager.isKnownModel` in `src/models/manager.ts` to call it. Keep `modelsFor` as it is. Checkpoint: `$janissary/scripts/run.mjs check-diff`.
2. Expose the workspace manager's project directory as a public readonly configuration field in `src/workspace/manager.ts` (it is already the constructor's first argument and is only assigned once). In `src/remote/serve-provision.ts`, pass it to `new RemoteDelegation({ … })`. Checkpoint: `$janissary/scripts/run.mjs check-diff`.
3. Extend `RemoteDelegationOptions` in `src/remote/serve-delegation.ts` with an optional `projectDir`. In the constructor, read the catalog once from `options.projectDir ?? process.cwd()` and supply `isKnownModel: (harness, model) => knownModel(catalog, harness, model)` to the `RunService`. Keep `variantsFor: () => {}` with the short comment explaining that an OpenCode effort is a model variant and both hosts refuse it. Checkpoint: `$janissary/scripts/run.mjs check-diff`.
4. Extend the delegation fixture in `src/remote/serve-mcp.test.ts` to take an optional catalog, write it as the project override under the fixture root before the delegation is constructed, and pass `projectDir: root`. Add the cases in the Tests section. Checkpoint: `$janissary/scripts/run.mjs check-diff`.
5. Update `product/specs/remote-server.md` §Delegated runs on the far side with the far host's model check, and add the matching clause to `product/specs/harness.md` §Delegated child launch that the checking host uses its own catalog. Checkpoint: `$janissary/scripts/run.mjs check-diff`.

## Tests

`src/remote/serve-mcp.test.ts`:

- An unknown model on a far-side launch is refused with the `invalid_request` refusal text (`Invalid harness request. Unknown model for harness "claude".`), no run clone is requested, and no child PTY is spawned.
- A disabled catalog model is refused the same way.
- A catalog model launches: the run clone is created, and the child spawn command carries the model flag.

Existing suites that must keep passing: `src/remote/serve-processes.test.ts` run-host leases, and `src/harness/delegation/run.test.ts` delegated model and effort selection.

## Out of scope

- Enumerating OpenCode variants on the far host. `variantsFor` stays empty by design: variants can only be read from the child's private session, which does not exist before launch.
- Keeping the near and far catalogs in sync. Each host reads its own project catalog.
- User and developer documentation under `documentation/`. It is owned by `update-documentation.md`, not by a feature PR or plan.

## Verification

`$janissary/scripts/run.mjs check-diff`.

Then, on a scratch project with a `.janissary/known-models.json` that omits a model, launch a delegated child on a far host naming that model and confirm the `invalid_request` refusal with no child tab or run clone; launch again naming a model in that catalog and confirm the child starts with its model flag.
