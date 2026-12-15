# Reduce Code Complexity (one named function)

Your job: lower the cognitive complexity of **the one function named at invocation** by refactoring it within its existing file, then prove you did not break anything.

Read `ai/shared/agents.md` in full and follow the “No AI attribution” section at this point.

Read `ai/shared/agents.md` in full and follow the “Run autonomously” section at this point.

## Blocked work — integrity rules, no exceptions

If reducing the target function's complexity would require either of the following, it is blocked:

1. **Editing anything but the target file** — moving code into a new or different module, or editing any other source or test file. The one exception is Step 4's handoff to `ai/tasks/hygiene/improve-modularity.md` when the refactor pushes the file over its line limit.
2. **Changing the file's public API or behavior** — an existing `import` stops working, an exported signature changes, or the target's return value or order of side effects changes.

When a rule blocks the target, **stop and report which rule blocked it**, leaving the code as you found it. Do not substitute a function of your own.

---

## Step 0 — Prepare the workspace

Execute `ai/tasks/workspace/prepare-workspace.md` in full before doing anything else.

---

## Step 1 — Resolve the target

The invocation names one function — e.g. `execute ai/tasks/hygiene/reduce-complexity.md "<target>"` — as a function name, a `file.ts function()` pair, or a `path:line` location. That argument is the whole input: a caller working from a backlog entry or its own selection passes just the function, not the entry. This task never chooses its own target.

Open the file and confirm the argument resolves to exactly one real function; note its name and current starting line. If the argument gives both a name and a line and they disagree, trust the name. If nothing is named, or it does not resolve to exactly one function, report what you looked for and what you found, and stop.

---

## Step 2 — Record the target's starting state

Measure only the target file and the tests that depend on it. Do **not** run the repository-wide checks — the starting state you need is the target's, not the whole tree's. Replace `src/foo.ts` with the target file:

```bash
npm run lint:diff -- src/foo.ts 2>&1
npx vitest related --run --project server --project client src/foo.ts 2>&1
npx fta src/foo.ts --config-path fta.json --json 2>&1
```

Record these starting values for Step 4 and the report:

- **Lint:** the `sonarjs/cognitive-complexity` warning for your function gives its **before-score** and the allowed limit. Lint reports a line, not a name, so match the warning to your function by its starting line from Step 1. If there is no warning for it, write down "not flagged by lint" and carry on. Note any other problems lint reports for the file.
- **Tests:** the tests that import the target file, directly or through other modules, must be **green** (all passing). `vitest related` follows the import graph, so a widely used file can pull in many test files. If any is already failing **before** you touch anything, stop and report — do not start a refactor on broken tests. If no test imports the file, write down "no related tests" and carry on; Step 4's lint gate still holds.
- **Quality (FTA):** the target file's `line_count` and `fta_score` (lower = better), from the single JSON record FTA prints. FTA scores whole files, not functions, and names each file relative to the path it was given, so the record's `file_name` is blank — the record is the target's. An empty array `[]` means `fta.json` excludes the file; record "excluded by fta.json" and skip the FTA gate in Step 4.

---

## Step 3 — Refactor

Lower the target function's complexity with in-file refactors — extracting a cohesive block into a new helper, turning a condition chain into early-return guards, replacing a switch with a lookup table, and the like. Within the **Blocked work** rules:

- Keep every new helper in the target file, near the function it serves, and file-private (no `export`) unless another part of the file already needs it.
- Keep the diff focused: do not reformat or "tidy" unrelated lines. Never compact code, strip comments, or delete blank lines to shrink a function — that hurts readability without improving the design. That holds when the file nears its `max-lines` limit too: write the refactor normally, and let Step 4 handle a file that goes over.

If no clean refactor exists that the **Blocked work** rules allow, do **not** force one — report that no safe refactor was available for that function, and stop.

---

## Step 4 — Verify (fix or stop)

```bash
npx vitest related --run --project server --project client src/foo.ts 2>&1
npm run lint:diff -- src/foo.ts 2>&1
npx fta src/foo.ts --config-path fta.json --json 2>&1
```

These are the same commands Step 2 ran, so each after-value compares directly with its before-value. Check each:

1. **Tests pass.** If a test now fails: try a quick, obvious fix in your source file (do **not** edit the test). If it does not pass quickly, stop and report what blocked you. Never edit a test to make it pass.
2. **Lint is no worse.** The `sonarjs/cognitive-complexity` warning on your target function must be gone. A lower score that lint still flags does not pass: refactor further, or stop and report. If the target was never flagged, it must stay unflagged. Lint must report no problem for the file that Step 2 did not — if a new one appeared, fix it in your source file. A new `max-lines` error is the exception: handle it under "When the file goes over the line limit" below. Never silence a warning with an `eslint-disable` comment.
3. **Quality did not get worse.** The file's FTA score and line count should stay the same or improve, with one allowance for the cost of the extraction itself. FTA scores the whole file on its line count and on how many distinct names and operators it uses. It does not score how tangled any one function is. So moving a block into a new function adds a signature, braces, and a new name, takes nothing away, and usually nudges the score up a little even though the code got simpler. Accept a rise of up to **1.0 point** when the extra lines are the new function's signature and braces and the change added no new branches. A larger rise, or a rise with any other cause, means the file got worse: fix it in your source file, or stop and report. When you accept a rise, add `(accepted: extraction overhead)` to the FTA line of your report.

### When the file goes over the line limit

If the refactor leaves the target file with a `max-lines` error it did not have in Step 2, do not compact code to fit. Execute `ai/tasks/hygiene/improve-modularity.md` against the target file, named by its path, with two differences, because this task already owns them:

- **Skip its Step 0.** The working tree holds your refactor, and preparing the workspace would check out and pull over it.
- **Fold its Step 5 report** into this task's report.

When it finishes, run this step's commands and checks again. If `improve-modularity.md` is blocked or stops, or the file is still over the limit, stop and report `stopped after change — over max-lines, <reason>`.

---

## Step 5 — Report

Give the user a short report in this exact shape:

```
Status:           done | stopped before change — <reason> | stopped after change — <failed check>, change left uncommitted
Target file:      <path>
Target function:  <name, line>
Refactor:         <one sentence — e.g. "extracted the validation branch of parseConfig() into a new validateConfigShape() helper"> or "none"
Complexity:       <before> -> no longer flagged   (allowed: 15; or "not flagged by lint" before and after)
FTA score:        <before> -> <after>   (lines: <before> -> <after>)
Checks:           tests, lint pass / <which failed and why> / no related tests
Modularity:       not needed | <new module path(s)> via improve-modularity.md — <one-sentence change>
```

The before-values come from Step 2 and the after-values from Step 4. A run that stopped before changing anything — no target, a target that did not resolve, red tests before the start, a **Blocked work** rule, or no safe refactor — fills only the lines it reached, and for a block names the task that likely owns the work instead.

Keep it brief. Done.
