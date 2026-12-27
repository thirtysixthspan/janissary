# Improve a Draft Plan (one plan per run)

Your job: take **one** plan from `./product/plans/draft/`, check every claim it makes against the real codebase, and edit the plan so an implementer is less likely to go wrong — then assess its complexity and record it at the top of the plan. You improve the **plan document only**; you change no source code.

**Project `./product/` directory.** Every `./product/...` path in this task refers to the product directory in the current working directory — the project being worked on — never to the Janissary codebase's own `product/` directory, even when this task file was launched from an absolute path inside the Janissary installation.

This is a **planning** task, not pre-implementation. A good plan decides *what* to build, *where* it goes, and *which existing code to reuse* — it does not write the code. The implementer writes the code.

**Called by another task.** When another task opens this one with a supplied plan file, skip `Step 0 — Prepare the workspace` and `Step 1 — Pick the plan` and execute the remaining steps: the caller has already prepared the workspace and chosen the plan, and that plan is your target.

Do the steps below **in order**. Do not skip steps. Do not invent your own process.

**Run autonomously.** This task runs unattended — do not ask the user questions or wait for feedback at any step. Make the best judgment call yourself, using the rules in this document, and keep going. Only stop early for the conditions explicitly listed under "Forbidden" below.

## What you may and may not do

### Allowed — do it automatically, never ask

Edit the **one plan file** you picked: correct it, disambiguate it, restructure it, and add the complexity line. Read anything in the repo you need to verify the plan's claims. When the work is only this, carry it out start to finish without stopping — do **not** ask "Do you want me to proceed?", do **not** pause for approval.

### Forbidden — no exceptions

1. **Adding code to the plan.** Never add implementation code blocks — no function bodies, no method implementations, no JSX/CSS blocks, no "here's the code to write". Name the module, function, or type and describe its contract and behavior in prose instead. (Illustrative examples of *observable output* — a CLI transcript, an error message the user will see, an ASCII sketch of UI — are fine. A type or code the implementer would paste is not.) If the draft already contains implementation code, you may leave it, but do not extend it; if it contradicts what you verified in the repo, replace it with a prose description rather than corrected code.
2. **Editing any file other than the chosen plan.** No source, no tests, no config, no other plans.
3. **Moving the plan out of `./product/plans/draft/`.** Promotion to `ready/` is the human's status decision (see the plan-storage section in [`AGENTS.md`](../../../AGENTS.md)).
4. **Deciding product scope.** If the plan's *goal* seems wrong or not worth doing, say so in your report — do not rewrite the goal.
5. **Naming a user or developer documentation page as a plan requirement.** User and developer documentation is owned by `update-documentation.md`, not by a feature PR or plan. A plan names only the specs and help pages it touches and never a page under `documentation/user-documentation/` or `documentation/developer-documentation/`. Carry a user-documentation gap into the report's `Open` items as a follow-up feature candidate instead of writing it into the plan.

---

## Step 0 — Prepare the workspace

Execute `ai/tasks/workspace/prepare-workspace.md` in full before doing anything else.

---

## Step 1 — Pick the plan

- If you were pointed at a specific plan file, use that one.
- Otherwise list `./product/plans/draft/`. Exactly one plan there → that is your target. More than one → report the list and stop (the human picks). None → report that and stop.

State your pick in one sentence.

---

## Step 2 — Read the plan, then read the code it talks about

1. Read the entire plan.
2. For **every** file path, function, type, command, line anchor, and behavioral claim the plan makes, open the real thing and check it. Grep for symbols rather than trusting quoted line numbers — line anchors drift.
3. Read the project constraints in [`AGENTS.md`](../../../AGENTS.md) and the plan review criteria in [Testing practices](../../guidelines/testing-practices.md#planning-and-verifying-changes).
4. Read `ai/guidelines/plan-template.md`; it is the single owner of the plan's section list and each section's format and content, and the plan you improve must follow it. Do not work from a second copy of the section list or treat an older plan in `./product/plans/ready/` as the authority on shape — the template governs.

---

## Step 3 — Find the ways an implementer could go wrong

Judge the plan against each of these. Take notes; you will fix them in Step 4.

- **Wrong or stale references.** Paths, symbols, or line anchors that don't match the repo. These silently derail an implementation. A reference to another plan must also still resolve after that plan is promoted. Plans move between `draft/`, `ready/`, and `complete/`, so name another plan by its file name alone, or by its `complete/` path only when it is already there. A path into a status folder the referenced plan will later leave, such as a `ready/` path to a subplan that lands before this one, is a stale reference to fix.
- **Unanchored assumptions.** Every `Assumptions` bullet must state one factual claim about the code and carry a `path:line` anchor plus the quoted identifier or code fragment it rests on, per `ai/guidelines/plan-template.md`. Open the file at that line: confirm the identifier is actually there and that the quoted fragment and the claim match what the code does. Add a missing anchor or identifier, split a bullet that packs several claims, and correct any claim, pointer, or identifier that disagrees with the code.
- **Missed call sites and paths.** The plan changes behavior at one site, but the behavior has other entry points the plan never mentions. Grep for every caller/consumer of what the plan touches and check the plan accounts for each.
- **Ambiguity.** Any step a reasonable implementer could read two ways; vague verbs ("deal with failures", "update the UI") with no stated behavior; names left unchosen.
- **Vague preservation phrases.** Every preservation phrase in the plan must resolve to a named behavior, a negative assertion, and the existing test that must keep passing pinning it. Treat a vague "keep behavior" as a defect to fix during improvement, not a note to carry forward.
- **Undecided decisions.** Choices the implementer would be forced to make mid-flight — file placement, naming, edge-case behavior, error handling, what happens on the empty/duplicate/oversized input. Plans decide; implementers execute. Make the decision (grounded in how the codebase already does it) and write it into the plan as prose.
- **Unstated dependencies and ordering.** Does it depend on another plan landing first? Must its steps land in a particular order to keep typecheck/tests green at each checkpoint? Say so explicitly. Require every implementation step to name `$janissary/scripts/run.mjs check-diff` as both its build command and the check that proves it green, and to leave the tree green. Treat a step that depends on future work to compile as a defect to fix during improvement, not a note to record.
- **Constraint collisions.** Will a touched file blow the 200-line limit (plan an extraction, don't leave it to chance)? Do proposed imports follow the `.js`-extension rule? Would the approach trip a lint rule from `eslint.config.mjs`?
- **Reuse blindness.** Does the plan rebuild something the repo already has? Name each existing mechanism the plan needs and where to find it in [Existing functionality](../../guidelines/plan-template.md#existing-functionality).
- **Testing gaps.** Behavior the plan changes with no test that would catch a regression, or tests named without their location/convention.
- **Missing boundaries.** No "Out of scope" section, or a goal that quietly grows mid-document.
- **Missing verification.** The plan should end with how to verify: `$janissary/scripts/run.mjs check-diff` during development plus at least one concrete manual check a reader can perform. For a plan that adds or changes application behavior, that is an end-to-end check against the running app; for a plan that changes no application behavior and adds no code, it is a reading-based check naming the files to read and the consistency claims to confirm. `ai/guidelines/plan-template.md` defines both forms and is the authority here.

---

## Step 4 — Improve the plan

Edit the plan file to remove everything you found. Rules of thumb:

- Every sentence you add must close off a way to go wrong or record a decision that was open. If it does neither, don't add it.
- Anchor references as `path:line` **plus** the quoted identifier or code fragment, so the reference survives line drift.
- Prefer "do it like `<existing thing>` at `<location>`" over describing a mechanism from scratch — pointing at a working example in the repo is the strongest ambiguity-killer that adds no code.
- Do not rewrite sections that are already precise; keep the author's structure and voice where it works. This is an edit pass, not a rewrite.
- Use natural line breaks — never wrap lines at a fixed column (per `AGENTS.md`).

---

## Step 5 — Assess and record complexity

Open `ai/tasks/planning/rate-plan-complexity.md` and execute every step in order, except `Step 0 — Prepare the workspace` and `Step 1 — Pick the plan`. Your target is the (now improved) plan, and it records the `**Complexity: N/10** — <one-line rationale naming what drives the number>` line directly under the plan's `#` title.

If the plan already has a complexity line, it is updated — after your improvements the number may have changed.

---

## Step 6 — Verify and report

1. `git status` / `git diff` — confirm the **only** modified file is the plan (untracked plan files: confirm nothing else changed).
2. Re-read your edits once: no implementation code added, every decision you made is stated as a decision (not hedged with "maybe" or "either"), complexity line present and formatted as above.

Then give the user a short report in this exact shape:

```
Plan:        ./product/plans/draft/<file>
Complexity:  N/10 — <rationale>
Fixed:       <short bullets — each wrong reference corrected, ambiguity resolved, decision made, gap filled>
Open:        <anything only the human can decide, e.g. scope doubts — or "nothing">
```

Keep it brief. Done.
