# Find Technical Debt

Your job: read through the codebase and use your own judgment to spot likely sources of technical debt — code smells, architecture drift, inconsistency, and maintenance risk — then log what you find as new Change Items under the `## development` section of `product/backlog/technical-debt.md`. This task **researches and records** debt; it does not fix it, and other tasks own resolving what lands here ([`resolve-technical-debt.md`](../resolve-technical-debt.md), [`reduce-complexity.md`](../hygiene/reduce-complexity.md), [`remove-deadcode.md`](../hygiene/remove-deadcode.md), [`remove-duplication.md`](../hygiene/remove-duplication.md), [`improve-modularity.md`](../hygiene/improve-modularity.md)).

**Never run repository tools to assess debt.** Do not run `npm run lint`, `npm run typecheck`, `npm run test`, `npm run quality`, `$janissary/scripts/run.mjs check-diff`, FTA, or any other build/lint/test/analysis tooling — not even the diff-scoped fast commands. Those tools already have dedicated tasks that consume their output. This task's job is to **read the code yourself** and make a judgment call, the same way a human reviewer skimming the codebase would. Plain read-only shell commands used only to navigate (`ls`, `wc -l`, `grep`, `git log`) are fine — the restriction is on running the project's build/lint/test/quality machinery, not on looking at files.

This task edits **one file only**: `product/backlog/technical-debt.md`, and only its `## development` section. You will never touch application source code, tests, specs, documentation, or config, and you will never modify the `## ready` or `## deferred` sections.

Read `ai/shared/agents.md` in full and follow the “No AI attribution” section at this point.

Do the steps below **in order**. Do not skip steps. Do not invent your own process.

**Run autonomously.** Do not ask the user questions or wait for feedback at any step.

---

## Background — how to reason about debt

This task follows the common industry framing of technical debt, so keep it in mind while reading code and writing entries:

- **Debt has a type, not just a size.** Fowler's technical debt quadrant classifies debt along two axes: was it taken on *deliberately* or *inadvertently*, and was the choice *prudent* or *reckless*? Deliberate-and-prudent debt ("we know this cuts a corner, but shipping now is worth it, and we can see the payoff") is a normal, healthy trade-off — it is not automatically worth logging on its own. What belongs in this backlog is debt whose "interest" is visibly compounding now: reckless shortcuts, inadvertent debt from outdated assumptions or code that never caught up with a later architectural decision, and anything that makes nearby changes harder or riskier than they should be. Use this lens to decide whether a candidate is worth logging at all, and to write its reason paragraph in Step 4.
- **A code smell is a symptom, not the debt itself.** The established smell taxonomy (long methods, duplicated code, large/"blob" classes mixing unrelated responsibilities, deep conditional nesting, inconsistent error-handling styles) is a reliable way to *find* debt by reading, but the debt is the underlying design gap the smell points to. An entry that names the cause ("no shared validation layer, so each route hand-rolls its own checks") is more useful than one that only names the symptom ("duplicated code in routes").
- **Debt worth logging is debt worth resolving safely and incrementally.** The tasks that consume this backlog resolve debt through small, verifiable steps — contain the area, keep it under test, refactor, verify behavior didn't change — rather than large rewrites, mirroring the boy-scout rule (leave code a little better, in small steps) and, for anything large enough to need staged replacement, the strangler-fig pattern (build the replacement alongside the old code and cut over incrementally). Size each entry as a single unit of work someone could pick up and finish in one sitting, not "rewrite module X" or "redesign the architecture."
- **Prioritize like the debt has a cost, not just a badness score.** Industry guidance weighs debt by business impact/risk against remediation effort, favoring high-impact/low-effort items — this is why Step 3 caps the run and asks you to keep the entries most likely to cause real harm or slow down future work, not just the most numerous. Each entry in Step 4 records that judgment: its reason says what the debt costs now, and its scores say how large the change is and what it could break.

---

## Step 0 — Prepare the workspace

This task only reads files and runs git — it never builds, tests, lints, or runs the app — so it does not need the full [`prepare-workspace.md`](../workspace/prepare-workspace.md) install. Do this instead:

1. `git checkout master` and `git pull origin master`.
2. Skip `npm install` entirely.
3. Confirm a clean starting point with `git status`.

Read `ai/shared/agents.md` in full and follow the “The working tree must be clean” section at this point.

**Command hygiene for the whole run:** run each command plainly and read its output from the result — no piping into `tail`/`head`, no `>` redirects, no `$(...)` capture. These trigger permission prompts or hook rejections in this repo (see AGENTS.md) and cost a wasted call each time.

---

## Step 1 — Load the existing backlog

Read `product/backlog/technical-debt.md`. It has three flat sections — `## ready`, `## development`, `## deferred` — each a `*` bullet list with no IDs.

Older entries may have a different shape from the Change Items this task writes, and all of them count. Read whichever you find as written — you are not migrating the old ones.

Collect every existing entry from all three sections into one list, identifying each by its lead `*` bullet. This is the dedupe set: nothing you add in Step 5 may restate an item already present anywhere in the file, even worded differently. If the same underlying issue is already listed (in any section), skip it.

---

## Step 2 — Read the code and form candidates

Read broadly across `src/` and `web/src/`, using your own judgment — not a tool's — to spot technical debt. The signals below are drawn from the established code-smell taxonomy (Fowler's *Refactoring* catalog and the empirical literature on maintainability) — treat each as something to notice while reading, then ask *what design gap produced this?* before writing it down:

- **Size and shape.** Files at or near the 200-line limit in [`ai/guidelines/code-guidelines.md`](../../guidelines/code-guidelines.md) (`wc -l` is fine to check this), files that visibly mix unrelated responsibilities, or functions that read as doing too many things at once.
- **Duplication.** The same logic, validation, or shape of code repeated across multiple files instead of shared — read the files side by side to judge similarity, don't rely on a duplication detector.
- **Inconsistency.** Two places that solve the same kind of problem in different ways (e.g. one module handles errors by throwing, another by returning a result type; inconsistent naming for the same concept across files).
- **Markers left in code.** `TODO`, `FIXME`, `HACK`, `XXX` comments, commented-out code blocks, and stale comments that no longer match the code beside them.
- **Coupling and architecture drift.** Modules that reach into another module's internals instead of its public surface, circular-feeling dependencies, or code that no longer matches the shape described in `product/specs/` or `ai/guidelines/`.
- **Type and safety erosion.** Liberal use of `any`, type assertions used to silence a mismatch rather than express a real invariant, or unsafe patterns that suggest the types stopped being trusted.
- **Test gaps you can see by inspection.** A module with clearly risky logic (parsing, state transitions, error paths) sitting next to a test file that only covers the happy path, or no colocated test file at all for a non-trivial module.

You do not need to cover the entire codebase exhaustively in one run — read enough of `src/` and `web/src/` (favor areas you have not looked at recently, or that recent `git log` activity suggests are churning) to form a genuine, evidence-based list. Skim broadly first, then read closely wherever something looks off.

For every candidate, note the file(s) it lives in and the specific thing you observed — you need this to write a concrete entry in Step 4.

---

## Step 3 — Bound the run

Cap this run at **10 new entries**. If you find more genuine candidates than that, keep the 10 you judge most impactful (most files touched, most likely to cause a real bug or slow down future work, most visibly inconsistent with the project's own guidelines) and leave the rest for the next run — do not pad the list with marginal findings just to hit the cap, and do not exceed it.

If you find zero genuine candidates after a good-faith read, that is a valid outcome — do not invent debt that isn't there.

---

## Step 4 — Write each entry

Read `ai/guidelines/backlog.md` in full and follow the “Item types” section at this point. Write each finding as a Change Item, with exactly the fields that type names and nothing added.

- **Description.** Name the change and roughly how much of the codebase it reaches. The scope belongs in words ("across the picker overlays", "in the websocket client layer"), and the file references belong in the plan.
- **Change plan.** Write it for an agent that has not read the code, opening this entry cold and expected to do the work from what it says. Name each module, file, directory, function, and call site involved by path, what changes in each one, the resulting shape, and which existing tests cover the behavior that must not move. Where a step could regress behavior nothing covers, say so beside the step. Per Background, scope it as a single unit of work an agent could finish and verify in one sitting — when an area is too large for that, propose the first safe increment rather than the whole rewrite.
- **Reason.** Name the design gap behind the smell (per Background), not just the symptom, then what it costs now and what it invites if it is never resolved.
- **Change risks.** Say what the change could break and what risk the code still carries once the work has landed. If the work relocates a risk rather than reducing it, say so.

The reason has to outweigh the two scores. Drop a candidate whose change would cost or endanger more than the debt does, and never score optimistically to keep one.

Read `ai/shared/specs.md` in full and follow the “Complexity scale” section at this point.

Read `ai/shared/specs.md` in full and follow the “Risk scale” section at this point.

### Worked example

```
* Hand the server's state snapshot to the web client as the one object it already is, instead of unpacking it into a sixteen-argument positional callback.

Complexity: 4/10, Risk: 2/10

`StateEvent` in `src/protocol/events.ts` carries sixteen named payload fields. `StateListener` in `web/src/ws.ts` re-declares them as sixteen positional parameters in a different order, and `JanusClient.onEvent`'s `state` arm spreads the event across that call by hand. The sole real subscriber, `useServerState` in `web/src/useServerState.ts`, destructures all sixteen positionally on one line. Change `StateListener` to take the `StateEvent` (or a narrowed object type exported beside it), delete the positional spread in `onEvent`, and have `useServerState` destructure by name; the two `?? null` normalizations `onEvent` applies to `route` and the launch views belong in that same place, with the comment explaining why `route` must be `null` rather than `undefined`. `web/src/App.test.tsx` builds a fake client deliberately typed against `StateListener` so a signature change is a type error there, and `web/src/useServerState.test.ts` derives the listener type from `onState`; both pin the current fan-out and must keep passing.

The wire contract defines the state snapshot once as a named record, and the client immediately flattens it into a positional parameter list whose order and optionality disagree with it, so field identity survives on the wire and is lost the moment it lands. Two adjacent same-typed fields swapped in the positional call — the two `string` theme fields, the two `number` name-length limits — typecheck and ship, with no test able to tell the difference.

A renamed field becomes a compile error, so a slip in the conversion is likely to be caught, but the snapshot is still fanned out into separate `useState` setters, so an added field still means an added setter and an added dependency-array entry.
```

---

## Step 5 — Integrate into the `## development` section

Open `product/backlog/technical-debt.md` and add your new entries to the end of the `## development` section only. Leave `## ready` and `## deferred` exactly as they are — do not reorder, reword, reformat, or remove anything in any section, including `## development`'s existing entries. Older entries stay exactly as written, whatever their shape.

Before moving on, verify:

1. `git status` shows `product/backlog/technical-debt.md` as the **only** changed file.
2. `git diff` shows the only changes are new lines appended inside `## development` — nothing removed, nothing changed elsewhere in the file.
3. Every new entry is a complete Change Item, with both scores and all three paragraphs, spaced as the guideline's “Common rules” section says.
4. None of the new entries duplicate an item from Step 1's dedupe set.

If anything else changed on disk, revert it (`git checkout -- <file>`) before committing.

---

## Step 6 — Commit and push

Execute [`quick-commit.md`](../workspace/quick-commit.md) in full to commit the result on `master` and push it to the remote. Use a `chore` type subject, e.g.:

```
chore(backlog): log new technical debt findings
```

(The workspace was checked out on `master` in Step 0, so the quick-commit push lands the change directly on `master` remote — no separate merge step is needed.)

---

## Step 7 — Report

Give the user a short report in this exact shape:

```
Existing entries:  <count found in Step 1, across all sections>
New entries added: <count> (to product/backlog/technical-debt.md, ## development)
Entries:           <one line per new entry: its summary bullet, complexity, and risk — or "none found">
Commit:            <short-sha> pushed to master | push failed (see above)
```

Keep it brief. Done.
