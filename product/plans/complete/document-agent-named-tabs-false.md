# Document what `agentNamedTabs: false` does in the published plugin declaration

**Complexity: 2/10** — a comment-only edit of ~8 lines in 1 production file against 5 requirements (p=3.61)

## Goal

The serve-web pull request gave `agentNamedTabs: false` a meaning of its own: an unnamed launch takes its label from the plugin's prefix alone. Leaving the flag out still lets an unnamed launch draw a free agent-pool name first. The comment above the field in the published `TabPluginDeclaration` describes only `true`, which leads a plugin author to treat omitted and `false` as the same thing. This change rewrites that comment to state all three cases and names the one home of the label rule, so the published API says what the code does. It changes no behavior.

## Requirements

1. The comment above `agentNamedTabs?: boolean` states the `true` case: a tab the plugin opens or launches without a typed name takes a free agent-pool name as both its label and its title, with the prefix and the plugin's own title as the fallback once every pool name is held. Source: the proposal's "`true`, where an unnamed tab takes a free agent-pool name as both label and title, falling back to the prefix".
2. The comment states the omitted case: a tab opened through `openOrFocusTab` is labelled from the prefix, while an unnamed launch still draws from the pool first and then from the prefix. Source: "omitted, where an unnamed tab's label still comes from the pool first and then `tabLabelPrefix`".
3. The comment states the `false` case: an unnamed launch takes its label from `tabLabelPrefix` alone (`<prefix>`, `<prefix>-2`, …) on local, joined and addressed remote launches, never from the pool. Source: "`false`, where an unnamed tab's label comes from `tabLabelPrefix` alone … and never from the pool".
4. The comment names `launchLabelCandidates` as the one home of the launch label rule. Source: "name `launchLabelCandidates` as the label rule's one home".
5. The `product/specs/tab-plugins.md` agent-named paragraph also states the case of a plugin that declares neither, so spec and comment agree. Source: "If … the `product/specs/tab-plugins.md` agent-named paragraph restates this field's meaning, keep it consistent."

## Design decisions

- Comment only; the three-valued flag stays as it is in code (Assumptions 1–3), because the proposal asks for a comment-only change with no behavior change.
- The comment distinguishes the `openOrFocusTab` path from the launch path, because the code does (Assumptions 2 and 3): only `true` names an opened tab from the pool, while both `true` and omitted let a launch draw from it.
- The spec gains one sentence for the undeclared case rather than a rewrite, keeping the paragraph's existing two statements intact.

## Preserved behavior

1. An unnamed launch for `agentNamedTabs: false` is labelled `serve`, `serve-2`; it must never draw a pool name. Pinned by `names the tab from the prefix alone, skipping the agent-name pool, for agentNamedTabs: false` in `src/plugins/launch-tab.test.ts`.
2. An unnamed launch with the flag omitted falls back to the prefix once every pool name is held. Pinned by `names the tab from the prefix once every pool name is held` in `src/plugins/launch-tab.test.ts`.
3. Addressed and joined remote launches for `agentNamedTabs: false` take prefix-only labels. Pinned by `labels an unnamed addressed launch from its prefix alone for agentNamedTabs: false` and `labels an unnamed joined launch from its prefix alone for agentNamedTabs: false` in `src/plugins/launch-tab-remote.test.ts`.
4. `openOrFocusTab` asks the tab manager for an agent name only for `agentNamedTabs: true`. Pinned by `asks the tab manager for an agent name only when the declaration does` in `src/plugins/context.test.ts`.

## Assumptions

1. `src/plugins/launch-tab-label.ts:16` — `declaration.agentNamedTabs === false ? suffixCandidates(declaration.tabLabelPrefix) : poolThenPrefix(declaration.tabLabelPrefix)`: only `false` skips the pool for an unnamed launch.
2. `src/plugins/context.ts:160` — `origin.launch ? { label: origin.label } : declaration.agentNamedTabs === true`: `openOrFocusTab` draws a pool name only for `true`.
3. `src/tab/creators.ts:30` — `const name = fixedLabel ?? (agentNamed ? unusedAgentName(tabs, rows) : undefined)` and `const shownTitle = name ?? title`: a pool name or fixed launch label becomes the title; otherwise the label comes from the prefix and the title from the factory.
4. `src/plugins/api.ts:73` — the current comment describes only the `true` case.

## Existing functionality

1. `src/plugins/launch-tab-label.ts:12` — the comment above `launchLabelCandidates` already states the launch label rule; the declaration comment points to it rather than repeating the code.

## Implementation steps

1. Rewrite the comment above `agentNamedTabs?: boolean` in `src/plugins/api.ts` to state the three cases and name `launchLabelCandidates`. Build command: `$janissary/scripts/run.mjs check-diff`.
2. Add one sentence to the agent-named paragraph in `product/specs/tab-plugins.md` for a plugin that declares neither. Build command: `$janissary/scripts/run.mjs check-diff`.

## Tests

No code changes and no new tests; this is a comment and spec change. The tests named in Preserved behavior must keep passing. Verify the documents by reading them against `launchLabelCandidates` and the `openOrFocusTab` naming argument.

## Out of scope

- Changing the flag to a named three-valued type or otherwise altering behavior.
- Edits under `documentation/user-documentation/` or `documentation/developer-documentation/`.

## Verification

Run `$janissary/scripts/run.mjs check-diff`. Then read the comment in `src/plugins/api.ts` against `src/plugins/launch-tab-label.ts:16` and `src/plugins/context.ts:160`: each of `true`, omitted and `false` must be stated, and the omitted case must say an unnamed launch still draws from the pool. Read the spec paragraph in `product/specs/tab-plugins.md` and confirm it states the same three cases. A comment that still implies omitted and `false` behave alike shows the edit is incomplete.
