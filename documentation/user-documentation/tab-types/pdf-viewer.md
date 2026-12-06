# PDF viewer

<img class="agent-float" src="/agents/aslan-south.png" alt="" />

`open <file>.pdf` shows a PDF in its own tab, rendered inside Janissary rather than handed to your operating system.

```
open paper.pdf
```

`pdf <path>` does the same thing, and takes the same paths and wildcards `open` does. If that document is already open, either command focuses the existing tab instead of creating a duplicate.

The tab's header shows the file's name, size, and location. Once the document loads, it also shows the page you are on out of the total and the view controls. The Split action sits at the right of the header whenever the tab shows one, even before the document loads or after it fails. The document fills the space below. The tab's name in the strip is the file name, and it carries a × close button, which closes that tab without selecting it first. Its internal label starts with `pdf` and gains a number when needed, such as `pdf-2`.

A PDF tab has no command bar and no transcript. You work it with the mouse, the header controls, and the keys below. The page and zoom controls, and the keys, act on the document once it has loaded.

## Two ways to read

A PDF tab opens showing **one page at a time**, fitted to the tab. The stacked-pages button in the header switches to **continuous scroll**, where every page runs down one scrolling column, and back again. The button says what the click will do — `Continuous scroll` while you are on one page, `Single page` while you are scrolling — and switching keeps the page you were on.

| Control | Single page | Continuous scroll |
|---|---|---|
| **Previous page** / **Next page** buttons | Previous / next page; disabled at the ends | Hidden |
| `↑` / `↓` | Previous / next page | Scroll a step |
| `PageUp` / `PageDown` | Previous / next page | Scroll a screenful |
| Scroll wheel | Scroll | Scroll |

The keys belong to one PDF tab at a time. A centre PDF answers while it is the current tab among the centre panes and focus is not inside another tab, even when focus rests on its own page. A PDF tab docked into a sidebar answers only while focus is inside it. A PDF tab hidden behind another tab, or in the inactive split pane, ignores the keys. So does the current centre PDF while focus is in another tab, such as a docked shell.

When the document overflows the stage, you can also drag its scrollbars to move through it.

## Jumping between pages

The pages button in the header shows a strip of page thumbnails down the left edge. It starts hidden, so a document you have just opened is all document. Click a thumbnail to jump to that page; the page you are on is highlighted as you scroll. The button reads `Show pages` or `Hide pages`, whichever the click will do.

The strip works in both layouts — it is as useful for skimming a long document you are scrolling as it is for picking a page. It is the only navigation panel: there is no outline of headings, no bookmark list, and no attachments panel, so a document that relies on one of those is best navigated by scrolling or by its own page numbers.

## Zoom

Pages stay fitted to the stage's available width and height as you show or hide the page strip, split the pane, or dock the tab into a sidebar. Your zoom percentage stays the same.

| Control | Action |
|---|---|
| `+` in the header | Zoom in, 10% per step |
| `−` in the header | Zoom out, 10% per step |
| `Cmd`/`Ctrl` + scroll wheel | Zoom in / out |
| `Escape` | Back to 100% |

100% is the fit: the whole page on one page at a time, the page's width in continuous scroll. Zoom runs from 10% to 800% and stops at either end rather than overshooting. Past 100% the stage scrolls in both directions to reach the rest of the page: move it with the scrollbars or the wheel, since dragging the page does not pan it. While you are away from 100%, the current percentage is shown on the view. A plain scroll wheel always scrolls — it never zooms, unlike the [image viewer](/user-documentation/tab-types/image-viewer).

## Selecting text

<img class="agent-float left" src="/agents/bilal-south-east.png" alt="" />

The text of a PDF is selectable: drag across a passage and copy it with `Cmd+C` / `Ctrl+C`, and you get the document's own text, not a picture of it. A selection is highlighted in blue over the page, so you can see it in any theme. There is no in-app copy button.

`edit <file>.pdf` opens this same viewer, as does `Shift`+double-clicking a PDF in the [file navigator](/user-documentation/tab-types/file-navigator). Nothing in the tab writes to the file: there is no annotating, form filling, or signing.

## Finding text

Press `Cmd+F` to search a PDF. The chord belongs to the focused tab, so it opens this search when the PDF tab is the current centre tab or when a PDF tab in a sidebar has focus inside it. With focus in another tab, `Cmd+F` means what it means there, such as the editor's line find or the shell's transcript find. Use `Cmd+F`, not `Ctrl+F`. While a document is loading or after it fails, the PDF tab still takes the key but opens nothing, and the browser's own find bar stays shut.

The search field is labeled `Search document` and opens focused against the bottom edge of the tab. It spans the tab's full width, covers the page strip when the strip is showing, takes at most 70% of the tab's height, and scrolls its rows when they overflow. It works in both page layouts. While focus is in the field, it takes the keyboard, so the arrows, page keys, and `Escape` act on the search instead of the document. With focus outside the field, those keys still work on the document. Press `Cmd+F` again while the field is open to select the whole query, so typing replaces it.

Type a word or phrase. Search ignores case and finds one uninterrupted piece of text. It has no regex, case, or whole-word options. Every page is searched, not only the pages you have looked at. Each match is one visual line of text on a page, and each row starts with the match's page number. Two lines with the same text give two rows. A match has to sit within one line: a phrase that wraps to the next line, or a word hyphenated across a line break, is not found. A line too long for the field is clipped with an ellipsis rather than wrapped. Rows are ranked best first and capped at ten, so refine the query to reach a match outside the first ten. Case-insensitive matches stay aligned with the original text even when lowercasing changes a character's length.

The first search reads the document's text once and keeps it until the tab closes or a render failure invalidates the document. Results fill in page by page and re-rank as each page arrives. A muted `Reading pages…` row shows below the results while reading is in progress, or in place of `No matching lines` when there are none. If the text of one page cannot be read, that page contributes no lines and nothing is reported; the rest of the document still searches. A page whose drawn text layer fails is different: it fails the document and follows [When a PDF won't open](#when-a-pdf-won-t-open). Switching away closes the field but leaves the reading and the lines already read alone, so returning searches them without starting over. Opening the field again starts with an empty query.

A screen reader hears `Reading document text.` when reading starts and `Matching results are available.` when results first appear. It does not announce each page. When reading finishes, it hears `No matching lines.`, `1 matching line found.`, `<count> matching lines found.`, or `10 or more matching lines found.` when ten rows are shown. With an empty field, it hears `Document text is ready to search.`

A scanned PDF whose pages are images has no text. It is searched like any other document: once reading finishes, every query with non-whitespace text answers `No matching lines.` There is no separate no-text message.

Use `↑` / `↓` or click a row to jump to a match. Clicking a row leaves focus in the field. When you are showing one page at a time, the match's page becomes the shown page. In continuous scroll, the stage scrolls so the match sits about a quarter of the stage's height below the top edge, clamped by the stage's scroll limits, which keeps the match above the search field. Past 100% in single page, the stage scrolls the same way. The page readout and the highlighted thumbnail follow. Jumping does not select text. Pressing `↓` before any result arrives leaves the first row selected, so the first match highlights as soon as it appears. `Return` jumps to the best match even when another row is highlighted, and the search stays open.

An empty field shows `type to search`; a query with no matches shows `No matching lines`. With a non-whitespace query while reading, `Reading pages…` shows instead. While the field is open with a query, every occurrence on the pages drawn so far is marked, not just the ten in the list. The occurrence behind the highlighted row is marked more strongly. Pages drawn later get their marks too, and the stronger mark moves if reading changes which occurrence the highlighted row points at. Marks use translucent accent colors that let the page's text show through, distinct from the blue of a text selection, and stay inside the PDF tab. Closing the field clears every mark. A split's inactive PDF pane does not answer `Cmd+F`, and its marks clear when it stops being active. A centre PDF and a PDF docked in a sidebar can each keep a field open; each marks only its own document, and closing one leaves the other's marks in place.

`Escape` closes the field and leaves the view at the last match without changing the zoom. It does the same when focus has left the field and is on the page. Closing clears the query and the highlighted row and returns focus to what had it before `Cmd+F`, if that element is still in the document and no other text field has taken focus. Closing because the tab stopped being active restores nothing, since focus has already moved. With the field closed, `Escape` returns the zoom to 100%. Switching to another tab closes the field, and opening it again starts with an empty query.

## When a PDF won't open

If the document can't be rendered, the tab stays open and the body reads `Failed to load <name>`, and a line goes to your [notifications](/user-documentation/tab-types/notifications) saying why: `<name> is password-protected`, `<name> could not be read`, or `Could not display <name>` for anything else. Password-protected documents are reported rather than opened; there is no prompt to type a password. A single page that won't draw, or whose selectable text layer fails to render, lands on the same failed body with the same `Could not display <name>` line, and each tab reports it at most once so a long document with a handful of bad pages does not fill your feed. A render you cancel or replace, a page that is simply not drawn yet, and a thumbnail that will not draw are none of them a failure and report nothing. If the document fails while the search is open, the search closes, its marks clear, and reading stops.

## Lifecycle

Closing a PDF tab also stops any document load still in progress. A result that arrives after the tab is gone changes nothing and reports nothing.

A PDF tab is a live view, not saved state: the layout, zoom, and page you were on belong to that tab and are not restored. A second PDF you open starts on page one, fitted, with the strip hidden, whatever you switched the first one to. A [profile](/user-documentation/automation/profiles) is the exception: it can open a PDF tab by its file on launch, even though the tab is otherwise a live view. Closing a tab, via its × button or `close`, just removes the view; the file is untouched. Only files you've explicitly opened are ever served to the viewer, and everything needed to render them ships with the app, so a PDF opens the same way offline or on a remote server.

Two things about the file itself are worth knowing. The document is the file as it was when you opened it, so a PDF that is regenerated on disk keeps showing you the old copy until you open it again. And pages are drawn only as they come close to the view, in the stage and in the strip alike, so a long document doesn't draw every page up front. A page you have scrolled past stays drawn. The tab still reads every page's size before it shows the document, so a document of several hundred pages takes longer to appear than a short one. Until it has loaded, the document area is empty and the header shows the file's name, size, and location beside the Split action when the tab shows one.

<img class="agent-float" src="/agents/tahir-south.png" alt="" />

To hand a PDF to your system's PDF application instead, use `open external <file>.pdf` — see [Opening files and pages](/user-documentation/tab-types/opening-files). You can name which application that should be with the `externalViewers` setting. If nothing can open the file, you get `No PDF viewer available. The file is at <file>`.
