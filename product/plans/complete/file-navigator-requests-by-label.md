# Route file navigator requests by tab label
**Complexity: 6/10** — About 110 added lines across 13 production files and 8 requirements (p=6.41).

## Goal

Keep a click on a file or folder tied to the tree where it started. Closing a tab ahead of that tree can move another navigator into its old position.

## Requirements

1. Carry the navigator's label in all ten requests, as required by “Send the ten file navigator requests that still use a tab's position with the tab's label instead”.
2. Reject old position-only requests and non-string labels. The backlog says the “old shape” is “refused until it is reloaded”.
3. After a preceding tab closes, only the original tree receives the action. The backlog example is “a click on `README.md` opens the file from a different root”.
4. Ignore actions for a closed navigator without a notification, as required by “a quiet no-op”.
5. Return “an empty list” for a closed navigator's search.
6. Return “an empty choice list” for its opener query.
7. Offer no plugin action and run none for a closed navigator, following “a quiet no-op”.
8. Keep using the position for docking, as specified by “keeps its index only for `setDock`”.

## Design decisions

- Change the client and server together. A fallback to the old position could redirect an action to another root.
- Use the existing open-tab guard for tree actions. Resolve the tab by label for selection actions so the remote-tree check still has the tab record.
- Keep the label through the opener query and the eventual choice. The tab order can change during either request.

## Preserved behavior

1. A failed search still finishes with empty paths. “replies with an empty paths list for fileNavigatorSearch — never leaving the request pending — when the listing rejects” guards against a stuck search.
2. A plugin receives the selected paths and menu origin. “runFileNavigatorSelectionAction hands the host the plugin, action, paths, and the menu origin” guards against losing the root or attribution.
3. The chooser can edit all selected files. “edits every selected path when edit is chosen” guards against opening only the clicked file.
4. A search reveal selects its row when it appears. “selecting a match sends revealFileNavigatorItem and selects the row once it appears” guards against losing a pending reveal.

## Assumptions

1. The tab already has both values. `web/src/file-navigator/FileNavigatorTab.tsx:29` passes “client, index, label” to the intent hook.
2. The server can resolve a live tab using `src/tab/manager.ts:119` “byLabel(label: string)”.
3. The selection handler must inspect remote state. `src/controller/file/navigator/selection.ts:7` checks “tab.files?.remote”.

## Existing functionality

1. Reuse the guard in `src/controller/file/navigator/index.ts:38` “isOpenTab” for each tree action.
2. Reuse the string check in `src/client-params/file-navigator.ts:27` “isString(p.label)” for the ten decoders.
3. Keep the search fallback in `src/message/file-navigator.ts:62` “paths: await controller.fileNavigatorSearch” and its error handling.

## Implementation steps

1. Change FileNavigatorRpcCall in src/protocol/file-navigator.ts, FILE_NAVIGATOR_PARAMS in src/client-params/file-navigator.ts and dispatchFileNavigatorMessage and its search helper in src/message/file-navigator.ts. Update FileNavigatorControllerAdapter, the wrappers and matchSelectionAction in src/controller/file/navigator/adapter.ts, index.ts and selection.ts. Pass labels through FileNavigatorTab.tsx, useFileNavigatorIntents.ts, useFileNavigatorOpener.ts, useFileNavigatorSearch.ts, useSelectionAction.ts and file/navigator-menu-actions.ts under web/src/file-navigator/. Update the addressing comments there, in file/navigator-tab-types.ts, the protocol and the controller. Migrate existing test fixtures with the contract in this single step. Check with `$janissary/scripts/run.mjs check-diff` via `npm --silent run check:diff -- --quiet`.
2. Add the preceding-tab closure regression to src/controller.test.ts. Check with `$janissary/scripts/run.mjs check-diff` via `npm --silent run check:diff -- --quiet`.
3. Extend the closure rule in product/specs/file-navigator-tab.md and the existing paragraph in documentation/user-documentation/tab-types/file-navigator.md. Check with `$janissary/scripts/run.mjs check-diff` via `npm --silent run check:diff -- --quiet`.

## UI design

1. The tree header, row menu, search and chooser keep their existing controls, focus and keyboard behavior. A delayed action belongs to its original tree. A closed tree produces no new dialog or notification.

## Tests

- For requirements 1 and 2, update src/client-params/file-navigator.test.ts, src/client-params/index.test.ts and src/client/message.test.ts to accept labels and reject position-only and malformed requests. Check forwarding and results in src/message/file-navigator.test.ts, src/message/handler.test.ts and src/controller/file/navigator/adapter.test.ts.
- For requirements 1 and 8, update the payload assertions in web/src/file-navigator/FileNavigatorTab.test.tsx, useFileNavigatorIntents.test.ts, useFileNavigatorOpener.test.ts, useFileNavigatorSearch.test.ts and useSelectionAction.test.ts. Remove the menu's index fixture in file/navigator-menu-actions.test.ts and FileNavigatorOverlays.test.tsx. Exercise toggle, collapse, detail, both re-root forms, search, reveal, opener lookup, direct and chosen opens, selection lookup and execution, and docking.
- For requirement 3, use two real trees with a common folder in src/controller.test.ts. Capture the first tree's request, close an earlier tab and deliver the request. Only the first tree should expand. An index lookup would expand the second.
- For requirements 4–7, check closed-tab actions, search, choices and selection results in src/controller/file/navigator/index.test.ts and selection.test.ts. Keep the existing mixed-selection and missing-root cases.

## Out of scope

Tab renaming, pane movement, docking protocols and the lifetime of a label after reuse.

## Verification

Run `$janissary/scripts/run.mjs check-diff` via `npm --silent run check:diff -- --quiet`. Open two scratch directories with different contents in their `src` folders using `files`. Close the earlier navigator, expand `src` in the remaining tree and search for its file. The remaining tree should show its own file and reveal it on Enter. A missing row or a result from the other directory indicates failure.
