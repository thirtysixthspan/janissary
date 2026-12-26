# Embedded Web Page

The `open` command opens a web address **inside a tab**, embedding the live page in the app (see
Open). A page tab is a passive viewer: the user browses the site within the tab and closes it
manually. It is a non-agent **view tab**, modelled on the image tab (see [[image-tab]]) but
showing a web page instead of an image file. It is contributed by a bundled plugin that claims web
addresses rather than file types (see [[tab-plugins]]); nothing about the behavior below depends on
that, but it is why a page tab is named, closed, and captured the way every other plugin tab is.

Page viewing is intentionally minimal. The app does not script or read the contents of the
embedded page, **except when the user has explicitly attached a monitor to that page tab** (see
[[monitoring]]) — in that case, and only then, the app reads the text currently visible in the
page's viewport so the monitor can see it. That text stays on the server and is never sent to any
client or persisted. Whatever the embedded site allows the user to do
directly — click, scroll, type, follow links — happens inside the page itself. The one exception
is navigation control: the metadata header's back, forward, and reload buttons (below) move the
embedded page through its own history or reload it, and its address itself can be edited directly
(below), all without reading or scripting the page's contents. A manually-typed address is
validated the same way `open`/`open page` validates one (below).

### Opening a page

Web pages are opened through `open` (see Open → Web opener), which recognizes a web address two
ways:

- `open <url>` — an argument with an explicit `http://` or `https://` scheme is recognized as a
  web address and opened as an embedded page. Example: `open https://slashdot.org`.
- `open page <address>` — the `page` keyword forces web interpretation and supplies a default
  `https://` scheme, so a bare address works. Example: `open page slashdot.org` opens
  `https://slashdot.org`.
- `open page <path>` — when the target names an existing local file, the page tab shows that file
  instead of a web address (see "Local pages" below). Example: `open page reports/coverage.html`.

Pages can also be opened by clicking a web link in a command reply rendered as HTML in a shell tab's terminal. Connection tabs show preambles and activity as plain text, so their links are not clickable, and ACP transcript snapshots open in the plain-text editor without clickable web links.
Clicking an `http` or `https` link in a Markdown-rendered message sends `open <url>` as a command,
creating a page tab — the same as typing it manually. The click does not navigate the app away from
its own page.

Only `http` and `https` addresses are viewable; any other scheme (for example `javascript:`,
`data:`, or `file:`) is rejected. An argument without a scheme and without the `page` keyword is
treated as a file path, not a web address — the `page` keyword is what makes a bare address a web
page.

By default a page opens **inline**, as an embedded page tab (below): the tab is created and
focused, and that new tab is the feedback — no transcript line is added (matching the image
opener). The external presentation instead opens the address in the OS default browser
(`open external <url>` / `open external page <address>`; see Open → Web opener).

Errors are surfaced in the active tab before any tab is created: a missing address yields the
`open` usage message; an unviewable scheme or malformed address yields a message reporting the
address is invalid.

### Local pages

A page tab opened on a local file renders the file's content as an HTML document. Its name in the
strip is the file's name, and its metadata header shows the file's absolute path where a web page
shows its address. Opening the same file again focuses its existing page tab.

A local page is shown in an isolated frame that runs no scripts and cannot reach the app or the
session token, so a file opened this way cannot act on the app. Inline styles render; scripts,
forms, and resources beside the file, such as a separate stylesheet or image, are not loaded.
Reload reads the file from disk again and shows its current content. If the file cannot be read,
the page area reads `Failed to load <name>`. Following a link in a local page to a web address
turns the tab into an ordinary web page tab on that address. The address editor treats what is
typed as a web address, as for any page tab.

### Reopening an address already open

Opening an address a page tab is already showing focuses that tab rather than embedding the same
site a second time — the same de-duplication opening a file that already has a view tab gets. A page
that has navigated away from the address it was opened on is matched by where it is now, not by
where it started.

### Root domain

The tab's label uses the address's **root domain** — its registrable domain with any leading
`www.` removed. For example `www.website.com`, `website.com`, and `docs.example.com` label as
`website.com`, `website.com`, and `example.com` respectively. The full address is shown in the
page's metadata header.

---

## Page tab

Opening a web address inline opens a new **page tab**: a non-shell tab that displays the embedded
web page, with no command bar. The tab is created like a shell tab (see Tabs) — placed
contiguously within the active tab's group, inheriting that group's number and bar color and
taking a distinct dot color. Focus moves to the new page tab.

Unlike a shell tab, a page tab has no shell, agent session, browser, transcript, or command
history, and no persisted agent state. It is a **live, in-memory view** — like image tabs and
browser windows, it is not saved and is not restored. A profile can still open one,
by its address, issuing the same `open` a user would type (see [[profiles]]).

### Page tab data

A page tab is distinguished from an ordinary tab by a **view kind** marking it as a plugin view.
Alongside it the tab carries the data the view needs:

- **domain** — the root domain (for the name shown in the tab strip).
- **address** — the normalized `http`/`https` URL loaded into the view, or, for a local page, the
  reference the app serves the file under.
- **path** — for a local page only, the file's absolute path.

### Page tab layout

A page tab's body has no command bar and no transcript. When the active tab is a page tab, the
app renders the page view in place of the usual transcript-and-command-bar body; every other tab
renders unchanged. Tab switching, scrolling, and the route/history overlays continue to key off
the active tab as before.

The page view shows, stacked top to bottom:

1. **Metadata** — the page's full address in a compact header, followed by a right-aligned action group containing back,
   forward, and reload icon buttons that move the embedded page through its own navigation history
   or reload it, plus Split when available and the close button. Reload fetches the page again at the
   address it is on now, and `Cmd+R` does the same (see "Reloading with Cmd+R" below). Back and forward work on any site, whatever its origin, when the app's
   bundled browser extension is active: the app cannot touch another origin's history itself, so it
   asks the extension, which takes the step inside the page. Without the extension they do nothing. Clicking the close
   button closes the tab directly — a second, independent close affordance alongside the tab
   strip's own close button (see "Tab strip: name and close button" below). Double-clicking the
   address opens it for editing in place; pressing Enter (or clicking away) loads the typed address
   into the same page tab, validated the same way `open`/`open page` validates one — an invalid
   scheme or malformed address is silently discarded, leaving the tab on its current address.
   Escape cancels the edit without navigating. Navigating this way keeps the tab's name in the strip,
   position, and group unchanged; only its address, root-domain label, and displayed title update.
   The address and label also follow the page automatically as the user navigates **inside** the
   embedded page (clicking links, etc.) — when the app's bundled browser extension is active, the
   same content-relay path the monitor's page-text feature already depends on reports the live
   address, and it is applied the same way a manually-typed one is, except that the page itself is
   left where it is: it is already showing that address, so it is not loaded again, and its own
   history stays intact for back and forward. A typed address, by contrast, loads into a fresh page.
   Without the extension (for example when the app fell back to the system browser at startup), the
   address and label simply stay as they were when the tab was opened, and back and forward do
   nothing.
2. **The embedded page** itself, filling the space beneath the metadata and resizing with the tab.

Switching to another tab and back preserves the page view exactly as it was: whatever navigation,
scroll position, or in-page state the embedded page had before the switch is still there when the
tab becomes active again. The embedded page never reloads as a result of switching tabs.

### Reloading with Cmd+R

`Cmd+R` in a page tab reloads the embedded page, exactly as the header's reload button does. It never
reloads the application window or closes the tab. It works with focus in the tab's own controls and,
when the app's bundled browser extension is active, with focus inside the embedded page, in a frame
nested in that page, or in a local page. A reload asked for from inside the page returns focus to the
page. Holding the keys down inside the page reloads it once. The application acts only on a request
from the tab's own page. Without the extension, `Cmd+R` pressed inside the page goes to the browser,
which reloads the application window. `Ctrl+R` keeps opening the command history picker, and `Cmd+R`
in every other kind of tab is unchanged.

### What renders

The app embeds external `http`/`https` sites in a page view. Sites commonly refuse to be framed by
sending framing controls in their responses — `X-Frame-Options`, or the CSP `frame-ancestors`
directive. When running in its own managed browser, the app removes those framing headers from
embedded page responses, so such sites render anyway. The page still loads directly from its real
origin, so the site's own login and session behavior is unchanged; the app only displays the page
and does not read or script its contents, except for the explicit-monitor-target case described
above (see [[monitoring]]).

This relaxation is scoped to embedded pages and to the app's managed browser. If the app falls back
to the system default browser, a site that refuses framing may instead show a blank or blocked area.
Managed-browser extension setup remains reliable when window layout work happens at the same time;
the two operations cannot consume each other's results.

### Tab strip: name and close button

In the tab strip a page tab reads exactly like an ordinary tab — same dot, group bar, active
highlight, and ordering — with two differences:

- **Name.** The tab's name is the page's root domain (for example, `website.com`). Per
  [[tab-label-no-markers]], no type or status marker is appended — the domain only.
- **Close button.** A close control is shown **right-aligned within the tab, immediately after the
  name**, exactly as for an image tab. Clicking it removes that tab without first selecting it; the
  click does not also trigger tab selection. The close button is specific to view tabs (shell and harness tabs
  continue to close via the `close` command).

### Closing a page tab

A page tab can be closed five ways, all equivalent in their teardown:

- the tab's **close button** (the manual affordance),
- the **metadata header's close button**, shown right-aligned above the embedded page,
- the **`close`** command when the page tab is active,
- **`close <name>`** — close the page tab by its name from any tab, and
- **Cmd+W / Ctrl+W (Keyboard Navigation)** — close the page tab from anywhere, including while interacting with the embedded page.

Closing performs the same teardown the `close` command does for a non-last tab: the tab is removed
from the strip, its in-memory state is dropped, and, if it was the active tab, focus is restored to
whichever tab was focused immediately before it became active (falling back to an adjacent tab if
that one no longer exists). Because a page tab owns no shell, agent session, browser, or workspace,
those teardown steps simply do nothing for it; a local page releases the served file it was showing. Closing the last remaining tab quits the app, exactly as the `close` command does
(see `tabs.md`).

### Closing by name

A page tab is named like every other view tab contributed by a plugin: the first is `page`, the next
`page-2`, and so on, with a freed name reused by the next page opened. That name is what identifies
the tab for `close`, and it tab-completes like any other.

- `close` with no argument closes the **active** tab, unchanged (see Application Commands).
- `close page` closes the first page tab, `close page-2` the second, wherever either sits in the
  strip.
- If no open tab has that name, a message reports that there is no tab with it.

The name is internal identity, not what is displayed: the tab strip shows the page's root domain
(below).

### Reordering and grouping

A page tab is an ordinary member of the tab strip: it belongs to a group, stays contiguous within
it (see Tabs → Tab grouping), and can be reordered within its group with the reorder keys like any
other tab — it can never be dragged out of the group it was opened from.
