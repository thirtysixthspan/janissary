# Serve Web

`serve web` serves a directory over HTTP from a shell tab. It opens a web server tab whose terminal is a Node.js HTTP server, the installation's own `serve-web`, running in that directory, so a user can preview static files from a workspace without leaving Janissary or keeping track of a stray server process.

### Command

`serve web [<path>] [--port <number>]`, typed in a shell tab, local or remote.

- `<path>` is optional. A bare `serve web` serves the shell's current working directory. A path is resolved against that directory.
- `<path>` is one word. Single or double quotes keep spaces in it (`serve web "My Site" --port 8080`); a backslash has no special meaning.
- `--port <number>` may come before or after the path. It takes digits only, and the value is passed to the server unchanged. Without it, the server listens on an unused port the system assigns.

Every accepted command opens its own tab, even for a directory another server tab already serves, and prints nothing in the shell: the new tab is the confirmation. The new tab becomes the current tab.

In a shell tab's command bar any line whose first word is `serve` reaches this command, so a program named `serve`, such as the npm `serve` package, is run by starting the line with `!` (`!serve -s build`) or by typing it in the terminal.

### File navigator

Right-click a directory row and choose **Serve this directory**. Each use opens and focuses a web server tab for that directory on an unused port, on the local machine or the host that holds the remote tree. The same serving-area rules apply. Serving from a workspace requires a live tab that can launch a terminal in that workspace.

If the directory disappeared, the tree moved, the workspace became unavailable, or the directory cannot be served, the notifications feed shows the reason and no server tab opens.

### Refusals

A refused command opens no tab and answers in the shell with exactly one line:

- Any malformed command line — bare `serve`, a subcommand other than `web` (read in any letter case), a second path word, an unknown option, an unclosed quote, a second `--port`, or a `--port` value that is missing or not all digits: `Usage: serve web [<path>] [--port <number>]`
- A command from any tab other than a shell tab: `serve web can only be run from a shell tab.`
- A path that may not be served: `Cannot serve <path>: not a directory inside <area>.`

In the path refusal `<path>` is the path as typed (`.` for a bare `serve web`). `<area>` is the shell's workspace in its `$workspace/<name>` form, or the project root's absolute path for a shell with no workspace.

### Where a server may serve from

The area a server may serve is the shell's workspace clone, or the project root when the shell has none (the `janus` launch shell, or a `shell --no-workspace` tab).

A shell with no workspace may serve any directory below the project root except the root itself and the project's `.janissary` state directory or anything inside it, which hold transcripts, recordings and other agents' workspaces. A bare `serve web` at the project root is therefore refused. Any other served directory is readable in full except for its dot-names and symbolic links (see **What the server serves**); serve a directory that holds only what may be shared.

From a local shell, a path is refused when it is outside the area as written, when it does not name an existing directory, or when its real location, symbolic links followed, is outside the area or, for a shell with no workspace, is the project root or inside its state directory. The real location is compared by its name on disk, so on a case-insensitive filesystem a path that spells the state directory in another letter case, such as `.JANISSARY`, is refused too.

From a remote shell only the written location is checked. A directory that does not exist is not refused up front: the server cannot start there, and its tab closes as described under **When the server stops**. A symbolic link inside the workspace that leads outside it is not detected by the command, but the server refuses every request that passes through a symbolic link below the served directory.

### Where the server runs

A server started from a local shell runs on this machine and its URL is `http://localhost:<port>`. A server started from a remote shell runs on the remote host and its URL is `http://<host>:<port>`, naming the remote host the shell connected to. For a shell opened on a saved host, that is the host's stored address, not the saved name the row shows. The remote host must run a Janissary that ships `serve-web`; the remote protocol version enforces this, so a host on an older release is refused when the connection opens rather than opening a web server tab that closes at once.

A server started from a workspaced shell is confined by the same sandbox as that shell, offline setting included. It can be pointed at a directory that shell cannot read and still starts, but it answers not found for every file there. A server started from a shell with no workspace runs unconfined, as that shell does.

The server listens on all network interfaces, locally and on a remote host. While the tab is open, anyone who can reach the serving machine on that port can read the served files. The server does not check the request's `Host` header.

### What the server serves

The server keeps the behavior of python's `http.server`, with three differences: it never answers `304`, and it refuses symbolic links and dot-names.

- A request for a file returns its bytes with a `Content-Type` chosen from its extension, in any letter case: HTML, CSS, JavaScript, JSON, source maps, WebAssembly, the common image, font, audio and video types, plain text, Markdown, CSV, XML and PDF. Any other extension is served as `application/octet-stream`.
- A request for a directory serves its `index.html`, else its `index.htm`. With neither, it shows python's listing page: titled `Directory listing for <path>`, with one link per entry, sorted without regard to letter case, a `/` after each directory name, and no link to the parent. The listing leaves out symbolic links and every name starting with `.`.
- A directory requested without its trailing slash is redirected (`301`) to the same path with the slash added, query kept. A path starting with `//` is redirected as if it started with one `/`, so a redirect always stays on the same server and never sends the browser to another host.
- `HEAD` answers with the same status and headers as `GET`, and no body.
- Every other method the server's HTTP parser recognizes, `CONNECT` included, answers `501` with the message `Unsupported method ('<method>')`, and is logged like any other error.
- A path that does not exist, a file that cannot be read, a file requested with a trailing slash, a path that passes through a symbolic link at any point below the served directory, wherever the link leads, a path with any part starting with `.` (such as `/.git/config`, `/.env` or `/sub/.hidden/page.html`) or holding a NUL byte, and a path naming something that is neither a regular file nor a directory all answer `404` with python's error page and the message `File not found`. The target of a link is never read. An `index.html` or `index.htm` that is a symbolic link counts as absent, so its directory shows the listing. A directory that cannot be listed answers `404` with `No permission to list directory`.
- Any other failure while answering a request answers `500` with python's error page, or, once the response has started, ends the connection.
- No request reaches outside the served directory: `..` parts of a path are dropped, and a path that would still lead outside it answers `404` with `File not found`.
- No response carries `Last-Modified`, and `If-Modified-Since` is ignored, so every `GET` of a file returns the whole file.

Error pages are python's: titled `Error response`, showing the status code, the message, and the status's standard explanation, such as `Nothing matches the given URI` for `404`.

The server's terminal shows python's lines. Once listening it prints `Serving HTTP on 0.0.0.0 port <n> (http://0.0.0.0:<n>/) ...`, naming the port it actually bound. Each request is logged as `<client address> - - [dd/Mon/yyyy hh:mm:ss] "<request line>" <status> -`, in the serving machine's local time, and an error status is preceded by `<client address> - - [dd/Mon/yyyy hh:mm:ss] code <status>, message <text>`. Control characters in a logged request are written as `\xHH` and a backslash as `\\`, so a request cannot move the cursor, retitle the tab or forge a startup line. A request too malformed for the server to parse, including one whose method name the parser does not know, such as `FOO`, gets a bare `400 Bad Request` and leaves no line.

The server is the `serve-web` executable shipped in the Janissary package's `bin/` and installed on the `PATH` beside `janus`; every terminal Janissary starts, locally or on a remote host, has that installation's `bin/` first on its `PATH`. It runs `serve-web <directory> [<port>]`, the port defaulting to one the system assigns. It fails with one line and exits before listening:

- Any other command line: `Usage: serve-web <directory> [<port>]`, exit status 2.
- A directory that does not exist or is not a directory: `Cannot serve <directory>: not a directory.`, exit status 1.
- A port above 65535: `Cannot listen on port <port>: not a port from 0 to 65535.`, exit status 1.
- A port it cannot listen on: `Cannot listen on port <port>: <reason> (<code>).`, such as `Cannot listen on port 8080: address already in use (EADDRINUSE).`, exit status 1.
- A server program it cannot start, such as `npx` missing from the `PATH` in an unbuilt checkout without `tsx` (see below): `serve-web: cannot start <program>: <reason>`, such as `serve-web: cannot start npx: spawn npx ENOENT`, exit status 1.

An error after it is listening, such as running out of file descriptors while accepting a connection, does not end the server: it logs `- - - [dd/Mon/yyyy hh:mm:ss] Server error: <reason> (<code>)`, such as `Server error: too many open files (EMFILE)`, and keeps serving.

It finds Node by name on the terminal's `PATH`. From a built installation it runs the compiled server; in an unbuilt development checkout it runs the source through the checkout's `tsx`, else through `npx tsx`. A server started from a workspaced shell starts inside the sandbox either way, except through `npx tsx` (see [[sandbox]]).

### The web server tab

The tab is labelled `serve`, then `serve-2`, `serve-3`, …; that is the name the tab strip shows and the name `tab focus` and `close` address it by.

The tab's body is a read-only terminal showing the server's output, including each request it logs. The terminal accepts no typing and the tab has no command bar, so the keyboard rests on the page and the application's chords work there. The tab adds no key bindings.

Because the tab takes no input, `send` and `schedule` refuse it: `send serve <text>` answers `Tab "serve" does not accept input.`, `schedule <name> in serve …` answers `Tab "serve" cannot run scheduled commands.`, and the New schedule dialog does not offer a server tab as a target. Nothing reaches the server's terminal, so its body, recording and transcript show only what the server printed.

The tab can be docked into either sidebar and split like any plugin tab. A docked server keeps running and its row works there.

### Metadata row

The row has the shell row's layout:

- On the left: for a remote server, the remote host; then the URL `http://<host>:<port>` as plain selectable text; then the served directory, shown as `$workspace/<name>/…` inside a workspace or `$root/…` otherwise.
- Flags: the recording flag, the connection plug for a remote server, and the workspace mark for a server confined to a workspace.
- On the right: **Open in page tab**, **Open in browser** and **Copy URL** icon buttons, the **Open transcript** button once the transcript exists, the split control, and the Detach/Attach control for a remote server.

**Open in page tab** opens the URL in an embedded page tab. **Open in browser** opens it in the operating system's default browser. **Copy URL** copies it through the shared clipboard, so it also reaches clipboard history; after a successful copy its icon shows a check and its name and tooltip read `Copied URL` for about 1.5 seconds. A failed copy changes nothing. When **Open in page tab** or **Open in browser** cannot open the URL, the reason, such as the address offered when no browser is available, is posted to the notifications feed.

Until the server's port is known, the row omits the URL and its three buttons; the directory, flags and other controls show at once. With a `--port` from 1 to 65535 the port is known from the start. A `--port` of `0` lets the system choose, as with no `--port`. A `--port` above 65535, however many digits it has, shows no URL; it is still passed to the server, which refuses it and exits. Without `--port`, the port is read from the server's startup line, which requires the tab to be open in a browser when the server starts. Only the startup line is read: a request line the server logs in the tab never sets the URL, even one that names a port. The line is read only once it has fully arrived, so in a tab narrow enough that the line wraps, a line still being written is never read as a shorter port.

### When the server stops

Closing the server tab stops the server. It keeps running when you close the shell or file navigator that launched it.

When the server exits on its own — the port is in use, the system will not grant the port, an offline workspace denies the network, `node` or `serve-web` is not found, or it crashes — its tab closes, as an exited shell tab does, and `Web server "<label>" stopped.` is posted to the notifications feed. The server's own output, which states the reason, stays in the tab's recording and transcript. A server that exited while no browser was attached is reported, and its tab closed, the next time the tab is shown. Closing the tab yourself posts no notice.

On a remote host whose workspace sandbox is inactive, `--offline` has no effect and the server serves.

### Recording

The server's output is recorded like a shell tab's: an asciicast under `.janissary/recordings/` and a text transcript under `.janissary/transcripts/`, kept for `logRetentionInDays`, and neither written under `"logEnabled": false`.

### Detach and Attach

**Detach** stops a remote web server: its tab closes and its process on the remote host is stopped before the session is parked, so nothing keeps serving while the session is detached. Detaching posts no stop notice for it. Detach pressed on the server tab's own row parks the session exactly as it does from the shell's row. When only web server tabs hold the session, because the shell that launched them has closed, Detach is refused with a notification saying none of its tabs can be brought back by Attach, and the servers keep running. **Attach** does not reopen a server tab; run `serve web` again.
