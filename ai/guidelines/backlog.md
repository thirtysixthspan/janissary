# Backlog entries

Backlog files live under `product/backlog/` (see [Plan storage](product-management.md#plan-storage)). An entry is a top-level bullet in one of them, and every entry is one of the [item types](#item-types) below. Each backlog file's header names the types it accepts and points here for the format. A task that writes entries owns its template, scales, and worked example; this guideline owns the shared shape they all follow. Where a task's own playbook says otherwise, such as a workflow that integrates a queue in place or moves an entry between sections, the playbook wins.

## Common rules

- **One entry, one bullet.** An entry begins at its top-level bullet and runs through its last paragraph, to the next top-level bullet, the next `##` heading, or the end of the file. Never split one entry across bullets or merge two into one.
- **The lead bullet is the entry's identity.** A reader scans it, and other tasks quote it when they list, defer, dedupe, or resolve the item, so it must stand on its own without the paragraphs beneath it.
- **Respect the file's sections.** Entries sit under the file's own status headings (`## ready`, `## development`, `## deferred`, `## declined`). Append to the section your task names and never move, reorder, or reword another section or entry.
- **Append, don't reshuffle.** Add new entries at the end of the section your task names, and leave entries you are not working on byte for byte as they were. A task that re-verifies its own entries may update them in place, but it never reorders or rewords someone else's.
- **One blank line inside, two between.** Separate an entry's own parts with one blank line, and separate one entry from the next with two, so the boundary between entries is wider than the gaps inside them.
- **No decoration.** No IDs, tables, per-entry headings, or timestamps unless the entry's own template names them. Labels are plain text, never bold.
- **Paths, not line numbers.** Reference files by path, never by line number, unless the task's own template asks for one: files move, the facts do not.
- **Never migrate an existing entry.** Entries written to an older shape stay exactly as written; a new format applies to what you add, not to what is already there.

## Item types

Every entry is one of these four types. A backlog accepts only the types its header names. A human may write just the summary bullet; an agent must write every field its type names, including each score and each paragraph.

### Question Item

Accepted by `research.md`.

```
* <question, one sentence>
<context associated with the question, one paragraph>
```

The bullet carries the question itself, because the queue selects and matches on it, and the context says what prompted the question and what a good answer would settle.

### Problem Item

Accepted by `bugs.md`, `issues.md`, and `pull-request.md`.

```
* <description of the problem, one sentence>
Severity: <N>/10, Risk: <N>/10
<evidence of the problem, one paragraph>
<associated risks, one paragraph>
```

`Severity` measures what the problem costs today and `Risk` how likely it is to bite if it is left, both on the 1–10 scales the writing task defines. The evidence paragraph states what *is*, not what should be done about it, and the risks paragraph says what happens if nothing is done.

A task may expand this into the five-part [structured entry](#structured-entries) below, which splits `Risk` into `Existing Risk` and `Proposal Risk` and adds a `Proposal` paragraph.

### Change Item

Accepted by `features.md`, `issues.md`, `technical-debt.md`, and `pull-request.md`.

```
* <one sentence description of the change>
Complexity: <N>/10, Risk: <N>/10
<detailed change plan, one paragraph>
<reason for change, one paragraph>
<associated change risks, one paragraph>
```

`Complexity` rates the change's size and difficulty and `Risk` what it could break, both on the writing task's scales. The plan says what changes where, the reason says why it is worth doing, and the risks say what the change itself could leave behind. A structured entry labeled `Existing Debt` is this type's five-part form.

### Work Item

Accepted by `chores.md`, `pull-request.md`, and `documentation.md`.

```
* <one sentence description of the work>
Complexity: <N>/10
<detailed work plan, one paragraph>
```

`Complexity` rates the work on the writing task's scale. The plan names the files or areas and what changes in each. A scored queue bullet, such as the documentation backlog's `* <area-id> (<N>/10) — ...`, is this type's short form.

## Structured entries

The five-part layout for a scored finding: a reproduced bug, a piece of technical debt, or a pull-request review or test finding. It is a Problem Item when the first label is `Existing Bug` or `Existing Issue`, and a Change Item when it is `Existing Debt`. It has exactly five parts, in this order and no others:

```
* <one sentence, glanceable>

Existing <Subject>: <one sentence> Severity: <N>/10

Existing Risk: <N>/10 - <one sentence>

Proposal Risk: <N>/10 - <one sentence>

Proposal: <the detailed plan or evidence, one paragraph>
```

- **The first label names the subject.** `<Subject>` is `Debt` for technical debt, `Bug` for a reproduced bug, and `Issue` for a pull-request finding. Nothing else about the shape changes between them.
- **The summary bullet** is one sentence written as a change, not a complaint. It carries no label and no paths; the scope belongs in words and the file references belong in `Proposal`.
- **The existing paragraph** states what *is* today, not what should be done about it, and ends with a trailing `Severity: <N>/10` after its full stop. The task owns the scale that number comes from.
- **Both risk paragraphs** score on one scale, likelihood times blast radius: `Existing Risk` for the code as it stands and `Proposal Risk` for it once the work lands. Each stands on its own for a reader who has not reached `Proposal`.
- **`Proposal`** is the only long part: the plan, or the evidence and the fix, written for an agent opening the entry cold.
- A task may add rules for its own layout, such as the exact per-part content, the scales, or a required opening sentence in `Proposal`, but it keeps these five parts and their order.

## Single-bullet entries

The layout for a researched candidate whose only score is a severity. It is one `*` bullet holding one paragraph: the concrete evidence, the blast radius, the trigger sentence naming the playbook or task that resolves it, and a closing severity marker in the form the task's scale defines, for example `Severity: **medium**.`. There are no labels and no extra paragraphs.

## Prose entries

The layout for ideas and feature requests: one `*` bullet holding one or more paragraphs of free-form prose that describe the idea, where it came from, and why it matters. There are no labels and no scores unless the file's existing style already uses them.

## Queue entries

The layout for a work queue, such as `research.md`, `issues.md`, or `documentation.md`: one top-level bullet under a status heading, holding the item's text. Keep the queue's own marker when its reader accepts more than one (`-`, `*`, or `+`). A queue that ranks its items may carry a score instead of a severity, in parentheses directly after a stable ID, for example `* ssh-tab (9/10) — ...`.

## Entries already in a file

Older entries may predate every type and layout above: a single prose paragraph in a bugs or technical-debt file, a one-line note with a handwritten score, a bullet whose shape nothing else uses. Read them as written and identify them by their first line. Never reformat, reword, or migrate one while doing other work.
