# Test that a heading above the Setup level closes the Setup span

**Complexity: 1/10** — 0 added production lines in 0 edited production files, 2 requirements and 1 test scenario, no new units (p=2.61)

## Goal

Pin the already-implemented Setup closing rule on its missing side: a heading above the Setup level ends the Setup span, so a `Voice:` or `Model:` line in the following section is reported outside Setup instead of being silently read as an override. The existing same-or-higher case covers a deeper heading not closing and a same-level heading closing, but never a heading above the Setup level.

## Requirements

1. A heading above the Setup level, such as `# Appendix` after `## Setup`, closes the Setup span.
2. A labelled line after that heading is outside Setup: it is reported as a problem at its line and is not read as an override, while an override read before the closing heading remains.

## Design decisions

- Make no production change: `parseScript` already closes the span when `heading.level <= setupLevel`, so the fix is the missing test boundary that distinguishes `<=` from `===`.
- Add a separate case beside the existing same-or-higher case, titled for the above-level heading, so it fails independently if the closing comparison is narrowed to equality.
- The case reads `Voice: George` inside `## Setup`, then `# Appendix`, then `Model: m1`: the voice stays `George`, the model stays undefined, and the only problem is the Model line outside Setup at its line.
- Update `product/specs/demo-videos.md` to state the closing rule in user-visible terms; no help page or documentation tree changes, because no command, flag or key binding changes.

## Preserved behavior

1. A heading of the same level closes Setup, pinned by the existing test 'closes Setup at a heading of the same or higher level' in `scripts/demo-video/script.test.mjs`.
2. A deeper heading does not close Setup, pinned by the same existing test, where `Voice: George` after `### Detail` is still read.
3. Overrides are read together from inside Setup, pinned by the existing test 'reads voice and model together from the Setup span' in `scripts/demo-video/script.test.mjs`.
4. A labelled line outside any Setup span is reported at its line, pinned by the existing test 'flags a labelled line outside Setup as a problem' in `scripts/demo-video/script.test.mjs`.

## Assumptions

1. `scripts/demo-video/script.mjs:277` settles the closing comparison as `heading.level <= setupLevel`, so a level-1 heading after a level-2 Setup heading closes the span.
2. `product/plans/complete/demo-videos-from-prose-script-2-script-check.md:36` settles that "a later heading of the same or a higher level closes" the Setup span.
3. `scripts/demo-video/script.mjs:286` settles the outside-Setup problem wording as `` `${label}: line outside Setup` ``, reported at the labelled line.

## Existing functionality

1. `scripts/demo-video/script.mjs:277` closes the Setup span at a heading of the same or higher level; reuse it unchanged and pin it with the new case.
2. `scripts/demo-video/script.test.mjs:4` defines the `parse(...lines)` helper joining lines with `\n` before calling `parseScript`; reuse it for the new case.
3. `scripts/demo-video/script.test.mjs:229` holds the existing 'closes Setup at a heading of the same or higher level' case covering the deeper and same-level sides; add the above-level case beside it.

## Implementation steps

1. Add the above-level closing case named in Tests to `scripts/demo-video/script.test.mjs`, beside the existing same-or-higher case, leaving the parser untouched. Build command: `npm --silent run check:diff -- --quiet`.
2. Update `product/specs/demo-videos.md` with the Setup closing rule: a heading of the same or a higher level than Setup closes it, a deeper heading does not, and a labelled line after the closing heading is outside Setup. Build command: `npm --silent run check:diff -- --quiet`.

## Tests

- `scripts/demo-video/script.test.mjs`: 'closes Setup at a heading above the Setup level' parses `## Setup`, `Voice: George`, `# Appendix`, `Model: m1` and expects voice `George`, model undefined, and exactly one problem `{ line: 4, message: 'Model: line outside Setup' }` (requirements 1 and 2). Narrowing the parser comparison from `<=` to `===` must fail this case while passing the existing same-level case.

## Out of scope

- The other entries in `product/backlog/pull-request.md`, including the link-text, code-span and quote-marker entries.
- Any production change to `parseScript` or to how Setup spans, headings or labelled lines are classified.
- Help pages and the user and developer documentation trees: no command, flag or key binding changes, and neither tree is edited by this fix.

## Verification

1. Run `npm --silent run check:diff -- --quiet`.
2. In a scratch root under `temp/` holding `demos/example/script.md` with lines `## Setup`, `Voice: George`, `# Appendix`, `Model: m1` and a spoken passage line, run the demo-video check for `example` from the scratch root: expect a non-zero exit and a `script.md:4: Model: line outside Setup` problem. The change is incomplete if the Model line is read as the override or reported with no problem.
