<!-- This file is for maintaining work items tied to a pull request and lives on a pull request's own branch while that pull request is open. It should be empty on master, holding no more than this comment and the heading. Accepts Problem Items, Change Items, and Work Items; format: ai/guidelines/backlog.md. -->

# pull-request

* No underscore case puts a digit beside an intraword underscore, so the digit side of the word-character rule is never discriminated.
Severity: 2/10, Risk: 1/10
This misses *Covers boundaries*: `underscoreRun` in `scripts/demo-video/script.mjs` keeps an underscore run literal when it sits between word characters, tested against `/[\p{L}\p{N}_]/u` on both sides. In `scripts/demo-video/script.test.mjs`, 'flattens underscore emphasis in passage text but keeps intraword underscores' keeps the underscores in `snake_case_file.md` (letters on both sides) while stripping `_gently_` and `__boldly__`, and 'flattens underscore emphasis inside link text' covers link text; no case places a digit beside an intraword underscore, such as `notes_2024.md` or `2024_notes` in spoken text, whose promised result is the underscore kept in the flattened text. Dropping digit handling from the word-character class passes every case.
A demo script naming a dated or numbered file would have its underscore stripped from the spoken and captioned text, mangling the file name the narration speaks.

