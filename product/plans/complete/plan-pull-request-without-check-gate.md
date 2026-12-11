# Open plan pull requests without running the check gate

**Complexity: 1/10** — no production code, 0 production files, 5 documentation requirements (p=2.84)

## Goal

The plan pull request task opens a pull request whose only changes are plan files: a promoted source plan and any improved subplans. Its Step 1 still runs `pr-check-gate --quiet`, which typechecks, lints, and tests the whole project before the plan PR can open. A plan-only change carries no code that the gate could catch a defect in, so the gate only adds minutes and a failure mode unrelated to the change, and a red gate on `master` would block a plan from being published. The backlog item asks to "update open-plan-pull-request.md to remove calls to pr-check-gate". This change removes that step and the references that depend on it, so a plan PR opens straight after the change check.

## Requirements

1. `ai/tasks/workspace/open-plan-pull-request.md` no longer runs `pr-check-gate` at any step. From the issue: "remove calls to pr-check-gate".
2. The task's remaining steps are renumbered consecutively from Step 0, and every in-file step reference names the renumbered step. Follows from requirement 1: removing Step 1 leaves a gap, and Step 6 refers to "the `OWNER_REPO` and `BRANCH` values you read in Step 4".
3. The task's report no longer carries a `Check gate:` line, because no gate runs. Follows from requirement 1.
4. `ai/tasks/feature/build-a-complex-feature.md` no longer tells the orchestrator to preserve the plan task's check gate when it launches that task. Follows from requirement 1: "Preserve its check gate and no-merge rule" would name a step that no longer exists.
5. The plan pull request spec states that the plan pull request opens without running the project's check gate. Required by Step 5 of the work-an-issue task: every fix is reflected in the functional specs.

## Design decisions

- Delete Step 1 outright rather than replace it with a lighter check. The plan PR carries no code, and the later implementation steps of the build pipeline run their own gates (`build-a-complex-feature.md` Step 10 runs `pr-check-gate` before completion), so nothing is lost. See Assumption 3.
- Keep Step 0's `pr-check-changes` call. It is not a gate and still decides whether there is anything to open a PR for.
- Keep the no-merge rule in `build-a-complex-feature.md` and drop only the check gate from that sentence.
- Record the spec change in `product/specs/pull-request-updating.md`, because that spec already describes how the plan pull request task opens a plan-first pull request (Assumption 4).
- Leave `pr-check-gate` itself, its tests, and every other task that calls it unchanged. Only the plan task's use of it is in question.

## Preserved behavior

None found. The changed files are agent playbooks under `ai/` and a spec, which the testing practices exclude from automated coverage, and no script reads the plan task's step numbers.

## Assumptions

1. The plan task's only `pr-check-gate` call is Step 1: `ai/tasks/workspace/open-plan-pull-request.md:44` "`$janissary/scripts/run.mjs pr-check-gate --quiet`".
2. The report carries the gate result: `ai/tasks/workspace/open-plan-pull-request.md:119` "`Check gate:     pass (warnings allowed) | see errors above`".
3. The complex-feature pipeline gates the finished branch itself: `ai/tasks/feature/build-a-complex-feature.md:184` "Then run `$janissary/scripts/run.mjs pr-check-gate --quiet` for the current head".
4. The plan PR behavior is specified in `product/specs/pull-request-updating.md:7` "A plan-first pull request is opened by the plan pull request task with a short summary instead of a full body".
5. The only caller that names the plan task's gate is `ai/tasks/feature/build-a-complex-feature.md:71` "Preserve its check gate and no-merge rule."
6. No public documentation describes the plan task's check gate: `documentation/user-documentation/workflows/updating-a-pull-request.md:34` "## Plan-first pull requests" describes only the short summary.

## Existing functionality

1. `ai/tasks/workspace/open-plan-pull-request.md:31` "`$janissary/scripts/run.mjs pr-check-changes`" stays as the task's only precondition check.

## Implementation steps

1. In `ai/tasks/workspace/open-plan-pull-request.md`, delete `## Step 1 — Make the check gate pass` with its body and trailing separator. Renumber Steps 2–7 to Steps 1–6. Change Step 6's (now Step 5's) "values you read in Step 4" to "Step 3". Remove the `Check gate:` line from the report template. Build command: `$janissary/scripts/run.mjs check-diff`.
2. In `ai/tasks/feature/build-a-complex-feature.md:71`, change "Preserve its check gate and no-merge rule." to "Preserve its no-merge rule." Build command: `$janissary/scripts/run.mjs check-diff`.
3. In `product/specs/pull-request-updating.md:7`, add a sentence after the screenshot clause saying the plan pull request opens without running the project's check gate, since a plan-only change has no code to typecheck, lint, or test. Build command: `$janissary/scripts/run.mjs check-diff`.

## Tests

Documentation-only change: no code changes and no automated tests, since the testing practices forbid automated coverage of files under `ai/`. Verify by reading the edited files.

## Out of scope

- Removing `pr-check-gate` from any other task, including `open-feature-pull-request.md`, `resolve-conflicts.md`, `fix-build.md`, and `build-a-complex-feature.md` Step 10.
- Changing `scripts/pr-check-gate.sh` or its tests.

## Verification

Run `$janissary/scripts/run.mjs check-diff`. Then read `ai/tasks/workspace/open-plan-pull-request.md` and confirm it has no `pr-check-gate` mention, its steps run Step 0 through Step 6 without a gap, its Step 5 names Step 3 for `OWNER_REPO` and `BRANCH`, and its report has no `Check gate:` line. A leftover gate mention, a skipped step number, or a reference to Step 4 shows the edit is incomplete. Read `ai/tasks/feature/build-a-complex-feature.md` Step 2 item 2 and confirm it preserves only the no-merge rule. Read `product/specs/pull-request-updating.md` and confirm the plan-first paragraph says no check gate runs.
