# Show a harness tab's workspace name on its workspaced icon tooltip instead of in the metadata bar

**Complexity: 3/10** — ~20 added production lines in 1 edited file, 6 requirements, 5 scenarios (p=4.58)

## Goal

A workspaced harness tab currently prints its workspace symbol — `$workspace/<name>`, naming the clone, with anything below it as `$workspace/<name>/<rest>` — as the working-directory text of its metadata bar. The backlog instead wants the workspace carried by the workspace (📦) icon: hovering it reads `Workspace: opencode`, and the bar stops spending its width on the workspace name. This change applies to harness tabs only: the client already receives the `$workspace/<name>[/<rest>]` display form from the server, so the harness metadata row can take the name off that form for the icon's tooltip and stop printing the workspace portion as bar text, while every other surface that uses the `$workspace/<name>` form — shell tabs, file navigators, diff headers, notifications — keeps it exactly as today.

## Requirements

1. A harness tab whose server-sent display form names a workspace no longer shows the workspace symbol or the workspace name as text in its metadata bar. (Issue text: "instead of showing the workspace on a harness metadata bar".)
2. The workspaced flag icon's tooltip on a harness tab reads `Workspace: <name>`, where `<name>` is the clone name from the display form, for both the hover tooltip and the icon's accessible name. (Issue text: "show it on the workspace icon as a tooltip on hover for example: `Workspace: opencode`".)
3. A harness tab working below its workspace root still shows the part below the workspace in the metadata bar, without the `$workspace` symbol or the workspace name; at the workspace root itself, no working-directory text is shown in its place. (Boundary case of Requirement 1.)
4. When no workspace name can be read from the display form — the display form is absent, or carries no name after `$workspace` — the row behaves exactly as today: the working-directory text is shown as before and the workspaced icon keeps its "Workspaced" tooltip and accessible name. (Fallback case of Requirements 1 and 2.)
5. The provisioning indicator keeps its "Provisioning workspace" tooltip and spinning icon, and takes the workspaced flag's place exactly as today on harness tabs. (Boundary case: while provisioning, the named tooltip does not apply.)
6. Nothing outside the harness metadata row changes: the shell tab's metadata row, the server's `cwdDisplay` value, the wire protocol, and the tab flags the server sends are all unchanged, so a remote projected delegated child's row moves to the tooltip through the same display form it already receives. (Scope boundary of the issue text: "a harness metadata bar", "the workspace icon".)

## Design decisions

- Derive the workspace name and the below-workspace remainder from the server-sent `cwdDisplay` string in `HarnessTabMeta`, rather than adding a new wire field: `cwdDisplay` already reaches the harness row, its only consumer is that row, and the server's form is always `$workspace/<name>` optionally followed by `/<rest>`, so the name is the segment after the symbol and the remainder is everything after the name.
- Override only the `workspaced` flag's label — both its `title` and its `aria-label`, which the row currently draws from one label — with `Workspace: <name>` when a name was derived, and keep the shared `tabFlagDisplay` entry (icon and active class) for the flag in all cases.
- Render no `.tab-cwd` text at the workspace root and the bare remainder below it, instead of falling back to the ordinary abbreviated `cwd`: showing the ordinary cwd would still print the workspace folder name in the bar, which Requirement 1 removes, and the flagged icon is now where the workspace is named.
- Keep the nameless and absent display forms on today's rendering path (Requirement 4) so tabs whose working directory is outside their workspace, and views that carry no display form, are untouched.
- Change no server code and no protocol type: the server already computes the named display form for local and remote clones alike, and existing server tests for it stay valid unchanged.

## Preserved behavior

1. A nameless display form still renders as the row's working-directory text, guarded by `renders the display form of the cwd when cwdDisplay is given` in `web/src/harness/HarnessTabMeta.test.tsx`; the regression it guards against is the nameless `$workspace` form losing its bar text.
2. A workspaced flag drawn without a display form still reads "Workspaced" with the box icon and active class, guarded by `renders the workspaced flag as a box icon with its accessible label` in `web/src/harness/HarnessTabMeta.test.tsx`; the regression it guards against is a workspace tooltip with an empty or fabricated name.
3. The provisioning flag still draws the spinning arrows icon with the "Provisioning workspace" label in the workspaced flag's place, guarded by `renders the provisioning flag as a spinning arrows icon with its accessible label` in `web/src/harness/HarnessTabMeta.test.tsx`; the regression it guards against is the spinner gaining a workspace name or losing its tooltip.
4. The file-navigator and new-shell buttons still name the workspace in their tooltips on a workspaced tab, guarded by `names the workspace in both action tooltips for a workspaced tab` in `web/src/harness/HarnessTabMeta.test.tsx`; the regression it guards against is the icon change altering the action group's wording.
5. A plain tab with no display form still shows its ordinary cwd text, guarded by `falls back to the plain cwd when cwdDisplay is absent` in `web/src/harness/HarnessTabMeta.test.tsx`; the regression it guards against is non-workspaced harness rows losing their working directory.
6. A remote tab's host chip still leads the row ahead of the working directory, guarded by `places the chip before the working directory` in `web/src/harness/HarnessTabMeta.test.tsx`; the regression it guards against is the row's leading order changing when the cwd text is omitted or reduced to a remainder.

## Assumptions

1. The harness row's working-directory text today is the display form when sent, per `<span className="tab-cwd">{cwdDisplay ?? cwd}</span>` in `web/src/harness/HarnessTabMeta.tsx:71`.
2. The server's display form for a workspaced tab is always the workspace symbol, the clone's directory name, and then any path below it, per `return `$workspace/${path.basename(workspace)}`;` in `abbreviateWorkspaceDir` at `src/paths.ts:34` and `cwdDisplay: abbreviateWorkspacePath(workspacePrefix, cwd),` in `buildTabView` at `src/tab/view.ts:176`.
3. A remote tab's display form is computed from its clone prefix the same way, including a projected delegated child's own clone, per `const workspacePrefix = tab.workspaceDir ?? (tab.remote ? projectedWorkspaceOf?.(tab.label) ?? workspaceOf?.(tab.label) : undefined);` in `src/tab/view.ts:124`.
4. The workspaced flag's icon, label, and active class come from one shared entry, per `workspaced: { icon: workspacedIcon, label: 'Workspaced', className: 'tab-flag--active' },` in `web/src/shared/tab/flag-display.ts:26`.
5. The harness row draws each flag's tooltip and accessible name from that entry's label, per `role="img" aria-label={display.label} title={display.label}` in `web/src/harness/HarnessTabMeta.tsx:91`.
6. The display form already reaches the harness row through the view plumbing with no client change needed to carry it, per `cwdDisplay={cwdDisplay}` in `web/src/harness/HarnessTab.tsx:66`.
7. The shell tab's row is a separate component that formats its own cwd and is outside this issue's harness scope, per `<span className="tab-cwd">{formatShellCwd(payload.cwd, payload.root, payload.workspaceDir)}</span>` in `web/src/plugins/shell/ShellTabMeta.tsx:45`.

## Existing functionality

1. `tabFlagDisplay` in `web/src/shared/tab/flag-display.ts:19` is the one map from flag identifier to icon, label, and active class; reuse its `workspaced` entry for the icon and class and override only the label when a workspace name is known.
2. `MetaChip` in `web/src/harness/HarnessTabMeta.tsx:50` already renders the `Label: value` title form (`title={`${label}: ${value}`}`); the icon tooltip `Workspace: <name>` follows the same `Label: value` shape.
3. `abbreviateWorkspacePath` in `src/paths.ts:41` already produces the `$workspace/<name>[/<rest>]` form from a clone directory and a target under it; no server derivation changes.
4. The named-display-form server behavior is already pinned by `src/tab/view.test.ts` cases such as `$workspace/clone/sub`; those tests stay untouched because the server value does not change.

## Implementation steps

In `HarnessTabMeta` (`web/src/harness/HarnessTabMeta.tsx`), parse the `cwdDisplay` prop once per render into the workspace name and the remainder below it, accepting only the `$workspace/<name>[/<rest>]` shape and yielding no name for any other form. Use the remainder as the row's working-directory text when a name was parsed — rendering no `.tab-cwd` span when the remainder is empty — and fall back to today's `cwdDisplay ?? cwd` text when none was. In the flag rendering, when the flag is `workspaced` and a name was parsed, draw the icon with `Workspace: <name>` as both its `title` and `aria-label`; every other flag, including `provisioning`, keeps drawing from `tabFlagDisplay` unchanged. Build with `$janissary/scripts/run.mjs check-diff` (run as `npm --silent run check:diff -- --quiet` per the working-issue task).

Then update the specs and user documentation that describe the harness row's workspace text: the metadata-row passages of `product/specs/tabs.md`, the delegated-child passage of `product/specs/harness.md`, the appearance and projected-child passages of `product/specs/remote-server.md`, and the workspace-symbol passage of `product/specs/root-path.md`, so each says the harness row names the workspace on the workspaced icon's tooltip and no longer prints `$workspace/<name>` as bar text, while shell rows and the symbol's other uses are unchanged; and the metadata-row and path-form passages of `documentation/user-documentation/getting-started/tabs.md` and the remote-tab passage of `documentation/user-documentation/advanced-agents/remote-agents.md` to match. No `help/` page describes the icon's tooltip, so none changes. Build with `$janissary/scripts/run.mjs check-diff`.

## UI design

1. The only affected surface is the harness tab metadata row. Its order is unchanged — optional connection plug and host chip, then the working-directory text when there is any, then role/model/effort chips, then the flag icons, then the action group — except that a workspaced harness tab at its workspace root now shows no working-directory text, and one below the root shows only the remainder below the workspace.
2. Hovering the 📦 workspaced icon on a harness tab shows the native tooltip `Workspace: <name>`; the icon is a non-focusable `role="img"` span as today, with the same text as its accessible name, so assistive users hear the workspace name where they previously heard "Workspaced". The green active treatment, icon, and position in the flag order are unchanged.
3. The provisioning spinner, the recording flag, and every other flag keep their current icons, tooltips, and states; a harness tab still provisioning shows no workspace name anywhere, exactly as today.

## Tests

- `web/src/harness/HarnessTabMeta.test.tsx`: a workspaced tab with `cwdDisplay` `$workspace/opencode` shows no `$workspace` text in the bar and its box icon carries title and accessible name `Workspace: opencode` (Requirements 1 and 2); the same tab with `$workspace/opencode/src` shows `src` as its bar text with the same icon tooltip (Requirements 2 and 3); a remote workspaced tab with a named display form behaves the same with its host chip still leading (Requirements 2 and 6).
- `web/src/harness/HarnessTabMeta.test.tsx`: the fallback cases of Requirement 4 — a nameless `$workspace` display form and a workspaced flag with no display form — keep today's text and "Workspaced" label, beside the preserved-behavior tests named above.
- `web/src/harness/HarnessTab.test.tsx`: a harness tab handed a named display form through `HarnessTab` shows the workspace name only on the icon, not as bar text, pinning the plumbing from the view into the row (Requirements 1, 2, and 6).

## Out of scope

- The shell tab's metadata row, which keeps printing `$workspace/<name>[/<rest>]` as its working-directory text: the issue names the harness metadata bar and the workspace icon, and the shell row has its own component and its own live cwd.
- The provisioning indicator's tooltip and any workspace name shown while a clone is still landing.
- The server's `cwdDisplay` field, `abbreviateWorkspacePath`, and every other use of the `$workspace/<name>` form, including file-navigator headers, diff headers, search scope, notifications, and typed paths.
- A new wire field carrying the workspace name separately: the display form already carries it to the row's only consumer.

## Verification

Run `$janissary/scripts/run.mjs check-diff` (as `npm --silent run check:diff -- --quiet`) and confirm lint, types, and the affected client tests pass, including the preserved-behavior tests named above. Then verify by hand in a scratch instance: launch a workspaced harness (for example `harness opencode -w`), confirm its metadata row shows no `$workspace/<name>` text while the 📦 icon's hover tooltip reads `Workspace: <name>` for that tab's clone; launch a plain harness with `--no-workspace` and confirm its row still shows its working directory with no workspace icon; and confirm a still-provisioning tab shows the spinning icon with the "Provisioning workspace" tooltip and no name. The visible failures this guards against are the workspace symbol still printed in the bar, a tooltip that reads only "Workspaced" on a named tab, and a bare "$workspace" or an empty name where a name is known.
