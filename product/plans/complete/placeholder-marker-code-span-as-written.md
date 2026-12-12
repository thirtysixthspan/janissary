# Report placeholder markers containing code spans as written

**Complexity: 2/10** — ~5 added production lines, 1 file edited, 5 requirements, 4 scenarios (p=4.12)

## Goal

A placeholder marker that contains an inline code span must be reported with the marker text exactly as written in the file, not with the code span blanked to spaces. The rule already finds such a marker at the correct position by scanning the code-masked copy; only the text carried in the violation message is wrong. Slicing that message from the original text at the masked offsets preserves detection and positions while making the report identify the exact insertion the maintainer must fix.

## Requirements

1. A bracketed marker containing an inline code span, such as `[INSERT \`name\`]`, is reported at line 1, column 1 with the message `Unresolved placeholder: [INSERT \`name\`]`, carrying the code span as written.
2. A template marker containing an inline code span, such as `{{\`name\`}}`, is reported at line 1, column 1 with the message `Unresolved placeholder: {{\`name\`}}`, carrying the code span as written.
3. A closing bracket inside a code span does not end the marker: `[INSERT \`]\` name]` is reported whole, at line 1, column 1, as `[INSERT \`]\` name]`.
4. Detection and positions are unchanged: scanning and outer-marker end-finding still run on the code-masked text, separate markers inside code fences and code spans are still not reported, and the word forms are still reported without a trailing colon.
5. The existing fixture expectations through the registry in the same test file pass unchanged.

## Design decisions

- Keep scanning the masked text from `maskCode(file.text)` and computing positions from it as today, because masking preserves offsets and newlines and a closer inside a code span must stay invisible when the outer end is found (`agent-lint/src/rules/placeholder-marker.ts:98` `const text = maskCode(file.text)`).
- Slice the emitted marker text from the original `file.text` between the detected start and end offsets instead of from the masked copy, for bracketed and template markers and, for consistency, for the colon and uppercase word forms whose detected letters are unmasked in either copy.
- Change no code in `agent-lint/src/markdown/mask-code.ts`: it already blanks code spans and fenced blocks to spaces while preserving offsets and newlines (`agent-lint/src/markdown/mask-code.ts:168` `export function maskCode`, `:6` `function blankRange`).

## Preserved behavior

1. A marker lying inside a code span or fenced block is still not reported, because scanning still runs on the masked text. Regression never allowed: a marker inside code being reported. Pinning test: `agent-lint/src/rules/placeholder-marker.test.ts` "does not report an inserting form, an unclosed insertion, an empty template, or markers in code".
2. A closing bracket inside a code span still does not end a bracketed marker, and a template closer inside a code span likewise stays invisible, because the outer end is still found on the masked text. Regression never allowed: `[INSERT \`]\` name]` being reported as `[INSERT \`]` or as two markers. Pinning test: the new direct check in Requirement 3 in `agent-lint/src/rules/placeholder-marker.test.ts`.
3. Only the outer marker is reported once when a marker word lies inside a bracketed or template marker. Regression never allowed: reporting the inner word as well. Pinning test: `agent-lint/src/rules/placeholder-marker.test.ts` "reports only the outer marker when a word lies inside a bracketed or template marker".

## Assumptions

1. The rule scans `maskCode(file.text)` once and reports through `positionAt` on the masked text: `agent-lint/src/rules/placeholder-marker.ts:99` `const text = maskCode(file.text)`, `:101` `const { line, column } = positionAt(text, start)`.
2. `maskCode` preserves offsets and newlines while blanking fenced blocks and code spans: `agent-lint/src/markdown/mask-code.ts:168` `export function maskCode`, `:147` `function maskCodeSpans`.
3. `positionAt` converts an offset in a text to its 1-based line and column: `agent-lint/src/markdown/position.ts:1` `export function positionAt`.

## Existing functionality

1. Code masking with offset preservation: `agent-lint/src/markdown/mask-code.ts:168` `export function maskCode`, reused unchanged for scanning and end-finding.
2. Offset-to-position conversion: `agent-lint/src/markdown/position.ts:1` `export function positionAt`, reused unchanged on the masked text.
3. The direct-check test helper `runRuleDirectly` in `agent-lint/src/rules/placeholder-marker.test.ts:58`, reused for the new verbatim checks without new test infrastructure.

## Implementation steps

1. In `agent-lint/src/rules/placeholder-marker.ts`, make the internal `emit` helper take the detected end offset and slice the marker from the original `file.text` between start and end, while detection, end-finding, and positions stay on the masked text. Update its three call sites for the bracketed/template, colon-word, and uppercase-word forms accordingly. Build command: `$janissary/scripts/run.mjs check-diff`, plus `npm --prefix agent-lint run typecheck`, `npm --prefix agent-lint run lint`, and `npm --prefix agent-lint run test`, each proving this step green.
2. In `agent-lint/src/rules/placeholder-marker.test.ts`, add direct checks for the three cases in Requirements 1 to 3 using the existing `runRuleDirectly` helper, leaving the fixture expectations unchanged. Build command: `$janissary/scripts/run.mjs check-diff`, plus `npm --prefix agent-lint run test`.
3. Confirm `product/specs/agent-lint.md` and `agent-lint/README.md` already state that the reported marker is as written, and change neither if they do. Build command: `$janissary/scripts/run.mjs check-diff`.

## Tests

- `agent-lint/src/rules/placeholder-marker.test.ts`: a direct check that `[INSERT \`name\`]` is reported verbatim at column 1 (Requirement 1); a direct check that `{{\`name\`}}` is reported verbatim at column 1 (Requirement 2); a direct check that `[INSERT \`]\` name]` is reported whole (Requirement 3); and the existing fixture expectations through the registry, unchanged (Requirement 5 and Preserved behavior 1 and 3).

## Out of scope

- Any change to `agent-lint/src/markdown/mask-code.ts`.
- Any change to detection, marker forms, precedence, or reported positions.
- Any change to `product/specs/agent-lint.md` or `agent-lint/README.md`, which already describe the marker as written.
- Documentation under `documentation/user-documentation/` or `documentation/developer-documentation/`, which is owned by `update-documentation.md`.

## Verification

1. `$janissary/scripts/run.mjs check-diff` passes quietly, and so do `npm --prefix agent-lint run typecheck`, `npm --prefix agent-lint run lint`, and `npm --prefix agent-lint run test`, because the root check-diff does not cover the `agent-lint/` package.
2. Manual check: run the rule directly on `[INSERT \`name\`]` and on `[INSERT \`]\` name]`. Expect one report each, at column 1, with the marker spelled exactly as written, backticks included. A failure shows the code span replaced by spaces, or the marker ending at the bracket inside the span.
