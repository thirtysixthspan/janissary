# Backlog entries

Backlog files live under `product/backlog/` (see [Plan storage](product-management.md#plan-storage)). An entry is a top-level bullet in one of them, and the rules below apply whatever its flavor. A task that writes entries owns its template, scales, and worked example; this guideline owns the shared shape they all follow. Where a task's own playbook says otherwise, such as a workflow that integrates a queue in place or moves an entry between sections, the playbook wins.

## Common rules

- **One entry, one bullet.** An entry begins at its top-level bullet and runs through its last paragraph, to the next top-level bullet, the next `##` heading, or the end of the file. Never split one entry across bullets or merge two into one.
- **The lead bullet is the entry's identity.** A reader scans it, and other tasks quote it when they list, defer, dedupe, or resolve the item, so it must stand on its own without the paragraphs beneath it.
- **Respect the file's sections.** Entries sit under the file's own status headings (`## ready`, `## development`, `## deferred`, `## declined`). Append to the section your task names and never move, reorder, or reword another section or entry.
- **Append, don't reshuffle.** Add new entries at the end of the section your task names, and leave entries you are not working on byte for byte as they were. A task that re-verifies its own entries may update them in place, but it never reorders or rewords someone else's.
- **One blank line inside, two between.** Separate an entry's own parts with one blank line, and separate one entry from the next with two, so the boundary between entries is wider than the gaps inside them.
- **No decoration.** No IDs, tables, per-entry headings, or timestamps unless the flavor's own template names them. Labels are plain text, never bold.
- **Paths, not line numbers.** Reference files by path, never by line number, unless the task's own template asks for one: files move, the facts do not.
- **Never migrate an existing entry.** Entries written to an older shape stay exactly as written; a new format applies to what you add, not to what is already there.

## Structured entries

The flavor for a scored finding: a reproduced bug, a piece of technical debt, or a pull-request review or test finding. It has exactly five parts, in this order and no others:

```
* <one sentence, glanceable>

Existing <Subject>: <one sentence> Severity: <N>/10

Existing Risk: <N>/10 - <one sentence>

Proposal Risk: <N>/10 - <one sentence>

Proposal: <the detailed plan or evidence, one paragraph>
```

- **The first label names the flavor.** `<Subject>` is `Debt` for technical debt, `Bug` for a reproduced bug, and `Issue` for a pull-request finding. Nothing else about the shape changes between them.
- **The summary bullet** is one sentence written as a change, not a complaint. It carries no label and no paths; the scope belongs in words and the file references belong in `Proposal`.
- **The existing paragraph** states what *is* today, not what should be done about it, and ends with a trailing `Severity: <N>/10` after its full stop. The task owns the scale that number comes from.
- **Both risk paragraphs** score on one scale, likelihood times blast radius: `Existing Risk` for the code as it stands and `Proposal Risk` for it once the work lands. Each stands on its own for a reader who has not reached `Proposal`.
- **`Proposal`** is the only long part: the plan, or the evidence and the fix, written for an agent opening the entry cold.
- A task may add rules for its own flavor, such as the exact per-part content, the scales, or a required opening sentence in `Proposal`, but it keeps these five parts and their order.

## Single-bullet entries

The flavor for a researched candidate whose only score is a severity. It is one `*` bullet holding one paragraph: the concrete evidence, the blast radius, the trigger sentence naming the playbook or task that resolves it, and a closing severity marker in the form the task's scale defines, for example `Severity: **medium**.`. There are no labels and no extra paragraphs.

## Prose entries

The flavor for ideas and feature requests: one `*` bullet holding one or more paragraphs of free-form prose that describe the idea, where it came from, and why it matters. There are no labels and no scores unless the file's existing style already uses them.

## Queue entries

The flavor for a work queue, such as `research.md`, `issues.md`, or `documentation.md`: one top-level bullet under a status heading, holding the item's text. Keep the queue's own marker when its reader accepts more than one (`-`, `*`, or `+`). A queue that ranks its items may carry a score instead of a severity, in parentheses directly after a stable ID, for example `* ssh-tab (9/10) — ...`.

## Entries already in a file

Older entries may predate every flavor above: a single prose paragraph in a bugs or technical-debt file, a one-line note with a handwritten score, a bullet whose shape nothing else uses. Read them as written and identify them by their first line. Never reformat, reword, or migrate one while doing other work.
