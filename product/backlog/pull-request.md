<!-- This file is for maintaining work items tied to a pull request and lives on a pull request's own branch while that pull request is open. It should be empty on master, holding no more than this comment and the heading. Accepts Problem Items, Change Items, and Work Items; format: ai/guidelines/backlog.md. -->

# pull-request

* The pull request description says the lint rejects a new `expect` call that carries a literal message, but the rule allows it.

Severity: 3/10, Risk: 2/10

Under "A few behaviors to know when reviewing", the description says "`vitest/valid-expect` keeps the preset's one-argument limit, so a new `expect(value, 'message')` is reported even though Vitest supports it." In version 1.6.28 of `@vitest/eslint-plugin`, the `valid-expect` rule in `dist/index.mjs` returns without a report when `expect` has exactly two arguments and the second is a string literal or a template literal. It reports only a message in another form, such as a variable or a property. The baseline agrees. `scripts/ci-workflow.test.mjs` passes its messages as variables and has 4 recorded `vitest/valid-expect` violations. `src/application-commands.parity.test.ts`, `src/mcp/tts-tool.test.ts`, and `src/plugins/hosts/hosts-values.test.ts` pass template literals and have none. The bullet names no proof, and no case in `src/eslint-test-lint.test.ts` covers a second argument to `expect`. `product/specs/testing.md` doesn't make the claim, so only the description is wrong.

A reviewer approves a restriction that doesn't exist, or objects to it. A contributor who trusts the bullet removes useful failure messages from new tests, and one whose message is held in a variable isn't told that writing it as a template literal passes.
