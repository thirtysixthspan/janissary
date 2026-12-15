### close

Close the current tab, or name a tab to close it. Closing a harness tab with descendants closes its whole subtree, and a pane that showed a closed descendant then shows the nearest surviving ancestor. Closing the last qualifying root itself exits the application, after confirmation, even when that root has open descendants. Cancelling that quit confirmation leaves the whole branch, and its runs, open. Descendants, docked tabs, and the `system` shell tab don't count for this, so closing a descendant never exits the application; a tab counts as a root only when it has no parent, and its own tab identity alone does not make it a child. `/exit` is an alias of `/close`. When `close` is disabled in the Commands tab, `close` lines are refused: no tab closes and no save prompt opens. Closing the last qualifying root itself from `Cmd+W`/`Ctrl+W` or the tab strip still opens the quit confirmation first; confirming dispatches `quit`, which the server refuses when `quit` is disabled.

**Usage**

`close`

`close <tabname>`

`/close`

`/exit`

**Use cases**

- Close the tab you are using.
- Close a different tab by its label or display alias.
- Cancel a dirty named close to keep the tab open and return to its editor.

**Examples**

- `close` closes the current tab.
- `close page-2` closes the tab labelled `page-2`.
- If `close alpha.txt` opens a save dialog while another tab is current, pressing Escape activates `alpha.txt` and returns focus to its editor.
