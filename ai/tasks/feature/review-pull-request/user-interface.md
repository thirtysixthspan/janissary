# Analyze the User Interface

Your job: answer one question about the current branch. **Can a person see, understand, and operate what this change adds or alters on screen?** Return each problem as a Problem Item and change nothing.

Invocation: `execute ./ai/tasks/feature/review-pull-request/user-interface.md`. It judges the checked-out branch and prints its findings. `ai/tasks/feature/review-pull-request/task.md` runs it with a brief instead.

Without a brief from a caller, first run `git fetch origin master`. Then follow this file and every section of `ai/tasks/feature/review-pull-request/shared.md` as they stand on `master`, read with `git show 'origin/master:<path>'`, or under `$janissary/` when `master` has no copy.

## What you need

- **The own plan's `Out of scope` list,** when the branch has a plan and the scope isn't `commit` or `range`.
- **The project's own interface rules,** unless the scope is `commit` or `range`. These are the specs that describe the changed screens, keys, focus, or themes, as they stand at `<head>`.
- **The nearest existing interface.** Find the closest component, screen, or panel that the diff doesn't change, and read how it handles the same things. In every scope, it shows what a person using this project already expects.

You need no promises, so leave `Promises:` out of your result.

## Which files to judge

Judge a file when it changes what a person sees or does on a screen, such as a web page, a desktop window, or a terminal interface. That includes styles, labels, messages, key bindings, and server code whose text or state reaches the screen. A script that only prints its output has no interface to judge.

Your result still lists every file in the diff. A file that changes nothing on screen reads `no interface to judge`. When every file does, stop looking and return the result with `No findings — no interface to judge` in place of the Problem Items.

## What to find

For each thing a person can now see or do, or that now looks or acts differently, check:

- **Feedback.** An action shows that it was received, that it's still working, and how it ended. An empty, loading, or failed state looks different from the others.
- **Keyboard.** Every action works without a mouse. A new shortcut doesn't take over one the project already uses, and Escape, Enter, and Tab do what they do in the nearest interface.
- **Focus.** It goes to the right place when something opens, and goes back when that closes or its control disappears. An update in the background never takes it.
- **Place and input.** A refresh, resize, or tab switch keeps the scroll position, the selection, and any text not yet sent.
- **Pointer.** A drag ends cleanly when the pointer leaves, and a click on one control doesn't also trigger another.
- **Fit.** Long text, many items, and a narrow window don't hide a control or push it out of reach. Colors come from the project's themes when it has them.
- **Words.** A label says what the control does, and an error says what happened and what to do next. The same thing has the same name everywhere.
- **Access.** A control with only an icon has a name a screen reader can read, and no meaning depends on color alone.
- **Consistency.** The change looks and acts like the nearest interface, unless the plan or a spec says otherwise.

These are the usual places to look, not a limit.

**Return only what the code proves.** You read code and never see the screen. Name the handler, style, or missing branch that causes the problem, and say what the person sees or can't do. Whether something looks crowded or feels slow needs a running app, so leave it out. `test-pull-request.md` checks that in a browser.

**Taste isn't a finding.** Don't return a different layout, color, or wording that you would have preferred. A finding breaks a rule above, a spec, or what the nearest interface already does.

**Read the `Out of scope` list before you write one up.** A deliberate deferral isn't a finding.

## What the other tasks own

- A state the code doesn't handle at all belongs to `functionality-gaps.md`. Yours is a state it handles but a person can't see, understand, or act on.
- An existing screen, command, or button that the change didn't reach belongs to `completeness.md`.
- How the interface code is organized belongs to `technical-debt.md`, and so do duplicated components and styles.
- Interface behavior the plan promises and the code doesn't deliver belongs to `plan-fidelity.md`. `commit` and `range` scopes don't run that task, so judge it on its own there.
- A screenshot that doesn't match the code belongs to `description-fidelity.md`.
- A secret shown on screen, or outside text shown as markup, belongs to `security.md`.
- Missing and weak tests belong to `technical-debt.md` and `test-quality.md`.
