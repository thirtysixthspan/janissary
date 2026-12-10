# Name the requested effort in the OpenCode model-switch refusal

**Complexity: 2/10** — ~4 added lines in 1 file, 4 requirements, 2 scenarios (p=3.76)

## Goal

A delegated OpenCode launch now hands any requested effort to the child's private session as the model's variant, unchecked. When OpenCode refuses that switch, `selectOpenCodeSession` still reports `OpenCode refused model "<model>".`, so a refusal caused by a variant the model does not offer reads as a refusal of a model the catalog already accepted. A caller that copied its own effort into the launch then blames the model, relaunches with the same model and effort, and spends its relaunches on the same refusal. The refusal should name both values the switch was given when an effort was requested, and keep naming only the model when none was.

## Requirements

1. When OpenCode refuses the model switch and the launch requested an effort, the run settles failed with `OpenCode refused model "<model>" with effort "<effort>".`. From the backlog entry: "when `session.apply` returns false and an effort was requested, refuse with `OpenCode refused model "<model>" with effort "<effort>".`".
2. When OpenCode refuses the model switch and the launch requested no effort, the reason stays `OpenCode refused model "<model>".`. From the backlog entry: "keep `OpenCode refused model "<model>".` when no effort was requested".
3. The local launch and the far host both report the new text, because both call the same selection. From the backlog entry: "The same function serves the local launch ... and the far host ..., so both pick it up".
4. The harness spec says a refused model switch names the requested model and, when one was requested, the effort. From the backlog entry: "Add one sentence to the OpenCode selection paragraph of `product/specs/harness.md` "Delegated child launch"".

## Design decisions

- Build the refusal text in `selectOpenCodeSession` itself, choosing between the two templates on whether `effort` is defined, so the local and far-side launches need no change ([Assumption 1](#assumptions), [Assumption 3](#assumptions)).
- Quote the effort in double quotes after ` with effort `, matching how the model is already quoted, so the reason reads `OpenCode refused model "opencode-go/deepseek-v4-pro" with effort "high".` ([Assumption 1](#assumptions)).
- The reason names both values without saying which one OpenCode objected to, because `session.apply` answers only a boolean ([Assumption 2](#assumptions)).
- Pin the effort case through the existing local-launch test, whose helper requests effort `high` ([Assumption 4](#assumptions)), and pin the no-effort case with a direct `selectOpenCodeSession` call, the narrowest layer that shows the model-only text, rather than widening the shared `openCodeLocalLaunch` helper.

## Preserved behavior

1. A model and variant OpenCode accepts are applied before the first prompt and the child keeps running; a regression would fail a selection that OpenCode accepted. Pinned by `src/harness/delegation/run.test.ts` "applies the model and variant before the first prompt and keeps the child running".
2. An installed OpenCode that cannot enumerate variants still refuses with its own capability reason, not the new switch text; a regression would report a switch refusal for a missing capability. Pinned by `src/harness/delegation/run.test.ts` "refuses a model when the installed OpenCode cannot enumerate variants".
3. A session that reports a different model back still fails with `OpenCode did not apply the requested model "<model>".`, which names no effort; a regression would attach effort to the read-back refusal. Pinned by `src/harness/delegation/run.test.ts` "settles the child as failed when the session reports a different model back".

## Assumptions

1. The switch refusal is built at `src/harness/delegation/opencode-session.ts:40`: "if (!(await session.apply(model, effort))) {" followed at line 41 by "return { refusal: invalidLaunch(`OpenCode refused model \"${model}\".`) };".
2. `session.apply` returns only success or failure: `src/harness/delegation/opencode-session.ts:16` "apply: (model: string, variant: string | undefined) => Promise<boolean>;".
3. Both launch paths pass the requested effort to the same function: `src/harness/delegation/local-launch.ts:195` "const outcome = await selectOpenCodeSession(session, model, this.options.effort);" and `src/remote/serve-delegation-launch.ts:192` "const outcome = await selectOpenCodeSession(session, model, launch.effort);".
4. The local-launch test helper requests effort `high`: `src/harness/delegation/run.test.ts:1837` "effort: 'high',".
5. `git grep -n "OpenCode refused model"` finds the code copy and the one test assertion at `src/harness/delegation/run.test.ts:1943`; other copies are in completed plans, which record history and are not updated.

## Existing functionality

1. `invalidLaunch` (`src/harness/delegation/admission.ts`, imported at `src/harness/delegation/opencode-session.ts:1`) wraps a reason into the `LaunchRefusal` both launch paths settle the run with; reused unchanged.
2. `openCodeLocalLaunch` (`src/harness/delegation/run.test.ts:1812`) drives a real `RunService` and `LocalLaunch` over a fake session; reused for the effort case.

## Implementation steps

1. In `selectOpenCodeSession` in `src/harness/delegation/opencode-session.ts`, make the refusal after a failed `session.apply` name the effort when one was requested: `OpenCode refused model "opencode-go/deepseek-v4-pro" with effort "high".`, and keep `OpenCode refused model "opencode-go/deepseek-v4-pro".` otherwise. Update the function's leading comment to say a refused switch names both values it was given. Build command: `$janissary/scripts/run.mjs check-diff`.
2. In `src/harness/delegation/run.test.ts` "OpenCode session selection", update "settles the child as failed with the refused model when OpenCode refuses it" to expect the effort-naming reason, and add the no-effort case. Build command: `$janissary/scripts/run.mjs check-diff`.
3. Add one sentence to the OpenCode selection paragraph of `product/specs/harness.md` "Delegated child launch". Build command: `$janissary/scripts/run.mjs check-diff`.

## Tests

- Changed, `src/harness/delegation/run.test.ts` "settles the child as failed with the refused model and effort when OpenCode refuses them": a session whose `apply` answers `false`, launched with effort `high`, settles failed with `OpenCode refused model "opencode-go/deepseek-v4-pro" with effort "high".` and closes the child tab (Requirements 1 and 3).
- New, `src/harness/delegation/run.test.ts` "names only the model when OpenCode refuses a switch with no effort requested": `selectOpenCodeSession` over a session whose `apply` answers `false`, with no effort, resolves to a refusal whose reason is `OpenCode refused model "opencode-go/deepseek-v4-pro".` (Requirement 2).

## Out of scope

- Telling the model refusal apart from the variant refusal; the switch reports only a boolean.
- Restoring a variant check at admission or selection.
- The read-back refusal, which stays model-only.
- User and developer documentation, owned by `update-documentation.md`.

## Verification

Run `$janissary/scripts/run.mjs check-diff` and confirm it passes. Then run `git grep -n "OpenCode refused model"` and confirm the code and the test assertions match the two templates, and read the "Delegated child launch" OpenCode paragraph of `product/specs/harness.md` to confirm the new sentence names the model and, when requested, the effort. A test still expecting `OpenCode refused model "opencode-go/deepseek-v4-pro".` for the effort-`high` launch shows the change is incomplete.
