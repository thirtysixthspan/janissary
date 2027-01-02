# Add an AI assist bar with a persona picker to the editor tab

**Complexity: 8/10** — ~480 added lines, 22 files, 41 requirements, 60 scenarios (p=8.50)

## Goal

Give the editor tab a visible, keyboard-reachable way to ask an AI persona for an edit. The feature text asks to "trigger ai assisted editor mode using cmd + > or with a new icon added to the metadata bar", which "should pop up a bar styled like the command bar where the user can enter a query" with "an persona picker, like the task picker, that appears with the bar". Today the only way in is typing `>` on an empty line and naming a persona by hand, which a user has to already know about. The bar replaces that inline request line, so the editor ends up with one way to ask for an edit.

## Requirements

Opening the bar

1. Pressing Cmd+> while the document has the keyboard opens the bar with the keyboard in its query. ("trigger ai assisted editor mode using cmd + >")
2. Clicking a new icon in the metadata row opens the bar the same way. ("or with a new icon added to the metadata bar")
3. Pressing Cmd+> or clicking the icon while the bar is open moves the keyboard into the query and changes neither the query nor the selected persona. (Settled answer: "Return the keyboard to the bar")
4. The icon is disabled and Cmd+> does nothing until the document has loaded. (Established behavior: there is no buffer to send before then)
5. The icon and Cmd+> do nothing while proposed changes are under review. (Established behavior: every keystroke is suppressed during review)
6. The bar takes a typed query and is styled like the command bar. ("a bar styled like the command bar where the user can enter a query")

Choosing a persona

7. A persona list appears with the bar. ("provide an persona picker, like the task picker, that appears with the bar")
8. The list groups personas under `Project` and `Janissary` headings, project first, and leaves out a heading with no personas under it. ("There should be a section for project and janissary personas"; order and empty sections follow the task picker)
9. The list holds only personas from `ai/personas/editor`. ("Editor personas should be limited to those listed in ai/personas/editor")
10. The first time the bar opens in a tab, `assistant` is selected. ("the default persona selected should be the janissary assistant persona")
11. When the project has its own `assistant` editor persona, that one is selected and `assistant` appears once, under `Project`. (Settled answer: "The project's assistant")
12. When no persona is named `assistant`, or the remembered persona no longer exists, the selection falls back to `assistant` and then to the first persona in the list.
13. Up and Down move the selection one persona, skip headings, and stop at the ends of the list. ("up and down arrows navigate the persona list"; stopping at the ends follows the task picker)
14. In a query of several lines, Up and Down move the text cursor between its lines, and move the persona selection only from the first line (Up) or the last line (Down). (Settled answer: "Several lines, arrows move the cursor first")
15. Clicking a persona selects it, submits nothing, and leaves the keyboard in the query. ("a mouse click selects the persona")
16. The list is read each time the bar opens, so a persona file added or removed while the tab is open shows up the next time. (Settled answer: "Next time the bar opens")
17. With no personas at all, or when the list can't be read, the list shows `(no personas)` and Return sends nothing. Before the first reply arrives the list shows only its title.

Sending a query

18. Return sends the query to the selected persona. ("hits return to submit. the currently selected persona is used.")
19. Shift+Return adds a line break without sending. (Settled answer: "Several lines, arrows move the cursor first")
20. Return with an empty or blank query sends nothing. (Established behavior: today's request line does the same)
21. Return while an input method is composing text sends nothing, and Up and Down then leave the persona selection alone.
22. Text selected in the document is pointed out to the persona with the request, every selection when there are several. (Settled answer: scope extra "Send the selected text")
23. With nothing selected, the persona is told which line the document's cursor is on. (Settled answer: scope extra "Send the cursor position")
24. A selection is a hint: the persona may still propose changes anywhere in the document, and each one is shown for review. (Settled answer: "Yes, the selection is a hint")

While a request runs and during review

25. After Return the bar stays open with its query and shows that the request is running. (Settled answer: "Stay open until changes are accepted")
26. The bar stays open during review and closes once every change is resolved and at least one was accepted. (Same answer)
27. When every change is declined, nothing is proposed, or the request fails, the bar stays open with its query intact so it can be edited and sent again. Return, or a click on the badge, also sends the same query again unchanged. (Same answer; settled answer: "Let Return send it again")
28. After every change is declined, the keyboard goes to the query. (Settled answer: "The query")
29. A badge at the right end of the bar reads `agent?` when there is no persona, `query?` while the query is blank, `run` once it can be sent, `running...` while a request runs, and `no suggestion` after a request that proposed nothing or failed, until the query or the selected persona changes. It is hidden during review. (Settled answer: "The same badge as today")
30. Clicking the badge while it reads `run` or `no suggestion` sends the query. (Same answer; settled answer: "Let Return send it again")
31. While the bar is open and nothing is under review, clicking the document moves the keyboard there and edits it as usual, including while a request runs, and the bar keeps its query. (Settled answer: "Yes, the bar stays open")
32. Tab in the query moves the keyboard to the document and leaves the bar open. (Settled answer: "Move to the document")

Closing the bar

33. Escape in the query closes the bar and returns the keyboard to the document. A request still running is discarded: its reply opens no review. (Settled answer: "Also decline everything in review") Escape in the document leaves the bar open and keeps its usual meaning there.
34. Escape during review, wherever the keyboard is in the tab, declines every unresolved change, keeps the accepted ones, and closes the bar. (Same answer)
35. After a running request is discarded, a bar opened before its reply arrives reads `running...` and sends nothing until the reply comes in. (Follows from one request at a time)
36. Opening find closes the bar as Escape does, and opening the bar closes find. (Settled answer: "The newer one closes the other")
37. Reopening the bar in the same tab selects the persona that was selected when it closed. (Settled answer: "The last persona used")
38. Reopening the bar restores the query it held when it closed if that text was never sent, and otherwise starts empty. Text changed after it was sent counts as never sent. (Settled answers: "last persona and query if the query was never submitted", "The changed text")
39. Switching to another tab and back leaves the bar, its query, and its request as they were, and returns the keyboard to whichever of the query or the document had it. (Established behavior of today's request line)

Replacing the inline request line

40. Typing `>` on an empty line types a literal `>` into the document. (Settled answer: "Replace it with the bar")
41. Opening, typing in, and closing the bar never changes the document, marks it unsaved, or sends the query text to a monitor watching the buffer. (Settled answer: protected behavior "Query stays out of the file". The existing test covers the inline line this plan removes, so a new test is required.)

## Design decisions

- This plan lands after the backlog feature "personas in the janissary project should be available in other projects, and overridden when a persona file with the same name is present". That feature owns finding Janissary's personas and the override. This plan needs two things from it: a listing of the effective editor personas, one per name, and a `loadPersona` that resolves a name to the same file that listing names. (Settled answer: "Wait for the other feature")
- The server says where each persona came from and the client only groups them, as the task picker does. If the prerequisite's listing already carries the origin, use it. If it returns bare names, extend it to return the origin it already knows.
- Recognize the chord in the editor's own key table as Cmd with either `>`, or `.` and Shift, because macOS browsers report the unshifted character while Cmd and Shift are both held. Match no physical key code. On a layout neither form covers, the icon opens the bar. Sources: https://raw.githubusercontent.com/marijnh/w3c-keyname/master/index.js, https://raw.githubusercontent.com/codemirror/view/main/src/keymap.ts, https://bugzilla.mozilla.org/show_bug.cgi?id=1627590
- Ignore every key the bar would act on while an input method is composing, checking both the composing flag and key code 229, as `QuestionPanel` does. Sources: https://developer.chrome.com/docs/modern-web-guidance/guides/forms/ime-safe-enter-submit, https://bugs.webkit.org/show_bug.cgi?id=317127, https://bugs.webkit.org/show_bug.cgi?id=165004
- Keep DOM focus in the query while the list is in use, and expose the selected persona through `aria-activedescendant` on a grouped listbox. Sources: https://www.w3.org/TR/html-aria/, https://www.w3.org/WAI/ARIA/apg/patterns/listbox/examples/listbox-grouped/, https://developer.mozilla.org/en-US/docs/Web/Accessibility/ARIA/Reference/Attributes/aria-activedescendant
- Remember the chosen persona by name and derive the selected row while rendering. Names are unique once the override is applied, and the list arrives after the bar opens, so a stored row number could land on a heading. Sources: https://tkdodo.eu/blog/deriving-client-state-from-server-state, https://react.dev/learn/you-might-not-need-an-effect, https://kentcdodds.com/blog/dont-sync-state-derive-it
- The bar's query is an ordinary text field inside `CommandBarShell`, so cursor movement, selection, clipboard, and undo come from the browser. The bar does not use `useCommandBarKeys`, which binds Up and Down to command history. Text chosen in the clipboard-history popup while the query has the keyboard goes into the query, which `web/src/paste-into-surface.ts` already does for any focused field outside the document.
- The bar keeps the keys it acts on and the keys `actionForKey` claims for the buffer, and lets every other chord reach the window. Cmd+P, Ctrl+G, and tab switching therefore work from the bar as they do from the document, and Ctrl+A still moves to the start of the line. Cmd+S saves the file, Cmd+F opens find, and Cmd+Shift+E does nothing, as in today's request line.
- The query stays editable while a request runs. Only the badge says it is running. During review the query ignores every change.
- "Never sent" compares text: the bar remembers the text it last sent, and closing it keeps the current text only when the two differ.
- The cursor's line and the selections are read from the document when the query is sent, not when the bar opens, because the document stays editable in between. The selected text and the quoted cursor line go inside the same delimited block that marks the buffer as data rather than instructions.
- A request sends the cursor's line number and, for each non-empty selection, its first and last line numbers and its text. The server quotes the cursor's line from the content it already receives, because a model counts lines unreliably in text with no line numbers.

## Preserved behavior

Tests 1 to 3, 5, and 7 drive a request through the inline line today. Their setup changes to open the bar, and their names and assertions about the behavior stay.

1. **Change review.** Every proposed change previews in the document and resolves on its own, in any order. Resolving one change must never resolve, hide, or apply another. Test: `previews multiple hunks simultaneously and resolves them independently` in `web/src/editor/EditorTab.test.tsx`.
2. **Undo after accepting.** Each accepted change is one undo step. An undo right after accepting must never also take back typing done before the request. Test: `records an accepted hunk as its own undo step, separate from the typing before it` in `web/src/editor/EditorTab.test.tsx`.
3. **Unsaved edits are sent.** The persona gets the document as it stands. A request must never carry the saved file in place of the live buffer. Test: `fires an editorSuggest request from the query text and opens the pending set` in `web/src/editor/useEditorSuggest.test.ts`.
4. **Failure notifications.** An unknown persona, a failed request, and an empty reply each post a notification naming the persona. None of them may fail silently. Test: `notifies and returns no hunks for an unknown persona` in `src/editor-suggest/handler.test.ts`.
5. **One request at a time.** A second request in a tab must never be sent while one is running or under review. Test: `ignores a second request while one is already pending` in `web/src/editor/useEditorSuggest.test.ts`.
6. **Find overlay keys and focus.** Escape closes find, leaves the cursor on the previewed line, and returns the keyboard to the document. Find must never leave the keyboard in a closed overlay. Test: `closes on Escape and leaves the cursor on the previewed line` in `web/src/editor/EditorTab.test.tsx`.
7. **Find during review.** Cmd+F must never open find while changes are under review. Test: `stays closed while a persona suggestion is pending` in `web/src/editor/EditorTab.test.tsx`.
8. **Separate monitor personas.** A monitor persona must never appear in the editor's list, nor an editor persona in the monitor's. Test: `scopes personas by kind: a name under one kind is invisible to the other` in `src/personas.test.ts`.

## Assumptions

1. Today the persona list reply carries bare names with no origin: `src/protocol-schemas/editor-results.ts:6` `editorPersonas: z.object({ names: z.array(z.string()) })`.
2. The list is fetched once per mounted editor: `web/src/editor/useEditorSuggest.ts:89` `void client.request({ method: 'editorPersonas', params: {} })`.
3. A request names its persona by name alone: `src/protocol-schemas/editor.ts:27` `editorSuggest: z.object({ url: z.string(), persona: z.string(), content: z.string(), prompt: z.string() })`.
4. One request runs per editor tab at a time, and closing the request line only marks its reply to be dropped: `web/src/editor/useEditorSuggest.ts:78` `if (firingRef.current) firingCancelledRef.current = true;`.
5. Typing `>` on an empty line is intercepted in one place: `web/src/editor/handleSuggestKeyDown.ts:119` `e.key === '>' && !e.metaKey && !e.ctrlKey`. Without it the key reaches `web/src/editor/keys.ts:78` `function plainAction(e: KeyLike)` and is inserted.
6. Cmd+> and Cmd+Shift+. have no binding in the editor's key table today: `web/src/editor/keys.ts:37` `function metaAction(e: KeyLike)`. The core table is read before any plugin chord, so no editor plugin can shadow it.
7. A mouse-up in the metadata row puts the keyboard in the document: `web/src/editor/EditorTab.tsx:121` `const onMetaMouseUp`. It fires before the click, so the icon's own click handler has the last word on focus.
8. `web/src/editor/EditorTab.tsx` is near the 200-line limit, at about 168 counted lines.

## Existing functionality

1. `src/editor-suggest/handler.ts:30` `editorSuggest` resolves the persona, builds the prompt, and sends it through the tab's core ACP pipeline. The bar sends its query through it.
2. `web/src/editor/usePendingHunks.ts:15` `usePendingHunks` owns the changes under review. The bar uses it as it is, apart from one added way to clear everything left.
3. `web/src/pickers/task-picker-keys.ts:34` `flattenVisibleTaskRows` is the precedent for `Project` and `Janissary` headings over server-ordered entries. The bar follows its wording and order and imports nothing from `pickers/`, which is another feature's directory.
4. `web/src/shared/command-bar/CommandBarShell.tsx:42` `CommandBarShell` draws the command bar around an auto-growing text field, with a `trailing` slot for the badge and a `busy` dot.
5. `web/src/shared/command-bar/command-caret-lines.ts:11` `isCaretOnFirstLine` and `isCaretOnLastLine` decide when Up or Down leaves a query of several lines, counting wrapped rows.
6. `web/src/shared/command-bar/useCommandBarInset.ts:3` `COMMAND_BAR_HEIGHT` publishes the bar's height on the tab frame, which already seats the host's pickers above a command bar.
7. `web/src/shared/line-find/LineFind.tsx:46` `onMouseDown={(e) => e.preventDefault()}` keeps focus in the input when a row is pressed.
8. `web/src/shared/questions/QuestionPanel.tsx:107` `event.nativeEvent.isComposing || event.nativeEvent.keyCode === 229` is the input-method check to copy.
9. `web/src/editor/EditorSaveButton.tsx:10` `EditorSaveButton` is the model for the new icon button.
10. `web/src/editor/model.ts:78` `orderedSelections` and `textIn` give each selection's text in document order.

## Implementation steps

The prerequisite feature must be on `master` before step 1. Each step builds on the one before and leaves the tree green. Steps 3 and 4 land in the same pull request, so the spec never describes a removed feature. `$janissary/scripts/run.mjs check-diff` is the build command and the check for every step.

1. **Tell the client where each persona came from.** In `src/protocol-schemas/editor-results.ts`, replace the `names` field of `editorPersonas` with `personas`, a list of `name` and `source`, where `source` is `project` or `janissary`. Name the entry type `EditorPersona` in `src/protocol/editor.ts`, derived from the schema as `SuggestHunk` is. Update `editorPersonas` in `src/controller/editor-adapter.ts` and `src/message/editor.ts` to answer the prerequisite's effective editor personas, project ones first and then Janissary ones, each group by name. `useEditorSuggest` reads the names out of the new shape, so the inline line keeps working until step 3.
2. **Tell the persona what the user is pointing at.** In `src/protocol-schemas/editor.ts`, add two fields to `editorSuggest`: `cursorLine`, a 1-based line number, and `selections`, a list of `startLine`, `endLine`, and `text`. In `src/editor-suggest/`, add `user-position.ts`, a pure function that turns the content, cursor line, and selections into prompt text. With selections, it says the user has this text selected, that "this" in the request most likely means it, and that changes elsewhere are allowed, and it quotes each selection with its line numbers. Without, it says which line the cursor is on and quotes that line and its neighbors. A cursor line past the end of the content is treated as the last line. `editorSuggest` in `handler.ts` places the quoted text between the same delimiter pair as the buffer. On the client, add `user-position.ts` in `web/src/editor/`, which reads the cursor line and the non-empty selections from an `EditorState`, and send both fields from `useEditorSuggest`.
3. **Replace the inline line with the bar.**
   - Add `web/src/editor/assist-bar.ts`, pure: resolve the selected persona from the remembered name, step the selection, and choose the badge's text and whether it can be clicked. Stepping moves one place in the server's flat persona list and stops at its ends. Headings never enter that list, so there is nothing to skip and no need for the pickers' row arithmetic.
   - Reduce `useEditorSuggest` to the request itself: send a persona name and a query with the live buffer, report whether a request is running and whether the last one came back with nothing, discard a running reply, and expose the pending changes. It no longer knows about a query line.
   - Add `web/src/editor/useAssistBar.ts`, which owns whether the bar is open, the query, the last text sent, the remembered persona name, the persona list, and whether the query or the document holds the keyboard. It fetches the list on each open and keeps showing the previous one until the reply arrives. A failed fetch leaves the list empty.
   - Add a dismissal to `usePendingHunks` that clears the whole set at once without touching the buffer. Accepted changes are already in the buffer, so nothing else needs resolving.
   - Add `web/src/editor/assist-bar-keys.ts`, which maps a key pressed in the query to one of the bar's actions in this order: hand the key to an open window overlay, ignore it while composing, apply the review rule, apply the bar's own keys, then let the rest through as `Design decisions` describes.
   - Add `web/src/editor/EditorAssistBar.tsx`, which renders `CommandBarShell` with the badge in `trailing`, and `web/src/editor/PersonaList.tsx`, which renders the list above it and puts a heading over each source that has personas. Extend `CommandBarShell` with an optional placeholder and optional ARIA attributes for the text field. Existing callers pass neither and render as before.
   - Add `web/src/editor/EditorAssistButton.tsx` and place it just before `EditorSaveButton` in `EditorMetaRow`. Add its glyph to `web/src/shared/icons.ts` as `askPersonaIcon`.
   - Add an `assist` action to `metaAction` in `web/src/editor/keys.ts`. In `useEditorInteractions`, have it open the bar, have find close the bar, and keep the rule that suppresses every key during review, now held there instead of in `handleSuggestKeyDown`, with Escape declining what is left.
   - In `EditorTab`, mount the bar, close find when the bar opens, and send focus to the query rather than the document when the query last held it: on tab activation, when a window overlay closes, and from the tab's `focus` handle. The removed query wiring makes room under the line limit. If the file still passes it, move the focus-return callbacks into `web/src/editor/useEditorFocus.ts`.
   - Delete `handleSuggestKeyDown.ts`, `handleSuggestPillClick.ts`, `suggest-request.ts`, `useSuggestQueryLine.ts`, and their tests. Remove the query row, the pill, and the `query`, `pill`, `pillFocused`, and `gutterNumber` props from `EditorLines.tsx` and `render.tsx`, the query target from `useEditorMouse.ts`, and the query branches of paste and text input from `useEditorInteractions.ts`. In `web/src/theme.css`, drop `.editor-row-query` and `.editor-suggest-pill-focused`, and keep the rest of the `.editor-suggest-pill` styles for the badge.
4. **Update the specs and in-app help.** In `product/specs/editor-tab.md`, rewrite "In-editor persona suggestions" around the bar, and update the metadata row's actions, "Keyboard input", "Finding a line", and the plugin-chord paragraph that mentions the query line. Update the mention in `product/specs/monitoring.md` if its wording no longer fits. In `help/keys.md`, replace the `>` row of the editor table with Cmd+>, and add the bar's own keys.

## UI design

1. **Metadata row icon.** One icon button in the actions group just before the save button, with a speech-bubble glyph and the save button's styling. Its tooltip and accessible name are both `Ask a persona`. It is dimmed until the document has loaded. (Settled answers: "Speech bubble", "Ask a persona")
2. **The bar.** A command bar across the bottom of the editor tab, floating over the document so that opening it moves no text. (Settled answer: "Bottom, list above the bar")
   - It has the command bar's dot, prompt glyph, and text field, and grows with the query as the command bar does. The dot blinks while a request runs.
   - The empty field shows `Describe the change`, which is also its accessible name. (Settled answer: "Describe the change")
   - The badge sits at the right end, in the colors of today's status pill.
   - While the bar is open the document can scroll past its end by the bar's height, published as `COMMAND_BAR_HEIGHT` on the tab frame, so the last line and the accept and decline icons beside it are never stuck behind the bar.
3. **The persona list.** Directly above the bar, in the task picker's row, heading, and selected-row styles, with the title `personas`. A long list scrolls and keeps the selected row in view.
   - It shows only while the query holds the keyboard. It hides while a request runs, during review, and while the document holds the keyboard, leaving just the bar. (Settled answer: "Only while the query has the keyboard")
   - Switching to another application and back does not hide it.
   - It is a listbox named `Personas`, with a labelled group for each heading and one option per persona. The query field points at the listbox and at the selected option while the list is shown.
4. **Keys in the query.**

| Key | Action |
| --- | --- |
| Return, Cmd+Return, Ctrl+Return | Send the query |
| Shift+Return | Add a line break |
| Up / Down | Move the persona selection, or the text cursor inside a query of several lines |
| Tab | Move the keyboard to the document |
| Shift+Tab | Move to the next application section, as from a command bar |
| Escape | Close the bar; during review, also decline the remaining changes |
| Cmd+S / Ctrl+S | Save the file |
| Cmd+F | Close the bar and open find |

   `help/keys.md` binds nothing else to Cmd+>.

```
 notes.md  2.1 KB  ~/project/notes.md              [folder] [speech] [save] ...
 1  # Notes
 2  The first paragraph of the document.
 ------------------------------------------------------------------------------
 personas
 PROJECT
   copy-editor
 JANISSARY
   assistant                                                        (selected)
 ------------------------------------------------------------------------------
 * > shorten the first paragraph                                          [run]
```

Client code stays in `web/src/editor/`. The server owns which personas exist and where they came from. Everything the bar holds is view-local state that lasts as long as the tab.

## Tests

Server

- `src/controller/editor-adapter.test.ts` and `src/message/editor.test.ts`: the reply carries each persona's name and source, project first. (8, 9)
- `src/client-params/editor.test.ts`: accepts a request with a cursor line and selections, and refuses one missing either or with a selection of the wrong shape. (22, 23)
- `src/editor-suggest/user-position.test.ts` (new): one selection, several selections, no selection, a cursor on the first line, on the last line, on a blank line, and past the end. (22, 23)
- `src/editor-suggest/handler.test.ts`: selected text and the quoted cursor line land inside the delimiter pair, and the prompt says changes elsewhere are allowed. (22, 23, 24)

Client

- `web/src/editor/assist-bar.test.ts` (new): no personas, the default, a project `assistant`, a remembered persona that is gone, no `assistant`, stepping from the last project persona to the first Janissary one and at both ends, and every badge text. (10 to 13, 17, 29)
- `web/src/editor/user-position.test.ts` (new): a bare cursor, one selection, several in document order, and an empty selection left out. (22, 23)
- `web/src/editor/keys.test.ts`: Cmd with `>`, and Cmd+Shift with `.`, both map to the new action, and Cmd+`.` alone maps to nothing. (1)
- `web/src/editor/assist-bar-keys.test.ts` (new): each key in the table above, both composing signals, a blank query, keys during review, and a window chord let through. (14, 18 to 21, 32 to 34)
- `web/src/editor/useEditorSuggest.test.ts`: rewritten around sending a query, covering a discarded reply, a failed request, an empty reply, the same query sent again after each of those two, and a second request while one runs. (25, 27, 30, 35)
- `web/src/editor/useAssistBar.test.ts` (new): the list is fetched on each open, a failed fetch, the remembered persona, unsent text restored, sent text cleared, and text edited after sending restored. (16, 37, 38)
- `web/src/editor/PersonaList.test.tsx` (new): both headings, a section left out when empty, `(no personas)`, a click that selects without submitting or moving focus, and the names and selection on the listbox, groups, and options. (7, 8, 15, 17)
- `web/src/editor/EditorTab.test.tsx`: open from the chord and the icon, both again while open, before loading and during review, edit the document while the bar is open, close on acceptance, stay open and refocus after declining all, Escape while running and during review with one change already accepted, find and the bar closing each other, a clipboard-history paste into the query, the keyboard after a tab switch and after a window overlay closes, and a literal `>` on an empty line. One test asserts that opening, typing in, and closing the bar leaves the document unchanged, clean, and unsent to a monitor. (1 to 6, 25 to 36, 39 to 41)
- `web/src/shared/command-bar/CommandBarShell.test.tsx`: the placeholder and ARIA attributes reach the field, and are absent when not given. (6, 7)
- Delete the tests that only cover the removed inline line, including those in `EditorLines.test.tsx`, `render.test.tsx`, `useEditorMouse.test.ts`, and `useEditorInteractions.test.ts`.

## Out of scope

- Finding personas in the Janissary installation and the project-over-Janissary override, for the editor and for `monitor`. The backlog feature this plan waits for owns both.
- Any second way to ask a persona from the editor, including a typed command.
- Persona descriptions in the list, and recall of earlier queries. Both were offered and not chosen.
- Keeping proposed changes inside the selection.
- Dropping a file from the file navigator onto the bar.
- Limiting or changing how a proposed change finds its place when the text it replaces appears more than once.
- Remembering the bar's state after the tab closes or the app restarts.

## Verification

Run `$janissary/scripts/run.mjs check-diff`.

Then check the running app in a project that has one editor persona of its own, such as `ai/personas/editor/copy-editor.md`:

1. Open a text file and press Cmd+>. The bar opens at the bottom with `assistant` selected under `Janissary` and `copy-editor` listed under `Project`. If nothing opens, the chord is not recognized in this browser.
2. Press Up, type `shorten this`, and press Return with a sentence selected in the document. The badge reads `running...`, the list hides, and the reply previews a change to that sentence.
3. Decline the change. The bar is still open with its query and the keyboard. Send it again, accept the change, and the bar closes. One undo restores the sentence.
4. Press Cmd+> again. The query is empty and `copy-editor` is still selected. Type something, press Escape, and reopen: the text is back.
5. Type `>` on an empty line. A plain `>` appears in the document.
6. With VoiceOver on, open the bar and press Up and Down. Each persona's name is announced while the keyboard stays in the query. Silence means the selected option is not exposed.
