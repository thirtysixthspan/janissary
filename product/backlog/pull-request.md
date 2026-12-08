<!-- This file is for maintaining work items tied to a pull request and lives on a pull request's own branch while that pull request is open. It should be empty on master, holding no more than this comment and the heading. -->

# pull-request


* assure workspace directories are configured as trusted for codex harness launches so questions do not block the harness from running.

* using the mcp harness tool correctly opens the harness in a new tab, but none of the harnesses receive the command not any messages sent to the harness. setup a test instance that uses opencode with a free model to launch an opencode harness with the same free model with a task and recieves a receipt.
 Note that for claude: Claude Code binds a Unix socket per session so other sessions can message it; when the socket directory is refused, the session simply runs without an inbox (/status shows Peer address: unavailable). It doesn't stop the session from doing work.
Known causes from the Claude Code docs and issue tracker:
A socket path over the ~104-byte Unix limit - plausible here, since this environment's TMPDIR is already 70 chars and run workspaces are 94.




