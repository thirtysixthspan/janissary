<!-- This file is for maintaining work items tied to a pull request and lives on a pull request's own branch while that pull request is open. It should be empty on master, holding no more than this comment and the heading. -->

# pull-request

* Gate the new remote-memory capability the way the host gates its other plugin capabilities.

Existing Issue: `openMemoryTarget()` is added directly to the capability object in `createPluginContext` with no `isEnabled()` check, while every neighbouring capability returns its disabled value when the plugin is off. Severity: 3/10

Existing Risk: 3/10 - A plugin that is disabled or does not declare the capability can still read the far-side session, process and store of a memory sibling open, exposing the coordinates of a store it has no promise to see.

Proposal Risk: 1/10 - The capability then answers undefined whenever the plugin is disabled or has not declared it, matching the contract the other capabilities already enforce; a fixture that forgets to declare it notices the undefined instead of silently receiving a target.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2308 "gate the new remote-memory capability the way the host gates its other plugin capabilities". In src/plugins/context.ts move `openMemoryTarget` into a gated helper beside the other capability builders, or inline the same `isEnabled()` guard and `declaration.capabilities` membership check those builders use, so it returns undefined when the plugin is disabled or has not declared the capability. Keep the contract type in src/plugins/api.ts, the capability name in src/plugins/api-capabilities.ts and the SQL manifest's declaration in src/plugins/sql/manifest.ts unchanged. Add a case in src/plugins/context.test.ts showing that a plugin without the declaration gets no target while the SQL activation's declared capability still returns the origin's memory field; the capability-count documentation test and the SQL open tests must keep passing unchanged.
