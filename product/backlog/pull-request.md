<!-- This file is for maintaining work items tied to a pull request and lives on a pull request's own branch while that pull request is open. It should be empty on master, holding no more than this comment and the heading. -->

# pull-request






* Name the requested effort in the OpenCode session's model-switch refusal when one was applied, now that an unchecked effort reaches OpenCode as the model's variant.

Existing Issue: Delegated OpenCode launches now pass any requested effort to the private session's model switch as an unchecked variant, but when that switch fails the selection always reports `OpenCode refused model "<model>".`, so a refusal caused by a variant the model does not offer is reported as a refusal of a model the catalog accepted. Severity: 3/10

Existing Risk: 3/10 - A caller that copied its own effort into the launch sees its model blamed, relaunches with the same model and effort, and spends its three relaunches on an identical refusal before reporting a blocked step with a misleading reason.

Proposal Risk: 1/10 - The reason then names both values the switch was given, though it still cannot say which one OpenCode objected to, because the switch reports only success or failure.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2464 "name the requested effort in the OpenCode model-switch refusal". In `selectOpenCodeSession` in `src/harness/delegation/opencode-session.ts`, when `session.apply` returns false and an effort was requested, refuse with `OpenCode refused model "<model>" with effort "<effort>".`, and keep `OpenCode refused model "<model>".` when no effort was requested. The same function serves the local launch in `src/harness/delegation/local-launch.ts` and the far host in `src/remote/serve-delegation-launch.ts`, so both pick it up. In `src/harness/delegation/run.test.ts` "OpenCode session selection", update "settles the child as failed with the refused model when OpenCode refuses it" to the exact reason for the effort its `openCodeLocalLaunch` helper requests (check the helper for the effort it passes), and add a case whose launch requests no effort and asserts the model-only text; the existing "applies the model and variant before the first prompt and keeps the child running" and "refuses a model when the installed OpenCode cannot enumerate variants" cases must keep passing unchanged. Add one sentence to the OpenCode selection paragraph of `product/specs/harness.md` "Delegated child launch" saying a refused model switch names the requested model and, when one was requested, the effort. Run `$janissary/scripts/run.mjs check-diff`, and confirm with `git grep -n "OpenCode refused model"` that every quoted copy of the text matches the code.
