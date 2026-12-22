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

```
* <description of the problem, one sentence>
Severity: <N>/10, Risk: <N>/10
<evidence of the problem, one paragraph>
<associated risks, one paragraph>
```

`Severity` measures what the problem costs today and `Risk` how likely it is to bite if it is left, both on the 1–10 scales the writing task defines. The evidence paragraph states what *is*, not what should be done about it, and the risks paragraph says what happens if nothing is done.

### Change Item

```
* <one sentence description of the change>
Complexity: <N>/10, Risk: <N>/10
<detailed change plan, one paragraph>
<reason for change, one paragraph>
<associated change risks, one paragraph>
```

`Complexity` rates the change's size and difficulty and `Risk` what it could break, both on the writing task's scales. The plan says what changes where, the reason says why it is worth doing, and the risks say what the change itself could leave behind. An entry whose first label is `Existing Debt`, as the technical-debt tasks write it, is this type's five-part form.

### Work Item

```
* <one sentence description of the work>
Complexity: <N>/10
<detailed work plan, one paragraph>
```

`Complexity` rates the work on the writing task's scale. The plan names the files or areas and what changes in each. A scored queue bullet, such as the documentation backlog's `* <area-id> (<N>/10) — ...`, is this type's short form.

