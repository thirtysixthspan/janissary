# Improve Code Modularity (one named file)

Your job: reduce the size and complexity of **the one source file named at invocation** by moving a cohesive group of its code out into a new, focused module file — or, when its location obscures ownership, by moving the file into a feature subdirectory — then prove you did not break anything.

**Scope:** source files anywhere under `src/` and `web/src/`, including all nested directories. Paths in this task are repository-relative. Keep code in its existing source tree and follow the owning feature's organization. For web code, follow [`react-code-organization.md`](../../guidelines/react-code-organization.md).

Read `ai/shared/agents.md` in full and follow the “No AI attribution” section at this point.

Read `ai/shared/agents.md` in full and follow the “Run autonomously” section at this point.

## Blocked work — integrity rules, no exceptions

If the extraction or move would require any of the following, it is blocked:

1. **Changing the public API** of a file other files depend on — its exported symbols' names, signatures, or behavior. Moving an exported symbol to a new module and updating its importers' paths is allowed within rule 2's limit; re-exporting it from the target is not (see [Imports and barrel files](../../guidelines/imports-and-barrel-files.md)).
2. **Editing more than the target** — changing logic in any existing source file but the target, or updating import paths in more than 3 existing files. New module files do not count, and consumer edits may only update paths.
3. **Changing test logic or assertions** (`*.test.ts`, `*.test.tsx`). Mechanical import-path updates for a moved module are allowed within rule 2's limit.

When a rule blocks the target, **stop and report which rule blocked it**, leaving the code as you found it. Do not substitute a file of your own.

---

## Step 0 — Prepare the workspace

Execute `ai/tasks/workspace/prepare-workspace.md` in full before doing anything else.

---

## Step 1 — Resolve the target

The invocation names one source file — e.g. `execute ai/tasks/hygiene/improve-modularity.md "<path>"` — by its repository-relative path. That argument is the whole input: a caller working from a backlog entry or its own selection passes just the file, not the entry. This task never chooses its own target.

Confirm the argument resolves to exactly one existing source file that is not a test file. If nothing is named, or it does not resolve that way, report what you looked for and what you found, and stop.

---

## Step 2 — Record the target's starting state

Measure only the target file and the tests that depend on it. Do **not** run the repository-wide checks — the starting state you need is the target's, not the whole tree's. Replace `src/foo.ts` with the target file:

```bash
npm run lint:diff -- src/foo.ts 2>&1
npx vitest related --run --project server --project client src/foo.ts 2>&1
npx fta src/foo.ts --config-path fta.json --json 2>&1
```

Record these starting values for Step 4 and the report:

- **Lint:** the problems lint reports for the file, especially a `max-lines` error (over 200 counted lines) or `sonarjs/cognitive-complexity` warnings — they point at what to move out.
- **Tests:** the tests that import the target file, directly or through other modules, must be **green** (all passing). If any is already failing **before** you touch anything, stop and report — do not start on broken tests. If no test imports the file, write down "no related tests" and carry on; Step 4's lint gate still holds.
- **Quality (FTA):** the target file's `line_count` and `fta_score` (lower = better), from the single JSON record FTA prints. The record's `file_name` is blank because FTA names files relative to the path it was given. An empty array `[]` means `fta.json` excludes the file; record "excluded by fta.json" and skip the FTA gate in Step 4.

---

## Step 3 — Extract or move

Decide which the file needs. Move it when its location obscures which feature owns it; otherwise extract from it. A file with a `max-lines` error always gets an extraction, since a move does not shorten it.

**An extraction** moves one cohesive group of code out of the target into one or more new module files — code that belongs together and reads naturally as its own module, such as a set of related pure helpers, the body and helpers of one over-complex function, or a group of related types and constants with the small functions that operate on them. Within the **Blocked work** rules:

- Put each new file beside the target or in an existing or new feature subdirectory, with a focused `kebab-case` name that does not repeat the directory's concern. Use `.tsx` when it contains JSX. Keep it under 200 lines.
- Export from the new file exactly the symbols the target still needs, and import them back. If a moved symbol was exported and other files import it, update those importers to import it from the new module, within rule 2's limit; never re-export it from the target.
- Do not change behavior, signatures, return values, the order of side effects, or shared module state.

**A move** relocates the target into the feature subdirectory that owns it and does nothing else — no extraction or cleanup alongside it:

- Choose the destination yourself from the owning feature's existing organization — e.g. `src/remote/channel-capture.ts` → `src/remote/channel/capture.ts`. Do not repeat the directory's concern in the new filename.
- Adjust the moved file's own relative imports for its new depth, and update every consumer directly to the destination, including tests and dynamic imports.
- Leave no re-export shim behind, and create no `index.ts` barrel.
- Skip the move as blocked if it needs configuration changes, or if location-sensitive code such as `import.meta.url` would need more than a path edit.

Either way, keep the diff focused: do not reformat or "tidy" unrelated lines, and never compact code, strip comments, or delete blank lines to shrink a file. Under `src/`, relative imports use a `.js` extension; under `web/src/`, match the owning feature's import and alias conventions. Add a comment only when the *why* is non-obvious.

If no clean extraction or move exists that the **Blocked work** rules allow, do **not** force one — report that no safe change was available for that file, and stop.

---

## Step 4 — Verify (fix or stop)

Run the Step 2 commands again, with the new module files (or, for a move, the destination in place of the target) added to the test and FTA commands, and lint covering every file you changed or created:

```bash
npx vitest related --run --project server --project client src/foo.ts src/foo-parsing.ts 2>&1
npm run lint:diff 2>&1
npx fta src/foo.ts --config-path fta.json --json 2>&1
npx fta src/foo-parsing.ts --config-path fta.json --json 2>&1
```

`npm run lint:diff` with no paths lints every uncommitted file: the target, the new modules, and any consumer you updated. Check each:

1. **Tests pass.** If a test now fails: try a quick, obvious fix in your source files (do **not** change test logic). If it does not pass quickly, stop and report what blocked you.
2. **Lint is no worse.** A `max-lines` error the target had in Step 2 must be gone. Lint must report no problem in any changed or new file that Step 2 did not show for the target — often a missing `.js` extension, a now-unused import, or complexity that rode along into the new file. Fix it in your source files. Never silence a warning with an `eslint-disable` comment.
3. **Quality.** For an extraction, the target's `fta_score` and `line_count` must be **lower** than in Step 2, and each new module must stay under 200 lines; if the target's score did not drop, the extraction was too small to matter — move a more substantial group, or stop and report. For a move, the destination's score and line count must match the original apart from path edits, and `git grep` must find no remaining reference to the old path.

---

## Step 5 — Report

Give the user a short report in this exact shape:

```
Status:           done | stopped before change — <reason> | stopped after change — <failed check>, change left uncommitted
Target file:      <path>
New module:       <path(s) created, or destination of the moved file> or "none"
Change:           <one sentence — e.g. "moved the 4 query-parsing helpers out of database.ts into database-parsing.ts"> or "none"
FTA score:        <before> -> <after>   (lines: <before> -> <after>)
Checks:           tests, lint pass / <which failed and why> / no related tests
```

The before-values come from Step 2 and the after-values from Step 4. A run that stopped before changing anything — no target, a target that did not resolve, red tests before the start, a **Blocked work** rule, or no safe change — fills only the lines it reached, and for a block names the task that likely owns the work instead.

Keep it brief. Done.
