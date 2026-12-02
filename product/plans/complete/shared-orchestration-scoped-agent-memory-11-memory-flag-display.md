# Show a lit Memory flag in the metadata row of a harness tab launched with memory

**Complexity: 4/10** — ~11 added lines, 4 edited files, 9 requirements, 7 scenarios (p=5.22)

## Goal

This is subplan 11 of 21 for the shared orchestration-scoped agent memory feature in `./product/plans/complete/shared-orchestration-scoped-agent-memory.md`. It shows the user that a harness has a shared memory store. A harness tab launched with memory gets a Memory flag in its metadata row, placed right after the MCP flag, and drawn lit from the moment the tab appears. The flag has one state, so it never changes, and no memory call can light or dim it. The MCP flag keeps its own behavior and its place.

The server decides the flag from `tab.memory`. Subplan 10 (`shared-orchestration-scoped-agent-memory-10-local-memory-launch.md`) sets that field for a local launch, and subplan 14 (`shared-orchestration-scoped-agent-memory-14-remote-spawn-and-attach-memory.md`) sets it for a remote one. The client only draws what the server sends. That follows the rule that presentation state lives on the server (`ai/guidelines/architecture-principles.md` section 1).

## Requirements

1. A harness tab with `tab.memory` set lists `memory` directly after the MCP flag, whichever of `mcp` or `mcpInUse` it shows (source requirement 54, "A harness tab launched with memory shows a "Memory" flag right after the MCP flag").
2. A tab without `tab.memory` lists no memory flag (source UI design item 2).
3. A tab that is not a harness tab lists no memory flag, because only the harness launch paths set `tab.memory` (source UI design item 2, "No other tab kind shows it").
4. The `memory` flag is drawn with the `tab-flag--active` class, labeled `Memory`, with a brain icon (source UI design items 3 and 5).
5. The flag shows from the first build of the tab, without waiting for a harness view or a status change, and it stays for the tab's whole life (source requirement 55, "for the tab's life").
6. The flag is not pressable. Its client entry has no `pressable` key, and the row draws it as a picture, not a control (source requirement 55 and UI design item 7).
7. A `memory` call changes neither flag. The memory flag reads only `tab.memory`, and the MCP flag changes only when `mcpUsed` is set, which subplan 8 does only for a `question` call (source requirement 55 at the display level).
8. The flag element renders the way every other flag does: a `role="img"` span whose `aria-label` and `title` are `Memory`, with no tab index, so it sits outside the tab order. No key binding is added (source UI design item 7).
9. A remote harness tab shows the same flag when subplan 14 sets its `tab.memory`, with no separate code path here (source requirement 56 at the display level).

## Design decisions

- The server function `memoryFlag(tab)` is written beside `mcpFlag` in `src/tab/view.ts`. It returns `['memory']` when `tab.memory` is set and `[]` otherwise. It reads `tab.memory` and nothing else, so it does not depend on `tab.harness`, which is what makes the flag show from the first build (requirement 5). Its shape copies `mcpFlag` (Existing functionality 1).
- `...memoryFlag(tab),` goes directly after `...mcpFlag(tab),` in the list that `tabFlags` returns. Memory is decided only at launch with MCP on (subplan 10 and subplan 14 both skip memory when MCP is off), so in practice the memory flag always follows `mcp` or `mcpInUse`. The list order does not depend on that, so the position is the same either way.
- The client gets one entry in `tabFlagDisplay`, under the key `memory`, which is the same string the server emits. The entry has the memory icon, the label `Memory`, and the class `tab-flag--active`, the same class `workspaced` uses (Assumption 7). It has no `pressable` key.
- The icon is registered once in `web/src/shared/icons.ts` as `memoryIcon`, from Font Awesome's `faBrain` (per source UI design item 5), beside the MCP icon.
- There is no `memoryInUse` state. The user's final review chose an always-lit flag over a two-state one, and the source plan records that answer. The flag has one name.
- Only a `question` call lights the MCP flag. The source plan recorded that answer in its final review ("No: only `question` calls light the MCP flag"), so the Metadata row text in `product/specs/tabs.md` changes from "calls the MCP server" to "asks a question" (Implementation step 5).
- The flag entry stays in `web/src/shared/tab/flag-display.ts`, where `web/src/harness/HarnessTabMeta.tsx` and `web/src/shared/RecordingFlag.tsx` already read the table. The server computes the flag, and the client draws it (`ai/guidelines/architecture-principles.md` section 1).
- Dependencies. This subplan needs subplan 10, which sets `Tab.memory`, and subplan 8 (`shared-orchestration-scoped-agent-memory-8-mcp-tool-validation-and-dispatch.md`), which makes `mcpUsed` flip only on a question. The view and render tests need only those two landed. Subplan 9 (`shared-orchestration-scoped-agent-memory-9-mcp-memory-tool.md`) is needed only by the manual check in Verification, because that check calls the `memory` tool. All three are earlier subplans, so the order is legal.
- The name `memory` is the wire value. The server emits it in `flags`, and the client table keys on it. `HarnessTabMeta.tsx` drops a flag name with no table entry (Assumption 11), so the server and client changes land together in this subplan, never one without the other.

## Preserved behavior

1. The metadata row's MCP flag reads `mcp` for a harness tab launched with MCP config before any use, and `mcpInUse` in its place once `mcpUsed` is set. Negative assertion: that tab's flag list never holds both `mcp` and `mcpInUse`, and no other flag takes the MCP flag's place. Pinned by `src/tab/view.test.ts` "reports 'mcpInUse' in place of 'mcp' once the harness first calls the MCP server", whose `toEqual(['mcpInUse'])` is the negative assertion.

## Assumptions

1. The flag list is built in `tabFlags`, which concatenates the per-flag helpers: `src/tab/view.ts:204` `function tabFlags(tab: Tab, provisioning: string[]): string[] {`.
2. The MCP helper sits inside that list: `src/tab/view.ts:211` `...mcpFlag(tab),`.
3. The MCP helper reads the launch decision from `tab.mcp`: `src/tab/view.ts:243` `if (!tab.mcp) return [];`.
4. The MCP helper reads the in-use mark from the harness view: `src/tab/view.ts:244` `return tab.harness?.mcpUsed ? ['mcpInUse'] : ['mcp'];`.
5. `mcpUsed` is a field of `HarnessView`: `src/tab/types.ts:91` `mcpUsed?: boolean;`, inside the type that starts at `src/tab/types.ts:64` `export type HarnessView = {`.
6. The launch decision is a tab field beside the others: `src/tab/types.ts:446` `mcp?: boolean;`. Subplan 10 adds `Tab.memory` beside it.
7. An always-lit flag is an entry with a `className` of `tab-flag--active`, as `workspaced` is: `web/src/shared/tab/flag-display.ts:23` `workspaced: { icon: workspacedIcon, label: 'Workspaced', className: 'tab-flag--active' },`.
8. That class is the green one: `web/src/theme.css:260` `.tab-flag--active { color: var(--success); }`.
9. The client flag table holds one entry per flag name: `web/src/shared/tab/flag-display.ts:30` `mcp: { icon: mcpIcon, label: 'MCP server' },`.
10. The icon registry re-exports Font Awesome icons under local names: `web/src/shared/icons.ts:10` `faServer as mcpIcon,`. The Font Awesome package exports `faBrain`: `node_modules/@fortawesome/free-solid-svg-icons/index.d.ts:1094` `export const faBrain: IconDefinition;`.
11. The harness row drops a flag name that has no table entry: `web/src/harness/HarnessTabMeta.tsx:76` `if (!display) return null;`.
12. The row draws each flag as a `role="img"` span with no tab index: `web/src/harness/HarnessTabMeta.tsx:78` `role="img" aria-label={display.label} title={display.label}`.
13. The protocol comment lists the flag identifiers for the row: `src/protocol/tab.ts:160` `// Identifiers of this tab's currently-active flags`.
14. The file-size limit counts code lines, skipping blanks and comments: `eslint.config.mjs:62` `'max-lines': ['error', { max: 200, skipBlankLines: true, skipComments: true }],`. `src/tab/view.ts` counts about 175 lines under that rule, so a few added lines fit without an extraction.

## Existing functionality

1. The flag helper pattern to copy: `src/tab/view.ts:242` `function mcpFlag(tab: Tab): string[] {`, which returns a one-name list or `[]`.
2. The flag list the helper joins: `src/tab/view.ts:204` `function tabFlags(tab: Tab, provisioning: string[]): string[] {`.
3. The flag table and its always-lit precedent: `web/src/shared/tab/flag-display.ts:23` `workspaced: { icon: workspacedIcon, label: 'Workspaced', className: 'tab-flag--active' },`.
4. The icon registry: `web/src/shared/icons.ts:10` `faServer as mcpIcon,`.
5. The row that draws the flags: `web/src/harness/HarnessTabMeta.tsx:75` `const display = tabFlagDisplay[flag];`.
6. The per-flag render test pattern: `web/src/harness/HarnessTabMeta.test.tsx:195` `it('renders the workspaced flag as a box icon with its accessible label', () => {`.
7. The view-test block for the MCP flag, with its `flagsOf` and `mcpTab` helpers: `src/tab/view.test.ts:427` `describe('MCP flag', () => {`.
8. The Metadata row spec: `product/specs/tabs.md:162` `Today there are six possible flags:`.

## Implementation steps

This subplan is one checkpoint. Every step lands in the same commit, and each step builds and checks with `$janissary/scripts/run.mjs check-diff`, which must pass before the commit is made. The file list is `src/tab/view.ts`, `src/tab/view.test.ts`, `web/src/shared/icons.ts`, `web/src/shared/tab/flag-display.ts`, `src/protocol/tab.ts`, `web/src/harness/HarnessTabMeta.test.tsx`, and `product/specs/tabs.md`. The server and client entries land together, so the client never receives a flag name it cannot draw.

1. In `src/tab/view.ts`, add `memoryFlag(tab)` directly after `mcpFlag`, with a short comment in the same style as the MCP comment above it. It returns `['memory']` when `tab.memory` is set and nothing otherwise, and it reads no other tab field. Add `...memoryFlag(tab),` directly after `...mcpFlag(tab),` at line 211. Build and check with `$janissary/scripts/run.mjs check-diff`.
2. In `web/src/shared/icons.ts`, add `faBrain as memoryIcon,` to the export list directly after `faServer as mcpIcon,`. Build and check with `$janissary/scripts/run.mjs check-diff`.
3. In `web/src/shared/tab/flag-display.ts`, add `memoryIcon` to the import on line 2, and add the `memory` entry directly after `mcpInUse`. The entry has the brain icon, the label `Memory`, and the class `tab-flag--active`, and no `pressable` key. Extend the header comment's list of lit flags so it names the memory flag, which is lit for the whole life of a tab launched with memory. Build and check with `$janissary/scripts/run.mjs check-diff`.
4. In `src/protocol/tab.ts`, add `'memory'` to the comment that lists the flag identifiers at lines 160 to 162. This is a comment change only. Build and check with `$janissary/scripts/run.mjs check-diff`.
5. In `product/specs/tabs.md`, make three edits to the Metadata row and the MCP flag paragraph. First, change "six possible flags" at line 162 to "seven", and add the memory flag after the MCP flag in the list, as "**Memory** (a brain icon), shown for a harness tab launched with memory, lit for the tab's whole life". Second, in the sentence at line 171 about the order, put the memory icon to the right of the MCP icon, and add "Memory" to the tooltip list. Third, in the MCP paragraph at lines 214 to 215, change "Once the harness first calls the MCP server" to "Once the harness first asks a question", and in the attach paragraph, where the phrase breaks across lines 225 and 226, change "turns green on its next call" to "turns green on its next question". Also add a short paragraph after the MCP paragraph saying the memory flag has one state, lit from launch, not pressable, and unchanged by any memory call. Build and check with `$janissary/scripts/run.mjs check-diff`.
6. The attach paragraph of the Metadata row that describes a remote tab rebuilt by attaching gets its memory sentence in subplan 14, which ships the attach behavior. This subplan does not write that sentence.

## UI design

1. A harness tab launched with memory shows a green brain icon labeled `Memory` in its metadata row, right after the MCP flag (source UI design item 2).
2. The state has one value, lit (`tab-flag--active`), from the tab's first render to the end of the tab. It has no loading, busy, failed, or disabled state, so the flag is either present or absent (source UI design item 3).
3. A remote harness tab shows the same lit flag, from its launch decision and after an attach, because subplan 14 sets `tab.memory` in both cases (source UI design item 4).
4. The flag is not pressable and is outside the tab order, drawn as the other flags are. No key binding is added, so `help/keys.md` does not change (source UI design item 7).
5. A tab without memory shows no memory flag and no empty placeholder.

## Tests

- `src/tab/view.test.ts`, a new `describe` block beside `describe('MCP flag')` at line 427. The `flagsOf` helper is declared inside that block (line 428), so the new block declares its own copy of the same one-line helper, built on `buildTabView(tab, defaultContext).flags`, and uses `makeTab` for its tabs. A memory tab with `mcp` set lists `mcp` then `memory` (requirement 1). The same tab after `mcpUsed` is set lists `mcpInUse` then `memory` (requirement 1). A tab with `tab.memory` set and no harness view yet lists `memory` alone (requirement 5). A harness tab with `mcp` but no `tab.memory` lists no memory flag, and a plain tab with no harness view lists none either (requirements 2 and 3). The existing test "reports 'mcpInUse' in place of 'mcp' once the harness first calls the MCP server" passes unchanged (preserved behavior 1).
- `web/src/harness/HarnessTabMeta.test.tsx`, beside the flag tests at line 195. A rendered `memory` flag has the accessible name `Memory`, the title `Memory`, the classes `tab-flag` and `tab-flag--active`, and an SVG with `data-icon="brain"` (requirements 4 and 8). The flag's element is a `SPAN` with no `tabindex` attribute, so it is not a control (requirements 6 and 8). Rendering `mcpInUse` and `memory` in that order yields the accessible names `MCP server in use` then `Memory` in document order (requirement 1 at the display level).
- No `web/src/shared/tab/flag-display.test.ts` is added. The table has no logic of its own, and the render tests above read the entry through the row.
- Requirement 7 has no test here. A memory call's effect on `mcpUsed` is pinned by subplan 8's executor test, and the memory flag reads no state a memory call writes.
- Requirement 9 has no test here. A remote tab reaches `memoryFlag` through the same path as a local one, and subplan 14 owns the remote `tab.memory` test.

## Out of scope

- Setting `tab.memory` for a remote tab, and the attach paragraph of `product/specs/tabs.md` that describes it. Both belong to subplan 14.
- Any indication of a memory call count, a store id, or record counts on the flag.
- A pressable flag, or a flag that opens the store. `memory open` is a command, and subplan 19 (`shared-orchestration-scoped-agent-memory-19-memory-list-and-open.md`) owns it.
- The `--no-memory` flag, the launch dialog checkbox, and `$JANISSARY_MEMORY`, which belong to subplans 10 and 12.
- Any change to when `mcpUsed` is set. Subplan 8 owns that, and this subplan only reads it.

## Verification

1. `$janissary/scripts/run.mjs check-diff` passes.
2. Reading check: open `src/tab/view.ts` and confirm `...memoryFlag(tab),` sits directly after `...mcpFlag(tab),` in `tabFlags`, and that `memoryFlag` reads only `tab.memory`. Open `web/src/shared/tab/flag-display.ts` and confirm the `memory` entry has the `memoryIcon`, the label `Memory`, and no `pressable` key. A failure looks like the memory flag listed before the MCP flag, a `tab.harness` read inside `memoryFlag`, or a `pressable` key on the entry.
3. Concrete manual check, once subplans 8, 9 and 10 have landed: start the app, run `harness claude --no-workspace`, and read the metadata row. Expect a green brain flag titled "Memory" right after the MCP flag, lit before anything has run. Then, in the harness, call the `memory` tool with `action` set to `search` and `memory` set to the value of `$JANISSARY_MEMORY`. Expect the Memory flag still lit and the MCP flag still plain, because no question was asked. A failure looks like a dim or missing memory flag, or an MCP flag that turns into "MCP server in use" from a memory call.
