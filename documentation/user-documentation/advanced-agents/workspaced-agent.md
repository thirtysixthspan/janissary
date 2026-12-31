# Workspaced tabs

Shells and harnesses use disposable clones by default:

```
shell emrah
shell emrah --no-workspace
harness claude
```

The clone is made from your repository's `origin` remote and lands at `$root/workspace/<name>`; the shell starts inside it, so everything the agent does happens in the clone, not your checkout. To start quickly, the clone holds only the repository's primary branch: its newest commit in a shell workspace, or its newest ten in a harness workspace. To work on another branch, run `git fetch origin <branch>` and then `git checkout <branch>` inside the clone. To get older history, run `git fetch --unshallow origin <primary branch>`. `-w`/`--workspace` explicitly confirms the default, and `--no-workspace` wins if you pass both. A command with `on <address>` always uses a remote workspace, even with `--no-workspace`; see [Remote shells and harnesses](/user-documentation/advanced-agents/remote-agents). Why you'd want a workspace — and exactly what the isolation allows and blocks — is covered in [Workspacing](/user-documentation/advanced-agents/workspacing).

If the project has no Git repository, or its `origin` cannot be read, a shell opens without a workspace. A harness launch without a usable repository is refused. The [shell guide](/user-documentation/command-bar/shell#open-a-shell-tab) gives the exact fallback and clone-failure messages.

Because the name becomes a folder, a workspaced launch has to be a name and nothing else. Empty, `.`, `..`, and anything containing a `/` or a `\` are refused before anything is cloned or removed, with the line spelled out in full:

```
Cannot launch "feature/x": a workspace name must be a single folder name — not empty, "." or "..", and without "/" or "\".
```

This is the one name rule that only applies with `-w`; without a workspace the name is free to be an IP address or anything else you like. A harness workspace folder follows the tab's label, so a second `harness claude` gets the folder `claude-2`.

The tab appears while its workspace is being provisioned. Shell command-bar input waits in the queue until zsh reaches its first prompt. The metadata row shows a provisioning spinner until the workspace is ready.

The clone is assembled in a uniquely named temporary sibling of its final folder and moved into place only once it finishes. Cancelling the tab removes only that attempt's own partial clone. It never deletes a newer launch's clone under the same name, and it never deletes a folder that was there before the attempt began. If the final folder is already there when the clone finishes, the attempt fails and leaves that folder untouched. If another launch reuses the name before the earlier clone settles, closing the earlier tab cannot clear or cancel the newer tab's provisioning, and it cannot report a credential notice on the newer tab's behalf.

The ➕ button on a shell or harness opens another shell in that same workspace and group. It retains the clone while either tab uses it. Typed `shell` and `harness` launches create fresh workspaces instead.

## If every workspace suddenly fails to start

<img class="agent-float left" src="/agents/yusuf-south.png" alt="" />

Setting up a clone also marks it as trusted in Claude's own configuration file, `~/.claude.json`, so a claude harness doesn't stop to ask about the new directory. If you don't have that file yet, one is created; if you do, everything already in it is kept. The replaced trust file is readable by its owner only.

If the file can't be read, isn't valid JSON, or holds something other than what Claude writes there, setting up the workspace stops and the file is left exactly as it was. Nothing repairs it for you, so every workspaced tab fails to start until you fix or delete `~/.claude.json` — which is the symptom to recognize, since the failure has nothing to do with your own repository. Working with `--no-workspace` is unaffected.

Removing a workspace goes the other way round. When the last tab closes, or at shutdown, a failure to rewrite `~/.claude.json` while dropping the trust entry is ignored, so it never stops the clone and its scratch sibling from being deleted, and it never stops later workspaces from being removed. Clearing a leftover folder before a launch reports that same failure instead, as described under [When a workspace folder is already there](#when-a-workspace-folder-is-already-there).

A workspaced `claude` harness has one more limit to know. `~/.claude/.credentials.json`, the file the CLI falls back to when it has no Keychain to use, is a denied secret path inside a workspace, so on a machine without a usable Keychain the harness starts and reports itself logged out. macOS tabs are unaffected because Keychain reads are carved in. [Tokens for agents](/user-documentation/advanced-agents/tokens) covers the `claude-token` file that closes that gap.


## Pushing to GitHub needs a token

<img class="agent-float" src="/agents/cavus-south.png" alt="" />

Inside the workspace, day-to-day git works without any setup: commit, fetch, pull, branch. Pushing is different. The sandbox blocks SSH keys, so the workspace's `origin` is rewritten to HTTPS — and HTTPS pushes need a credential the sandbox will allow.

The **first** clone is the exception, because Janissary itself makes it rather than the sandboxed tab. It uses whatever transport your `origin` already uses, SSH included, so a private repository you already clone over a key clones into the workspace without a token being configured yet. That is worth knowing because it means a first clone can succeed where the first push then fails.

That credential is a scoped GitHub token placed in `.janissary/github-token` in your project. With it, `git push` and `gh` (creating and merging PRs) work from inside the workspace. Without it, they fall back to whatever `gh` itself has stored, and fail if that is nothing; local development is unaffected either way.

The token reaches the workspace whether or not isolation is actually active on the machine running the tab. Isolation needs macOS, so a Linux host runs without it — the tab says so when it opens — but pushing from that workspace still works the same way, through the same token.

[Tokens for agents](/user-documentation/advanced-agents/tokens) covers how to create the token, which permissions it needs, where to save it, and how it reaches an agent or harness launched on another machine with `on <address>`.

Token files can be forwarded to a remote workspace. Your saved ChatGPT login is not; OpenCode uses the login on the machine running the workspace.

For `git push`, the workspace sets a credential helper on itself at provisioning time: `!gh auth git-credential`, in the clone's local git config only. Your global git config is never changed. Before Janissary adds that helper, it resets the local helper list to the empty string and then adds `!gh auth git-credential` as the only helper. The reset matters because git adds up `credential.helper` across the system, global, and local scopes, and the first helper to answer a query wins. Without the reset, an ambient `osxkeychain` helper, the macOS default and commonly holding a stale token from an earlier `gh` login, could answer first, and your push would fail with `Write access to repository not granted` even though your token in `.janissary/github-token` is valid. The `!gh auth git-credential` helper checks `GH_TOKEN` in its environment first, and only then falls back to the OAuth token `gh` itself has stored.

When a GitHub token is configured, the tab also gets `GH_CONFIG_DIR` pointing at an empty, workspace-private directory. `gh` reads `~/.config/gh/hosts.yml` on every run, and that file is denied inside a workspace, so the redirect gives `gh` a genuinely absent file to fall through from. On a host running without isolation the same redirect also keeps your own `gh` login out of the workspace.

Commits are a separate matter, and they *are* yours. The name and email git resolves for your project — the same ones a commit you make outside the workspace carries — are passed into every workspaced tab, so an agent's commits are attributed to you. This holds on a machine reached with `on <address>` too: the identity travels with the tab rather than being taken from the remote account, which would otherwise sign the commits as whoever that host logs in as, or refuse to commit at all if that account has no name and email set.

A codex harness needs one extra thing. Codex filters the environment it hands to every command it runs, and it hides credential-looking variables by default, so the GitHub token looks exactly like one and a push from a codex tab fails as if you had never set a token up. The standard `.codex/config.toml` that `janus init` writes inherits the environment and turns those automatic secret-name exclusions off, then keeps an explicit include list: `GH_TOKEN`, `GITHUB_TOKEN`, `PATH`, `HOME`, `SHELL`, `USER`, `LOGNAME`, `TMPDIR`, `TMPPREFIX`, `ZDOTDIR`, `NVM_*`, and `HOMEBREW_*`. It preserves `janissary`, `root`, and `workspace` alongside them, plus the `JANISSARY_*` variables Janissary sets for its own tools. If you scaffolded the project with `janus init` and trusted the project the first time you opened codex in it, this is already handled. Codex reads a project's configuration only once that project is trusted in your own codex settings, and include filters cannot bring back a variable the automatic exclusions already removed, so leaving those exclusions off is load-bearing. Claude and opencode tabs need nothing extra — they pass the token through to `git` and `gh` as-is.

## When a workspace folder is already there

A `-w` launch checks the folder its name would use before it clones anything. A folder a live Janissary still holds is not a leftover: an open tab working in it, or a Janissary instance running inside it. A plain shell sitting there doesn't count, and a name differing from the holder's only by case is the same folder. A name you typed is then refused with `Cannot launch "emrah": "emrah" is already running ($workspace/emrah).`, and a default name moves on to the next free one.

A folder nothing holds is a leftover from an earlier run. It is removed before the clone starts, uncommitted or unpushed work in it and all, the removal is announced as `Removed leftover workspace "emrah" ($workspace/emrah) before launching.` in the [notifications](/user-documentation/tab-types/notifications) feed, and the launch goes ahead. That only happens when a clone could have started: if the project has no git repository or no `origin` remote, there is nothing to clone from, so the launch fails with the usual error and the folder is left exactly as it was, uncommitted work and all. The folder and its scratch sibling are moved out of their names at once, however large they are, and their contents are then deleted in the background, so the clone never waits on the old files. The Claude trust entry is tried first, so a failure to update `~/.claude.json` there leaves the folder untouched. If the removal fails, nothing is announced and the launch is refused instead: `Cannot launch "emrah": could not remove leftover workspace "emrah" ($workspace/emrah) — <reason>.` Whatever it could not remove is left in place, and the next launch under that name treats it as a leftover again. A launch without a workspace touches neither folder. The same happens on a remote host — see [Remote agents](/user-documentation/advanced-agents/remote-agents#when-the-name-is-already-in-use). These lines name the folder by its workspace rather than by its long path; see [How paths are shown](/user-documentation/in-depth/tabs#how-paths-are-shown-root).

## Lifecycle

<img class="agent-float left" src="/agents/demir-south-east.png" alt="" />

A workspace lasts exactly as long as the tabs sharing it:

- **Created** when the tab opens — always a fresh clone.
- **Ready** when the clone finishes provisioning. The [notifications](/user-documentation/tab-types/notifications) feed reports how long it took, on the tab that launched it. The line reads `Prepared workspace $workspace/emrah in 4.2s.` Times under a minute show tenths of a second; a minute or more shows minutes and seconds, such as `1m 05s`. A clone on another machine names that machine after the folder instead: `Prepared workspace $workspace/emrah on devbox in 4.2s.`, and the time is measured there. A shell tab also posts `Shell "emrah" ready. ($workspace/emrah)`. Failed, cancelled, and abandoned clones report no time.
- **Cancelled** if you close the tab, or quit the app, while the clone is still running — it stops right away instead of finishing in the background.
- **Shared** when you use a workspaced tab's ➕ button; every joined tab works in the same directory.
- **Kept** when one sharing tab closes and another still uses it.
- **Removed** when the last sharing tab closes, along with everything in it that wasn't pushed. Removal happens in the background, so deleting a large clone never freezes the app; quitting before it finishes still cleans up.
- **Still tracked after a failed removal.** If removing a borrowed workspace fails when its last reference is released, Janissary keeps tracking it, so a later release attempt or cleanup at shutdown can try again. It does not become an untracked leftover folder.

The Claude trust entry Janissary writes for a workspace is removed again along with it, on the last tab close, at shutdown, and when a leftover folder is cleared. Entries appear in and disappear from your `~/.claude.json` as workspaces come and go.

Treat a workspace as scratch space: anything worth keeping should leave through git.
