# Name only the model in the OpenCode session read-back refusal

**Complexity: 2/10** — one changed line in 1 production file, 6 requirements, 4 test scenarios (p=3.99)

## Goal

`selectOpenCodeSession` reads only the effective model back from an OpenCode child's private session; the variant converted from a requested effort is applied but never read back. Its read-back refusal still says `OpenCode did not apply the requested model and effort.`, so a failed run's reason points at an effort mismatch the code can no longer detect. A caller or user reading that reason may chase an effort problem, for example by relaunching without an effort, when the session actually reported a different model. The refusal should name the model it checked, matching the neighbouring `OpenCode refused model "<model>".` refusal.

## Requirements

1. When the session reports a model other than the requested one, the run settles failed with the reason `OpenCode did not apply the requested model "<model>".`, where `<model>` is the requested model id. From the backlog entry: "change the measured-model mismatch refusal to name the model, for example `OpenCode did not apply the requested model "<model>".`".
2. When the session reports no readable model at all, the run settles failed with the same model-naming reason, since that case shares the read-back check.
3. The refusal text no longer mentions an effort. From the backlog entry: "a failed run's reason names an effort mismatch the code can no longer detect".
4. A far-side OpenCode child whose measured model disagrees reports the same model-naming reason through the far host's `harness` `status`. From the backlog entry: "the failed-run reason in src/remote/serve-mcp.test.ts".
5. Nothing else in the repository quotes the old text. From the backlog entry: "Confirm with `git grep -n "did not apply the requested model and effort"` that nothing else, including product/specs/harness.md, quotes it."
6. A model OpenCode refuses outright keeps its own `OpenCode refused model "<model>".` reason and does not take on the read-back text, and a test pins it. The backlog entry calls it "the neighbouring `OpenCode refused model "<model>".`", and no existing test asserts that reason.

## Design decisions

- Interpolate the requested model in double quotes exactly as the neighbouring `OpenCode refused model "${model}".` refusal does, so the two OpenCode refusals read alike (Assumption 1).
- Keep the single combined `measured === undefined || measured.model !== model` check and its one message rather than splitting the unreadable case into its own text; the backlog entry asks only for the wording change (Assumption 1).
- Update the existing exact-text assertions rather than adding new tests: each asserts the whole reason string, so the old text fails them and the new text, which carries no effort, passes (Assumptions 2 and 3).
- Add one sentence to the OpenCode selection paragraph of `product/specs/harness.md` saying the different-model reason names the requested model and not the effort, since the spec today says only "settles failed with a reason" (Assumption 4).

## Preserved behavior

1. A session that reports a different variant back still runs; the variant mismatch must never start failing the run. Pinned by `src/harness/delegation/run.test.ts` "keeps the child running when the session reports a different variant back".
2. A different-model read-back still stops the child: the local launch closes the child tab and the far host kills the child. Pinned by `src/harness/delegation/run.test.ts` "settles the child as failed when the session reports a different model back" (`closeTab` called with `0`) and `src/remote/serve-mcp.test.ts` "settles an OpenCode child failed when the measured model disagrees" (`childKill` called).

## Assumptions

1. The refusal is built at `src/harness/delegation/opencode-session.ts:45`: "return { refusal: invalidLaunch('OpenCode did not apply the requested model and effort.') };", beside line 41's "invalidLaunch(`OpenCode refused model \"${model}\".`)".
2. `src/harness/delegation/run.test.ts:1919` asserts "status: 'failed', reason: 'OpenCode did not apply the requested model and effort.'"; the launch there requests "model: 'opencode-go/deepseek-v4-pro'" (`src/harness/delegation/run.test.ts:1836`).
3. `src/remote/serve-mcp.test.ts:2158` asserts "runId: 'run-1', status: 'failed', reason: 'OpenCode did not apply the requested model and effort.'"; the launch there requests "const OPEN_CODE_MODEL = 'opencode-go/deepseek-v4-pro';" (`src/remote/serve-mcp.test.ts:2083`).
4. `product/specs/harness.md:537` says "or the session reports a different model, the run settles failed with a reason and the child is stopped" and quotes no reason text; `git grep -n "did not apply the requested model"` finds only the source line, the two tests, and the backlog entry.

## Existing functionality

1. `invalidLaunch` in `src/harness/delegation/admission.ts`, already used at `src/harness/delegation/opencode-session.ts:45`, builds the refusal; only its message argument changes.

## Implementation steps

1. In `selectOpenCodeSession` in `src/harness/delegation/opencode-session.ts`, change the read-back refusal to a template that names the requested model, e.g. `OpenCode did not apply the requested model "opencode-go/deepseek-v4-pro".`. Build command: `$janissary/scripts/run.mjs check-diff`.
2. Update the two assertions named in Assumptions 2 and 3 to the new text with `opencode-go/deepseek-v4-pro`, and add the two new local-launch tests named under Tests beside them in `src/harness/delegation/run.test.ts`, built from the existing `fakeSession` and `openCodeLocalLaunch` helpers. Build command: `$janissary/scripts/run.mjs check-diff`.
3. Add the spec sentence to `product/specs/harness.md`. Build command: `$janissary/scripts/run.mjs check-diff`.

## Tests

- `src/harness/delegation/run.test.ts` "settles the child as failed when the session reports a different model back": asserts the exact new reason (Requirements 1 and 3). With the old code, the assertion fails because the reason reads `...model and effort.`.
- `src/remote/serve-mcp.test.ts` "settles an OpenCode child failed when the measured model disagrees": asserts the exact new reason through far-side `status` (Requirements 3 and 4).
- New, `src/harness/delegation/run.test.ts` "settles the child as failed when the session reports no model back": `fakeSession(undefined)` settles failed with the same model-naming reason and closes the child tab (Requirement 2).
- New, `src/harness/delegation/run.test.ts` "settles the child as failed with the refused model when OpenCode refuses it": a session whose `apply` answers `false` settles failed with `OpenCode refused model "opencode-go/deepseek-v4-pro".` (Requirement 6).
- Requirement 5 is verified by `git grep`.

## Out of scope

- Reading the variant back or reporting a variant mismatch.
- Splitting the unreadable-model case into its own message.
- User and developer documentation under `documentation/`.
- Other open backlog entries on this pull request.

## Verification

Run `$janissary/scripts/run.mjs check-diff`. Then run `git grep -n "did not apply the requested model and effort"` and confirm it matches nothing outside `product/backlog/pull-request.md` before the entry's removal, and nothing at all after it. A remaining hit in `src/` or `product/specs/` shows the edit is incomplete.
