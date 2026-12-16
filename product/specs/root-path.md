# Root path

The **root path** is the directory the application was launched from — the project the session is working in. Because the same long absolute prefix appears throughout a session's paths, the transcript abbreviates it to **`$root`** so paths read short and the project they belong to is obvious at a glance.

### The `$root` shortcut

Anywhere the application displays a filesystem path in the transcript, a path inside the root is shown with the root prefix replaced by `$root`. The root directory itself is shown as `$root/`.

```
$root/                  = /Users/name/dev/janissary
$root/src/cli.ts        = /Users/name/dev/janissary/src/cli.ts
```

### The state directory folds into the root

The application keeps its own data in a hidden state directory (`.janissary`) inside the root. That state directory is part of the root for display purposes and is elided from the shortcut, so its contents read directly under `$root` rather than exposing the internal `.janissary` segment. The clearest case is a workspaced tab's clone, which physically lives under the state directory:

```
$root/workspace/emrah   = /Users/name/dev/janissary/.janissary/workspace/emrah
```

Concretely, both the root directory and the state directory inside it are addressed as `$root`, and the **longest matching prefix wins** — so a path under the state directory loses its `.janissary` segment, while a path elsewhere under the root keeps its own first segment.

### The git-sync symbol

Every git-synced file is edited inside one shared worktree of the project repository, which physically lives under the state directory at `workspace/git-sync`. That worktree reads as **`$git-sync`** instead of `$root/workspace/git-sync`: the worktree itself is shown as `$git-sync/`, and a path inside it as `$git-sync/<rest>`. It takes priority over `$root`, so a synced file's location reads, for example:

```
$git-sync/product/backlog/issues.md   = /Users/name/dev/janissary/.janissary/workspace/git-sync/product/backlog/issues.md
```

Only the worktree named exactly `git-sync` is abbreviated this way; a sibling folder whose name merely starts with `git-sync` keeps the ordinary `$root/workspace/…` form. A workspaced tab's own clone still reads as `$workspace/<name>` (below). `$git-sync` is display-only: it is not recognized as a typed path prefix.

### The workspace symbol

A **workspaced tab's** metadata row abbreviates further: the tab's own clone reads as
`$workspace/<name>` (the clone's own directory name), and a working directory inside it as
`$workspace/<name>/<rest>` — no re-derivation from the
tab header's other elements, and no dependence on the local root. The one exception is a harness
tab's metadata row, which prints no workspace symbol: its workspaced flag instead names the clone
in its tooltip (`Workspace: <name>`), and only the part below the workspace appears as
working-directory text (see [[tabs]]). A remote tab's clone is on the
other host. Its file navigator header shows the remote workspace root as `$workspace/<name>` and
paths below it as `$workspace/<name>/<rest>`. When the clone's directory is gone (a remote channel
no longer knows its workspace), the metadata row falls back to the ordinary abbreviation above.

The **notifications feed** uses the same `$workspace/<name>` form for a clone, on a local launch and
a remote one alike: an agent's or shell's ready line reads `Agent "<name>" ready. ($workspace/<name>)`
or `Shell "<name>" ready on <host>. ($workspace/<name>)`, and a leftover-workspace line reads
`Removed leftover workspace "<name>" ($workspace/<name>) before launching.` A remote clone is a path
no local `$root` abbreviation could reach, so naming the clone is the one form that fits both hosts —
and it is exact, since the folder a launch's leftovers and refusals name *is* the workspace of that
name.

A directory a remote host was asked to use as its project root and could not — a missing path, a
folder with no `origin`, an occupied home-directory target — is the one place a launch line keeps
its absolute path. `$root` would misname it, since it is not that host's root, and it is the one
thing on the line a user can go and fix.

### Where it applies

The shortcut is applied wherever the application itself renders a path into a tab's transcript or into the notifications feed, including:

- the working directory shown alongside each command's prompt,
- the working directory listed in a tab's connections panel,
- the file's location in an editor tab's metadata header — `$git-sync/<rest>` for a git-synced file,
- a file navigator's root,
- a shell tab's working directory and a diff tab's header,
- the notifications feed's launch lines — a workspace clone as `$workspace/<name>`, and a project
  root a remote launch just cloned as `$root`, and
- the application's own status messages that name a path (for example, the location reported when a workspaced tab is created).

### Composition with the home shortcut

The transcript already abbreviates a path under the user's home directory to `~`. `$root` is the more specific of the two: a path inside the root uses `$root`, and only a path outside the root but still under home falls back to `~`. The most specific (longest) matching prefix is the one shown.

### Input expansion

`$root` is also recognized as a path prefix when typed by the user in commands that accept file paths (`open`, `edit`, `files`). The prefix is expanded to the project root directory before the path is resolved. This works alongside `~` (home directory), which is expanded the same way. Only the start of the path is expanded — `$root` or `~` appearing mid-path are left as literal text.

### Process environment

Shells, harness terminals, and agent connections receive three path variables: `janissary` is the running installation directory, `root` is the project directory, and `workspace` is the directory containing that project's workspace clones. Thus `$workspace/<name>` expands to the named clone, including the hidden state directory in its actual path. These values replace inherited values from another session and remain available with workspace isolation disabled or without a workspace. A remote process receives paths on its own host. Before a project is initialized, the current working directory supplies the root. The dedicated test browser does not receive these variables.

The standard Codex configuration preserves all three variables in commands run by the harness. Their presence does not change filesystem access permissions.

The repository's agent guide, `AGENTS.md`, directs coding agents to `ai/guidelines/shortcuts.md`, which explains all three: `$janissary` for reaching shipped tasks and scripts, and `$root` and `$workspace` for locating the main checkout and the workspace clones.

### Path display

The display shortcuts leave underlying paths unchanged: working directories, stored state, and the paths passed to commands remain real absolute paths. The shortcuts are not applied to the raw output of a shell command; they abbreviate the paths the application renders around that output. Shell expansion of the environment variables above uses their actual paths.

### The titlebar shows the full path

The application's window titlebar reads `Janissary (<version>): <full path>`, where `<version>` is the running app's version and `<full path>` is the root directory's real absolute path — the one exception where the `$root` shortcut is not applied. The titlebar identifies which project window this is among several open at once, and which version it is running, so it names the root directory outright rather than abbreviating it.
