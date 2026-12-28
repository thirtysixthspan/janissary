# technical-debt

<!-- Accepts Change Items. Format: ai/guidelines/backlog.md -->

## ready

* Group search scope by moving `src/plugins/search/scope-*` into `src/plugins/search/scope/`.
Complexity: 4/10, Risk: 3/10
Move 3 prefixed sources from `src/plugins/search/` into `src/plugins/search/scope/` and drop `scope-` from their names. The files are `scope-files.ts`, `scope-gone.ts`, `scope-ride.ts`. Rename the bare entry `scope.ts` to `index.ts`. Move 3 colocated tests with them, renaming `scope.test.ts` to `index.test.ts`. The tests are `scope-gone.test.ts`, `scope-ride.test.ts`, `scope.test.ts`. The target directory does not exist yet. Update imports in one other file. Resolve by running the `ai/tasks/hygiene/improve-namespacing.md` task against the `src/plugins/search/scope-*` prefix.
The scope decision controls file access, workspace selection and refusal when the origin disappears. The flat list makes these files harder to find together and requires each new module to repeat the prefix.
A missed scope import could prevent a search from starting. First adjust `eslint.plugin-boundaries.mjs` for `src/plugins/search/scope/` to allow access to `src/plugins/api.ts`, `src/plugins/search/scan.ts` and `src/search/types.ts` from the deeper directory.


## development

## deferred

## declined
