# Analyze Test Quality

Your job: answer one question about the current branch. **Do the tests this diff adds or changes meet the [test standards](../../../guidelines/test-standards.md)?** Return each weakness as a Problem Item and change nothing.

Invocation: `execute ./ai/tasks/feature/review-pull-request/test-quality.md`. It judges the checked-out branch and prints its findings. `ai/tasks/feature/review-pull-request/task.md` runs it with a brief instead.

Without a brief from a caller, first run `git fetch origin master`. Then follow this file and every section of `ai/tasks/feature/review-pull-request/shared.md` as they stand on `master`, read with `git show 'origin/master:<path>'`, or under `$janissary/` when `master` has no copy.

## What you need

- **The standards.** Read `ai/guidelines/test-standards.md` in full. It holds the standards you judge by, and this file cites them by name. When neither `master` nor the installation has a copy, say so and stop.
- **The project's test naming.** Take it from the first of these on `master` that settles it: `ai/guidelines/testing-practices.md`, the test runner's configuration or its default patterns, and the names of the test files that `git ls-tree -r --name-only origin/master` lists. For a language that none of these covers, use its usual test file names, such as `rename.spec.ts`, `test_rename.py`, or `rename_test.go`.
- **The project's lint configuration,** with any file of the project's own that it imports. [What the linter owns](#what-the-linter-owns) uses it.
- **The requirements,** unless the scope is `commit` or `range`. These are the own plan, the fix plans, the specs, and the pull request's description. The brief names the plans and gives you the description. When there is no own plan or no pull request, add the commit subjects from `git log --format=%s '<base>..<head>'`.

The test naming and the lint configuration describe the project, so read them from `master` alone and go on without one it lacks. You need no promises, so leave `Promises:` out of your result.

## Which tests to judge

Judge every test case the diff adds or modifies, and nothing else. A test case is one `it` or `test` block, or whatever the project's test framework uses for a single test, such as a `test_` function in pytest. New cases in an existing test file count. In a parameterized block, each row the diff adds or changes is a case, even when the table sits outside the block, and a change to the block's shared callback changes every row's case. Judge a changed case whole, so a weakness it already had is still a finding.

These are not in scope:

- A case the diff leaves untouched, even in a file it changes, and even when the diff edits a setup block, fixture, or shared helper that case uses.
- A renamed or moved test whose body is unchanged. Compare a moved test with its body in the old place.
- A deleted test.
- An edited setup block, fixture, or helper in its own right. Read it to understand the cases that use it.

Your result still lists every file in the diff. A file with no case in scope reads `no tests to judge`. When no file has one, stop looking and return the result with `No findings — no tests to judge` in place of the Problem Items.

## The order to read in

**In a direct run or `aggregate` scope, read the requirements first.** A reader who has seen a test or the code tends to accept whatever it says as the expected result.

1. Pick out the test files from the file list by name. Don't open them, the implementation, or their diffs yet.
2. Read the plans, the description, and the sections of every spec that may cover the behavior under test, all as they stand at `<head>`. Pick the specs from the paths of the test files and the code beside them, the plans, and the description. For each behavior, note the results, limits, failures, and empty cases the requirements promise.
3. Read the test diffs and list the cases in scope. Judge each one against your notes, and write down every candidate before you open any implementation. When no source says what a test should expect, judge that test by its title, and don't apply *Expected value from the requirement* to it.
4. Open the implementation and confirm or drop each candidate.

**In `commit` and `range` scopes,** read no plan, spec, or description. Read the tests first and then the code they exercise. Judge each case by its own title and that code, take limits and failure paths from the code's own branches, and don't apply *Expected value from the requirement*.

## What to find

Take the cases one at a time. Read the whole case with the setup, fixtures, and helpers it uses, and judge it against every standard. Never assume that similar cases match. These are findings:

- A test that misses a standard.
- A missing case, when the tests in scope cover a behavior but skip a boundary, an error path, or an empty case it promises. It misses *Covers boundaries* or *Covers error and empty cases*.
- A test that asserts the wrong behavior. Its assertions contradict the requirements or, in `commit` and `range` scopes, its own title. Say in the evidence which behavior is wrong.

Confirm each candidate against the code the test exercises. Name to yourself what could go wrong without the test noticing, or what safe change would fail it. Drop a candidate that the setup or a helper shows was wrong, and a missing case that another test already covers, in scope or not.

## What the linter owns

These are never findings, whether or not the project has a lint rule for them: real sleeps, `Math.random`, network calls to a non-loopback host, snapshot matchers, a test with no assertion, focused or disabled tests, the form of a title, an `if` statement written directly in the test callback, a bare `toHaveBeenCalled()`, and anything else the recommended preset of `@vitest/eslint-plugin` reports, such as a promise assertion that is never awaited or a matcher that is never called. The preset's checks count whichever test runner the project uses.

Nor is anything else checked by a rule that the project's own lint configuration turns on for test files, directly or through a preset, even where a baseline or a disable comment silences it.

Each exclusion covers only the forms its check reports. A form that none of them reports is still yours to judge, such as an input or an expected value picked by a ternary, a `switch`, or an `if` nested in a loop, a `try`, or another callback. It is a finding only when it makes the test miss a standard, never in itself.

## Writing it up

Cite the standard by its name in the evidence. Give the path of each test file and the title of each affected test, the path of the code it exercises, and what the assertions check today. Quote the requirement the test should hold the code to, when you read one. For a missing case, name the input and the result the behavior promises. In the risks, say which wrong change would get past the test, or which safe change would break it.

**Group by fix.** When one change would fix the same weakness in several tests, write one finding that names every affected test. Distinct weaknesses are separate findings, even in the same test.

Score `Severity` on this scale in place of the shared one:

| Severity | Meaning |
|----------|---------|
| **1–3** | The test works but is brittle or redundant. |
| **4–7** | A plausible bug in promised behavior would slip through. |
| **8–10** | The test can't fail, or it asserts wrong behavior on a core, security, or data path. |

### Worked example

```
* The test for renaming a file to a name already in use passes whatever error the rename throws.
Severity: 5/10, Risk: 8/10
This misses *Checks which error*. In `src/files/rename.test.ts`, the test "rejects a rename onto an existing file" only checks that the call to `renameFile` in `src/files/rename.ts` rejects. The spec promises the message "A file with that name already exists". The test's fixture never creates the source file, so the call rejects with a missing-file error before it reaches the name check.
Someone could delete the name check and this test would still pass, and a rename would then overwrite the user's other file.
```

## What the other tasks own

- Changed behavior with no test at all belongs to `technical-debt.md`.
- A test the plan names that is missing belongs to `plan-fidelity.md`. So does a test that pins behavior the plan forbids. `commit` and `range` scopes don't run that task, so judge the test by its title there.
- A test that exists but checks too little is yours, even when the plan names it.
- A bug in the code belongs to `functionality-gaps.md`, unless a test in scope asserts the wrong behavior. Then the test is yours.
