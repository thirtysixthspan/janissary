<!-- This file is for maintaining work items tied to a pull request and lives on a pull request's own branch while that pull request is open. It should be empty on master, holding no more than this comment and the heading. -->

# pull-request

* Correct the technical debt where the combining-mark identifier test relies on an invisible decomposed character in its source.

Existing Issue: The test named "keeps a combining mark inside its run" in `src/memory/identifiers.test.ts` spells its input with a literal U+0301 that the source shows as a plain `café`, so it reads as a duplicate of the precomposed accented-letter case two tests above. Severity: 2/10

Existing Risk: 3/10 - An editor or formatter that normalises the file to precomposed form silently turns this test into a copy of the accented-letter case, and the `\p{M}` class in the run pattern then has no coverage with no failure to show it.

Proposal Risk: 1/10 - An explicit escape keeps the decomposed input visible in the source and stable under normalisation, though a reader still has to know what the escape means.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2291 "spell the combining-mark identifier test's input with an explicit escape". In `src/memory/identifiers.test.ts`, change the input and expected string of the test named "keeps a combining mark inside its run" to `'café'`, so the source shows a plain `e` followed by the combining acute accent, and leave the precomposed `'café'` expectations in the accented-letter test unchanged. Confirm by reading `IDENTIFIER_RUN` in `src/memory/identifiers.ts` that its `\p{M}` class keeps the mark inside the run, which is the behavior this test guards. No other file changes.
