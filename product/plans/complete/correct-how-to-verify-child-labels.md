# Correct How to verify child labels B/D/E/C

**Complexity: 1/10** — 0 production lines added, 0 production files edited, 4 requirements, 1 scenario (p=2.97)

## Goal

Make pull request 2536's How to verify Setup and steps 1-9 followable as written. Today those steps tell the tester to have A launch children B and D and B launch C through the MCP harness tool, then address B, C, D and E by label, but a delegated launch has no label input and the children arrive with auto-generated labels such as opencode-<hex>. A tester following the text literally stalls looking for tabs that never exist.

## Requirements

1. The corrected Setup launches three background children of A through the MCP harness tool without asking for them to be labelled, keeps each child running, has the first child launch one grandchild, and defines the first, second and third child by their order in A's nested strip and the Ctrl+G list and the grandchild as the sole child entry in the first child's strip, noting the label actually shown for each.
2. Corrected steps 1-6 address each child only as the first, second or third entry in its parent's strip, as the grandchild in the first child's strip, or by the picker label actually shown, and expect no tab labelled B, C, D or E.
3. Corrected steps 7-9 address each child by strip order or by the discovered label actually shown, including `tab move` and `tab pane` naming that discovered label, and say how to re-establish the children that step 6 closes before steps 7-9 use them again.
4. Every other paragraph of the pull request description and the pull request title stay unchanged, the corrected paragraphs carry no change-set statistics and no commit SHAs, the resolved backlog entry is removed, this plan is promoted to complete, and the description correction is applied with `gh pr edit --body-file` after the plan and backlog change is pushed to the same head branch.

## Design decisions

- Define children by discovery, once in the Setup, rather than renaming B, D, E and C to new fixed letters, because no fixed label can be assigned at launch.
- Keep A as a shorthand the tester applies to the root harness tab opened in the Setup, whatever label that tab shows, and describe the main strip and parent entries by the labels actually shown.
- Map the original roles onto discovery order: B becomes the first child, D the second child, E the third child, and C the grandchild under the first child.
- Re-establish closed children inside steps 7 and 9 by launching replacements and rediscovering labels in strip order, so the sequential steps do not depend on tabs step 6 closed.
- Correct only the Setup and steps 1-9 paragraphs named by the backlog entry, leaving every other paragraph byte-for-byte as written.

## Preserved behavior

None found

## Assumptions

1. `src/mcp/tools.ts:80` defines `harnessInputSchema` with launch fields `harness`, `context`, `command`, `model`, `effort`, `memoryId`, `timeoutMs`, `requestId` and `events` and no label field, so wording in a launch prompt cannot name the child tab.
2. `web/src/harness/nested-strip-entries.ts:44` defines `nestedStripEntries`, which returns the immediate parent separately and then the displayed tab's direct children in tab order, so strip order is a discoverable way to identify each child.
3. `product/backlog/pull-request.md:13` records that in the observed run the children arrived labelled opencode-31e5a49cb83c, opencode-069c91823bb2 and opencode-30a6c724dc25 and the grandchild as opencode-f341f45586a3, never B, D, E or C.

## Existing functionality

1. `src/mcp/tools.ts:80` `harnessInputSchema` shows the launch inputs that exist today; reuse its field list to state accurately that no label can be supplied.
2. `web/src/harness/nested-strip-entries.ts:44` `nestedStripEntries` supplies the parent-first, then direct-children order that the corrected Setup uses to define first, second and third child and grandchild.
3. `gh pr view 2536 --json body` and `gh pr edit 2536 --body-file` are the existing way to read the live description and replace it wholesale while preserving untouched paragraphs byte-for-byte in the replacement file.

## Implementation steps

1. Draft the corrected Setup and steps 1-9 text against the current pull request body. The Setup asks A to launch three background children with no label request, asks the first child in A's strip to launch one grandchild, and defines first, second and third child and grandchild by strip and Ctrl+G discovery with their labels as shown. Steps 1-6 then use only those discovery names or discovered picker labels. Steps 7-9 use the same names, `tab move` and `tab pane` name a discovered label, and step 7 and step 9 first say to launch replacements for any child step 6 closed and to rediscover labels in strip order. Verify this step with `$janissary/scripts/run.mjs check-diff`.
2. Save the current pull request body, write the full revised body with only the Setup and steps 1-9 paragraphs changed to `./temp/pr-body.md`, and compare it with the saved original so every other paragraph and the title are unchanged and the corrected paragraphs contain no change-set statistics or commit SHAs. This step changes no repository file, so the comparison is against the saved body text. Verify this step with `$janissary/scripts/run.mjs check-diff`.
3. Remove the resolved entry whole from `product/backlog/pull-request.md`, restoring the master comment-and-heading skeleton when empty, and promote this plan from ready to complete. Verify this step with `$janissary/scripts/run.mjs check-diff`, and also run `npm --silent run check:diff -- --quiet` after the changes as the work-pull-request-issue task requires.
4. Commit and push the plan and backlog change to `feature/tabs-should-support-nesting`, then apply the description correction with `gh pr edit 2536 --body-file ./temp/pr-body.md` and confirm the pull request is still open with its head matching the pushed commit. Verify this step with `$janissary/scripts/run.mjs check-diff` before committing.

## Tests

Documentation-only change with no code changes, so there are no new automated tests. Verify the documents by reading them: the corrected Setup and steps 1-9, the plan, and the backlog file. The regression check is a textual walk, and a fresh scratch run following only the corrected text where the environment supports it, confirming every named child can be found in the strip or the Ctrl+G picker by the words the step uses and that no step expects a tab labelled B, C, D or E from a delegated launch.

## Out of scope

- Changing the `harness` tool, adding a label input, or changing how delegated child tabs are labelled.
- Correcting steps 10-15 or any other pull request description paragraph outside the Setup and steps 1-9 named by the backlog entry.
- Any application code, spec, help or test change, because no behaviour changes.

## Verification

Run `$janissary/scripts/run.mjs check-diff` and `npm --silent run check:diff -- --quiet`. Then read `./temp/pr-body.md` alongside the saved original body: confirm only the Setup and steps 1-9 paragraphs differ, the title is untouched, and the corrected paragraphs contain no change-set statistics or commit SHAs. Walk the corrected text step by step and confirm each child is identified by strip order in its parent's strip or by a discovered picker label, that `tab move` and `tab pane` name a discovered label, and that steps 7 and 9 re-establish closed children before using them. An incomplete edit shows up as a remaining instruction to find a delegated child by the label B, C, D or E, a changed paragraph outside the named scope, or a child that cannot be found by the words its step uses.
