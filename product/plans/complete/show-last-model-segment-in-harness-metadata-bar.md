# Show the last model segment in the harness metadata bar
**Complexity: 2/10** — ~8 added production lines in 1 file, 4 requirements, 3 test scenarios (p=4.02)

## Goal

A harness tab launched with a multi-segment model id such as `kilo/deepseek/deepseek-v4.1-flash-1017` currently spends the metadata bar on the whole id. The bar should show only the model part, `deepseek-v4.1-flash-1017`, while keeping the full id available on hover, so parallel harness tabs stay distinguishable by the model itself rather than by its provider prefix.

## Requirements

1. A harness tab whose model id contains `/` separators shows only the last segment in the model chip: `kilo/deepseek/deepseek-v4.1-flash-1017` displays as `deepseek-v4.1-flash-1017` and `opencode-go/deepseek-v4.1-flash` displays as `deepseek-v4.1-flash`. This is the issue's rule that the displayed model is always the last segment when splitting by `/`.
2. A model id with no `/` displays unchanged, because it is its own last segment: `opus` displays as `opus`.
3. The model chip's tooltip carries the full model id as `Model: <full id>`, so the provider prefix the chip no longer prints remains available on hover, with the accessible label still `Model`.
4. The chip appears only when a model was set at launch, and its position is unchanged: after the working directory and any role chip, ahead of the effort chip and the flag icons. A harness launched with neither model nor effort and no role shows no chips and its row is unchanged.

## Design decisions

- Derive the displayed text in `HarnessTabMeta` from the `model` prop it already receives, at the point where the model chip is rendered, following the same file's existing `workspaceFromDisplay` precedent of a small pure helper beside the component rather than a decision inline in JSX. The derivation is the slice after the last `/`, which is the last segment for the no-slash case as well.
- Extend `MetaChip` with an optional tooltip value distinct from its displayed value, used only by the model chip, so the chip text can be the last segment while the tooltip stays `Model: <full id>`. Role and effort chips pass no tooltip value and keep displaying their value with a tooltip naming the same value, exactly as today. This mirrors `RemoteChip` in the same row, which displays the bare host and carries the full destination in its tooltip.
- Make no server, protocol, or stored-value change: `HarnessView.model` keeps carrying the full launch model id, so launch validation, the delegated-child model measurement, and every other consumer of the stored id are untouched; only the harness metadata chip's printed text shortens. The connection tab's model field and the other surfaces that print a model id keep the full id, because they identify a session rather than label a tab the user scans in parallel.

## Preserved behavior

1. With no model and no effort and no role, the row shows no chips: the representative test is `renders no model/effort chips when those props are omitted` in `web/src/harness/HarnessTabMeta.test.tsx`, which must keep passing, guarding against an empty model chip appearing on an ordinary harness tab.
2. A role chip still precedes the model and effort chips, and a slash-free model still reads verbatim with a `Model: <value>` tooltip: the representative test is `renders the role chip ahead of the model and effort chips` in `web/src/harness/HarnessTabMeta.test.tsx`, which must keep passing unchanged for `model="opus"`.
3. A remote tab's host chip still sits alongside the model and effort chips in the same row: the representative test is `sits alongside the model and effort chips` in `web/src/harness/HarnessTabMeta.test.tsx`, which must keep passing, guarding against the shortened model text disturbing the remote row.
4. Through the harness view, model and effort chips still render in order between the working directory and the flags, and a model-only launch still renders only the model chip: the representative tests are `renders model and effort chips in order between the cwd and the flags` and `renders only the model chip when effort is unset` in `web/src/harness/HarnessTab.test.tsx`, which must keep passing.

## Assumptions

1. The metadata bar in the issue is the harness tab's metadata row: `web/src/harness/HarnessTabMeta.tsx:84` renders `{model !== undefined && <MetaChip label="Model" value={model} />}` there, and the preceding backlog entries (the workspace icon tooltip, then the host name) concern this same row.
2. `MetaChip` currently uses one value for both the printed text and the tooltip: `web/src/harness/HarnessTabMeta.tsx:59` defines `function MetaChip({ label, value }: { label: string; value: string })` rendering `title={`${label}: ${value}`}` around `{value}`.
3. The stored model id is the full launch value and is validated before a tab opens, so its last segment is a catalog segment rather than an empty string: `src/harness/tab-record.ts:15` copies `model` into `harness.model` verbatim, and `help/harness.md:35` states the `--model` value must be enabled in the current catalog.
4. `HarnessTab` passes the view's model straight to the meta row: `web/src/harness/HarnessTab.tsx:71` reads `model={harness.model}`.

## Existing functionality

1. The chip component to extend: `web/src/harness/HarnessTabMeta.tsx:59` — `MetaChip` renders one chip with an accessible label, a `Label: value` tooltip, and truncated text under `.tab-meta-chip`, reusable for a shortened display with a full tooltip.
2. The shortened-text-with-full-tooltip precedent in the same row: `web/src/shared/RemoteChip.tsx:4` — `RemoteChip` prints `remote.host` while its tooltip reads `Remote: ${remote.address}`.
3. The pure-helper-beside-the-component precedent in the same file: `web/src/harness/HarnessTabMeta.tsx:50` — `workspaceFromDisplay` derives the printed directory from the display form before the row renders.
4. The chip tests to extend: `web/src/harness/HarnessTabMeta.test.tsx:196` — `renders the role chip ahead of the model and effort chips` already pins chip titles and order, and `web/src/harness/HarnessTab.test.tsx:508` pins the chips through the harness view.

## Implementation steps

1. In `web/src/harness/HarnessTabMeta.tsx`, add a small pure helper beside `workspaceFromDisplay` that returns the slice of a model id after its last `/`, and extend `MetaChip` with an optional tooltip value that defaults to the displayed value when absent. Render the model chip with the derived last segment as its text and the full `model` prop as its tooltip value; leave the role and effort chips passing only their values, so their text and tooltips are unchanged. Run `npm --silent run check:diff -- --quiet` after this step.
2. Add the tests named below to `web/src/harness/HarnessTabMeta.test.tsx`, beside the existing role/model/effort chip tests, covering the multi-segment example from the issue, a two-segment id, and a slash-free id, each asserting both the printed text and the full-id tooltip. Run `npm --silent run check:diff -- --quiet` after this step.
3. Update `product/specs/harness.md`'s metadata-row chip paragraph: the model chip displays only the last `/`-separated segment of the model id while its tooltip carries the full id; role and effort chips still display their values as set. Run `npm --silent run check:diff -- --quiet` after this step.
4. Update the two user-documentation passages that describe these chips — `documentation/user-documentation/getting-started/tabs.md`'s tab metadata row paragraph and `documentation/user-documentation/advanced-agents/harness.md`'s model-and-effort paragraph — to say the model chip shows only the part after the last `/` and that hovering it shows the full model id. No `help/` page describes the chip text, so none changes. Run `npm --silent run check:diff -- --quiet` after this step.

## UI design

1. Harness tab metadata bar (`HarnessTabMeta`): the model chip keeps its place between the working directory (and any role chip ahead of it) and the effort chip, printed text shortened to the last segment, reusing the `.tab-meta-chip` styling and its truncation for a long last segment. Its tooltip reads `Model: <full id>` and its accessible label stays `Model`; the chip remains inert text with no focus behavior or key binding, exactly as today.
2. A role-launched tab whose serving entry names a multi-segment model shows the role chip, then the shortened model chip, then the effort chip if the entry names one; a directly launched tab with a slash-free model such as `opus` shows the identical row it shows today.

## Tests

- `web/src/harness/HarnessTabMeta.test.tsx`: a model of `kilo/deepseek/deepseek-v4.1-flash-1017` renders a chip whose text is exactly `deepseek-v4.1-flash-1017` with title `Model: kilo/deepseek/deepseek-v4.1-flash-1017` (requirement 1, the issue's example, which fails against the current verbatim display); a model of `opencode-go/deepseek-v4.1-flash` renders `deepseek-v4.1-flash` with the full id in its title (requirement 1); a model of `opus` renders `opus` with title `Model: opus` (requirements 2 and 3). These extend the chip cases beside `renders the role chip ahead of the model and effort chips`, whose existing assertions keep pinning requirements 2 and 4 and the preserved order.
- No new test is needed in `web/src/harness/HarnessTab.test.tsx`: its existing chip-order and model-only cases are the preserved-behavior pins named above and must pass unchanged.

## Out of scope

- The connection tab's metadata bar model field (`web/src/plugins/connections/ConnectionTabMeta.tsx`), the connections list, the agent-monitor header, the Models tab, the conversation model selector, and the New harness dialog keep printing the full model id; they identify or select a model rather than label a scanned tab row.
- The stored and wire `model` value itself, launch validation, and the effort and role chips are unchanged, as is the separate backlog entry asking for the host name rather than the destination in this same bar.

## Verification

Run `npm --silent run check:diff -- --quiet` after each implementation step and after the tests, with all selected tests passing. Manual check: in a scratch instance launch `harness opencode --model kilo/deepseek/deepseek-v4.1-flash-1017` (with that model in the catalog) and confirm the tab's metadata row shows the model chip reading `deepseek-v4.1-flash-1017` between the working directory and any effort chip, and that hovering it shows `Model: kilo/deepseek/deepseek-v4.1-flash-1017`; a plain `harness claude --model opus` tab shows the `opus` chip exactly as today. A failure is the full multi-segment id printed in the row, a shortened or missing tooltip, or a chip on a tab launched with no model.
