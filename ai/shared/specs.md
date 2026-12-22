# Specs

Guidance extracted from duplicated blocks. Read it in full at the point of reference and apply the section named there in the calling task’s context.

## Risk scale

Score `Risk` from 1–10 as likelihood times blast radius. For a Problem Item, judge what happens if the problem is left. For a Change Item, judge what the change itself could break.

| Risk | Meaning |
|------|---------|
| **1–3** | Unlikely to bite, or bites harmlessly: a cosmetic glitch, an edge case behind a rarely-taken branch, something a test would catch first. |
| **4–7** | Plausible failure in normal use with real user-visible consequences — a broken interaction, a stale view, data that has to be re-entered — but recoverable and contained to one area. |
| **8–10** | Likely, or catastrophic when it happens: data loss, silent corruption, a security or sandbox weakness, or a failure that takes out a core path for every user. |

"Low risk" is not a risk. If you genuinely see none, the risks paragraph says what would make it visible if you were wrong.

## Complexity scale

Score `Complexity` from 1–10 by the size and difficulty of the change:

| Complexity | Meaning |
|------------|---------|
| **1–3** | A localized change to a file or two, with existing tests covering the behavior that must not move. |
| **4–7** | A change across several files or a shared contract that an agent can still finish and verify in one sitting. |
| **8–10** | Significant new architecture, or a rewrite across many files. This is too large for one entry, so propose the first safe increment instead. |
