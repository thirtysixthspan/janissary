<!-- This file is for maintaining work items tied to a pull request and lives on a pull request's own branch while that pull request is open. It should be empty on master, holding no more than this comment and the heading. -->

# pull-request




* Ignore build output in the package ESLint configuration so lint results do not depend on generated files.

Existing Issue: agent-lint/eslint.config.mjs defines no global ignores while agent-lint/package.json builds into agent-lint/dist/ and lints the whole package directory, unlike the root ESLint configuration which ignores its dist/ output, so a build-then-lint run traverses generated JavaScript that a lint-then-build run never sees. Severity: 3/10

Existing Risk: 3/10 - Lint findings churn depending on whether a build ran first, and generated files can fail or mask real findings in source, making the package lint gate nondeterministic for contributors.

Proposal Risk: 1/10 - Ignoring dist/ could hide a future misconfigured build emitting into src/, but tsconfig fixes outDir to dist/ so the ignored tree is exactly the generated one.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2522 "ignore agent-lint build output in package ESLint config". Add a global ignores block listing dist/ to agent-lint/eslint.config.mjs, following the ignore block shape in the root eslint.config.mjs, and nothing else in that file. Verify by running the package build script and then the package lint script so the generated dist/ tree exists during the lint pass, and confirm lint reports only source files; also run the package typecheck script to confirm the build configuration itself is untouched. Leave the root ESLint ignore for agent-lint/ unchanged.


