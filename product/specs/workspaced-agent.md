# Workspaced tabs

Janissary supports creating shell and harness tabs with disposable, isolated workspaces.

## Definition

A workspaced tab is a shell or harness tab with its own cloned workspace. This workspace is an independent clone of the `origin` remote of the root repository detected from the directory where the command is executed.

### Workspace creation

Shell and harness launches create a fresh clone of the project origin by default under `.janissary/workspace/<name>/`. A shell without a usable repository opens unsandboxed and explains the fallback. Shell input queues until its first prompt; harness schedules wait for readiness. Failed provisioning is reported and closes the tab.

The clone is shallow and holds only the primary branch, the one `HEAD` names on `origin`, so it lands quickly on a large repository. A shell's clone holds only that branch's newest commit, and a harness's holds its newest ten. No other branch is downloaded.

The workspace still tracks every branch of `origin`. Running `git fetch origin <branch>` and `git checkout <branch>` inside it brings in another branch with its upstream set, and `gh pr checkout` works. A branch pushed from the workspace gets its `origin/<branch>`, so `git push --force-with-lease` works too. A `git fetch` or `git pull` that names no branch downloads every branch. Running `git fetch --unshallow origin <primary branch>` fetches the rest of that branch's history when it is needed.

Provisioning records the clone as trusted in Claude's user configuration. A missing configuration is
created, and a valid configuration keeps all unrelated fields and per-project settings. If the file
cannot be read, contains malformed JSON, or has an invalid root, projects, or matching-project
shape, provisioning fails without changing the file. Successful updates replace the configuration
atomically so an interrupted write cannot leave a partial document, and the replaced file is
owner-only.

Removing a workspace drops its trust entry from that same configuration file: the one
`initWorkspaceDir` was given, which is also the file provisioning trusted the clone in. This applies
when its last tab closes, at shutdown, and when a launch clears a leftover folder. A configuration
that is missing, unreadable, malformed, has a non-object root or `projects` value, or has no entry
for the clone is left untouched. Otherwise the entry is removed and the file is replaced atomically,
the same way provisioning writes it. On tab close and shutdown (`removeWorkspace`), a failure to
rewrite the configuration is ignored, so it never stops the clone and its scratch sibling from being
deleted or stops later workspaces from being removed. Leftover cleanup reports that failure instead,
as described below.

The ➕ button opens a shell in the source directory and existing workspace, retaining that clone while either tab uses it. Remote sources share the existing SSH channel. See [[shell-tab]].

### Workspace harness tab

`harness <name>` creates a harness tab with a cloned workspace by default using the same
mechanism. The workspace is named after the harness tab's unique label (e.g. `claude`, `claude-2`)
and the harness PTY starts there. `-w`/`--workspace` explicitly confirms the default;
`--no-workspace` opts out, and wins if both forms are present. The workspace is a `git clone` of `origin`, stored at `.janissary/workspace/<label>/`, removed when the tab is closed.

### Workspace shell tab

`shell` creates a shell tab with a cloned workspace by default using the same mechanism, with workspace flags: `-w`/`--workspace` confirms the default, `--no-workspace` opts out and wins if both are present, and `--offline` selects the offline sandbox profile. `shell <name>` names the tab and its clone under `shell <name>`'s name checks and leftover cleanup. The tab opens at once with the provisioning flag, and zsh starts confined to the clone, at its root, when the clone lands; the notifications feed then shows `Shell "<name>" ready. ($workspace/<name>)`. A failed clone posts `Failed to create workspace for "<name>": <reason>` and closes the tab, through the ordinary provisioning failure path. A project with no git repository or no readable `origin` does not refuse `shell`: the shell opens unsandboxed and answers `Shell "<name>" has no workspace: <reason>.`. The shell tab's ➕ and `Cmd+T` open a sibling shell in the same clone rather than a fresh one, and do nothing while the clone is still provisioning. The launch shell `janus` and a profile's shell entries stay unsandboxed. See [[shell-tab]].

### Remote workspaces

`shell <name> on <address>` and `harness <name> on <address>` create a workspaced tab the same way,
except the workspace lives under the **remote** host's project root rather than this machine's, and
is governed entirely by that host: its sandbox policy (so isolation is active where the remote is
macOS and inactive otherwise, and the notice shown in the tab is the remote's) and its own
repository's `origin` transport. The clone's depth is the exception to that, because the launch sends it: a remote shell's clone holds the primary branch's newest commit and a remote harness's its newest ten, exactly as on this machine. The credentials are the other exception: this project's
`.janissary/github-token`, `.janissary/claude-token`, `.janissary/opencode-token`, `.janissary/kilo-token`,
`.janissary/gemini-token`, `.janissary/tavily-token`, `.janissary/tinyfish-token`, and `.janissary/elevenlabs-token` are all forwarded on the provisioning frame, each falling back to the
remote project's own file when nothing is sent. A remote tab records
no local workspace directory, so closing it deletes nothing locally; the remote server removes the
clone when its ssh session ends. An autonomous agent run borrowing this workspace holds a separate,
ephemeral run reference. Releasing that reference does not disturb other tabs using the clone; when
the run is its last user, the shared remote channel shuts down after the agent's close acknowledgment
or its bounded cleanup warning. See [[remote-server]] and [[agent-command]].

### Isolation

On macOS, a workspaced tab's processes (shell, harness PTY, or a supported plugin tab's core ACP session, and anything they
spawn) are confined to the workspace directory by a kernel-enforced Seatbelt sandbox — see
[[sandbox]] for the full filesystem/IPC/environment policy. Isolation is on by default
(`sandboxWorkspaces` in `.janissary/config.json`) and requires `sandbox-exec`; when it isn't
actually active for a newly created workspaced tab, a one-line notice is appended to that tab's
transcript. `--offline` additionally denies network access for the tab.

### Where token files are read from

Each of the eight credential files described below — `github-token`, `claude-token`, `opencode-token`,
`kilo-token`, `gemini-token`, `tavily-token`, `tinyfish-token`, `elevenlabs-token` — is looked for in two places, and the first one holding a value wins: the project's
own `.janissary/` directory, then the user's `~/.janissary/`. A credential put in the home directory
therefore serves every project on the machine, and a project that needs a different one says so by
keeping its own file. `loadProjectTokens` in `src/project/tokens.ts` resolves both, once at startup,
per credential — so a single load can take one token from the project and another from home.

A file holding only whitespace answers exactly as a missing one does: nothing to inject. That applies
to the project's copy too, so an empty project file falls through to the home file rather than
suppressing it. There is no way to opt one project out of a credential configured in home other than
giving that project a file with a different value in it.

Nothing about the rest of a credential's journey depends on which of the two files supplied it. It
is trimmed and forwarded to a remote identically. Whether it is also set in a spawned environment
depends on the credential: the harness credentials are, and the two search keys and the ElevenLabs key are not. The remote
end resolves its own two locations the same way when nothing is forwarded to it, so the
fallback described under [[remote-server]] is the remote machine's home directory as well as the
remote project's file.

The four harness credentials — `claude-token`, `opencode-token`, `kilo-token`, and `gemini-token` —
also reach an ACP agent that runs outside any workspace, under the same variables; neither the
GitHub token nor the two search keys nor the ElevenLabs key does (see [[acp]]).

`tavily-token` and `tinyfish-token` hold the Tavily and TinyFish API keys the `web search` and `web fetch` commands
use. Both `web search` and `web fetch` run in the Janissary process itself, which reads the keys through
`getProjectTokens`, and no spawned process reads them: neither key is set in a workspaced tab's
environment, and neither reaches an ACP agent inside or outside a workspace. They are read from the
project's `.janissary/` first and then `~/.janissary/`, so a project file takes precedence over the
home copy, and a file added while Janissary is running takes effect at the next restart. A remote
tab's search or fetch still uses the key: it is forwarded in the provisioning map and read by the remote
Janissary process, not by the tab's processes (see [[remote-server]]).

`elevenlabs-token` holds the ElevenLabs API key the `tts` command uses. The Janissary process reads
it on the same terms as the two search keys: never set in a spawned environment, read project first
and home second, and forwarded to a remote for the far-side Janissary process.

Both locations are read by the janissary process itself, never from inside a workspace. `~/.janissary`
is not carved into the sandbox's read allow-list, so a workspaced process cannot open the home copy
any more than it can open the project's own state directory (see [[sandbox]]).

### GitHub authentication

The initial clone (done outside the sandbox, by the janissary process itself) uses whatever transport the root repository's `origin` already uses — SSH included, since that step isn't sandboxed. A workspace on a remote host is cloned with the launching project's GitHub token instead when its `origin` is on GitHub (see [[remote-server]]). Once cloned, the workspace's own `origin` is rewritten to HTTPS: later git operations run *inside* the workspaced tab's sandbox, which cannot authenticate over SSH (see [[sandbox]]). If a scoped GitHub token is configured (`.janissary/github-token`), it is injected into the workspaced tab's environment, letting `git push` and `gh` (PR creation, merging) authenticate over that HTTPS remote from inside the sandbox. Without a token configured, the workspace still works for local development (commit, fetch, pull); pushing to GitHub or using `gh` from inside the workspace will fail.

For `git push` specifically, the token reaches git through a credential helper the workspace sets on itself at provisioning time: `!gh auth git-credential`, which checks `GH_TOKEN` in its environment before falling back to `gh`'s own keychain-stored OAuth token. That helper is configured in the clone's local git config only — the user's global config is never modified — and the local helper list is explicitly *reset* (set to the empty string) before it is added. The reset is load-bearing: git accumulates `credential.helper` across the system, global, and local scopes and the first helper to answer a query wins, so an ambient `osxkeychain` entry — the macOS default, and commonly holding a stale token `gh` stored on some earlier login — would otherwise answer first and `gh` would never be consulted. The symptom when that happens is a push rejected with a 403 "Write access to repository not granted" despite a valid `GH_TOKEN` being present, since the credential git actually presented came from the keychain, not the token. Note that the sandbox does not prevent this on its own: `~/.gitconfig` and `Library/Keychains` are both deliberate read carve-ins (see [[sandbox]]), so a sandboxed git reads the ambient helper config and queries the keychain successfully.

Injection does not depend on isolation being active. The clone's `origin` is rewritten to HTTPS and
its credential helper is configured on every host, so a workspaced tab needs the token equally on a
machine where isolation is off or unavailable — a non-macOS remote, most commonly. Such a tab gets
`GH_TOKEN` and the accompanying `GH_CONFIG_DIR` redirect exactly as a confined one does; what it does
not get is the environment scrubbing and filesystem confinement, which are the sandbox's own and
absent there by definition.

On a remote launch the token is forwarded from the initiating project rather than read on the far
side (see [[remote-server]]), and the tab says when that is not what happened — when the workspace is
running on the remote project's own token, or on none at all. Silence means the forwarded token is in
use. A remote installation too old to honor a forwarded token is refused at the handshake instead of
provisioning a workspace that cannot push.

Codex filters the environment it hands to every command it runs. The project's standard codex configuration (`.codex/config.toml`, installed by `janus init` — see [[cli]]) inherits the environment and explicitly disables automatic secret-name exclusions so the injected GitHub tokens survive. Its include filters preserve `janissary`, `root`, and `workspace`, the harness identity variables `JANISSARY_HARNESS`, `JANISSARY_MODEL`, and `JANISSARY_EFFORT` (see [[harness]]), and `JANISSARY_DEMOS_REPOSITORY` (see [[sandbox]]), alongside `GH_TOKEN`, `GITHUB_TOKEN`, `PATH`, `HOME`, `SHELL`, `USER`, `LOGNAME`, `TMPDIR`, `TMPPREFIX`, `ZDOTDIR`, `NVM_*`, and `HOMEBREW_*`. This keeps the path variables described in [[root-path]] available to harness commands and preserves the Homebrew and nvm environment supplied by `~/.zprofile` and `~/.zshrc`; allowing only the tokens would remove `PATH` and make installed commands unavailable. Include filters cannot restore variables removed by automatic exclusions. Codex reads these settings when it trusts the project. A Codex harness starts with session trust for its Janissary-managed clone on the machine that runs it. A Codex launch in an existing checkout follows the user's ordinary project trust settings.

That requirement is codex's alone. The claude and opencode harnesses hand their own environment to the commands they run unchanged, so the injected `GH_TOKEN` reaches `git` and `gh` from those tabs with no configuration of any kind — opencode has no environment-filtering setting to configure, and janissary ships no opencode configuration.

### Harness authentication

A workspaced `claude` harness authenticates to Anthropic with whatever credential it can reach from
inside the workspace, and on a machine without a usable Keychain there is none: the credentials file
the CLI falls back to (`~/.claude/.credentials.json`) is one of the sandbox's explicitly denied secret
paths (see [[sandbox]]), so the harness starts and reports itself logged out. macOS tabs are unaffected
— Keychain reads, and the one narrow write that lets a refreshed token persist, are carved in.

A long-lived subscription token placed in `.janissary/claude-token` closes that gap. When the file is
present, its contents are injected into every workspaced tab's environment as
`CLAUDE_CODE_OAUTH_TOKEN`, and the harness authenticates with it instead of reaching for the
machine's credential store. The file is read once at startup, trimmed of surrounding whitespace, and
treated as absent when empty; janissary only ever reads it, never writes to it. Without it, nothing
changes from before — a workspaced harness behaves exactly as it always has, which on macOS is
generally fine and elsewhere is not.

The token is injected for every workspaced spawn, not only a harness tab's: a shell tab's shell can
invoke `claude` just as directly. Injection does not depend on isolation being active, for the same
reason the GitHub token's does not. Unlike `GH_TOKEN`, an ambient `CLAUDE_CODE_OAUTH_TOKEN` in the
environment janissary itself was started with is not stripped — provider credentials are deliberately
exempt from the environment scrub — so a user who exports the variable themselves keeps working
unchanged, and a configured token file takes precedence over it.

An `opencode` harness has the same file, `.janissary/opencode-token`, injected as `OPENCODE_API_KEY`
— the variable the OpenCode Zen and OpenCode Go providers declare — under every rule above: any
workspaced spawn, isolation-independent, off the scrub list, forwarded to a remote with the remote's
own file as the fallback. The credential itself is a static API key with no refresh and no expiry, so
unlike the Claude token there is nothing to re-mint on a schedule.

The Kilo gateway has a token file of its own, `.janissary/kilo-token`, for an opencode harness routed
through it. It is injected as `KILO_API_KEY` under the same rules as the OpenCode key: any workspaced
spawn, isolation-independent, off the scrub list, and forwarded to a remote with the remote's own file
as the fallback. A static key like the OpenCode one, with nothing to refresh. Janissary does not check
which variable opencode reads for its Kilo provider, so a workspace whose harness reads a different
name needs that variable exported in the environment janissary starts from.

OpenCode Zen and OpenCode Go need the token file or an ambient API key inside a workspace. opencode keeps its credentials in
`~/.local/share/opencode/auth.json`, and that file is a denied secret path (see [[sandbox]]) — a
workspaced tab cannot read it or write it, even though the directory around it stays writable for the
session database and logs. So a workspaced opencode harness authenticates from
`.janissary/opencode-token`, from the environment, or from the ChatGPT OAuth bridge below, never from the machine's own opencode login,
whether the tab is local or remote. This is deliberate: the file holds every provider key opencode
has been given, and a disposable workspace has no business reading them.

The consequence is worth stating rather than discovering. `OPENCODE_API_KEY` is what the OpenCode Zen
and OpenCode Go providers read, and nothing else. An opencode configured by `opencode auth login`
against Anthropic, Google, or OpenAI has that key in the denied file, and the token file does not
replace it; API-key authentication for that provider works inside a workspace only if its own variable (`ANTHROPIC_API_KEY`,
`OPENAI_API_KEY`, or for Google `GOOGLE_GENERATIVE_AI_API_KEY`) is present in the environment
janissary was started with, which the scrub passes through untouched. For Google that variable and no
other: `GOOGLE_API_KEY` and `GEMINI_API_KEY` are enough for opencode to recognize the provider as
configured, and a request then fails reporting `GOOGLE_GENERATIVE_AI_API_KEY` missing.

The Google provider has a token file of its own, `.janissary/gemini-token`, injected under every rule
above and forwarded to a remote the same way. It carries the same credential the denied `auth.json`
holds, by the route a workspace is allowed to use, so a Google provider works from a workspaced tab
without anything being exported by hand. The key is injected under two variables, `GEMINI_API_KEY`
and `GOOGLE_GENERATIVE_AI_API_KEY`, because opencode reads them at different moments: either one is
enough for it to treat the provider as configured, but the request itself reads only
`GOOGLE_GENERATIVE_AI_API_KEY`, and a tab given only the first reported a missing key at its first
prompt. `GOOGLE_API_KEY` is a third spelling opencode accepts when recognizing the provider and never
reads on a request; it is not injected, and it still passes the scrub, so someone who exports it
themselves is unaffected.

The Vertex providers are the exception with no answer. They authenticate from
`GOOGLE_APPLICATION_CREDENTIALS`, which names a file rather than carrying a key: the variable
survives the scrub, so the setup looks configured, but the file it points at is denied inside the
workspace (see [[sandbox]]). A Vertex-configured opencode cannot authenticate from a workspaced tab,
and the way out is an API-key provider rather than a wider sandbox.

On a remote launch the token is forwarded on the provisioning frame exactly as the GitHub token is,
injected only into that remote tab's workspaced processes and never written to the remote
filesystem, with the remote project's own `.janissary/claude-token` as the fallback when nothing is
sent. It carries no notice of its own, unlike the GitHub token: a harness with no credential reports
itself logged out immediately rather than failing much later, and most remote launches legitimately
have no Claude token on either machine. A remote installation too old to honor the forwarded token is
refused at the handshake, the same way one too old to honor the GitHub token is. See
[[remote-server]].

### ChatGPT OAuth for OpenCode

At startup, Janissary reads the host's saved Codex ChatGPT login. A valid login supplies the access token, refresh token, account identity, and access-token expiry to OpenCode in its OAuth format. Expiry is expressed in milliseconds. Missing, unreadable, or malformed credentials are ignored, including access tokens with empty JWT segments or characters outside the base64url alphabet; an expired access token is retained so OpenCode can refresh it.

Each workspace receives its own owner-only authentication file in a newly allocated private temporary directory beside the clone, before its first process starts. Workspace processes use that private OpenCode data location, including when isolation is disabled. Credentials stay outside the git clone and are removed when the last tab using the workspace closes. Later process launches only look up the existing private authentication file, preserving any credentials OpenCode refreshed; removing the file never causes the application to re-create it. Symbolic links in the credential directory or file are refused. Credentials are never written back to Codex. API-key injection continues alongside this login.

Non-workspaced ACP sessions request confinement to their working directory and receive a private OAuth copy for the lifetime of their subprocess, removed when it exits or fails to start. Other non-workspaced processes and browser children receive no OAuth bridge. Remote workspaces use the saved Codex login on the machine running them; the initiating machine's ChatGPT login is not forwarded.

If optional credential preparation fails, the workspace still becomes ready and records `ChatGPT OAuth unavailable: could not prepare private OpenCode credentials.` as a notification. Remote launches report the same notice. Incomplete authentication files are never published, so failed preparation installs no private data-location override and preserves existing environment settings and API-key authentication. An unsafe credential destination is refused without writing through it. Allocation of the workspace's scratch directory itself remains required.

### Workspace lifecycle

Workspace directories are ephemeral:
- **Every launch**: `.janissary/workspace/` is cleared before rendering.
- **Tab creation**: The tab (agent or harness) appears immediately; the clone runs in the
  background and never blocks the rest of the app. Closing the tab before the clone finishes
  cancels that tab's clone right away, the same as any other close. A clone is assembled in a
  uniquely named temporary sibling of its final folder and moved into place only once it finishes,
  so a cancelled attempt removes only the partial clone it made itself. It never deletes a newer
  launch's clone under the same name, nor a folder that occupied that name before the attempt
  began; when the final folder is already present, the attempt fails and leaves it untouched. If
  another launch reuses its name before the earlier clone settles, the earlier attempt cannot
  clear or cancel the new tab's provisioning state or report its credential notice on the new
  tab's behalf.
- **Ready notice**: When a clone finishes provisioning, the notifications feed reports how long it
  took, attributed to the owning tab: `Prepared workspace $workspace/<name> in 4.2s.`, with
  ` on <host>` after the name for a clone on a remote host, which times it there. A shell tab still
  posts its own `Shell "<name>" ready.` line as well. A failed, cancelled,
  or abandoned clone reports no time (see [[notifications]]).
- **Shared references**: A clone starts with one reference. Each agent joined through the source
  tab's ➕ button retains another reference, locally or remotely. Closing the tab that originally
  created the clone does not cancel or remove a workspace another tab is already using.
- **Last tab close**: Each tab close releases one reference. The clone is removed in the background
  only when the last referencing tab closes, so deleting a large workspace never freezes the UI. If
  the app exits before a background deletion finishes, that clone is still cleaned up as part of
  shutdown. If removing a borrowed workspace fails, it remains tracked for a later release attempt
  or shutdown cleanup rather than becoming an untracked leftover.
- **Leftover folders**: Before a `-w` launch clones, it checks the workspace folder its name would
  use. If a live janissary owner still holds it — an open tab using it, or a janus instance running
  inside it — the launch is refused for a typed name, or moves on to the next free name for a
  default one. A name that differs from the owner's only by case counts as held too, since a
  case-insensitive filesystem gives both one folder. A plain shell sitting in the folder does not
  count as an owner. If nothing holds it but the project has no git repository or no `origin`
  remote, the folder is left alone and the launch fails with its usual workspace error, since it
  could never have cloned. Otherwise
  the folder and its scratch sibling are removed, even with uncommitted or unpushed work in them.
  Their names are freed at once, however large the folders are, and their contents are deleted in
  the background without stalling the app, so the clone never waits on the old files. Then
  `Removed leftover workspace "<name>" ($workspace/<name>) before launching.` is posted to the notifications
  feed, and the clone goes ahead. A cleanup that fails — including a failure to update the Claude
  trust file, which is tried first and leaves the folder untouched — refuses the launch with
  `Cannot launch "<name>": could not remove leftover workspace "<name>" ($workspace/<name>) — <reason>.` and
  posts no removal notice. A removal that fails partway leaves whatever it could not remove in
  place, and the next launch under that name treats it as a leftover again. A
  remote launch gets the same treatment on the remote host (see [[remote-server]]).
- **Workspace names**: A `-w` launch's name becomes a folder directly under the workspace base, so
  a typed name must be a single folder name: not empty, not `.` or `..`,
  and without `/` or `\`. Any other name is refused before anything is checked, removed, or cloned,
  with `Cannot launch "<name>": a workspace name must be a single folder name — not empty, "." or "..", and without "/" or "\".`
  posted to the notifications feed. A launch without a workspace keeps any label.
