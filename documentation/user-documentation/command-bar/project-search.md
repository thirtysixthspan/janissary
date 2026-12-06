# Searching the project

<img class="agent-float" src="/agents/fariz-south-west.png" alt="" />

The search tab finds every place a phrase appears across your whole project and opens any match in the editor on the right line. Type the phrase on the command line:

```
search parseConfig
```

Or press `Cmd+Shift+F` while the app has keyboard focus, which does the same as a bare `search`. A focused full-screen harness or SSH terminal sends that chord to its program, and an embedded web page keeps it for its browser; switch to another app tab to start project search. Use [Quick open](/user-documentation/command-bar/quick-open) when you know a file's name and want to jump to it. Use the search tab when you want to know where something is used.

When `search` is disabled in the Commands tab, `Cmd+Shift+F` and bare `search` do nothing; the line is refused by the server.

## Open the search tab

There is only ever one search tab, titled `search`. Bare `search` opens it, or focuses it if it's already open. `search <phrase>` opens or focuses it and searches for that phrase straight away. If the tab is already open, the phrase replaces whatever was in its search bar and becomes the most recent entry in its term history.

The command searches once. The bar settling on the phrase doesn't start the same search again, and results arriving for a search already under way leave a partly typed query alone.

While the tab stays open, it keeps your last query, its results, and the two file fields. So `Cmd+Shift+F` takes you back to where you left off. Closing the tab forgets all of that, and the next search tab starts empty. Only the three toggles carry over.

## Search a workspace

A search follows the tab you start it from. Choose **Search for this** on a selection, type `search` in a tab's command bar, or press `Cmd+Shift+F` while that tab is focused. If the tab works in a workspace, local or remote, the search covers that workspace instead of the launch directory:

- a shell or harness tab that owns a workspace clone searches that clone
- an agent monitor searches its run's workspace, even after the run ends
- an editor showing a file from a clone searches that clone
- a file navigator rooted in a clone searches that clone
- the search tab itself keeps the workspace it already has

Any other tab searches the launch directory.

The header, left of the file fields, shows where the search is looking: `$root` for the launch directory, `$workspace/<name>` for a local clone, or the remote host followed by the path.

There's still one search tab. Starting a search from a different workspace switches it there, and the new results replace the old ones. A bare `search` or `Cmd+Shift+F` from another workspace reruns your current query there. From the same workspace it just focuses the tab. If the query is empty, the old results are cleared and the tab shows `Type to search`. Your term history and file fields come along when the tab switches.

If the workspace is still being created, or no longer exists, nothing opens. The notifications feed shows `Search: the workspace of "<name>" is not ready yet.` or `Search: the workspace of "<name>" is no longer available.`

A remote workspace is searched on its host, and only matching rows come back over the connection. Its results appear together when the scan completes. While it searches there, the search tab keeps the remote session open, and lets it go when it switches to another workspace or closes. If the search tab can't connect to the remote workspace, you see the `no longer available` line and nothing is searched, not even a phrase you typed. The tab keeps the workspace it had. If that was a remote workspace it can no longer reach either, the tab moves to the launch directory and clears the results it showed. A search that was running when the failed attempt arrived starts again in the workspace the tab ends up with.

When the workspace goes away, the search tab closes on its own, and any search still running stops. For a local clone, that happens when you close the last tab that owns it. For a remote workspace, it happens when the remote session ends, for example when you end it from the connections panel. Closing just the remote tab you searched from leaves the search tab open, because the search tab keeps the session going. The tab closes without a notification, and it stays open if closing it would quit the app. It closes even when no browser is connected. A workspace that is only offline doesn't close it.

## Type a search

The search bar sits at the bottom of the tab, where command bars always sit, and uses the same styling as a shell tab's. Its prompt reads `search >`, so you don't mistake it for a shell. Results update a moment after you stop typing, so you don't press `Return` to search. Emptying the bar clears the results and shows `Type to search`. A bar holding only spaces counts as empty, and an empty query is never added to the term history.

![The search tab with "tides" typed in its search bar. Above it, three matches from src/tides.ts and sample.md are stacked upward, each with a dimmed file-and-line header and the lines around the match. Two empty file fields sit across the top, and the three toggles sit at the right end of the search bar.](/screenshots/search-tab.png)

Three toggles sit at the right end of the search bar. Each one is off by default, and each change reruns the search at once:

| Toggle | When on |
|---|---|
| `.*` **Regular expression** | The query is a regular expression. Off, it is plain text, and punctuation matches itself. |
| `Aa` **Match case** | The query is case-sensitive. |
| `W` **Whole word** | A match must be a whole word, not part of a longer one. Works with the other two. |

The toggles are remembered across restarts, so the tab opens with them the way you left them. Your query, the file fields, and the term history are not remembered.

<img class="agent-float left" src="/agents/idris-south-east.png" alt="" />

A regular expression that doesn't compile starts no search. The tab shows the reason in the engine's own words, such as `Invalid regular expression: /[unclosed/i: Unterminated character class`. The same line goes into the transcript of the tab you opened the search from. Fix the pattern and the next one that compiles searches as usual.

With the search bar focused, `↑` steps back through the terms this tab has searched and `↓` steps forward again. Stepping past the newest term brings back what you were typing. A partly typed term gets a ghost completion from that same list; press `→` or `End` to accept it. Searching a term again moves it to the newest place rather than listing it twice. Flipping a toggle or editing a file field reruns the term already in the bar and doesn't add it to the list again. Closing the tab clears the list.

## Choose which files to search

The search covers every file under the directory the app was launched from, or under the workspace it follows. In a Git project, that means every tracked file plus every untracked file your `.gitignore` doesn't exclude, so `node_modules` stays out. A tracked file is searched even if `.gitignore` also matches it. If the directory isn't in a Git repository, or Git can't list it, the search walks the folders itself. That walk doesn't read `.gitignore`, so `node_modules` and build output are searched. It skips only `.git`, `.svn`, `.hg`, `.DS_Store`, and `Thumbs.db`. [Quick open](/user-documentation/command-bar/quick-open) lists files the same way.

Four kinds of file are skipped. Files larger than 2 MB are too large for the editor to open, so they never show up. A file counts as binary when a null byte appears in its first 8 KB; a file whose first null byte comes later is searched as text. Secret files are also skipped, as are files reached through a symbolic link whose real target lies outside the workspace. The same skips apply to a file grep and to a search of a remote workspace, so a protected file's contents never appear as a result.

The **Files to include** and **Files to exclude** fields across the top narrow that set. Each takes glob patterns separated by commas, such as `*.md, docs`, and editing either one reruns the search. The header is a single line: both fields share it with the tab's split control, which sits at the right-hand end.

A pattern with no `/` in it matches at any depth, so `*.md` finds Markdown files in every folder. A pattern with a `/` is anchored to the project root, so `src/*.ts` covers `src/` and nothing below it. A plain name that isn't a wildcard also names a folder and everything inside it, so `docs` works like `docs/**`. A leading `./` or a trailing `/` changes nothing. Patterns are case-sensitive on every platform, so `*.TS` doesn't match `a.ts` even on a case-insensitive disk.

An empty include searches everything, and an empty exclude removes nothing. When both name a file, the exclude wins. A pattern that matches nothing narrows the search to nothing. Because the comma always separates patterns, you can't use a brace list like `{a,b}`.

## Read the results

Each match gets its own entry, in file path order and then line order. The entry has a dimmed header with the file's path and the line number, then the match with two lines of context above and two below. Every entry repeats the path, so it reads on its own. Context stops at the start or end of a file rather than padding. A thin rule separates one entry from the next.

The context is two lines on screen, not two lines of the file. A matching line long enough to wrap fills as many of those displayed lines as it can itself. The lines next to the match make up whatever it can't. A match deep inside a very long line shows only the part of that line around it and none of the neighbouring lines.

Results stack upward. The first match sits at the bottom of the window, just above the search bar, and later matches build up above it. Local rows appear while the search is still running. Each matching file's rows appear as soon as that file and the earlier files in its group resolve, so the window doesn't wait for the rest of the group. Remote rows appear together when the scan completes. The window stays on the first match so nothing scrolls away while you read.

The results sit in their own framed window that scrolls inside the tab, so a long list never pushes the search bar out of view. The frame looks the same whether or not the window has focus. The selected entry gets a colored left border only while the results have focus. Move focus to the search bar and the border fades, but your selection stays; focus the results again and the border returns.

A search stops after 250 matches. There's no count of matches or files anywhere in the tab. The body shows `Searching…` while a search runs, and `No matches found for "<query>".` when one finishes with nothing.

If one matching step takes longer than one second, the search ends with the error `Search matching exceeded its 1000 ms deadline`. When no rows were found yet, the window shows that reason. When rows were already found, they stay on screen and the reason is not shown, so a short list can mean the search stopped early. Other failures end the search with a one-line reason instead of a stack trace. Rows already found stay on screen in that case too. Either way, you can run another query normally.

Starting another search or closing the tab ends the current one quietly, with no cancellation message. A search is reported as cancelled only when it actually was cancelled.

## Open a match

<img class="agent-float" src="/agents/selim-south.png" alt="" />

`Tab` moves focus from the search bar to the results, and `Tab` again moves it back. `Shift+Tab` still moves focus out of the tab as usual. Clicking an entry selects it and focuses the results.

With the results focused, `↑` moves up the window to a later match and `↓` moves down to an earlier one. They stop at the ends rather than wrapping. `Home` and `End` jump to the first and last match. Press `Return` to open the selected match, or double-click any entry.

Rows that arrive while a search is still running never move a match you picked with the keyboard, and they never scroll the window. Highlight a result early and it stays the highlighted one as more rows land, so the window scrolls only when you move it yourself with the arrow keys. Moving the highlight scrolls the window only as far as it must to keep that entry in view.

Opening a match puts the file in an [editor tab](/user-documentation/tab-types/editor) with the matching line centered. A file that's already open is focused rather than opened twice. The search tab stays open with its query and results, so you can open the next match without searching again.

A match from a remote workspace opens a local copy of the file. Saving it writes your change back to the remote workspace for as long as the search tab holds that workspace's connection. If the copy can't be fetched, nothing opens.

A match that is still on screen after the tab switches workspaces opens the file from the workspace that produced it. For a remote workspace, that works only while the tab still holds its connection. Once it lets go, clicking the match does nothing.

The search tab is a live view. It isn't restored.
