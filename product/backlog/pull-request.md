<!-- This file is for maintaining work items tied to a pull request and lives on a pull request's own branch while that pull request is open. It should be empty on master, holding no more than this comment and the heading. Accepts Problem Items, Change Items, and Work Items; format: ai/guidelines/backlog.md. -->

# pull-request

* No caption case splits at punctuation followed by a non-space, rounds a fractional cue boundary, or reaches a minute or hour timestamp.
Severity: 3/10, Risk: 2/10
This misses *Covers boundaries*: `splitSentences` in `scripts/demo-video/captions.mjs` suppresses a split when the character after `.`, `!` or `?` is not whitespace (separately from the decimal-point digit exception), and `formatTimestamp` rounds fractional milliseconds and computes minute and hour fields. In `scripts/demo-video/captions.test.mjs` the decimal case (`Pi is 3.5 today.`) pins the digit exception, every other sentence boundary is punctuation followed by a space or end of text, every cue time is a whole number of milliseconds below four seconds chosen to divide evenly, and the proportional boundaries are exact. No case uses `Hello.World` or an abbreviation such as `Use e.g. this.` (promised: one caption for the former; `Use e.g.` then `this.` for the latter), a boundary like 666.67 ms (promised: rounded to 667), or a cue at or past 60 seconds (promised: minute and hour fields). Splitting at every punctuation mark, truncating timestamps, or always printing zero minutes passes every case.
Real narration contains abbreviations and runs for minutes, so captions would fragment at abbreviations, drift by truncation at fractional boundaries, and misstate every timestamp after the first minute of a take.

