<!-- This file is for maintaining work items tied to a pull request and lives on a pull request's own branch while that pull request is open. It should be empty on master, holding no more than this comment and the heading. -->

# pull-request

* after launching a harness using mco, don't wait for the harness to be free of text before sending a command. remove any code tasked with waiting for the harness to be free from user input as it is fragile.

* launching a harness over mcp locally should launch a tab with the same naminging scheme when launched locally or remote - the tab should be named '<harness name> <last 12 digits of runId>'

* assure workspace directories are configured as trusted for codex harness launches so questions do not block the harness from running.

* using the mcp harness tool correctly opens the harness in a new tab, but none of the harnesses receive the command not any messages sent to the harness. setup a test instance that uses opencode with a free model to launch an opencode harness with the same free model with a task and recieves a receipt.
 Note that for claude: Claude Code binds a Unix socket per session so other sessions can message it; when the socket directory is refused, the session simply runs without an inbox (/status shows Peer address: unavailable). It doesn't stop the session from doing work.
Known causes from the Claude Code docs and issue tracker:
A socket path over the ~104-byte Unix limit - plausible here, since this environment's TMPDIR is already 70 chars and run workspaces are 94.

* when codex launches via mcp, if there is no existing authentication, the launch should fail and close the tab.

* when codex launches via mcp, if a version update is offered, the launch should skip it. Alternatively if possible, prevent the update request via command line or configuration.





