# Hosts

Save a host once, then open it as an ssh session from the Hosts tab. The tab lists every host in effect, and the same catalog supplies destinations when you launch `shell`, `harness`, or `agent` sessions with `on <name>`.

```
hosts add Lab ops@lab.local:2222 ~/work
hosts
```

`hosts` opens or focuses the one Hosts tab. Run `hosts` again to refresh its rows in place, and switch back to the tab later to have it re-read the catalog once. Opening it for the first time does not re-read. The tab appears in `plugins` with the other bundled tabs. It never docks: `hosts left` and `hosts right` are refused with `Usage: hosts [list|add|remove|import|export].`, and a generic dock action leaves it in the centre. Its Split control still works.

## Read the table

<img class="agent-float" src="/agents/bilal-south-east.png" alt="" />

The table shows **Name**, **User**, **Destination**, and **Path** in that order, with a final column wide enough for the two row controls. Rows follow name order ignoring case but keep the spelling you saved. A blank user or path leaves its cell empty, and a destination reads `host` or `host:port`. Long cells end in an ellipsis; the controls at the right never get clipped. Hover a row to see the full `[user@]host[:port]` on one line and the saved path on the next. With no saved hosts the tab reads `No saved hosts` and shows no column headings, while **Refresh**, **New host**, **Import from ssh config**, and **Export to ssh config** stay available.

Click a row once to make it current, then click it again or press `Enter` to open it as an ssh tab. `Up` and `Down` move the highlight one row without wrapping, and `Home` and `End` jump to the ends. `Escape` leaves the list alone. A row you highlight with the keyboard still takes two clicks with the mouse, and a row replaced under the list does not inherit a pending first click: if its saved values change between clicks, the next click only selects it. Keys pressed while a row control has focus act on that control, not the list. If the host has disappeared from the catalog by the time you open it, the tab refreshes its rows and reports `No host named "<name>".` on the Hosts tab instead of opening a session. Each row ends in a pencil to edit and a trash can to delete, named `Edit host <name>` and `Delete host <name>` for screen readers. Using either control leaves the row selected and does not open the host.

## Save and edit hosts

The **New host** button opens a form with **Name**, **User**, **Destination**, and **Path** fields in that order. User and Path are optional, and Destination expects `host[:port]`. Press Cmd+N or Ctrl+N while the list has focus to open the same form. Name has focus when it opens, and `Tab` moves through the fields and the Save and Cancel buttons, wrapping at the ends. `Enter` in a field saves; Cancel or `Escape` closes the form without saving.

A name uses letters, digits, dots, hyphens, and underscores, including names such as `__proto__`. Names match without regard to case, so `DevBox` and `devbox` name the same host. The user, host, and name share that alphabet; a path may also contain slashes and tildes. A user or path that is empty or holds only whitespace counts as absent, and a value that is not text is refused. Each field is checked in full, so surrounding spaces are not stripped away.

<img class="agent-float left" src="/agents/hamza-south-west.png" alt="" />

The destination is a host, or a host and a port separated by a colon. Ports must be whole digits from 1 to 65535, so an empty port, an extra colon, or a number outside the range is refused. The user belongs in its own field, never before an `@` in the destination. A host with no destination is reported as `Missing destination.` An invalid name, user, or host reports `Invalid <field> "<value>". Use letters, digits, and . - _ only.`, with the field set to `name`, `user`, or `host`. An invalid path reports `Invalid path "<value>". Use letters, digits, and . - _ / ~ only.` and an invalid port reports `Invalid port "<value>". Use digits only, from 1 to 65535.`

Saving a new name adds the host. Saving an existing name edits it, and changing only its case renames it. A name that collides with another host is refused with `Host "<name>" already exists.` If the original host disappeared since the tab last read the catalog, the save is refused with `No host named "<name>".` A reply the tab cannot read shows `Could not save host.` While a save is in flight Save is disabled, and Cancel and `Escape` are ignored so you cannot withdraw a write that was already sent. A refusal leaves the form open with every value and the reason above the buttons, and a failed write keeps it open too with `Could not write hosts.json at <path>.` On success the form closes and the saved name is highlighted with the exact spelling the server returned. The earlier click is forgotten, so the highlighted row still takes two clicks to open.

Deleting asks first with `Delete host <name>?` and a Delete button. Cancel, `n`, or `Escape` backs out. Once you confirm, the button stays disabled until the request settles, so repeated clicks and the `y` and Enter keys cannot delete twice. A failed delete leaves the row in place.

## Manage hosts from the command bar

`hosts list` prints the effective catalog as JSON, two spaces per indent. An empty or unusable catalog prints `{}`, and a problem with the file is reported separately.

`hosts add <name> <[user@]host[:port]> [path]` saves a host. A user before `@` is split into the user field. A new name reports `Host <name> added.`, and a replacement reports `Host <name> updated.` `hosts remove <name>` reports `Host <name> removed.` with the stored spelling, or `No host named "<name>".` when nothing matches.

Every verb ignores case, so `hosts LIST` works. Bad input never touches the catalog: an unknown verb or a bad `list` gives `Usage: hosts [list|add|remove|import|export].`, a bad `add` gives `Usage: hosts add <name> <[user@]host[:port]> [path]`, a bad `remove` gives `Usage: hosts remove <name>`, a bad `import` gives `Usage: hosts import [file]`, and a bad `export` gives `Usage: hosts export [file]`. A bare or repeated `@`, an empty user, and the wrong number of operands are refused before the file is read or written. See the [command reference](/user-documentation/command-reference/hosts) for the terse syntax summary.

## Import and export ssh configs

**Import from ssh config** reads usable aliases into the catalog. **Export to ssh config** writes the saved hosts into one managed section. Both also run as `hosts import [file]` and `hosts export [file]`. Each is one step with no dialog and no choice of hosts. Import publishes the new rows to an open Hosts tab when it adds hosts. Export writes the config and leaves the tab's rows as they were. Both work only in a local tab and refuse with `hosts import and hosts export work only in local tabs.` in a remote tab.

```
hosts import
hosts export "~/my hosts"
```

An operand beginning with `~`, `~/`, or `$HOME/` expands to your home directory. `$root` expands to the project root and `$workspace` to `$root/.janissary/workspace`. An absolute path is used as it stands, and a relative operand is tried against the tab's working directory and then the project root. A double-quoted operand keeps its spaces, so `hosts export "~/my hosts"` names one file.

<img class="agent-float" src="/agents/mahir-south.png" alt="" />

Import reads each literal alias and saves only its destination, user, and port. An alias is skipped when its name is invalid or already saved, or when its settings cannot be expressed as a saved host. A port written in scientific or hexadecimal notation, such as `1e2` or `0x10`, is skipped rather than converted. A decimal port with leading zeroes, such as `0222`, becomes port 222. The summary reads `Imported 1 host from <path>.` or `Imported <n> hosts from <path>.`, and `No aliases to import from <path>.` when nothing is added. It gains `; skipped <n>` before the period when aliases were skipped. When nothing is added, the catalog file is left byte for byte as it was.

Export writes one section delimited by `# BEGIN janissary hosts` and `# END janissary hosts`. The section opens with `# Managed by Janissary; edits inside this section are replaced on export.` Each host becomes a `Host <name>` block followed by four-space-indented `HostName`, `User`, and `Port` lines, with a blank line between hosts. User and Port appear only when the host has them. Everything outside the markers, including hand-written blocks, is left as it was. A host shadowed by a literal alias outside the section is skipped and counted. Those outside names are literal by the same rule used when matching settings: a name counts only when it is non-empty, holds no `*` or `?`, and does not start with `!`. A wildcard, negated, or empty name never shadows a saved host. The summary reads `Exported 1 host to <path>.`, `Exported <n> hosts to <path>; skipped <n>.`, or `No hosts to export.` When every saved host is shadowed, it reads `No hosts to export; skipped <n>.` instead.

A new config is created with mode `0600`, and a missing parent directory with mode `0700`. An export writes through a symlink to the file the link points at and leaves the link itself alone. Through a dangling symlink, it creates the pointed-to parent directories with mode `0700` and the file with mode `0600`, still leaving the link in place. An unreadable config is refused with `Cannot read ssh config <path>: <problem>.` and left unchanged. The `<problem>` wording is one of `no such file`, `is a directory`, `permission denied`, `file is too large`, or `could not be read`. A failed write reports `Could not write ssh config <path>: <problem>.` An unusable catalog is refused with `Cannot export hosts: <path> is unusable — fix it by hand.` Neither catalog can be an import source or an export target; naming one is refused. That protection tracks actual locations, so a symlink or alternate spelling that resolves to a catalog file is refused like the direct path.

## Where saved hosts live

Saved hosts live at `~/.janissary/hosts.json`, overridden by your project's `.janissary/hosts.json`. A usable project file replaces the home file entirely, even when it holds `{}`. The two files are never merged. When neither file exists the catalog is empty, and the first save creates the file in effect. A file that cannot be read or decoded does not take effect, so a broken project file lets a valid home file supply the hosts. Each unusable file consulted is reported once as `Hosts file <path> is unusable: <problem>.`, and Janissary never rewrites an unusable file to repair it. A hand-edited file is unusable when its top level is not an object, when an entry is not an object, or when two names differ only in case: the problem reads `Hosts catalog is not an object.`, `Host "<name>" is not an object.`, or `Duplicate host name "<name>".`
