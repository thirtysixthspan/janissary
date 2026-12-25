# Add link-text flattening cases to the demo script passage tests

**Complexity: 1/10** — 0 added production lines and 0 production files edited, 4 requirements and 5 scenarios (p=3.37)

## Goal

Close the recorded pull-request backlog entry stating that no passage case puts emphasis, code, an escape, or nested brackets inside link text. The parser already flattens link text through a path that existing plain-text link cases never discriminate, so a wrong implementation that returned link text unchanged or closed it at the first bracket would pass every case. This fix adds discriminating passage cases for each of those shapes and records the resulting spoken-text behaviour in the demo-videos spec.

## Requirements

1. Emphasis inside link text flattens to its plain contents in spoken passage text: `*`, `**` and `~~` markers inside a link's text are removed keeping the inner words, and the destination is still collected. (Backlog entry: "No passage case puts emphasis, code, an escape, or nested brackets inside link text, so the link-text flattening path is never discriminated.")
2. A code span inside link text flattens to its inner text without backticks, as when a link's text is a filename in backticks, and the destination is still collected.
3. An escaped character inside link text flattens to the literal punctuation, and an escaped closing bracket does not end the link text early, so the destination after the real closing bracket is collected.
4. Nested brackets and a closing bracket inside a code span within link text do not end the link text early; the link ends at its matching closing bracket and its destination is collected.

## Design decisions

- Add the new cases to `scripts/demo-video/script.test.mjs` beside the existing flattening cases, asserting both the flattened passage text and the collected link destinations, because returning link inner text unchanged or closing at the first `]` must fail at least one case per requirement.
- Make no production change unless a new case reveals the parser already behaves wrongly; if it does, update this plan first before expanding scope.
- Update `product/specs/demo-videos.md` with the spoken-text behaviour the new cases pin, because the fix makes that behaviour explicit even though the parser code does not change.

## Preserved behavior

1. Plain link and image text still flattens through the passage and collects its destinations, guarded by the existing 'flattens emphasis code links and images in passage text' test; the regression it must never allow is plain link text or an image's alt text changing or a destination going missing.
2. Markup inside a code span in ordinary passage text still stays literal and uncollected, guarded by the existing 'keeps markup inside a code span literal and uncollected' test; the regression it must never allow is a hold or link being recognised inside a code span.

## Assumptions

1. Link inner text is flattened by the same inline flattener as passage text: `scripts/demo-video/script.mjs:200` "buffer += flattenInline(parsed.inner)".
2. Link text ends are found with nesting, escape and code-span awareness: `scripts/demo-video/script.mjs:71` "function linkTextClose(text, bracketIndex)".

## Existing functionality

1. `scripts/demo-video/script.mjs:35` `flattenInline` removes `*` and `~~` markers, unwraps code spans to their inner text, and turns a backslash before punctuation into that punctuation literal; `scanLine` calls it only on link inner text at `scripts/demo-video/script.mjs:200`, which is the path the new cases discriminate.
2. `scripts/demo-video/script.mjs:71` `linkTextClose` tracks bracket depth and skips escaped punctuation and code spans while finding the end of link text, which is the early-close behaviour requirements 3 and 4 pin.
3. `scripts/demo-video/script.test.mjs:160` 'flattens emphasis code links and images in passage text' is the neighbouring flattening case whose plain `linked`, `alt words` and `x` link texts the new cases extend rather than replace.

## Implementation steps

1. Add passage cases to `scripts/demo-video/script.test.mjs` for emphasis inside link text, a code-span filename inside link text, an escaped bracket and escaped emphasis markers inside link text, a bracket inside a code span inside link text, and nested brackets inside link text, each asserting the flattened passage text and the collected destinations. Build command: `$janissary/scripts/run.mjs check-diff`.
2. Add one paragraph to `product/specs/demo-videos.md` stating that a link in spoken passage text is spoken as its flattened text, so emphasis, code spans and escapes inside link text contribute their plain contents and a nested, escaped or code-spanned bracket does not end the link early. Build command: `$janissary/scripts/run.mjs check-diff`.

## Tests

- `scripts/demo-video/script.test.mjs`: emphasis (`**`, `*`, `~~`) inside link text flattens to plain words with the destination collected (requirement 1, *Rejects a wrong implementation*); a code-span filename as link text flattens without backticks (requirement 2); an escaped `]` and escaped `*` inside link text flatten to the literal characters with the destination collected (requirement 3, *Covers boundaries* on both sides of the closing bracket); a `]` inside a code span inside link text does not close the link (requirement 4); nested `[inner]` brackets inside link text do not close the link and stay in the spoken text (requirement 4, *Covers boundaries*).

## Out of scope

- The other recorded pull-request backlog entries (double-backtick code spans and a quote marker with no following space) stay in `product/backlog/pull-request.md` untouched.
- User and developer documentation under `documentation/` and in-app help: no command, flag or key binding changes, and documentation is owned by `update-documentation.md`.
- Any production change to the parser, unless a new case first proves the current behaviour wrong, in which case this plan is updated before that work starts.

## Verification

1. Run `$janissary/scripts/run.mjs check-diff`.
2. Manual check: temporarily mutate the link-text flattening in a scratch copy so link inner text is returned unchanged, and confirm the new emphasis, code and escape cases fail while the older plain-text link cases still pass; restore the file and confirm `check-diff` is green again. The change is incomplete if any new case passes under that mutation or if a nested-bracket case collects no destination.
