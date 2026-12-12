# Fix Agent Linter Warnings (clear all warnings in one pass)

Your job: run the agent linter, fix every warning it reports by editing the file the warning points at, review each edit separately to make sure the meaning of the text has not changed inappropriately, rerun the linter, then summarize every change you made. Clear all safe warnings in one pass.

**No AI attribution — anywhere.** Never credit an AI agent as an author or contributor in anything this task produces. That means: no `Co-Authored-By:` trailers naming Claude or any other AI, no “Generated with Claude Code” (or similar) lines or badges, and no AI authorship notes in code, comments, docs, spec files, plan files, commit messages, or PR titles and bodies. This overrides any default convention that appends such attribution. The commit's configured git author is the only authorship ever recorded.

The rule is simple: **the meaning of the text must survive every fix.** A warning is fixed only when the linter no longer reports it and a separate review of the edit confirms the revised text still says the same thing, to the same reader, with the same scope, conditions, and exceptions. If a fix would change the meaning, or you cannot tell whether it would, do not make it.

Do the steps below **in order**. Do not skip steps. Do not invent your own process.

**Run autonomously.** This task runs unattended — do not ask the user questions or wait for feedback at any step. Make the best judgment call yourself, using the rules in this document, and keep going. Only stop early if the linter cannot run cleanly at Step 1, or if error-severity findings are present there. A questionable warning is never a reason to stop and ask; it is a reason to leave the text alone and report the warning as unresolved.

## The work item: named, handed over, or the whole report

Unlike a one-clone-at-a-time hygiene pass, this task clears **every** safe warning in a pass by default. A named work item narrows that scope:

1. **Named by the user at invocation** — e.g. `execute ai/tasks/fix-agent-linter-warnings.md "<target>"`. The argument may be a file, a rule id, a line, or a paraphrase such as "the filler phrases in the hygiene tasks". Act only on the warnings that fall inside it. If the linter reports no warning for the named target, report that and stop — do not widen the pass to other warnings instead.
2. **Handed over with a backlog item** — [`resolve-technical-debt.md`](resolve-technical-debt.md) runs this task against the warnings a `./product/backlog/technical-debt.md` entry names (its Step 2A). Treat it exactly like a user-named target.
3. **Neither** — clear all safe warnings, exactly as the steps below describe.

Narrowing the scope changes **nothing else**: the “leave alone” list, the guardrails, the separate meaning review, and the Step 5 verification all apply unchanged. A named target that lands on the “leave alone” list stays there — say which rule protected it and stop; being named is not a reason to change text whose meaning is in doubt.

## The one safety rule (read this first)

There are two kinds of warning: **fix automatically** and **leave alone**.

### Fix automatically — never ask

Fix a warning on your own, start to finish, without stopping, only when **all** of these hold. Do **not** ask “Do you want me to proceed?”. Do **not** wait for confirmation. Asking permission for safe fixes is a mistake.

- The smallest edit that removes the warning sits in the one file the warning points at.
- That edit only deletes filler, deletes a repeated copy, or deletes a generic phrase, and leaves every other word of the passage untouched.
- You can state, from reading the whole passage, that nothing the passage required, forbade, conditioned, excepted, or exemplified has been dropped or altered.

### Leave alone — skip it and report it as unresolved (do NOT change the text)

Do **not** change the text for a warning if it is any of these. Leave the passage exactly as it is and list the warning under “Unresolved warnings” in your report. You never need to stop and ask in this task — skipping a doubtful fix is always safe, and an unresolved warning costs far less than a meaning change nobody asked for.

- A fix you could only make by **changing, dropping, adding, strengthening, or weakening** what the text says — or where you are unsure whether it would.
- A fix that requires **inventing words** the original does not contain, such as a qualifier, a condition, or a narrower scope, to get past the rule.
- A repeated line whose later copy does distinct work where it sits, such as restating an instruction inside a later section a reader may land on directly, or a line whose deletion would orphan a continuation line or break a reference to it.
- A generic phrase that carries project-specific meaning in this passage, so deleting it deletes a real instruction.
- A warning inside quoted material, a literal example, or a passage whose exact wording is itself the subject — fixing it would falsify the example.
- A fix that would touch **more than the one target file**, or that you could only make by editing the linter, its config, or its severities (see Guardrails).

**When in doubt, do not change the text.** Any question about whether a change is appropriate resolves against making it. “Breaking” here means any change a reader could act on differently: a dropped step, a widened or narrowed scope, a lost condition or exception, a softer or harder requirement, or a new claim the original never made.

### Guardrails

- The command is `npm run lint:agents` (`package.json` builds `agent-lint`, then runs it against `agent-lint.config.json`). There is no `agents:lint` script.
- Act only on findings with `"severity":"warn"`. Findings with `"severity":"error"` are a different job — see Step 1. List them in your report and do not fix them here.
- **Never silence a warning.** Do not edit `agent-lint.config.json`, anything under `agent-lint/`, or the `lint:agents` script. Never turn a rule off or down, add an ignore entry, move a phrase into a code span or a fence, split a phrase with punctuation or a blank line, or trivially reword a repeated line so the matcher stops seeing it. A warning is fixed only when the offending text is genuinely gone or genuinely rewritten without a meaning change.
- Never copy a possible secret into a report, a commit message, or a new file. The `hardcoded-secret` message never contains the matched text; keep it that way.
- Keep each diff minimal — the smallest edit that removes the warning. Do not rewrap, reformat, or tidy unrelated lines, and do not improve the surrounding prose while you are there.
- Edit only the target file named by the warning. A fix that needs a second file is a leave-alone warning, reported as unresolved.

---

## Step 0 — Prepare the workspace

Execute `ai/tasks/workspace/prepare-workspace.md` in full before doing anything else.

---

## Step 1 — See the starting state (run this, write the numbers down)

```bash
npm run lint:agents 2>&1
```

Each finding prints on stdout as one NDJSON line with the fields `ruleId`, `explanation`, `file`, `line`, `column`, `severity`, and `message`. Ignore the npm banners. The exit code means:

- **0** — no error-severity finding. Warnings may still be present; they are your to-do list.
- **1** — at least one error-severity finding. **STOP and tell the user.** Errors are out of scope for this task, and some of them (an unclosed fence, for instance) hide the very prose warnings would be reported from, so a warning list taken beside errors cannot be trusted as complete.
- **2** — a config error or an internal failure. **STOP and report the error line.** Do not edit the config or the linter to get past it.

Record every warning from this run: its `ruleId`, `file`, `line`, `column`, and `message`, plus a total count and a per-rule count. This list is the baseline Step 5 compares against.

- **If the run reports no warnings, there is nothing to do — report “No agent linter warnings found” and stop.**

Always run this fresh; do not trust earlier output in the conversation.

---

## Step 2 — Read the findings

A warning line looks like this:

```json
{"ruleId":"filler-phrase","explanation":"Instruction files should not contain filler phrases that add tokens without information.","file":"ai/tasks/example.md","line":12,"column":30,"severity":"warn","message":"Filler phrase: in order to"}
```

For each warning note the **rule**, the **file path**, and the **line and column**. The `message` field names the matched text, and for `duplicate-instruction` it also names the first line the repeated line copies (“Duplicate of line N”).

In the current `agent-lint.config.json`, four rules run at warn severity. Their recipes are in Step 4. A rule added at warn severity later gets the same treatment under its own recipe: smallest meaning-preserving edit in the target file, or leave it alone and report it; a whole-run rule among them also follows the verification exception in Step 4.3, because a one-file run cannot confirm a finding computed across files.

Two facts about the output shape matter while you work:

- **Line numbers move.** Deleting a line above a later warning in the same file shifts every line below it. After each fix and rerun, match remaining warnings to your list by rule, file, and message text — never by a stale line number alone.
- **One fix can clear several warnings**, and several warnings can sit on one line. The rerun after each fix, scoped to the target file and the violated rule (Step 4; for a whole-run rule, scoped to every file its message names instead — see Step 4.3), is how you learn which ones your edit actually cleared. Drop cleared warnings from the list as you go; never work from the Step 1 list alone after the first edit.

---

## Step 3 — Decide what to fix

**When a target was named or handed over, first drop every warning outside it** — those are not part of this run and belong on neither list. Sort what remains exactly as below.

Go through every warning from Step 2 and sort it:

- If the smallest fix is a pure deletion of filler, a repeated copy, or a generic phrase, **and** none of the “leave alone” conditions apply → it goes on your **fix list**.
- Otherwise — including every warning you feel any doubt about → it goes on your **unresolved list** (you will name these in the report, but not touch them). Doubt lands here by default; you do not need a positive reason to put a warning on this list.

You do not need to ask anyone. Just build the two lists and continue. You may revisit a warning on the unresolved list only if a later rerun changes the facts (for instance, an overlapping fix elsewhere on the same line removes the phrase as a side effect) — and then only through the same Step 4 loop, meaning review included.

---

## Step 4 — Fix one warning at a time (with a separate meaning review after each)

No backup files: the repo is revision controlled, so the original text always remains available through git — `git diff -- <file>` shows an edit against the committed version, and `git show HEAD:<file>` prints the original file. To undo a single edit while keeping earlier accepted fixes in the same file, reverse just that hunk (`git checkout -p -- <file>`, accepting only that hunk, or put the original passage back from `git show HEAD:<file>`). Never restore a whole file with `git checkout -- <file>` once it holds earlier accepted fixes; that discards them too.

Work through your fix list **one warning at a time**. For each warning, in this order:

### 1. Make the smallest edit in the target file

Open the file at the reported line and read the whole passage around it — the full paragraph, list item, or section the flagged text sits in, including the lines above and below. Apply the recipe for its rule below. Change nothing outside the flagged text, apart from the punctuation, spacing, or capitalization the deletion leaves behind.

### 2. Review the change separately (before touching the next warning)

This review is its own pass over the edit. Do not fold it into the writing of the edit, and do not defer it to Step 5. Re-read the edited passage in context, with the original beside it (`git diff -- <file>` shows your edit against the committed version), and answer each question:

- Does the revised text still say the same thing, to the same reader?
- Did the edit drop any instruction, qualifier, condition, exception, example, link, command, name, or number?
- Did the edit add any claim, instruction, or emphasis the original did not have?
- Would a reader following the revised text act any differently, skip a step, or apply the passage more broadly or narrowly than before?
- Is the warning gone because the text changed, rather than because the text was hidden from the matcher in any way?

**Pass** means every answer is “no change” (or, for the last question, a clear “the text changed”). Record the fix in one line for your Step 6 summary: original `file:line`, the rule id, and the text removed or replaced.

**Any doubt is a fail.** If any answer is questionable, undo just that edit in git (see the restore note at the head of this step), move the warning to the unresolved list with the reason, and do not retry with a cleverer rewording in this pass. A failed review means the edit does not ship, however clean it looks.

### 3. Rerun just the violated rule on just the target file — or, for a whole-run rule, on every file its message names (before touching the next warning)

Demonstrate correctness with the narrowest run that proves this fix: the single rule the warning violated, on the single file you just edited, subject to the whole-run exception below. The repo config supplies that rule's severity, `--file` replaces the config's file list with the target file, and `--rule` limits the run to the violated rule:

```bash
node agent-lint/dist/cli.js --config ./agent-lint.config.json --file <target-file> --rule <violated-rule> 2>&1
```

Run this from the repo root, with `<target-file>` as the repo-relative path of the file you just edited and `<violated-rule>` as the `ruleId` of the warning you just fixed. The full run at Step 1 already built `agent-lint/dist/`; if `dist/cli.js` is missing, run `npm run build:agent-lint` once first.

**Whole-run exception.** Some rules are computed over every file selected for a run rather than file by file, and report nothing when a run names a single file. Never use the one-file rerun above to verify such a rule, and never treat its empty output as a cleared warning: the finding lives in the cluster the message describes, across every file that message names. Verify it instead with one run naming all of those files together — each occurrence file as its own `--file` argument alongside the same `--rule`, or the full configured run limited to that `--rule` — and check that output for the cluster message itself. A cluster still reported there is a failed fix, handled exactly like a warning still appearing at its passage below; a cluster absent there, with no new line for that rule over those files, is the scoped pass for that rule.

Confirm in this scoped output that the warning you just fixed is gone: no remaining line carries that rule and message at that passage (its line may have shifted); for a whole-run rule, confirm instead in the run naming every file the message names that no remaining line carries that rule and cluster message for those occurrences, and treat a one-file empty result as no evidence either way. Lines for that same rule elsewhere in the file are baseline warnings for that rule that you have not reached yet — expected; refresh their line numbers from this output and keep them on their fix or unresolved list. The fixed warning still appearing at the edited passage, or any line for that rule in that file that was not in the baseline, is a failed fix: undo just that edit in git, move the warning to the unresolved list, and rerun this scoped check to confirm the file is back to its pre-edit warning set for that rule. Exit `2` is a config or internal failure, or a `--file` pattern that matched nothing — not a result about your edit: correct the command and rerun, and do not move on until the scoped run completes.

This narrow run — for a whole-run rule, its every-file-named form — proves only the violated rule on the target file or files its message names. A new warning under a different rule will not appear here; the full-repo final run in Step 5 catches it and corrects it iteratively (Step 5), reverting any edit that produces an error there. Only then move on to the next warning. That warning gets its own scoped rerun after its fix, under its own rule and file (or, for a whole-run rule, every file its message names); warnings under other rules are matched by rule, file, and message from your baseline list (their line numbers may have shifted), since this run never reported them.

### Recipes by rule

**`filler-phrase`** — delete the filler phrase and keep the rest of the sentence word for word. Repair only what the deletion breaks: doubled spaces, stranded punctuation, a sentence-initial capital. Where the phrase is a wordy connector with a shorter equivalent already implied (an infinitive marker, say), the shorter form is the repair. If the filler is carrying a transition the passage genuinely needs, or deleting it leaves broken grammar you would have to rewrite around, restore and report unresolved instead.

First identify the phrase's grammatical role. A discourse marker — a noting preamble, throat-clearing phrase, recap closer, back-reference, or wordy connector prefacing a clause that stands without it — is the deletion case above. A phrase doing verb or noun work is different: `note that` as an imperative or as a verb taking a complementizer, `to summarize` as the main verb, or a noun `note that` heading a complement clause. There the head word carries content the sentence needs, so whole-phrase deletion is never the fix. The only allowed repair is dropping a purely grammatical part — the complementizer `that` — while keeping the head word and every argument, and only when what remains is grammatical with no other rewording (``note that in the report`` → ``note in the report``). Never change a verb form, drop a subject, object, or complement, or restructure the sentence to get past the rule. When the only repair is a rewrite, report unresolved.

**`generic-instruction`** — delete the generic phrase where it rides along on a specific instruction, and leave the specific instruction word for word. If a whole sentence is nothing but the generic phrase plus its punctuation — or plus a matching generic tail, a trailing clause after a semicolon or comma that is itself a platitude with no project-specific content of its own, such as ``; let it speak for itself`` after a matched opening phrase — and the surrounding passage adds—or relies on—nothing project-specific in it, deleting the whole sentence is the fix; read the paragraphs on both sides before deciding that, and if either leans on the sentence, leave it and report unresolved. The tail test is strict: if anything after the matched phrase carries a specific instruction, name, file, command, condition, or other project content, that content is never deletable to make the grammar work — delete only the matched phrase when the sentence still stands grammatically without it, otherwise report unresolved. Never invent a qualifier, a file, a command, or any other specific content to replace the phrase. New specifics are new meaning, and new meaning is a leave-alone warning by definition.

**`duplicate-instruction`** — delete the later copy the warning points at, and leave the first occurrence untouched. Before deleting, read both occurrences in their full sections: if the later copy sits in a different section where a reader landing there needs the instruction restated, or if lines after it continue it, or text elsewhere refers to it, the copy is doing work and the warning stays unresolved. When in doubt about whether the second copy earns its place, keep it and report the warning.

**`duplicate-block-across-files`** — this rule is whole-run: the linter computes it over every file selected for a run, so a run naming one file reports nothing for it by design, and its warning sits at the representative occurrence while its message lists every occurrence across files. The remedy that message prescribes — extracting the shared guidance into one shared file and replacing each occurrence with a reference — edits every occurrence file, so it falls under the leave-alone rule for a fix touching more than one file: leave each occurrence exactly as it is, make no edit in the representative file or any other named file in this pass, and report the warning as unresolved. Do not record it as fixed from a one-file rerun, which is empty whether or not the cluster still exists (see the Step 4.3 exception).

**Any other warn-severity rule** — apply the same pattern: smallest deletion or rewording in the target file that a reader would act on identically, verified by the separate review in item 2 above. If no such edit is obvious, the warning is unresolved. Never stretch a recipe from one rule to cover a finding it does not fit.

---

## Step 5 — Final run: correct new warnings iteratively, revert error-causing edits

```bash
npm run lint:agents 2>&1
```

This full run is the safety net for everything the scoped reruns in Step 4 could not see. Treat it as a loop, not a one-off check: run it, classify every line against your Step 1 baseline by rule, file, and message (line numbers may have shifted), act on each finding below, then rerun the full linter after each correction or revert. Keep looping until a run comes back with exit `0`, no errors, no new warnings, and no recorded fix still reported. Warnings on your unresolved list may still be present in that final run — they are deferred, and they stay deferred.

Classify and handle each line:

- **Baseline warning on your unresolved list** — deferred. Leave the text alone. That warning needs no further work in this step.
- **Baseline warning you recorded as fixed, still reported at its passage** — the fix did not take, or was hidden rather than made. Undo just that edit in git (Step 4 head), move the warning to the unresolved list, and rerun.
- **New warning** (a rule, file, and message absent from the baseline, allowing for shifted lines) — correct it through the same Step 4 loop, end to end: smallest edit in the file it points at, separate meaning review, then just that violated rule on just that file — or, for a whole-run rule, on every file its message names under the Step 4.3 exception. Record it in your fix records like any Step 4 fix. If its meaning review fails, or a “leave alone” condition applies, undo the edit if you made one, add it to the unresolved list as deferred, and do not retry it.
- **Error-severity line** (exit `1`) — find the recorded edit whose hunk introduced the error by matching the error's file and passage against `git diff` and your fix records. Undo just that edit in git, and move the warning it was addressing to the unresolved list, so the preexisting warning returns and stays unresolved. Do not attempt a different fix for that warning in this pass. An error thrown by a correction made during this step gets the same handling for that correction's warning.
- **Exit `2`** — a config or internal failure stops this loop: report the error line under “Other findings” in Step 6 rather than guessing at a cause inside edited text.

Termination is built in: each pass resolves a line by fixing it, deferring it, or reverting the edit behind it, and a deferred or reverted warning is never retried within this step. Never loop twice on the same warning.

Once a final run is clean by the definition above, check the diff:

```bash
git diff --stat 2>&1
git diff 2>&1
```

1. **Diff — only target files, only recorded edits.** `git diff` must show changes in `.md` files the linter reported, and nothing else: no config, no linter source, no code-span hiding, no unrelated reformatting. Every hunk must match a fix record from Step 4 or a correction recorded in this step. A hunk with no record is unreviewed work: undo just that edit, treat any warning it was addressing as unresolved, and rerun the final full linter above, re-entering the loop until it is clean again.
2. **Meaning — the records agree with the diff.** Skim each recorded fix against its hunk one last time. This is a consistency check on the Step 4 and Step 5 reviews, not a substitute for them. A fix whose review you cannot reconstruct from its record gets undone, reported unresolved, and the final run repeated until clean as defined above.

---

## Step 6 — Report

Give the user a short report in this exact shape. Summarize **each change you made** — one line per fixed warning, from the records in Step 4 and any corrections recorded in Step 5 — and report every unresolved warning by name, including deferred warnings and any warning whose fix was reverted in Step 5 (its preexisting warning then appears under Unresolved, not Fixed). No warning disappears from the report by being skipped silently.

```
Fixed (<N>):
  <file>:<original line>  [<ruleId>]  "<text removed or replaced>" -> "<text kept, if anything>"  (meaning review: pass)
  ...one line per fix...

Unresolved warnings (<N>):
  <file>:<line>  [<ruleId>]  "<message>"  — <one-sentence reason it was left alone>
  ...one line per skipped warning, or "none"...

Other findings:  <error-severity lines, if any were seen, or "none">
Warnings:        <N> before -> <M> after (all remaining listed above as unresolved)
Linter:          exit 0 / <errors, if any>
```

Keep it brief. Done.
