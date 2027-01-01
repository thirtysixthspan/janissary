# technical-debt

<!-- Accepts Change Items. Format: ai/guidelines/backlog.md -->

## ready

## development

* Use the shared `deferred()` helper everywhere a promise's settlers are captured by hand, instead of repeating the pattern with an eslint-disable at every site.
Complexity: 4/10, Risk: 1/10
`src/deferred.ts` exists precisely because the web project's ES2023 library excludes `Promise.withResolvers` while server and web share the module; its comment says the promise is built by hand once, there. Sweep for `unicorn/prefer-promise-with-resolvers` disables outside `src/deferred.ts` itself and replace each hand-rolled `new Promise` with settler capture by `deferred<T>()`: in `src/harness/delegation/caller-question.ts`, `waitForCallerAnswer`'s settle-outer-variable becomes a `deferred<CallerQuestionOutcome>()` whose `resolve` the clarification callbacks call; in web tests, import from `@shared/deferred` as `web/src/editor/save-coordinator.ts` already does (the sole current web consumer), covering the disables in `web/src/editor/draft-sync.test.ts`, `web/src/editor/save-coordinator.test.ts`, `web/src/plugins/sql/*.test.tsx`, `web/src/plugins/pdf/*.test.ts`, `web/src/App.test.tsx`, `web/src/shared/ws/ws.test.ts`, `web/src/file-navigator/FileNavigatorTab.test.tsx`, `web/src/overlay-plugins/host.test.ts`, `web/src/unsaved-work/*.test.tsx`, and the remaining plugin test files the same grep finds. Delete each disable line with its copy; the one inside `src/deferred.ts` stays. The touched test files are the verification, plus the harness delegation suite for `caller-question.ts`.
This is a shadow system of roughly thirty copies of a helper the codebase already built and documented for this exact constraint. Each copy re-litigates the rule with its own disable comment and slightly different settler plumbing, and new tests copy the nearest file rather than the helper, so the count grows with the test suite. One definition also means the definite-assignment trick lives in exactly one reviewed place.
Test-only outside `caller-question.ts`, whose swap is semantically identical (the executor runs synchronously, so the settlers are assigned before any callback can fire, as they are inside `deferred()`). If a site turns out to need a settler before construction rather than after, `deferred()` cannot express it and that site should keep its copy with its justification; a failed call-site conversion is visible immediately, not latent.


## deferred


## declined
