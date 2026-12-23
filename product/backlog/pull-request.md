<!-- This file is for maintaining work items tied to a pull request and lives on a pull request's own branch while that pull request is open. It should be empty on master, holding no more than this comment and the heading. Accepts Problem Items, Change Items, and Work Items; format: ai/guidelines/backlog.md. -->

# pull-request

* Baseline entries for a deleted or renamed test file stay in the baseline without lint reporting them, which the testing spec does not say.

Severity: 1/10, Risk: 2/10

The "Test lint baseline" section of `product/specs/testing.md` says "The baseline only shrinks", "A renamed file loses its entries", and "One limit is known", which is the shared `no-restricted-syntax` count. ESLint 10.7.0 looks for leftover counts only in the files it linted: `applySuppressions` in its `lib/services/suppressions-service.js` loops over the lint results and never visits an entry in `eslint-suppressions.json` whose file is gone. Deleting or renaming a recorded test file therefore leaves its old entries in place, and `npm run lint` does not exit 2 for them. They go away only when someone runs `npx eslint . --prune-suppressions`, which also drops entries whose file does not exist. Every entry on this branch names an existing file, so nothing is stale today. No test covers the baseline file.

A test file later created at an old path inherits the recorded counts, so new sleeps, bare call checks, or conditionals in it pass lint up to those counts. A contributor who prunes for an unrelated fix also gets removals in the diff that the spec does not explain.
