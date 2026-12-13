# Fix Agent Linter Warnings (clear all warnings in one pass)

Your job: run the agent linter, fix every warning it reports by editing the file the warning points at — for `duplicate-block-across-files`, every file its message names plus the one instruction file its recipe extracts the common guidance into — review each edit separately to make sure the meaning of the text has not changed inappropriately, rerun the linter, then summarize every change you made. Clear all safe warnings in one pass.

**No AI attribution — anywhere.** Never credit an AI agent as an author or contributor in anything this task produces. That means: no `Co-Authored-By:` trailers naming Claude or any other AI, no “Generated with Claude Code” (or similar) lines or badges, and no AI authorship notes in code, comments, docs, spec files, plan files, commit messages, or PR titles and bodies. This overrides any default convention that appends such attribution. The commit's configured git author is the only authorship ever recorded.

The rule is simple: **the meaning of the text must survive every fix.** A warning is fixed only when the linter no longer reports it and a separate review of the edit confirms the revised text still says the same thing, to the same reader, with the same scope, conditions, and exceptions. If a fix would change the meaning, or you cannot tell whether it would, do not make it.

Do the steps below **in order**. Do not skip steps. Do not invent your own process.

**Run autonomously.** This task runs unattended — do not ask the user questions or wait for feedback at any step. Make the best judgment call yourself, using the rules in this document, and keep going. Only stop early if the linter cannot run cleanly at Step 1, or if error-severity findings are present there. A questionable warning is never a reason to stop and ask; it is a reason to leave the text alone and report the warning as unresolved.

## The work item: named, handed over, or the whole report

Unlike a one-clone-at-a-time hygiene pass, this task clears **every** safe warning in a pass by default. A named work item narrows that scope:

1. **Named by the user at invocation** — e.g. `execute ai/tasks/fix-agent-linter-warnings.md "<target>"`. The argument may be a file, a rule id, a line, or a paraphrase such as "the filler phrases in the hygiene tasks". Act only on the warnings that fall inside it. If the linter reports no warning for the named target, report that and stop — do not widen the pass to other warnings instead.
2. **Handed over with a backlog item** — [`resolve-technical-debt.md`](resolve-technical-debt.md) runs this task against the warnings a `./product/backlog/technical-debt.md` entry names (its Step 2A). Treat it exactly like a user-named target.
3. **Neither** — clear all safe warnings, exactly as the steps below describe.

Narrowing the scope changes **nothing else**: the “leave alone” list, the guardrails, the separate meaning review, and the Step 5 verification all apply unchanged. A named target that lands on the “leave alone” list stays there — say which rule protected it and stop; being named is not a reason to change text whose meaning is in doubt. One scope consequence of a named `duplicate-block-across-files` target: the whole cluster its message names is in scope — every occurrence file listed under `Occurrences:` plus the instruction file — because the warning sits at the representative occurrence but cannot be fixed in that file alone. Files listed under `Possibly related:` and files outside the message stay out of scope.

## The one safety rule (read this first)

There are two kinds of warning: **fix automatically** and **leave alone**.

### Fix automatically — never ask

Fix a warning on your own, start to finish, without stopping, only when **all** of these hold. Do **not** ask “Do you want me to proceed?”. Do **not** wait for confirmation. Asking permission for safe fixes is a mistake.

- The smallest edit that removes the warning sits in the one file the warning points at, **or** — for `duplicate-block-across-files` only — the edit is the extraction its recipe prescribes: move the common core to one instruction file under `ai/shared/`, replace the core at every occurrence its message names with a reference a standalone execution will follow, and keep every variant-unique sentence in place — **or**, where no verbatim core separates cleanly, move the canonical passage the recipe forms from all occurrences, substituted at every occurrence only where the recipe's intent-preservation test passes.
- That edit only deletes filler, deletes a repeated copy, or deletes a generic phrase, and leaves every other word of the passage untouched — **or**, for that extraction, moves the common core word for word (the representative occurrence's wording where variants differ only verbally) into the instruction file and leaves every variant-unique sentence word for word in place — **or**, for a canonical passage, moves the passage formed from all occurrences under that test and leaves every retained operative sentence word for word in place.
- You can state, from reading the whole passage, that nothing the passage required, forbade, conditioned, excepted, or exemplified has been dropped or altered — for an extraction, by reconstructing each occurrence from its in-place reference, its retained unique sentences, and the common core, and confirming the reconstruction says the same thing in the same order — for a canonical passage, by substituting it for each original occurrence and confirming intent is preserved under the recipe's test.

### Leave alone — skip it and report it as unresolved (do NOT change the text)

Do **not** change the text for a warning if it is any of these. Leave the passage exactly as it is and list the warning under “Unresolved warnings” in your report. You never need to stop and ask in this task — skipping a doubtful fix is always safe, and an unresolved warning costs far less than a meaning change nobody asked for.

- A fix you could only make by **changing, dropping, adding, strengthening, or weakening** what the text says — or where you are unsure whether it would.
- A fix that requires **inventing words** the original does not contain, such as a qualifier, a condition, or a narrower scope, to get past the rule.
- A repeated line whose later copy does distinct work where it sits, such as restating an instruction inside a later section a reader may land on directly, or a line whose deletion would orphan a continuation line or break a reference to it. For `duplicate-block-across-files`, a copy whose distinct work survives intact behind an in-place reference that a reader landing on its section will follow is not protected by this bullet; if the reference cannot carry that work — unique material interleaved inside the common core, or a continuation that needs the core text inline where it stands — this bullet applies and the whole cluster stays unresolved.
- A generic phrase that carries project-specific meaning in this passage, so deleting it deletes a real instruction.
- A warning inside quoted material, a literal example, or a passage whose exact wording is itself the subject — fixing it would falsify the example.
- A fix that would touch **more than the one target file** — other than a `duplicate-block-across-files` extraction touching only the occurrence files its message names plus its one instruction file and meeting every condition in its recipe — or that you could only make by editing the linter, its config, or its severities (see Guardrails).

**When in doubt, do not change the text.** Any question about whether a change is appropriate resolves against making it. “Breaking” here means any change a reader could act on differently: a dropped step, a widened or narrowed scope, a lost condition or exception, a softer or harder requirement, or a new claim the original never made.

### Guardrails

- The command is `npm run lint:agents` (`package.json` builds `agent-lint`, then runs it against `agent-lint.config.json`). There is no `agents:lint` script.
- Act only on findings with `"severity":"warn"`. Findings with `"severity":"error"` are a different job — see Step 1. List them in your report and do not fix them here.
- **Never silence a warning.** Do not edit `agent-lint.config.json`, anything under `agent-lint/`, or the `lint:agents` script. Never turn a rule off or down, add an ignore entry, move a phrase into a code span or a fence, split a phrase with punctuation or a blank line, or trivially reword a repeated line so the matcher stops seeing it. A warning is fixed only when the offending text is genuinely gone or genuinely rewritten without a meaning change. Moving a common core into an instruction file behind an in-place reference at every occurrence is a genuine fix; moving it there and leaving no reference behind, or leaving the copy in place and pointing at the instruction file anyway, is neither.
- Never copy a possible secret into a report, a commit message, or a new file. The `hardcoded-secret` message never contains the matched text; keep it that way.
- Keep each diff minimal — the smallest edit that removes the warning. Do not rewrap, reformat, or tidy unrelated lines, and do not improve the surrounding prose while you are there.
- Edit only the target file named by the warning. The one exception is a `duplicate-block-across-files` extraction, which edits every occurrence file its message names and creates — or, under its recipe's grouping rule, adds a section to the existing broad module file on — its one instruction file under `ai/shared/`; touch no other file for it. Any other fix that needs a second file is a leave-alone warning, reported as unresolved.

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

For each warning note the **rule**, the **file path**, and the **line and column**. The `message` field names the matched text, and for `duplicate-instruction` it also names the first line the repeated line copies (“Duplicate of line N”). For `duplicate-block-across-files` it names the representative occurrence, every merged occurrence under `Occurrences:` with its similarity, any `Possibly related:` entries, and prescribes extracting the common guidance to a shared guidance file, replacing each occurrence with a reference a standalone task execution will follow, and preserving sentences unique to each variant.

In the current `agent-lint.config.json`, four rules run at warn severity. Their recipes are in Step 4. `duplicate-block-across-files` is the whole-run rule among them: its recipe extracts the common core across every file its message names into one instruction file rather than editing one target file, and a one-file run cannot confirm it (see the Step 4.3 exception). A rule added at warn severity later gets the same treatment under its own recipe: smallest meaning-preserving edit in the target file — multi-file only where its own recipe prescribes an extraction like that one — or leave it alone and report it; a whole-run rule among them also follows the Step 4.3 exception, because a one-file run cannot confirm a finding computed across files.

Two facts about the output shape matter while you work:

- **Line numbers move.** Deleting a line above a later warning in the same file shifts every line below it. After each fix and rerun, match remaining warnings to your list by rule, file, and message text — never by a stale line number alone.
- **One fix can clear several warnings**, and several warnings can sit on one line. The rerun after each fix, scoped to the target file and the violated rule (Step 4; for a whole-run rule, scoped to every file its message names instead — plus the instruction file for a `duplicate-block-across-files` extraction — see Step 4.3), is how you learn which ones your edit actually cleared. Drop cleared warnings from the list as you go; never work from the Step 1 list alone after the first edit.

---

## Step 3 — Decide what to fix

**When a target was named or handed over, first drop every warning outside it** — those are not part of this run and belong on neither list. Sort what remains exactly as below.

Go through every warning from Step 2 and sort it:

- If the smallest fix is a pure deletion of filler, a repeated copy, or a generic phrase, **and** none of the “leave alone” conditions apply → it goes on your **fix list**.
- A `duplicate-block-across-files` warning goes on your **fix list** when reading every occurrence in context shows a common core extractable under its recipe — contiguous in each occurrence, with variant-unique sentences cleanly separable as a prefix, a suffix, or both, or a canonical passage formed from all occurrences that passes the recipe's intent-preservation test when substituted at every occurrence — and no “leave alone” condition applies. If the variants cannot be separated without rewriting, generalizing, or inventing a qualifier, and no such canonical passage passes that test — or on any doubt — the whole cluster goes on your **unresolved list**; never partially extract a cluster sorted unresolved.
- Otherwise — including every warning you feel any doubt about → it goes on your **unresolved list** (you will name these in the report, but not touch them). Doubt lands here by default; you do not need a positive reason to put a warning on this list.

You do not need to ask anyone. Just build the two lists and continue. You may revisit a warning on the unresolved list only if a later rerun changes the facts (for instance, an overlapping fix elsewhere on the same line removes the phrase as a side effect) — and then only through the same Step 4 loop, meaning review included.

---

## Step 4 — Fix one warning at a time (with a separate meaning review after each)

No backup files: the repo is revision controlled, so the original text always remains available through git — `git diff -- <file>` shows an edit against the committed version, and `git show HEAD:<file>` prints the original file. To undo a single edit while keeping earlier accepted fixes in the same file, reverse just that hunk (`git checkout -p -- <file>`, accepting only that hunk, or put the original passage back from `git show HEAD:<file>`). Never restore a whole file with `git checkout -- <file>` once it holds earlier accepted fixes; that discards them too. For a `duplicate-block-across-files` extraction, record the hunks per file: undoing it reverses its hunk in every occurrence file, removes its section from the instruction file — deleting that file only when this extraction created it and no section from an earlier accepted extraction remains in it, and never deleting a pre-existing broad module file — and restores occurrence passages from `git show HEAD:<file>` hunk by hunk.

Work through your fix list **one warning at a time** — for `duplicate-block-across-files`, one cluster at a time, as a single all-or-nothing unit across its occurrence files and its instruction file. For each warning, in this order:

### 1. Make the smallest edit in the target file (or the cluster extraction)

Open the file at the reported line and read the whole passage around it — the full paragraph, list item, or section the flagged text sits in, including the lines above and below. Apply the recipe for its rule below. Change nothing outside the flagged text, apart from the punctuation, spacing, or capitalization the deletion leaves behind. For `duplicate-block-across-files`, this item is the extraction its recipe lays out: read every occurrence in its full section, write the common core into the instruction file, and replace the core at each occurrence with the in-place reference, leaving variant-unique sentences word for word where they stand.

### 2. Review the change separately (before touching the next warning)

This review is its own pass over the edit. Do not fold it into the writing of the edit, and do not defer it to Step 5. Re-read the edited passage in context, with the original beside it (`git diff -- <file>` shows your edit against the committed version), and answer each question:

- Does the revised text still say the same thing, to the same reader?
- Did the edit drop any instruction, qualifier, condition, exception, example, link, command, name, or number?
- Did the edit add any claim, instruction, or emphasis the original did not have?
- Would a reader following the revised text act any differently, skip a step, or apply the passage more broadly or narrowly than before?
- Is the warning gone because the text changed, rather than because the text was hidden from the matcher in any way?
- For an extraction, reconstruct each occurrence from its in-place reference, its retained unique sentences, and the instruction file, and answer the questions above against that reconstruction, occurrence by occurrence: Did the common core gain any sentence unique to one variant, widening its scope at the other locations? Did any common sentence drop, or any unique sentence move, merge into the core, or lose its position? Does the reference stand where the core stood, inside the same heading, list item, and numbering the core sat in, with unique prefix and suffix sentences word for word in their original order around it? Will a reader landing directly on that section follow the reference — exact repo-relative path and named section, resolved project-first with the `$janissary` fallback every other `ai/…` path in the file uses — and reach the core before acting on a surrounding step that depends on it? Does every link, command, and path inside the core still resolve to the same target from the instruction file's location? For a canonical passage formed from all occurrences, reconstruct each occurrence by substituting the canonical passage for its original block (with any retained operative sentences still in place around the reference) and check instead, occurrence by occurrence: is every substantive element the original imposed carried by the canonical passage or subsumed by a general statement in it, does the canonical passage impose nothing beyond what the original imposed or its general statement already imposed, and does any operative element — a command, threshold, condition, exception, or step reference — differ between the occurrences in a way the canonical passage would erase or impose everywhere? Any doubt fails the whole cluster.

**Pass** means every answer is “no change” (or, for the last question, a clear “the text changed”). Record the fix in one line for your Step 6 summary: original `file:line`, the rule id, and the text removed or replaced — for an extraction, the representative `file:line`, the instruction file created or extended, every occurrence `file:line` whose core the reference replaced, and the unique sentences retained in place at each.

**Any doubt is a fail.** If any answer is questionable, undo just that edit in git (see the restore note at the head of this step), move the warning to the unresolved list with the reason, and do not retry with a cleverer rewording in this pass. A failed review means the edit does not ship, however clean it looks. An extraction fails or passes as a whole: doubt about any one occurrence undoes the entire cluster extraction — every occurrence file, the section in the instruction file, and the instruction file itself when this extraction created it — and the warning goes to the unresolved list; do not retry with a cleverer extraction in this pass.

### 3. Rerun just the violated rule on just the target file — or, for a whole-run rule, on every file its message names plus any instruction file the fix created (before touching the next warning)

Demonstrate correctness with the narrowest run that proves this fix: the single rule the warning violated, on the single file you just edited, subject to the whole-run exception below. The repo config supplies that rule's severity, `--file` replaces the config's file list with the target file, and `--rule` limits the run to the violated rule:

```bash
node agent-lint/dist/cli.js --config ./agent-lint.config.json --file <target-file> --rule <violated-rule> 2>&1
```

Run this from the repo root, with `<target-file>` as the repo-relative path of the file you just edited and `<violated-rule>` as the `ruleId` of the warning you just fixed. The full run at Step 1 already built `agent-lint/dist/`; if `dist/cli.js` is missing, run `npm run build:agent-lint` once first.

**Whole-run exception.** Some rules are computed over every file selected for a run rather than file by file, and report nothing when a run names a single file. Never use the one-file rerun above to verify such a rule, and never treat its empty output as a cleared warning: the finding lives in the cluster the message describes, across every file that message names. Verify it instead with one run naming all of those files together — each occurrence file as its own `--file` argument alongside the same `--rule`, plus the instruction file as one more `--file` when the fix was a `duplicate-block-across-files` extraction, or the full configured run limited to that `--rule` — and check that output for the cluster message itself. A cluster still reported there is a failed fix, handled exactly like a warning still appearing at its passage below; a cluster absent there, with no new line for that rule over those files, is the scoped pass for that rule.

Confirm in this scoped output that the warning you just fixed is gone: no remaining line carries that rule and message at that passage (its line may have shifted); for a whole-run rule, confirm instead in the run naming every file the message names — plus the instruction file after an extraction — that no remaining line carries that rule and cluster message for those occurrences, that the instruction file's single copy of the core forms no new cluster with any remaining copy, and treat a one-file empty result as no evidence either way. Lines for that same rule elsewhere in the files are baseline warnings for that rule that you have not reached yet — expected; refresh their line numbers from this output and keep them on their fix or unresolved list. The fixed warning still appearing at the edited passage, or any line for that rule in that file that was not in the baseline, is a failed fix: undo just that edit in git — for an extraction, the whole cluster, per the restore note at the head of this step — move the warning to the unresolved list, and rerun this scoped check to confirm the files are back to their pre-edit warning set for that rule. Exit `2` is a config or internal failure, or a `--file` pattern that matched nothing — not a result about your edit: correct the command and rerun, and do not move on until the scoped run completes.

This narrow run — for a whole-run rule, its every-file-named form, plus the instruction file after an extraction — proves only the violated rule on the target file or files its message names. A new warning under a different rule will not appear here; the full-repo final run in Step 5 catches it and corrects it iteratively (Step 5), reverting any edit that produces an error there. Only then move on to the next warning. That warning gets its own scoped rerun after its fix, under its own rule and file (or, for a whole-run rule, every file its message names, plus its instruction file when the fix extracted one); warnings under other rules are matched by rule, file, and message from your baseline list (their line numbers may have shifted), since this run never reported them.

### Recipes by rule

**`filler-phrase`** — delete the filler phrase and keep the rest of the sentence word for word. Repair only what the deletion breaks: doubled spaces, stranded punctuation, a sentence-initial capital. Where the phrase is a wordy connector with a shorter equivalent already implied (an infinitive marker, say), the shorter form is the repair. If the filler is carrying a transition the passage genuinely needs, or deleting it leaves broken grammar you would have to rewrite around, restore and report unresolved instead.

First identify the phrase's grammatical role. A discourse marker — a noting preamble, throat-clearing phrase, recap closer, back-reference, or wordy connector prefacing a clause that stands without it — is the deletion case above. A phrase doing verb or noun work is different: `note that` as an imperative or as a verb taking a complementizer, `to summarize` as the main verb, or a noun `note that` heading a complement clause. There the head word carries content the sentence needs, so whole-phrase deletion is never the fix. The only allowed repair is dropping a purely grammatical part — the complementizer `that` — while keeping the head word and every argument, and only when what remains is grammatical with no other rewording (``note that in the report`` → ``note in the report``). Never change a verb form, drop a subject, object, or complement, or restructure the sentence to get past the rule. When the only repair is a rewrite, report unresolved.

**`generic-instruction`** — delete the generic phrase where it rides along on a specific instruction, and leave the specific instruction word for word. If a whole sentence is nothing but the generic phrase plus its punctuation — or plus a matching generic tail, a trailing clause after a semicolon or comma that is itself a platitude with no project-specific content of its own, such as ``; let it speak for itself`` after a matched opening phrase — and the surrounding passage adds—or relies on—nothing project-specific in it, deleting the whole sentence is the fix; read the paragraphs on both sides before deciding that, and if either leans on the sentence, leave it and report unresolved. The tail test is strict: if anything after the matched phrase carries a specific instruction, name, file, command, condition, or other project content, that content is never deletable to make the grammar work — delete only the matched phrase when the sentence still stands grammatically without it, otherwise report unresolved. Never invent a qualifier, a file, a command, or any other specific content to replace the phrase. New specifics are new meaning, and new meaning is a leave-alone warning by definition.

**`duplicate-instruction`** — delete the later copy the warning points at, and leave the first occurrence untouched. Before deleting, read both occurrences in their full sections: if the later copy sits in a different section where a reader landing there needs the instruction restated, or if lines after it continue it, or text elsewhere refers to it, the copy is doing work and the warning stays unresolved. When in doubt about whether the second copy earns its place, keep it and report the warning.

**`duplicate-block-across-files`** — extract the common guidance into one instruction file and replace it at every occurrence with a reference a standalone execution will follow, exactly as the message prescribes. This rule is whole-run: the linter computes it over every file selected for a run, so a run naming one file reports nothing for it by design, and its warning sits at the representative occurrence while its message lists every occurrence across files. A one-file rerun therefore proves nothing (see Step 4.3). The extraction is all-or-nothing per cluster: it passes only through the reconstruction review in item 2 at every occurrence plus the every-file rerun in item 3, and any doubt at any occurrence leaves the whole cluster unresolved and untouched.

- **Scope the cluster from the message.** The occurrences under `Occurrences:` are the files to edit — every one of them, representative included. Entries under `Possibly related:` stay untouched in this fix; if a later rerun reports them as a cluster of their own, Step 5 handles that warning then.
- **Split every occurrence into common core and variant-unique material.** Read each occurrence in its full paragraph, list item, or section. The common core is the set of sentences present in every occurrence, in the same order, with the same scope, conditions, exceptions, and examples; carry it into the instruction file in the representative occurrence's wording where variants differ only verbally. A sentence is variant-unique when it appears in only some occurrences, or when its wording differs by referent or scope — a task name, step number, file, command, threshold, exception, or a word such as “this task” that resolves per location. Extraction requires the core to form one contiguous run in each occurrence: unique material may sit only before the core, after it, or both. If unique material interleaves inside the core, a core sentence depends on an inline unique condition or example, a continuation line needs the core inline where it stands, or the core can only be stated by paraphrasing, generalizing, or inventing a qualifier, stop — unless a canonical passage formed from all occurrences passes the intent-preservation test in the next bullet: report the whole cluster unresolved, make no edits, and do not partially extract a sub-block and call the warning fixed.
- **Canonical passage from all occurrences.** When no verbatim common core separates cleanly, form one canonical passage from every occurrence its message names and use it as the common core, only where substituting it at every occurrence preserves intent. Source every substantive element of the canonical passage from those occurrences: merge sentences split or merged differently across occurrences, generalize wording that differs only verbally, union enumerations whose items are instances of a general statement the canonical passage carries, and include restating sentences present in only some occurrences. Invent nothing — add no condition, exception, permission, threshold, command, path, or step reference sourced in no occurrence. Never resolve a substantive conflict between occurrences by union or generalization: a differing operative element at different locations — a different command, threshold, condition, exception, or step reference — makes the cluster unresolved, because one shared passage cannot both impose and omit it without changing what a reader at some location must do. Separable operative sentences unique to one occurrence stay in place under the split rule above; everything the canonical passage subsumes is replaced by the reference. The reconstruction review substitutes the canonical passage for each original occurrence and passes only when, at every occurrence, each substantive element of the original is carried by the canonical passage or subsumed by its general statement, the canonical passage imposes nothing beyond what the original imposed or its general statement already imposed, and no operative element is erased or imposed everywhere. Any doubt at any occurrence fails the whole cluster and leaves it unresolved.
- **Write the core into its broad module file.** Group by broad area, not by extraction: put the core in one of the few broad modules under `ai/shared/`, such as `ai/shared/git.md`, `ai/shared/plans.md`, `ai/shared/documentation.md`, `ai/shared/agents.md`, or `ai/shared/specs.md`. Roll the specific subject up into the broad area that covers it — push-rejection retry and branch naming into `git`, plan writing and plan complexity into `plans`, help pages and writing style into `documentation`, harness and agent execution into `agents`, spec shape into `specs` — and name the specific subject in the `## <Section>` heading inside the file, never in a new file name. A specific subject never gets its own file while a broad module covers it, and multiple extracted instructions in the same broad area live as separate headed sections in that single file. Before creating any file, search the existing `ai/shared/*.md` files for a broad module covering the core — a file created earlier in this pass or one left by an earlier extraction pass. If such a broad module exists, append the core there as a new `## <Section>` section at the end of the file, with a heading naming the core's specific subject and unique within the file; if the file already contains this same core, add nothing and reference the existing section. Append only to a broad module whose area genuinely covers the core — never to an unrelated module for convenience — and never overwrite or truncate existing content. A module file that already existed before this cluster keeps its own opening terms, so an appended section needs no scope sentence added to it. If no broad module covers the core, create the `ai/shared/` directory when it does not exist yet, then create `ai/shared/<area>.md` named for the broad area the core belongs to — one broad concept in kebab case, never the specific subject of the first core placed in it — starting with a `# <Area>` heading, then the scope sentence “Guidance extracted from duplicated blocks. Read it in full at the point of reference and apply the section named there in the calling task's context.”, then the first instruction's core verbatim under a `## <Section>` heading; later instructions in the same broad area join that file as further `##` sections, and the scope sentence at its top covers every section.
- **Check the core for location dependence before moving it.** Relative markdown links, relative paths, commands, and referents inside the core resolved from each occurrence's location, not from `ai/shared/`. A sentence moves only when every such target still resolves to the same thing from the instruction file — converting a relative link or path to a repo-relative `ai/…` path naming the identical target is allowed where the conversion is exact — or when its referent is the calling task's own context at every location, which the scope sentence carries. Otherwise the sentence is variant-unique and stays in place, or the cluster is unresolved when such a sentence is load-bearing inside the core.
- **Replace the core at each occurrence.** Delete only the core, and put the reference where the core stood, preserving the heading, list marker, numbering, and surrounding structure the core sat in: `Read \`ai/shared/<area>.md\` in full and follow the “<Section>” section at this point.` Use that backtick repo-relative path with the broad module file and section heading substituted, never a relative markdown link whose base shifts with the referencing file's depth; a standalone execution resolves the path project-first with the `$janissary` fallback, the same resolution every other `ai/…` path in the file uses. A unique prefix stays word for word immediately before the reference and a unique suffix word for word immediately after it, in their original order. Change nothing else on either side.
- **Verify the extraction as a whole.** Run the item 2 reconstruction review at every occurrence and the item 3 rerun naming every occurrence file plus the instruction file. A cluster still reported there, a new cluster formed by the copy in the instruction file with a remaining copy, a broken link, or any reconstruction doubt fails the whole extraction: undo it entirely (see the restore note at the head of this step), report the warning unresolved, and do not retry with a cleverer extraction in this pass. One outcome is not a failure of the extraction itself: the identical reference line repeated inside a single file may draw a `duplicate-instruction` warning in Step 5, where each reference does distinct work where it sits and ordinarily stays unresolved on its own — never trivially reword the references to evade that matcher.

**Any other warn-severity rule** — apply the same pattern: smallest deletion or rewording in the target file that a reader would act on identically, verified by the separate review in item 2 above. If no such edit is obvious, the warning is unresolved. Never stretch a recipe from one rule to cover a finding it does not fit.

---

## Step 5 — Final run: correct new warnings iteratively, revert error-causing edits

```bash
npm run lint:agents 2>&1
```

This full run is the safety net for everything the scoped reruns in Step 4 could not see. Treat it as a loop, not a one-off check: run it, classify every line against your Step 1 baseline by rule, file, and message (line numbers may have shifted), act on each finding below, then rerun the full linter after each correction or revert. Keep looping until a run comes back with exit `0`, no errors, no new warnings, and no recorded fix still reported. Warnings on your unresolved list may still be present in that final run — they are deferred, and they stay deferred.

Classify and handle each line:

- **Baseline warning on your unresolved list** — deferred. Leave the text alone. That warning needs no further work in this step.
- **Baseline warning you recorded as fixed, still reported at its passage** — the fix did not take, or was hidden rather than made. Undo just that edit in git (Step 4 head) — the whole extraction, occurrence files and instruction-file section or file together, when the recorded fix was one — move the warning to the unresolved list, and rerun.
- **New warning** (a rule, file, and message absent from the baseline, allowing for shifted lines) — correct it through the same Step 4 loop, end to end: smallest edit in the file it points at, separate meaning review, then just that violated rule on just that file — or, for a whole-run rule, on every file its message names under the Step 4.3 exception, plus the instruction file when the fix extracts one. Record it in your fix records like any Step 4 fix. If its meaning review fails, or a “leave alone” condition applies, undo the edit if you made one, add it to the unresolved list as deferred, and do not retry it. One new warning is handled apart: a `duplicate-instruction` line whose repeated text is only a `duplicate-block-across-files` extraction's reference line, repeated inside one file, is its own warning — each reference does distinct work where it sits, so leave the references exactly as they are, add that line to the unresolved list as deferred, and neither undo the extraction for it nor reword the references to evade the matcher.
- **Error-severity line** (exit `1`) — find the recorded edit whose hunk introduced the error by matching the error's file and passage against `git diff`, `git status --porcelain`, the instruction files any extraction created, and your fix records. Undo just that edit in git — the whole extraction when the error sits in its instruction file or in a reference it placed — and move the warning it was addressing to the unresolved list, so the preexisting warning returns and stays unresolved. Do not attempt a different fix for that warning in this pass. An error thrown by a correction made during this step gets the same handling for that correction's warning.
- **Exit `2`** — a config or internal failure stops this loop: report the error line under “Other findings” in Step 6 rather than guessing at a cause inside edited text.

Termination is built in: each pass resolves a line by fixing it, deferring it, or reverting the edit behind it, and a deferred or reverted warning is never retried within this step. Never loop twice on the same warning.

Once a final run is clean by the definition above, check the diff:

```bash
git diff --stat 2>&1
git diff 2>&1
git status --porcelain 2>&1
```

1. **Diff — only target files, only recorded edits.** `git diff` must show changes in `.md` files the linter reported, plus the instruction files under `ai/shared/` that a recorded `duplicate-block-across-files` extraction created or extended with a new section, and nothing else: no config, no linter source, no code-span hiding, no unrelated reformatting. An instruction file an extraction created is untracked, so plain `git diff` omits it; read it directly and match its whole content against the extraction's record, and for a file an extraction extended, match the added section in `git diff`. Every hunk must match a fix record from Step 4 or a correction recorded in this step. A hunk or a new instruction file with no record is unreviewed work: undo just that edit — remove the unrecorded instruction-file section, or delete the file only when the unrecorded work created it — treat any warning it was addressing as unresolved, and rerun the final full linter above, re-entering the loop until it is clean again.
2. **Meaning — the records agree with the diff.** Skim each recorded fix against its hunk one last time — and, for an extraction, against the instruction file it created or extended and the reference standing at each occurrence. This is a consistency check on the Step 4 and Step 5 reviews, not a substitute for them. A fix whose review you cannot reconstruct from its record gets undone, reported unresolved, and the final run repeated until clean as defined above.

---

## Step 6 — Report

Give the user a short report in this exact shape. Summarize **each change you made** — one line per fixed warning, from the records in Step 4 and any corrections recorded in Step 5 — and report every unresolved warning by name, including deferred warnings and any warning whose fix was reverted in Step 5 (its preexisting warning then appears under Unresolved, not Fixed). No warning disappears from the report by being skipped silently. A fixed `duplicate-block-across-files` extraction is one line per cluster: give the representative `file:line`, the instruction file created or extended, and every occurrence `file:line` whose core the reference replaced, noting any unique sentences retained in place.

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
