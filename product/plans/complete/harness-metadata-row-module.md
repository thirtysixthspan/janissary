# Decide what the harness metadata row says in a plain module
**Complexity: 5/10** — About 45 added lines across 2 production files, 6 requirements and 17 test scenarios (p=5.368).

## Goal

The harness metadata row works out its own wording inside its markup, and the test for whether a tab has a workspace is written once there and once in the tab that draws it. Move those decisions into one plain module so each rule can be tested by itself and the row and the tab can't disagree about a workspace. Nothing the user sees changes.

## Requirements

1. “takes the workspace name out of the displayed path”: `$workspace/<name>` gives the name with nothing left to show, and `$workspace/<name>/<rest>` gives the name and the rest.
2. “A path that only looks like the workspace form, such as `$workspace/` with no name after it, must still be shown as it is”: such a path, any other path and an absent path name no workspace.
3. “shortens the model name”: a model shows only what follows its last slash, and a model with no slash shows whole.
4. “a `hasWorkspace(flags)` function”: a tab has a workspace when its flags include `workspaced` or `provisioning`, and has none for other flags, an empty list or no list.
5. “a `flagLabel` function”: the `workspaced` flag names its workspace when there is one, both keep-alive flags carry the composed keep-alive text when there is a keep-alive value, and every other case keeps the default label.
6. “`harnessTabIntents` already leaves it out for a tab without a workspace”: a tab without a workspace gets no diff action, and a tab with one gets an action that opens the diff for its own label. No existing test pins this, and it becomes the only thing that hides the button.

## Design decisions

- Add `web/src/harness/harness-meta.ts` as a pure module beside the two components that use it. Nothing outside the harness feature needs it, so it stays out of shared code.
- Move `workspaceFromDisplay` and `modelLastSegment` as they stand. Add `hasWorkspace` and `flagLabel` from the conditions in the markup.
- `flagLabel` takes the flag, its default label, the workspace and the keep-alive value, and calls the existing `keepAliveLabel` for the composed text.
- `HarnessTab` passes `intents.onOpenDiffHere` straight through (see assumption 1).

## Preserved behavior

1. The workspace icon names the workspace and the row hides the symbol at the workspace root. Showing the name in both places would be a regression. Keep “names the workspace on the workspaced icon instead of showing it in the bar at the workspace root” passing.
2. A display form with no workspace name is shown as it is with the plain label. Hiding it would leave the row without a path. Keep “keeps the symbol text and the plain Workspaced label when the display form names no workspace” passing.
3. The action tooltips name the workspace while it is still provisioning. Falling back to “here” would be a regression. Keep “names the workspace in both action tooltips while the workspace is provisioning” passing.
4. A keep-alive flag without a keep-alive value reads “Keep-alive”. An empty label would be a regression. Keep “renders a keep-alive flag handed no keep-alive field with the fallback label” passing.
5. A workspaced harness tab draws the diff button between the shell and transcript buttons. Losing or moving it would be a regression. Keep “renders model and effort chips in order between the cwd and the flags” passing.

## Assumptions

1. `web/src/harness/harness-tab-intents.ts:49` has `...(workspaced && {`, so the diff action is absent when the workspace argument is false.
2. `web/src/harness/HarnessTab.tsx:53` and `web/src/harness/HarnessTabMeta.tsx:82` test the same two flags, `flag === 'workspaced' || flag === 'provisioning'`.
3. `web/src/plugins/shell/format-shell-cwd.ts:11` writes the form as `$workspace/${name}`, followed by a slash and the rest when there is any.

## Existing functionality

1. Reuse `keepAliveLabel` in `web/src/harness/keep-alive-label.ts:8` for the composed keep-alive text.
2. Reuse `tabFlagDisplay` in `web/src/shared/tab/flag-display.ts:19` for each flag's default label.
3. Reuse `harnessTabIntents` in `web/src/harness/harness-tab-intents.ts:38` to decide whether the diff action exists.

## Implementation steps

1. Add `web/src/harness/harness-meta.ts` with `workspaceFromDisplay`, `modelLastSegment`, `hasWorkspace` and `flagLabel`. Use them in `web/src/harness/HarnessTabMeta.tsx` and delete its private copies and nested condition. Use `hasWorkspace` in `web/src/harness/HarnessTab.tsx` and pass the diff action through. Check with `$janissary/scripts/run.mjs check-diff` via `npm --silent run check:diff -- --quiet`.
2. Add the tests below and check with `$janissary/scripts/run.mjs check-diff` via `npm --silent run check:diff -- --quiet`.

## Tests

1. In a new `web/src/harness/harness-meta.test.ts`, check the workspace root and a nested path (requirement 1), then `$workspace`, `$workspace/`, `$workspace//src`, a similar prefix, an ordinary path and an absent one (requirement 2).
2. In the same file, check a model with several slashes and one with none (requirement 3).
3. In the same file, check each workspace flag beside another flag, other flags alone, an empty list and no list (requirement 4).
4. In the same file, check the workspace label with and without a workspace, both keep-alive flags with a value and one without, and an unrelated flag given both a workspace and a keep-alive value (requirement 5).
5. In `web/src/harness/harness-tab-intents.test.ts`, check that the diff action is absent without a workspace and opens the diff for the tab's label with one (requirement 6).
6. Run `web/src/harness/HarnessTabMeta.test.tsx` and `web/src/harness/HarnessTab.test.tsx` unedited.

## Out of scope

- The server and the shell plugin keep their own code for writing the `$workspace/<name>/<rest>` form.
- The shell tab's own metadata row and the flag display table.
- Specs, help and user documentation, because nothing a user can observe changes.

## Verification

Run `$janissary/scripts/run.mjs check-diff` through `npm --silent run check:diff -- --quiet`. Run `npx vitest run --project client web/src/harness`. Then read the rendered row in the component tests for a tab at `$workspace/opencode/src/nested`: the row shows `src/nested`, the icon reads `Workspace: opencode` and the diff button is present. A changed label, a missing diff button on a workspaced tab or a diff button on a plain one fails the check.
