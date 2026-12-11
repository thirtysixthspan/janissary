<!-- This file is for maintaining work items tied to a pull request and lives on a pull request's own branch while that pull request is open. It should be empty on master, holding no more than this comment and the heading. -->

# pull-request




* Remove the security risk from the quarantined transitive dependencies pinned in the new lockfile by mirroring the root overrides.

Existing Issue: agent-lint/package-lock.json pins the compromised-maintainer families @cacheable, @keyv, cacheable, hookified, qified and hashery, which security/known-malicious-packages.json records as quarantined rather than exact blocked versions, resolved through eslint to file-entry-cache 11.1.5 and flat-cache 6.1.23 (one patch below the blocked flat-cache 6.1.24), while the root package.json carries overrides holding those families at older versions and the new package carries none. Severity: 6/10

Existing Risk: 6/10 - A routine non-ci install or update inside the committed caret ranges can resolve a blocked or freshly published compromised release from these maintainers, whose preinstall hook harvests credentials, because the package carries none of the root overrides that forced the older versions.

Proposal Risk: 2/10 - The root-pinned older releases are still from the same maintainers and overriding file-entry-cache may conflict with the newer eslint the package resolved, so a fallback pin of eslint itself may be needed and must be verified rather than assumed.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2522 "pin quarantined transitive dependencies in agent-lint lockfile with root overrides". Add an overrides block to agent-lint/package.json mirroring the root package.json overrides for keyv, flat-cache, file-entry-cache, @keyv/serialize and @keyv/bigmap, regenerate agent-lint/package-lock.json by installing the package on its own, and confirm by inspecting the regenerated lockfile that no @cacheable, @keyv, cacheable, hookified, qified or hashery packages remain and no exact version in security/known-malicious-packages.json is present. Gate any direct version changed by the regeneration with the supply-chain check in AGENTS.md before installing it, then audit the named lockfile and run the package's own typecheck and lint scripts, including one lint pass with ESLint caching enabled to exercise the overridden file-entry-cache. If the resolved eslint cannot work with the overridden file-entry-cache version, pin eslint in agent-lint/package.json to the version locked at the repository root instead of retaining the 11.x chain, and repeat the same verification. Leave the root package.json and root package-lock.json untouched, and keep the root ESLint agent-lint ignore as it stands.


* Handle the package test script failing when the package contains no test files.

Existing Issue: agent-lint/package.json declares a test script running vitest with no pass-with-no-tests allowance, while agent-lint/ contains no test file at all, so the script exits non-zero on the untouched scaffold. Severity: 3/10

Existing Risk: 3/10 - The first contributor or CI wiring that runs the package test script meets a red gate unrelated to any behavior, which teaches readers to distrust or bypass the test command before the engine suites land.

Proposal Risk: 1/10 - An import smoke test for a type-only module proves harness wiring and NodeNext resolution only, so a wrong contract could still pass it while the typecheck script remains the guard for the types themselves.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2522 "make agent-lint test script pass on the scaffold". Add one colocated smoke test under agent-lint/src/ that imports the rule types module through its NodeNext .js specifier and asserts the import succeeds, giving the test script a real file to execute and pinning that test discovery and module resolution work before the engine suites arrive. Keep the test script itself unchanged so a future empty suite still fails loudly, and verify with the package test script and its typecheck and lint scripts that the smoke test, the existing rule.ts source and the new test all pass together. When the engine subplans add their suites this smoke test may be removed or absorbed, but do not switch the scaffold to pass-with-no-tests as the fix.


* Ignore build output in the package ESLint configuration so lint results do not depend on generated files.

Existing Issue: agent-lint/eslint.config.mjs defines no global ignores while agent-lint/package.json builds into agent-lint/dist/ and lints the whole package directory, unlike the root ESLint configuration which ignores its dist/ output, so a build-then-lint run traverses generated JavaScript that a lint-then-build run never sees. Severity: 3/10

Existing Risk: 3/10 - Lint findings churn depending on whether a build ran first, and generated files can fail or mask real findings in source, making the package lint gate nondeterministic for contributors.

Proposal Risk: 1/10 - Ignoring dist/ could hide a future misconfigured build emitting into src/, but tsconfig fixes outDir to dist/ so the ignored tree is exactly the generated one.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2522 "ignore agent-lint build output in package ESLint config". Add a global ignores block listing dist/ to agent-lint/eslint.config.mjs, following the ignore block shape in the root eslint.config.mjs, and nothing else in that file. Verify by running the package build script and then the package lint script so the generated dist/ tree exists during the lint pass, and confirm lint reports only source files; also run the package typecheck script to confirm the build configuration itself is untouched. Leave the root ESLint ignore for agent-lint/ unchanged.


