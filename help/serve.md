### serve

Serve a directory over HTTP from a shell tab. `serve web` opens a web server tab whose terminal is a Node.js HTTP server, Janissary's own `serve-web`, running in the directory. The metadata bar shows the server's URL and the directory served, with buttons that open the URL in a page tab or the system browser or copy it. Closing the tab stops the server.

**Usage**

`serve web [<path>] [--port <number>]`

**Use cases**

- Preview static files from a workspace without leaving Janissary.
- Serve a build output directory on a fixed port.
- Serve files on a remote host from a remote shell.

**Examples**

- `serve web` serves the shell's current directory on an unused port.
- `serve web site` serves the `site` directory.
- `serve web "My Site" --port 8080` serves `My Site` on port 8080.

**Notes**

- Run it from a shell tab. The path is resolved against the shell's current directory and must stay inside the shell's workspace, or inside the project root for a shell with no workspace. Quotes keep spaces in the path.
- In a shell tab's command bar, any line that starts with `serve` runs this command, so `serve -s build` answers the usage line. To run another program named `serve`, such as the npm `serve` package, start the line with `!` (`!serve -s build`; see the `!` prefix under shell tab controls in `help keys`) or type it in the terminal itself.
- A shell with no workspace may serve any directory below the project root except the root itself and the project's `.janissary` state directory, so a bare `serve web` at the root is refused.
- The server answers `404` for any path with a part starting with `.`, such as `.git` or `.env`, and for any path that passes through a symbolic link, and leaves both out of directory listings. Its pages and log lines match python's `http.server`, except that it never answers `304`.
- A server started from a local shell runs on this machine, at `http://localhost:<port>`. One started from a remote shell runs on the remote host, at `http://<host>:<port>`.
- The server listens on all network interfaces, so anyone who can reach the machine on that port can read the served files while the tab is open. It does not check the `Host` header.
- When the server exits on its own, for example because the port is in use or `node` is not found, its tab closes and `Web server "<label>" stopped.` appears in the notifications feed. Its output stays in the tab's recording and transcript.
- **Detach** stops a remote web server and closes its tab, whether you press it on the server tab's row or the shell's; **Attach** does not bring it back. When the shell that launched the servers has closed and only web server tabs hold the session, Detach is refused with a notice and the servers keep running until you close their tabs.
