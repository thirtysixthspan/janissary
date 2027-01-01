# technical-debt

<!-- Accepts Change Items. Format: ai/guidelines/backlog.md -->

## ready

## development

* Give plain output and automatically linked Markdown references the same editor destination when a column is present.
Complexity: 4/10, Risk: 3/10
In `web/src/shared/transcript/file-link.ts` derive the editor target from the path and line already parsed by `fileLineSegments`. Use that target for `linkifyMarkdown` and for the click in `renderFileLinkSegments` in `web/src/shared/transcript/file-link-render.tsx`. Keep the full reference visible. The Markdown branch in `web/src/shared/transcript/transcript-line.tsx` delegates to `openTranscriptLink` in `web/src/shared/transcript/open-link.ts`, which accepts a single line suffix. Update the column case in `web/src/shared/transcript/file-link.test.tsx`, add a click check in `web/src/shared/transcript/transcript-line.test.tsx` and run `web/src/shared/transcript/open-link.test.ts` for URL precedence. Clarify the behavior in `product/specs/transcript.md`, `product/specs/markdown-rendering.md` and `documentation/user-documentation/advanced-agents/markdown-rendering.md`.
Plain output already sends the path and line to the editor. Markdown uses the display text as its destination, so a compiler reference like src/app.ts:10:5 produces a link the click handler refuses. The existing tests stop at the generated Markdown and miss the broken click.
A change to the destination could strip part of a path or change a URL. Keep the routing guard and URL handling intact. Explicit Markdown destinations and links inside code spans still depend on the Markdown renderer.


* Share positive decimal validation between tab positions and layout pixel dimensions.
Complexity: 4/10, Risk: 2/10
Use `positiveInteger` from `src/positive-integer.ts` in `parseMove` in `src/commands/parse/tab.ts` and for window and sidebar sizes in `src/commands/parse/layout.ts`. Keep the percentage bounds local because reporting accepts zero. The command handlers in `src/commands/tab.ts` and `src/commands/layout.ts` consume these results. Run `src/positive-integer.test.ts`, both parser suites in `src/commands/parse/` and both command suites in `src/commands/`. Cover leading zeros and the safe integer boundary at the parser entry points, where the tests currently leave gaps.
The two parsers each repeat the shared decimal and safe integer checks. A correction to the common rule would leave these commands behind, and the layout parser currently mixes the pixel rule with percentage validation.
Applying the positive rule to reporting percentages would reject zero. The existing reporting test covers this, and the command-specific range checks still need their own tests.

## deferred


## declined
