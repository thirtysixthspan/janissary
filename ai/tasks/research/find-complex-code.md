# Find Complex Code

Your job: find the functions in `src/` and `web/src/` that carry too much cognitive complexity, and log each one as a new entry under the `## development` section of `product/backlog/technical-debt.md`. This task **researches and records** complexity hotspots. It never edits a source file, never extracts a helper, never touches a test. Resolving what lands here belongs to [`reduce-complexity.md`](../hygiene/reduce-complexity.md), and every entry you write says so explicitly.

The signals are the ones [`reduce-complexity.md`](../hygiene/reduce-complexity.md) measures for its target: the `sonarjs/cognitive-complexity` warnings from `npm run lint`, and the per-file FTA scores from `npm run quality`. The difference is scope and output. That task measures and refactors only the one function it is named, and never searches for one, so this task is where targets come from. This task refactors nothing. It writes down the hotspots it found, with the before-numbers and the location, so whoever picks one up can go straight to the extraction without re-running the whole toolchain to rediscover the target.

**Run only the two analysis commands named in Step 2.** `npm run lint` and `npm run quality` are this task's instruments and you must run them — a cognitive-complexity score is not something you can eyeball. Do not run `npm run test`, `npm run typecheck`, `npm run check`, `$janissary/scripts/run.mjs check-diff`, or any build. You are changing no code, so there is nothing to verify. Plain read-only shell commands used to navigate (`ls`, `find`, `grep`, `wc -l`, `git log`) are fine.

This task edits **one file only**: `product/backlog/technical-debt.md`, and only its `## development` section. You will never touch application source code, tests, specs, documentation, or config, and you will never modify the `## ready` or `## deferred` sections.

Read `ai/shared/agents.md` in full and follow the “No AI attribution” section at this point.

Do the steps below **in order**. Do not skip steps. Do not invent your own process.

**Run autonomously.** Do not ask the user questions or wait for feedback at any step.

---

## Background — what makes a function worth logging

A cognitive-complexity warning is the linter saying that a function has accumulated more branching and nesting than a reader can hold in their head at once. The debt is not that the function is long; it is that understanding any one path through it requires understanding all of them. Every subsequent change to that function is made by someone who does not fully understand it, which is how the complexity keeps climbing.

Two things follow from that:

- **The lint score is the evidence, not the whole story.** A function reported at 17 against a limit of 15 is barely over and may read perfectly well. A function at 40 is a genuine hazard. Rank by how far over the limit the function sits, and read enough of the function to confirm the score reflects real tangle rather than one long, flat `switch` that happens to count high.
- **Log the ones a single extraction can actually help.** `reduce-complexity.md` performs one in-file refactor per run: it lifts a cohesive block into a new local helper, or flattens a conditional chain, without moving code to another module and without changing the file's public API. A function whose complexity is irreducible without splitting the module or reshaping exports is not a candidate for this backlog — it is a modularity item, and [`improve-modularity.md`](../hygiene/improve-modularity.md) owns it.

Scope is `src/` and `web/src/`, source files only. Colocated test files (`*.test.ts`, `*.test.tsx`) are out of scope — `reduce-complexity.md` never edits a test, so a complexity warning in one is not actionable here.

---

## Step 0 — Prepare the workspace

This task reads files, runs two analysis commands, and runs git — it never edits code, builds, or tests the app. It still needs dependencies installed for lint and FTA to run, so:

1. `git checkout master` and `git pull origin master`.
2. Run `npm install` — the analysis commands need it.
3. Confirm a clean starting point with `git status`.

Read `ai/shared/agents.md` in full and follow the “The working tree must be clean” section at this point.

Read `ai/shared/agents.md` in full and follow the “Run each command plainly” section at this point. `npm run lint` and `npm run quality` are slow, so run each **once** and work from the output you already have.

---

## Step 1 — Load the existing backlog

Read `product/backlog/technical-debt.md`. It has flat sections — `## ready`, `## development`, `## deferred`, `## declined` — each a `*` bullet list. Older entries may have a different shape from the Change Items this task writes, and all of them count.

Collect every existing bullet from all sections into one list. This is your dedupe set. If a function is already logged as a complexity candidate anywhere in the file, even worded differently, skip it this run. Also skip a function named in a bullet about something else when a complexity refactor would collide with that bullet's own proposal — a function slated to move into a new module, for example, should not also be logged for in-file extraction.

---

## Step 2 — Read the signals

Run each of these **once** and read the full output:

```bash
npm run lint 2>&1
npm run quality 2>&1
```

From the lint output, collect every `sonarjs/cognitive-complexity` warning. Each one looks like this:

```
src/foo.ts
  42:11 warning  Refactor this function to reduce its Cognitive Complexity
                 from 30 to the 15 allowed  sonarjs/cognitive-complexity
```

It gives you the **file**, the **line** the function starts at, the **reported complexity**, and the **allowed limit**. Record all four for every warning.

From the quality output, FTA prints a table per area, sorted worst-first, with each file's **line count** and **FTA score** (lower = better). Record the score and line count for every file that carried a complexity warning. The FTA score is context, not the selector: it tells whoever picks the item up whether they are entering a file that is otherwise healthy or one that is already under strain.

Then open each warned function and read it. You need its **name** — the lint output gives a line number, not an identifier, and a backlog entry that says "the function at line 42" is worthless the moment the file shifts. You also need enough of a read to describe, in one clause, what the function does and where its complexity actually comes from.

---

## Step 3 — Filter out what cannot be refactored in place

Cross out any candidate that `reduce-complexity.md` could not act on:

1. **The file is a test file** (`*.test.ts`, `*.test.tsx`). That task never edits a test.
2. **The complexity cannot come down without leaving the file.** If the only honest way to simplify the function is to move code into a new module, this is a modularity item, not a complexity one. Log it under `improve-modularity.md` instead, or leave it out — do not file it here.
3. **The complexity cannot come down without changing the file's public API.** An extraction that forces an exported signature to change, or breaks an existing `import`, is out of bounds for that task.
4. **The fix would span more than one source file.** `reduce-complexity.md` edits exactly one.

Note what you are **not** filtering on. `reduce-complexity.md` refactors whatever function it is named, with no threshold or excluded files, so none of the following disqualify a candidate here:

- The file is `src/controller.ts`, `src/main.ts`, or another of the tree's riskiest files.
- The file handles security, crypto, shell execution, PTY/terminal, or network work.
- The function is only slightly over the limit, or is not flagged by lint at all but reads as clearly tangled.

These do not block the entry — they change how you describe it. Any candidate in that group is **risk-sensitive**, and its risks paragraph must say so plainly, so the person who picks it up knows before they open the file that they are working somewhere that calls for extra care. A risk-sensitive entry scores `Risk` at 4 or above.

What survives is your candidate list. Record, for each: the file, the function name and starting line, the reported complexity against the allowed limit, the file's FTA score and line count, and whether it is risk-sensitive.

---

## Step 4 — Bound the run

Cap this run at **5 new entries**. `reduce-complexity.md` resolves one function per run, so a backlog of five is already several sessions of work, and a longer list mostly goes stale as the code shifts underneath it.

If more than five candidates survive Step 3, keep the five with the strongest case: the largest margins over the allowed limit first, then the ones in files with the worst FTA scores, then the ones `git log` shows are actively churning — a tangled function nobody touches costs less than a tangled function three changes a week land in. Do not pad the list to hit the cap.

Finding zero candidates is a valid outcome. It means lint reports no cognitive-complexity warnings outside the excluded set, which is the point of the exercise. Do not invent a hotspot that is not there.

---

## Step 5 — Write each entry

Read `ai/guidelines/backlog.md` in full and follow the “Item types” section at this point. Write each hotspot as a Change Item, with exactly the fields that type names and nothing added. The type's `Complexity` score rates the refactor, not the function: the function's reported cognitive complexity belongs in the reason.

- **Description.** Name the function whose complexity comes down.
- **Change plan.** Name the file and the function, and the kind of extraction or flattening that is likely to help: which block is self-contained enough to lift into a local helper, or which chain can be flattened. End with the trigger sentence below.
- **Reason.** Give the reported complexity against the allowed limit (e.g. "34 against the allowed 15"), and the file's FTA score and line count. Say what the function does and where the complexity comes from — a nested retry loop, a long conditional chain, a `switch` whose arms each do real work — and whether `git log` shows the file is actively changing.
- **Change risks.** Say what the refactor could break and which of its paths no test covers. Say plainly if the target is risk-sensitive, and why (see Step 3): `src/controller.ts`, `src/main.ts`, or security, crypto, shell, PTY, or network code.

The trigger sentence takes this form, verbatim:

```
Resolve by running the `ai/tasks/hygiene/reduce-complexity.md` task against <function> in <file>.
```

Every entry needs it, and the wording is not optional. [`resolve-technical-debt.md`](../resolve-technical-debt.md) routes an item to a hygiene playbook **only** when the entry names the playbook like this — an item that merely describes a complexity problem gets hand-planned instead, which is not what you want here. The same sentence also tells a human reader that the work is a scripted, in-file extraction with its own verification gates rather than a refactor they have to design from scratch.

Read `ai/shared/specs.md` in full and follow the “Complexity scale” section at this point.

Read `ai/shared/specs.md` in full and follow the “Risk scale” section at this point.

An entry in the right shape reads roughly like this:

```
* Reduce the cognitive complexity of `handleSessionEvent()`.

Complexity: 3/10, Risk: 3/10

`handleSessionEvent()` in `src/session-events.ts` validates each event's shape and handles reconnects inline. Both blocks are self-contained enough to lift into local helpers without touching the file's exports. Resolve by running the `ai/tasks/hygiene/reduce-complexity.md` task against `handleSessionEvent()` in `src/session-events.ts`.

Lint reports the function at 34 against the allowed 15, in a file scoring 62.4 FTA across 190 lines that changes most weeks. It dispatches every inbound session event through one nested chain of type checks, each arm doing its own state reconciliation inline, so each new event type adds another layer rather than another case.

The reconnect branch reads state the earlier arms set, so an extraction that captures it too early would reconcile against stale values. `src/session-events.test.ts` covers the dispatch but not a reconnect in the middle of an event.
```

---

## Step 6 — Integrate into the `## development` section

Open `product/backlog/technical-debt.md` and add your new entries to the end of the `## development` section only. Leave `## ready`, `## deferred`, and `## declined` exactly as they are — do not reorder, reword, or remove anything in any section, including `## development`'s existing entries.

Before moving on, verify:

1. `git status` shows `product/backlog/technical-debt.md` as the **only** changed file. No file under `src/` or `web/src/` may appear. If one does, you edited code, which this task never does — revert it.
2. `git diff` shows the only changes are new lines appended inside `## development` — nothing removed, nothing changed elsewhere in the file.
3. Every new entry is a complete Change Item, with both scores and all three paragraphs, spaced as the guideline's “Common rules” section says.
4. Every new entry names its file and function and ends its change plan with the trigger sentence in the exact form given in Step 5.
5. Every risk-sensitive entry says so and scores `Risk` at 4 or above.
6. None of the new entries duplicate an item from Step 1's dedupe set.

If anything else changed on disk, revert it (`git checkout -- <file>`) before committing.

---

## Step 7 — Commit and push

Execute [`quick-commit.md`](../workspace/quick-commit.md) in full to commit the result on `master` and push it to the remote. Use a `chore` type subject, e.g.:

```
chore(backlog): log complexity hotspots
```

(The workspace was checked out on `master` in Step 0, so the quick-commit push lands the change directly on `master` remote — no separate merge step is needed.)

---

## Step 8 — Report

Give the user a short report in this exact shape:

```
Complexity warnings:   <total count from Step 2>
Blocked or skipped:    <count> (<file> <function>: <one-line reason>, …)
New entries added:     <count> (to product/backlog/technical-debt.md, ## development)
Entries:               <one line per new entry: file, function, complexity vs limit, risk, "risk-sensitive" if it is — or "none found">
Commit:                <short-sha> pushed to master | push failed (see above)
```

Keep it brief. Done.
