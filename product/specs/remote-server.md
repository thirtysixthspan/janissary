# Remote Server

Every tab janissary opens normally runs on the machine the server itself runs on. A **remote
launch** puts a shell or a harness on another host instead: the `on <address>` clause names the
host, janissary opens one ssh session to it, and `janus remote-serve` on the far side provisions a
workspace and runs the process there. The resulting tab is deliberately indistinguishable from a
local one — same label, same tab strip, same busy dot, same capture, recording, transcript, and
monitoring behavior — except for a host chip at the left of its metadata row.

### The `on <address>` clause

`harness claude on devbox`, `shell bekir on admin@devbox`, `harness claude as build on devbox with
fix the tests`. The clause reads like the existing `as <label>` and `with <prompt>` clauses rather
than adding another flag, and it may appear anywhere among the other options. It is
case-insensitive. An `on` appearing inside a `with <prompt>` clause is prompt text, never a clause,
because the prompt is peeled off before any option is scanned.

`on` implies a workspace. The remote server's only job is to provision a clone from its own project
root, so a remote launch without one has no meaning; rather than reject `harness claude on devbox`
with an error the user can only fix one way, the clause turns the workspace on. `harness claude -w
on devbox` and `harness claude on devbox` are the same command.

### Standalone remote shell

`shell [name] [-w|--workspace|--no-workspace] [--offline] [on <address>]` uses the same address
grammar and remote workspace provisioning.
The `on <address>` clause can appear anywhere among the name and flags.
When launched from a local tab, the shell opens its own SSH channel and workspace. A remote tab cannot
launch a standalone remote shell. The tab appears while SSH connects so its prompts can be answered
in place, then switches to zsh at the remote workspace root. A remote failure has no local fallback,
and an early zsh exit is reported if a browser is attached before the shell's first prompt.

### Address grammar

The address is a single token, `[user@]host[:path]`, split at the first colon.

```
on devbox                    → connect to devbox, remote root found by walking up from the ssh login directory
on admin@devbox              → connect as admin
on devbox:/srv/proj          → remote root is /srv/proj
on admin@devbox:~/dev/proj   → both
```

Everything after the first colon is a **path**, never a port: a trailing `:2222` names a directory
called `2222`. The clause accepts no ssh options at all — no ports, identity files, or jump hosts —
so a host that needs any of those is expressed as a `Host` alias in the user's `~/.ssh/config` and
named by that alias. This keeps the clause one unambiguous token.

Both halves of the address are validated against a conservative character set: letters, digits, and
`. - _ / ~` (plus `@` in the destination and the single `:` separator). Anything else — a space, a
quote, a semicolon, a backtick, `$`, `&`, `|` — is rejected by name rather than escaped, because an
address can arrive from a profile file on disk as well as from something just typed. An `on` with no
following token is a usage error.

### Launching by saved name

A bare `on <name>` that matches a saved host resolves to that host's concrete endpoint before the
launch starts. The saved user, host, port, and path all take effect, so `on lab` can mean
`admin@devbox` on port 2222 with its project at `/srv/proj`. When the saved entry has no path, the
remote still finds its project root by walking up from the ssh login directory, exactly as a typed
host without a path does. The saved name is handed to ssh as an operand rather than an option, so one
beginning with a hyphen is still read as the destination. A saved host with a port no longer needs a
`Host` alias in `~/.ssh/config` just to carry that port.

Three rules decide which endpoint wins. First, a typed address always wins: an operand containing
`@` or `:` is used literally and the saved catalog is never consulted, so `on devbox:/srv/proj` keeps
meaning the path `/srv/proj` and a trailing `:2222` is still a directory name, not a port. Second, an
unmatched name or an unusable catalog falls back to treating the token as a plain host name, which ssh
resolves the way it always has. Third, if the project's catalog is malformed, janissary reports that
once in the notifications feed and still uses a valid personal catalog, so a broken project override
does not block a saved launch.

An agent run's `on <name>` uses the same resolution before it resolves its target. When the saved
entry has no path, the run can still borrow an established workspace whose SSH destination matches
case-insensitively and whose port matches exactly; an omitted port does not match an explicit one,
since SSH configuration can supply the default. A saved path is always explicit, so the run opens a
run-only channel at that path even when another workspace shares the destination. The borrowed
workspace keeps its own channel and receives only the run's lease, while a fresh channel's lease
outlives the temporary run label. See [[agent-command]].

The saved endpoint is pinned for the life of the launch. The initial connection, every automatic
retry after a dropped transport, and a name-refusal retry under a different tab label all use the same
resolved user, host, port, and path, even if the catalog is edited in between. A capture query for a
parked session reconnects with what was recorded at launch for the same reason.

A saved name that looks like a command keyword is still read as the address. Names such as `with`,
`as`, `in`, and `--offline`, and names containing `with` such as `build-with-ssh`, reach the launch
instead of becoming a prompt delimiter, a tab label, a group clause, or a flag. A real `with <prompt>`
after the address still works, and `on` inside that prompt stays prompt text.

### Bootstrap requirement

The remote must already have `janus` on its PATH. Nothing is shipped over the wire: no bundle
upload, no `npx` fetch. The remote is a peer installation, not a payload. A missing binary fails the
launch with ssh's own message in the tab's terminal.

The remote command runs through the remote user's **own interactive shell**, so that user's shell
startup file is read before `janus` is looked up. A `janus` installed by a version manager such as
nvm — whose PATH setup lives in the interactive startup file and is skipped when ssh runs a bare
command — is found for the same reason it is found when the user ssh's in and types the command by
hand. The shell is whichever one the remote account is configured with, not a fixed choice.

### Authentication

Each independent remote launch opens one ssh session and one `remote-serve` process, so
authentication happens once for that launch. Tabs created from its metadata-row ➕ button and a file
navigator opened over that workspace join the existing channel without another prompt. Separate
`on <address>` launches remain separate sessions even when their addresses match, and a profile of
several independent remote tabs still raises several prompts.

The tab opens **immediately**, before anything is validated, showing the live ssh session as its
body. ssh's own prompts — password, key passphrase, host-key verification, keyboard-interactive/2FA
— render there and are answered by typing into the tab. This is the only prompt mechanism: there is
no modal, no separate dialog, and nothing is asked in the creator tab. A remote harness tab shows the
session in place of its harness terminal; a remote shell tab shows it in place of its zsh terminal,
which takes over once the session is established.

Once the far side announces itself the tab stops showing raw terminal output and starts running the
remote process. A remote tab whose ssh session has not yet been established is still `provisioning`,
so `send` and `schedule` deliveries queue rather than being typed into a password prompt.

### Protocol versions

The two ends must speak exactly the same protocol version. The version covers what the frames carry, not only their shape: a field one end fills in and the other is expected to honor is as much a part of the contract as a new frame type, because an end that merely ignores it looks healthy while doing the wrong thing. A mismatch is therefore refused at the handshake before anything is provisioned, and the refusal names both versions.

An attach is answered by the freshly started remote server that then relays into the parked peer, so its handshake binds the relaying process's version, whatever is installed on that host now. Nothing in the handshake can see a peer parked across an upgrade, so each parked peer records the protocol version it speaks, and the relay refuses a live peer whose record carries another version or none; the attach then reports a failure and the session stays parked.

The contract's version, checked at the handshake. It covers what the frames *carry*, not only
their shape: a field one end fills in and the other is expected to honor is as much a contract as
a new frame type, because an end that merely ignores it looks healthy while doing the wrong thing.
That is why every credential added to `provision` moved it — versions 1 through 5 were the
contract before any token, then one per token as `githubToken`, `claudeToken`, `opencodeToken`,
and `geminiToken` arrived as their own fields.

Version 6 replaces those four fields with a single `tokens` map (see `src/project/tokens.ts`), so
adding a credential no longer touches this file at all. It is also the one bump so far that
changes a frame's shape rather than adding to it: a version-5 remote finds none of the fields it
reads and provisions a workspace with no credentials whatsoever, which the same refusal covers.
Version 7 adds workspace filesystem sessions and a per-spawn agent name.

Version 8 adds the ACP family (`acp-open`/`acp-prompt`/`acp-close` out, `acp-ready`/`acp-chunk`/
`acp-end`/`acp-error` back), which moves a remote tab's ACP client onto the far side. A
version-7 remote recognizes none of them: it would refuse each one as an unknown frame while the
local tab sat waiting, accepting prompts and answering nothing — precisely the "looks healthy
while doing the wrong thing" failure this check exists to prevent.

Version 9 adds the `git-pull` filesystem operation, backing the file navigator header's pull
button. A version-8 remote refuses it as an unknown operation, so the pull fails with a clear
error reply rather than both ends disagreeing silently about what the button does.

Version 10 adds `identity` to `provision`: the git name and email of the user who opened
janissary, which the remote is expected to install over its own machine's. This is the archetype
of the failure the check exists for — a version-9 remote ignores the field, provisions normally,
and silently attributes every commit the workspace makes to the ssh destination's account.

Version 11 widens what `git-pull` answers with: git's own outcome summary, which the file
navigator reports as a notifications line. A version-10 remote replies with no result at all, so
every remote pull would report the bare fallback text while both ends looked healthy — the same
carries-not-shape distinction the `identity` bump above is the archetype of.

Version 12 adds the e2e browser: `browser` on `spawn`, which the remote acts on by starting its
own protocol guard and confined Chromium on its own host, and a `browser-exited` frame back for
when that browser is gone. Two changes, one bump. A version-11 remote ignores the flag and spawns
the harness with no browser variables at all, so a `harness … on <host> -b` tab would come up
looking healthy while every `chromium.connect` inside it failed with nothing to point at — the
same failure the check exists for.

Version 13 adds the `git-commit` filesystem operation, backing the file navigator's commit button
and its `Commit to origin` menu entry. A version-12 remote refuses it as an unknown operation, so
the commit fails with a clear error reply rather than both ends disagreeing silently — the same
shape the `git-pull` bump above took. `git-commit` also carries an optional `root`: the navigator
root's workspace-relative prefix, sent only with the whole-tree form (an empty `paths` list), so a
navigator rooted below the workspace root stages and commits only its own subtree rather than
everything the far side's single shared workspace root can see.

Version 14 adds the attach frames — spelled `reattach` and `reattach-result` at the time, renamed
by version 16 below — and a `session` id
carried on the handshake, backing reconnection to a peer that outlived its transport across a
laptop sleep. A version-13 remote has no rendezvous to answer an attach request against, so the
handshake check above is what turns a stale far side into a clear refusal instead of an attach
request nobody on the other end recognizes.

Version 15 adds the session-state query (`session-state` out, `session-state-result` back), which
asks a peer to describe the processes still alive in its workspace. It is what turns an accepted
attach into tabs: a janissary that was restarted since the launch holds a record of what it
started, but only the far side knows what is still running, and the sessions tab has to open one
tab per surviving process rather than a single representative one. A version-14 remote recognizes
neither frame and is refused at the handshake like any other mismatch.

That check is narrower here than elsewhere, and deliberately so. An attach's handshake is written
by the freshly started `janus remote-serve` that then relays into the parked peer (`relayPeer` in
`./serve/detach.ts`), not by the parked peer itself — so it binds the relaying process's version,
which is whatever is installed on the host now. Nothing in the handshake can see a peer parked
across a remote upgrade, so each parked peer records the protocol version it speaks, and
`relayPeer` refuses to relay into a live peer whose record carries another version or none: the
attach reports a failure and the session stays parked. The bounded wait in `askSessionState`
remains for a peer that accepts an attach and then never answers.
Version 16 adds `restore` to attachment so rebuilt tabs receive retained display and transcript
history while transport recovery does not duplicate transcript blocks already delivered. It also
renames version 14's two frames to `attach` and `attach-result`, so the wire uses the one word the
rest of the session vocabulary does. The rename needs no bump of its own: the handshake admits
only an exact match, and every build that speaks the old names announces 14 or 15.

Version 17 adds retained shell input and the `shell-history` frame that replays it. A remote agent
tab's shell runs in `pipe` mode so no tty echo can corrupt its sentinel protocol, which means the
far side only ever emits that shell's *output* — the commands were written in and never echoed
back. A peer now retains the input it was sent for a piped process alongside the output it
produced, and replays the pair as ordered runs when an attach is rebuilding tabs, so a restored
agent transcript reads as commands beside their output rather than as responses alone. This is the
carries-not-shape case the `identity` bump above is the archetype of: a version-16 peer retains no
input, so it would answer an attach with command-less history while both ends looked healthy.

Version 18 moves gate-detection, auto-approve, and busy/ready status for a remote harness tab onto
the far side, so all three keep working while the tab is detached — replacing the old approach of
computing them locally from relayed PTY bytes. Four changes travel together because they are one
feature (a version-17 remote knows none of them, so a `-y` remote harness would come up silently
unable to auto-approve at all, not merely unable to while detached):
 - `spawn` gains `autoApprove`, telling the far side whether this harness process should inject
   approval keystrokes at all. A version-17 remote ignores the field and injects nothing, in
   keeping with today's split where the far side has never run gate detection.
 - `gate-event` reports a detected/approved (or stood-down) permission gate, carrying what the
   local `notify()` needs to reconstruct the same notification a local detector would have raised:
   the message, the original detection time, and — inline, base64-encoded like `output` — the
   triggering screen capture. It travels through the existing detached-peer replay buffer
   unchanged, so one already reached while detached queues and replays exactly like `output` does.
 - `busy-transition` reports the harness's current busy/ready state and whether the tab should be
   marked unread. The far side discards live reports while detached. Each successful attach sends
   one snapshot per running harness with current `busy` and `unread: false`, even at an unanswered
   permission prompt. A ready snapshot preserves an existing badge. A busy snapshot clears it.
   The snapshot resets duplicate suppression to that pair. Live reports then store the classifier
   decision as the baseline. A conditional post-delivery report has an unread classifier decision
   and can repeat a prior live decision with `unreadIfClear: true`. The near side checks its current
   badge and preserves any existing escalation. Older readers use the wire `unread` value, which
   is false if the decision repeats the baseline and true if it differs.
 - `capture-request`/`capture-reply` let `harness capture <name>` ask the far side for a fresh
   snapshot on demand — over the live channel while attached, or through a lightweight query that
   reaches a parked peer without attaching it, while fully detached.
A version-17 remote refuses all three new frame types as unknown, which is exactly the mismatch
this check exists to catch before a `-y` remote harness ships silently inert.

Version 19 has `provision` check the label before cloning. A label something is already running
under on the host is refused with the new `name-in-use` frame, and so is a leftover workspace under
that label that could not be removed (carried as `path` and `reason`). A leftover that was removed
is reported by `workspace-ready`'s new `cleaned` field. `name-in-use` is a frame of its own rather
than a `workspace-failed` so the local side can tell a name refusal from a clone failure: the
first closes the placeholder at once, the second shows its error first. A version-18 remote never
checks and never sends it, so a launch against one would land on a leftover's failed clone exactly
as before while both ends looked healthy.

Version 20 has the navigator's single-item `move` refuse to replace an existing destination unless
the request carries the new `overwrite` flag, answering `{ conflictPaths }` instead. A version-19
remote drops the flag and renames straight over whatever is there, so a drop into a collapsed
folder would keep silently destroying a same-named file while both ends looked healthy.

Version 21 moves settling the remote project root from startup to the first `provision` or
`attach`, so a root that is missing or wrong reaches the local side as a structured answer instead
of dying before the handshake. The handshake stops carrying `root`, since it is not known yet when
the line is written. `provision` gains `origin`, the launching project's origin, so the far side
can check it holds a clone of *this* project, and `attach` and `capture-request` gain it too, so a
relay finds a root the launch cloned into the home directory. A new `clone-offer` asks whether to create a missing
clone, answered by `clone-answer`; `root-refused` carries the reason a root could not be settled;
and `workspace-ready` gains `cloned`, reporting a clone made on the way. A version-20 remote
resolves its root before the handshake and never offers, so it is refused here like every other
mismatch rather than failing a launch with no reason at all.

Version 22 stops the frame codec re-encoding file contents. A `write-file` request's `content`
and a `read-file` reply's `content` are base64 already — the filesystem port encodes the bytes —
and the codec used to wrap them in a second layer, sniffing any reply result with a string
`content` field to decide. A version-21 peer would read the single layer as double-encoded and
hand the navigator base64 text as file contents, so it is refused here instead.

Version 23 adds `browser-started`, sent when a session's e2E browser comes up and is listening, so
the local tab's browser flag can show a browser in use rather than only an endpoint. A version-22
remote never sends it, so the flag would never light, and a version-22 local side would refuse the
frame as unknown.
Version 24 makes rename overwrite consent explicit; older peers would ignore the consent flag.

Version 25 extends the version-18 detection split to subscription limits: a remote harness that
stops on a usage limit reports it and lets the client schedule the resume. Three changes travel
together, for the same reason version 18's did — a version-24 peer knows none of them, so a remote
codex tab would come up silently unable to auto-resume rather than visibly failing:
 - `spawn` gains `autoResume`, telling the far side whether this harness process should watch for a
   limit screen at all. A version-24 remote ignores the field and reports nothing.
 - `resume-event` reports a recognized limit, carrying the reset the harness stated as the detector
   parsed it (`ResumeReset`: a clock time, a date, or a duration), when it was seen, and — inline,
   base64-encoded like `output` — the triggering screen capture, so the client writes the same
   capture file a local detector would have. It travels through the existing detached-peer replay
   buffer unchanged, so one reached while detached queues and replays exactly like `output` does.
   The reset travels unresolved on purpose: only the client owns the clock the reset is stated in
   and the schedule the entry belongs to.
 - `resume-ack` answers one, telling the far side the entry has been delivered so its detector
   re-arms. Delivery can fail indefinitely, so it cannot infer that from its own screen.
Version 26 adds the remote user's home directory to `workspace-ready`, persisted in the session
record so a reattach can expand `~` against the same host.
Version 27 adds remote interactive zsh spawns and reports their marker nonce, offline mode, and
working directory in process state so later attaches can reconstruct the same shell.
Version 28 adds plugin PTY launch arguments and environment overrides to `spawn`; a version-27
peer would accept the frame but silently launch with a different argv and environment.
Version 29 adds the `change-set` filesystem operation, reading a workspace's changes against `HEAD`
on the far side so a diff tab can show a remote workspace. A version-28 peer refuses it as unknown,
so a remote diff against one would report a failure rather than a half-working change set — which
is why the handshake refuses the mismatch instead.
Version 30 resolves autonomous tasks and skills on the execution host, scopes ACP configuration
and typed activity to a run, and acknowledges remote session release. A version-29 peer could
accept a request without honoring its policy or confirming cleanup, so exact-version handshake
refusal prevents silent execution and orphaned resources.
Version 31 includes the far side's actual ACP sandbox state in `acp-ready`; a version-30 peer
cannot report whether the remote process was confined, so exact-version refusal avoids a false
assurance on remote agent runs.
Version 32 carries an optional `expectedHash` on `write-file`. A version-31 remote would ignore
it and overwrite changed remote content while both hosts appeared to complete the save normally.
Version 33 adds the `kilo` name to the `provision` token map. A version-32 remote decodes that map
against its own table, refuses an unknown name, and so rejects the whole frame as malformed the
moment a Kilo key is forwarded, which fails the provisioning instead of leaving the key out.
Version 34 adds the `search-text` filesystem operation, so a text search on a remote tab runs on
the far side and returns only the capped matching rows instead of transferring candidate file
contents for local matching. A version-33 remote refuses the unknown operation after the
handshake has already passed, so the exact-version handshake rejects that pairing first.
Version 35 adds `depth` to `provision`, so a remote workspace clone is as shallow as a local one:
one commit for a shell, ten for a harness. A version-34 remote would drop the field
and clone the full history while both ends looked healthy.
Version 36 adds `resume-cancel`, which the far side sends when a limit it reported with
`resume-event` clears before its reset, so the client withdraws the entry it scheduled the way a
local detector cancels its own. Before it, a remote harness whose limit cleared early still had the
resume prompt typed into it at the old reset time. A version-35 client would refuse the frame as
unknown, and a version-35 remote never sends it, so either way the withdrawal would silently not
happen while both ends looked healthy.
Version 37 adds addressed ACP cancellation; the original end/error remains the provider drain barrier.
Version 38 adds a required `source` to `change-set`, so a remote diff tab can read the staged changes
or the most recent commit. A version-37 remote would ignore the field and answer with every change
while the tab claimed to show only the staged ones.
Version 39 adds an optional `sessionMeta` to `acp-open`, the ACP session `_meta` that turns a role
session's Claude built-in tools off. A version-38 remote drops undeclared fields while decoding, so
it would start the role session with its built-in tools on while both ends looked healthy; refusing
the mismatch at the handshake prevents that silent exposure. An attach's handshake is answered by
the relaying process rather than the parked peer, so a peer parked under another version is refused
at relay time instead, by the version its peer record carries (`relayPeer` in `./serve/detach.ts`).
The same version adds an optional `terminate` to `attach`, so that refusal does not also strand a
parked session nobody can end: a sessions-tab terminate marks its attach, and the relay answers it
for a peer under any version by writing only an `attach` carrying nothing but `session`, then a
`shutdown`, and relaying nothing the local side sends (`./serve/detach-terminate.ts`). Both hosts also need the bundled ACP adapters, which the exact-version handshake already guarantees.
Version 40 moves janissary's ACP tool loop onto the far side. `acp-run` carries the prompt and its
per-prompt snapshot in place of `acp-prompt`, `acp-run-end` replaces `acp-end` as a run's terminal,
and `acp-turn`, `acp-tool-request`, `acp-tool-result`, and `acp-tool-step` add turn boundaries,
caller-tool round trips, and far-side steps; `acp-chunk` keeps carrying reply deltas. It also adds
the read-only `read-lines` operation that backs a typed `file read` on a remote tab. A version-39
remote would accept prompts and run no loop at all, so workspace tools would never run where the
workspace is while both ends looked healthy; the exact-version handshake refuses that pairing. A
peer parked under 39 is refused at relay time by its peer record, as for every earlier bump.
Version 41 adds an optional `policy: 'tool-text'` to `write-file`, so the far side applies the
hosted write tool's rules in its own workspace. A version-40 remote would drop the field and apply
the editor's looser write rules while both ends looked healthy, so the mismatch is refused at the
handshake. Version 41 also adds the `edit-file` operation, which a version-40 remote would refuse
as unknown after the handshake had already passed, so the exact-version handshake refuses that
pairing first.
Version 42 adds the read-only `glob-paths` operation, so a typed `file glob` on a remote tab walks
the remote clone rather than the local disk. A version-41 remote would refuse it as unknown after
the handshake had already passed, so the exact-version handshake refuses that pairing first.
Version 43 adds the read-only `grep-files` operation, so a typed `file grep` on a remote tab searches
the remote clone rather than the local disk. A version-42 remote would refuse it as unknown after
the handshake had already passed, so the exact-version handshake refuses that pairing first.
Version 44 adds the `tavily` and `tinyfish` names to the `provision` token map. A version-43 remote
decodes that map against its own table, refuses an unknown name, and so rejects the whole frame as
malformed the moment a Tavily or TinyFish key is forwarded, which fails the provisioning instead of
leaving the key out. The same version adds the read-only, path-free `web-search` operation, so a
typed `web search` on a remote tab runs on the remote machine with that workspace's tokens, which
now travel on the far side's operation context. A version-43 remote would refuse it as unknown
after the handshake had already passed, so the exact-version handshake refuses that pairing first.
Version 45 adds the `apply-patch` mutation, which carries a whole patch to the far side to apply in
its own workspace. A version-44 peer would refuse it as unknown after the handshake had already
passed, so the exact-version handshake refuses that pairing first.
Version 46 adds the read-only, path-free `web-fetch` operation, so a typed or agent `web fetch` on a
remote tab runs on the remote machine with that workspace's tokens and that host's network. A
version-45 remote would refuse it as unknown after the handshake had already passed, so the
exact-version handshake refuses that pairing first.

Version 47 groups several additions under one bump rather than one per frame. It adds
`acp-session-started`, sent as soon as the far side's `newSession` succeeds and before effort
configuration, carrying the provider's id; `acp-ready` gains the same id as an optional field. A
version-46 remote has no way to report an id before readiness, so an effort failure after a
successful handshake would lose it while both ends looked healthy; the exact-version handshake
refuses that pairing. The new frame is server-only. The same version adds the run-clone frames: a
client `run-clone` asks for a shallow run clone to be created or released under a supplied label,
and a server `run-clone-result` answers with its directory, nothing beyond the id, or an error.
Both are request/reply frames, not channel notifications, so neither is admitted as a tab-level
frame. The `acp-open` and `agent-resolve` requests each carry an optional `workspace` selector
naming one ready run clone owned by the provisioned workspace; both fall back to the main
workspace directory when absent. Those selectors are fields on existing request frames, not new
frames, so they extend this comment without moving the constant or the pinned version literal; a
further bump would break the exact-version handshake between peers of the same feature set.
Version 48 below takes the next bump, so this group is no longer unreleased.

Version 48 adds the read-only `list-directory`, `stat-path`, `path-exists`, `head-lines`, and
`tail-lines` operations, so typed file commands on a remote tab run against the remote clone and
answer with finished output text rather than raw navigator data. A version-47 peer would refuse
them as unknown after the handshake had already passed, so the exact-version handshake refuses
that pairing first.

Version 49 adds the `mcp-call` and `mcp-result` frames: the far side asks the local janissary to
execute one MCP tool call and answers with its result, both correlated by `call`. A version-48
peer would refuse both as unknown frames only after the handshake had passed, so the exact-version
handshake refuses that pairing first. It also adds `mcp-cancel`, keyed by the same call id, so a
caller that abandons a question withdraws it locally instead of leaving the panel and the tab's
queue stuck; this stays in version 49 because both peers of this feature set understand the frame.
An optional `received: true` on that frame acknowledges a result, and an accepted attach can
carry `mcpPending` to reconcile results whose acknowledgements were lost with the transport.
A `session-state-result` process also reports its spawn's optional `mcp` flag, so an attach
rebuilds the tab from the far harness's own launch rather than from the local server's state.
The spawn's optional `memory` flag is carried the same way, as a field on the existing spawn
frame and process state, which extends this note without moving the constant.
Version 50 carries the remote Node-minimum refusal in the handshake and the later memory-store
frames; the whole feature moves the protocol exactly once, here.
Version 51 adds optional launch identity and file-tool kind to `mcp-call`, so a version-50 peer
would drop the fields the local side needs to authorize a relayed file tool. The exact-version
handshake refuses that pairing before any frame can be misread.
Version 52 carries the harness's own scoped MCP credential on the spawn frame and process state,
so a reattach can register the value the harness still holds. A version-51 peer would drop the
field and leave that harness's file tools refused after an adopt, so the handshake refuses it.
Version 53 adds the delegated-child projection frames: `child-created` carries the child's
far-side process id, stable run id, title, harness name, and the caller's far-side process id;
`child-state` carries the run id and one lifecycle edge; `child-closed` carries the run id and
the terminal status.
They are addressed by the process id so the caller routes them beside the child's output, and
they carry nothing else — progress, questions, and the run's answer stay on the execution host.
A version-52 peer would refuse all three as unknown after the handshake had passed, so the
exact-version handshake refuses that pairing first.
Version 54 adds the optional catalog on the `provision` frame and the `models-catalog`
client frame carrying the local model catalog as plain JSON. A version-53 peer would drop
them after the handshake had passed, so the exact-version handshake refuses that pairing first.
The `child-created` frame and a `session-state-result` process also carry the delegated
child's launch model and effort, and the role it was launched with when the run came from a
role launch, as optional fields, which extend this note without moving the constant: a peer
that never heard of them shows the child's tab with no such chips.
The same two shapes also carry the child's five launch flags (`autoApprove`, `autoResume`,
`browser`, `mcp`, and `memory`) as optional booleans, which extend this note the same way: a
peer that never heard of them shows the child's tab with no launch flag icons, and a newer
peer projecting a child for an older one simply leaves them out. The `child-created` frame
also carries the child's run-clone directory as an optional field, which extends this note
the same way: a peer that never heard of it projects the child's tab at the caller's working
directory instead of its own workspace.
The `filesystem-open` frame likewise carries an optional `root`: the directory the session
serves instead of the entry workspace, which extends this note the same way — a peer that
never heard of it opens the session at its own workspace, exactly as a session without the
field does today. The `transcript` frame carries the optional `id` of the process whose
session record its blocks came from the same way: a peer that never heard of it feeds the
entry owner's transcript, exactly as a frame without the field does today, so a nested
delegated child's transcript simply never arrives from such a peer.
Version 55 moves no frame shape: a remote web server's `spawn` frame now names `serve-web`, which
the far side runs as its own program found on its install `bin/`, put first on every spawn's PATH.
A version-54 peer has neither the program nor that PATH entry, so it would pass the handshake and
every remote `serve web` tab would close at spawn; the exact-version handshake refuses it instead.
Version 56 adds the `elevenlabs` name to the `provision` token map. A version-55 remote decodes
that map against its own table, refuses an unknown name, and so rejects the whole frame as
malformed the moment an ElevenLabs key is forwarded, which fails the provisioning instead of
leaving the key out. The same version adds the path-free `tts` mutation, which carries a parsed
`tts` command to the far side to run `runTts` there against the session's root and merged tokens.
A version-55 remote would refuse it as unknown after the handshake had already passed, so the
exact-version handshake refuses that pairing first.
The snapshot in `agent-resolve-result` also carries the task's path relative to the workspace it
was resolved in as an optional field, which extends this note without moving the constant: a peer
that never heard of it leaves a subagent's prompt naming the task by its absolute path.
Version 57 carries the harness keep-alive setting on the spawn frame, on a session-state process,
and on `child-created`, each as an optional `keepAlive` field holding the launch's interval and
optional limit in minutes, and adds the optional `keepUnread: true` marker to `busy-transition`
for a quiet keep-alive turn. A version-56 peer would drop the setting while running the harness
with no keep-alive at all, and would ignore the marker and clear the local unread badge (and its
pending idle escalation) for a turn that should leave both alone, so the exact-version handshake
refuses that pairing first.
Version 58 adds the read-only `read-file-chunk` operation, carrying a `path` and a whole-number
`offset` of at least 0 and answering up to 512 KiB at that offset as base64 `content` with the
file's `size` and `modified` time rounded to the nearest whole millisecond from the same open file. A version-57 peer
would refuse the new operation as unknown only after the handshake had passed, so the
exact-version handshake refuses that pairing first.

#### Behavior specified per version

The protocol version covers what the frames carry, not only their shape. A field one end fills in
and the other is expected to honor is as much a part of the contract as a new frame type, because an
end that merely ignores it looks healthy while doing the wrong thing. Forwarding the initiating
project's GitHub token is such a field: an installation predating it accepts the provisioning
request, drops the token, provisions the workspace, and runs the harness — leaving a tab that works
in every visible way and cannot push. That installation is therefore refused at the handshake as a
version mismatch, which is the whole reason the version moved when the field was added.

The forwarded Claude token is the second such field and moved the version again, for the same
reason: an installation that honors the GitHub token but not this one provisions and runs a harness
that cannot authenticate. The forwarded OpenCode key is the third and the forwarded Gemini key the
fourth, each moving it once more. Both ends therefore have to be updated together, and a remote that
is behind is refused before a tab is provisioned rather than after the harness fails to sign in.

The provisioning frame now carries the credentials as a single map keyed by token name rather than
one named field per credential, which is what moved the version a fifth time. That bump is the one
that changes a frame's shape rather than adding to it: an installation on any earlier version finds
none of the fields it reads and would provision a workspace with no credentials whatsoever. A new
credential no longer changes the frame's shape, but it still changes the contract: a remote decodes
the map against its own credential list and refuses a name it does not know, so a version that lacks
the row rejects the whole provisioning request. Each new credential therefore moves the version, as
the Kilo key does in version 33.

Remote filesystem sessions and the per-spawn agent name extend the contract again, moving
`REMOTE_PROTOCOL_VERSION` to 7. A version-6 remote would ignore navigator requests and stamp a
joined process with the provisioning tab's identity, so it is refused during the handshake before
either behavior can fail silently.

Hosting a remote agent tab's ACP agent moves it to 8, and this bump adds frame types rather than
fields: prompts and reply chunks now cross the channel in both directions. An installation predating
them recognizes none of them and would refuse each one while the local tab sat waiting — a tab that
accepts prompts and answers nothing, which is exactly the failure this check exists to prevent. Both
ends must therefore be updated together, and a stale remote is refused at the handshake before any
tab is provisioned.

Forwarding the launching user's git identity moves it again, and is the quietest failure of the set:
an installation that does not know the field provisions a workspace that looks entirely healthy and
attributes every commit made in it to whatever account the ssh destination resolved to — the exact
bug the field exists to fix, still present and now harder to notice. It is therefore refused at the
handshake like every other field one end fills in and the other must honor.

The end-to-end browser moves it once more, carrying two changes at once. A launch frame now says
whether the tab was started with `-b`/`--browser`, and the remote acts on that by starting its own
protocol guard on its own host, and its own confined browser and scratch directory on the first
connect from one of its own clients — a fact it
acts on rather than an endpoint computed here and shipped over, since the endpoint names ports on
the machine the browser actually runs on. In the other direction a new frame reports that the
remote's browser is gone, which the local side surfaces the same way a local browser's death is
surfaced — a notifications line — named against the tab that owns that session rather than the
channel, since joined tabs share one. That frame carries the
message the remote composed, the confined browser's own output included: only that host saw it, and
the tab that needs it is on this side of the channel. The message is optional, and a frame without
one is reported as `e2e browser stopped on the remote host` and nothing more. A remote session that
cannot be started at all releases the browser it
had already started for it on that host, so a failed spawn leaves nothing running there either. An
installation predating the flag ignores it and spawns the harness
with no browser variables at all, leaving a tab that comes up looking healthy in which every attempt
to connect to a browser fails with nothing to point at — so a stale remote is refused at the
handshake, as with every other field of this kind.

Attachment moves it to 14. The handshake line now carries an optional session id, and the frame
union gains `attach` and `attach-result` so a local side that lost its transport can find the
same far-side session again over a fresh ssh connection. A version-13 peer neither publishes a
session id nor answers an attach request, so it would receive a frame it refuses as unknown and
sit unreachable rather than falling back to a fresh launch — the mismatch is therefore refused at
the handshake, as with every other version bump.

Asking a peer what is still running in its workspace moves it to 15. A query frame carries no
payload — there is one workspace per peer, so the question has a single answer — and the reply names
one entry per live process with its spawn id, the program, how it was started, and the harness or
agent name it belongs to. It is what turns an accepted attach into tabs: a janissary restarted
since the launch remembers what it started, and only the far side knows what survived. A version-14
peer recognizes neither frame and is refused at the handshake like any other mismatch. An
empty reply is a real answer rather than a failure: it says the peer is holding a workspace with
nothing in it, which is the one case janissary ends rather than attaches.

Restoring retained display and transcript history moves the protocol to 16. Reopening detached tabs requests their earlier transcript history; automatic connection recovery receives only transcript blocks missed during disconnection. Both redraw retained terminal output before new output arrives. Sessions started under an older remote version have no retained display history to restore, even if the installation is upgraded while they are detached.

Retaining what was sent to an agent tab's shell moves the protocol to 17. An agent shell runs without a terminal attached, so nothing sent to it is echoed back and its retained output alone says nothing about what produced it. A peer now also retains the commands it was sent for such a shell and replays the two together, in the order it saw them, when an attach is rebuilding tabs — so a restored transcript reads as commands beside their output. Retained commands are replayed only to rebuilt tabs: an automatic reconnect delivers into tabs that are already open, possibly mid-command, where replaying the commands would be mistaken for their output ending. Nothing is retained separately for a harness, whose terminal echoes what is typed into the output it already keeps. A version-16 peer retains no commands and would answer an attach with output alone, so it is refused at the handshake like any other mismatch.

Checking the launch's name before cloning moves the protocol to 19. A provisioning request whose name
is already running on the host, or whose leftover workspace could not be removed, is answered with a
new name-refusal frame instead of a clone, and a workspace-ready answer can now say that a leftover
was removed first. The refusal is a frame of its own rather than a provisioning failure so that the
local side can close the placeholder at once instead of showing an error. A version-18 remote never
checks and never answers with it, so a launch against one would still land on a leftover's failed
clone while both ends looked healthy — it is refused at the handshake like any other mismatch.

Refusing to overwrite on a single-item navigator move moves the protocol to 20. A remote tree's
single move now carries an `overwrite` flag, sent only from the conflict dialog's **Overwrite**.
Without that flag, the far side answers an occupied destination with the conflicting path and moves
nothing. A version-19 remote ignores the flag and renames straight over whatever is there. So a drop
into a collapsed remote folder would keep destroying a same-named file while both ends looked
healthy. It is refused at the handshake like any other mismatch.

Checking that the host holds a clone of this project moves the protocol to 21. The remote server no
longer settles its project root before announcing itself, so the handshake no longer carries the
root. The provisioning request now carries the launching project's `origin`, with any embedded
credential removed. The host answers a missing clone with an offer to clone it, the launch answers
the offer with the user's yes or no, and a root that cannot be used is answered with a refusal frame
that says why, so the local side can word it with the tab's name and the host. A workspace-ready
answer can now say that the project root was cloned first. A version-20 remote settles its root
before the handshake and never offers a clone, so a launch against one would fail with no reason
at all. It is refused at the handshake like any other mismatch.

Sending a remote tree's file contents once encoded, instead of twice, moves the protocol to 22. A
file read from or written to a remote navigator crosses the channel as a single encoded copy of its
bytes, about a quarter smaller than before. A version-21 remote still expects the second layer and
would hand the navigator encoded text in place of the file's contents, so it is refused at the
handshake like any other mismatch.

Making rename overwrite consent explicit moves the protocol to 24. A remote tree sends consent only
after the user chooses **Overwrite**; otherwise the remote host checks its actual destination and
answers with a conflict without replacing anything. A version-23 remote ignores that flag and could
replace the destination without consent, so it is refused at the handshake like any other mismatch.

Reading a workspace's change set on the far side moves the protocol to 29, with one new filesystem
operation and no new field: the diff tab asks the host that already provisioned the workspace to read its changes
against `HEAD` there and answer with the same records a local read produces, so a remote workspace shows the same
change set a local one does. A version-28 remote refuses the operation as unknown, so a remote diff against one
would report a failure rather than a half-working change set — which is what the handshake refuses instead. The
request carries the set of files to expand to their whole contents and, since version 38, the change source — no path,
because a peer has one workspace and there is no path to contain.

Remote autonomous agent runs move the protocol to 30. `agent-resolve` asks the execution host to
resolve the task and selected skills, and `agent-resolve-result` returns their captured snapshot or a
resolution error under the same request id. The ACP open frame carries the autonomous policy and
selected effort, typed activity frames are scoped to the run id, and closing the ACP session returns
an explicit release acknowledgment. A version-29 peer would not resolve inputs on the execution host,
honor the new policy or activity contract, or confirm release, so the handshake refuses it before the
agent request can begin.

Protocol version 31 adds `sandboxed` to `acp-ready`, reporting whether the remote host actually
confined the ACP process. Only that host knows the result; local confinement settings cannot establish
it. A version-30 peer cannot report this fact, so an agent run could otherwise appear ready without
disclosing that its process was not confined. Exact-version handshake refusal prevents that false
assurance.

Protocol version 33 adds the Kilo key's name to the provisioning token map. A version-32 remote refuses
any name outside its own credential list, so forwarding a Kilo key to one would fail the whole
provisioning request as malformed rather than provisioning a workspace without the key. Exact-version
refusal at the handshake reports the mismatch before a tab is provisioned.

Protocol version 35 adds the clone depth to the provisioning request, so a remote workspace is as
shallow as a local one: the primary branch's newest commit for a shell, its newest ten for a harness
or an agent run's own workspace, with no other branch. A request without a depth gets every branch and
the full history. A depth that is not a positive whole number makes the request malformed. A
version-34 remote would ignore the depth and clone the whole history while both ends looked healthy,
so the handshake refuses it.

Protocol version 36 adds `resume-cancel`, which the remote host sends when a usage limit it reported
clears before its reset. The client withdraws the pending auto-resume entry, the way a local harness
tab withdraws its own. A version-35 peer would never send it or would refuse it as unknown, so a
remote harness would still get the resume prompt typed into it at the old reset time. The handshake
refuses the mismatch.

Protocol version 37 adds addressed ACP cancellation. Both hosts must speak 37; version 36 is refused during handshake. A cancellation names one existing ACP transport id. Missing, closing, and settled holders ignore it, and it never closes another session sharing the channel. The id must be a nonempty string and undeclared fields are discarded before dispatch.

Cancellation retains the viable ACP session. The original end or error response terminates the old provider turn; there is no separate cancellation acknowledgment or record data on the wire. The end response is sent only after the native notification write and original prompt have both settled. Cancellation before handshake still produces the original cancelled end response without sending the cancelled prompt. Cancelling while the host loop is between provider turns needs no end acknowledgment. A failed cancellation send is a fatal session-scoped error, not a channel failure or a session-close acknowledgment.

Protocol version 38 adds the change source to the workspace change-set request, so a remote diff tab can show all
changes, only the staged changes, or only the most recent commit, read on the far side. The source is required, and a
request naming any other source is malformed. A version-37 remote would ignore it and answer with every change while
the tab claimed to show only the staged ones, so the handshake refuses the mismatch.

Protocol version 39 adds optional session options to the ACP open request: a plain object the remote passes to the
agent as the ACP session's `_meta`. Role sessions use it to turn the Claude adapter's built-in tools off. A version-38
remote would ignore the field and start a role session with its built-in tools on while both ends looked healthy, so
the handshake refuses the mismatch. An attach into a session parked under another version is refused by the relaying
server instead, as described below. The same version lets an attach say that it is a terminate, which is what still
reaches such a session. Both hosts also need the bundled ACP adapters, which the exact-version handshake
ensures.

Protocol version 40 moves Janissary's ACP tool loop onto the far side. `acp-run` replaces `acp-prompt` and carries the prompt plus its settings snapshot; `acp-run-end` replaces `acp-end` as the terminal frame. `acp-turn` adds turn boundaries, `acp-tool-request` and `acp-tool-result` carry caller-tool round trips, and `acp-tool-step` carries a far-side workspace step or gate refusal. `acp-chunk` still carries reply deltas, and `acp-ready`, `acp-activity`, `acp-error`, and `acp-close` are unchanged. The version also adds `read-lines`, the read-only filesystem operation behind a typed `file read` on a remote tab; it returns numbered lines or the reader's error line. A version-39 peer would accept prompts but run no loop, so workspace tools would never run where the workspace is while both ends looked healthy; the handshake refuses it. A peer parked under 39 is refused at relay time by its peer record, as for every earlier bump.

Protocol version 41 lets `write-file` carry `policy: 'tool-text'`, the selector for the hosted write tool. The far side validates it and then enforces the tool's path, secret, protected-folder, size, and text rules in its own workspace, creating missing parent folders there; any other policy value is an invalid request. Content still crosses as one base64 copy, and no local cache entry or temporary file is involved. A tool write naming an absolute path, or a relative path that climbs out of the root the request was made against, is answered on the near side as outside the workspace, without a request. Editor saves are unchanged. A version-40 peer would drop the policy and apply the editor's looser rules while both ends looked healthy, so the handshake refuses it. Version 41 also adds the `edit-file` operation, with a plain `path`, `oldString` and `newString` (each one base64 layer of UTF-8 text, decoded strictly on the far side with a leading byte order mark kept as text), and a required `replaceAll`. The far side reads the file, matches the old text, replaces it, and writes atomically in its own workspace, with no local file cache or temporary file; it answers the replacement count or `{ ok: false, reason }`. A reply carrying anything else, such as a count below 1, is rejected as an invalid result rather than resolved. The near side refuses an absolute or root-escaping edit path the same way it does for a tool write, and refuses an `oldString` or `newString` holding an unpaired surrogate before encoding it, since encoding would turn it into a replacement character; a typed write or edit whose path ends in a separator or in a `.` or `..` segment is refused before any request is sent. A version-40 peer would refuse the unknown operation only after connecting, so the handshake refuses it first.

Protocol version 42 adds `glob-paths`, the read-only filesystem operation behind a typed `file glob` on a remote tab, so the glob walks the remote clone and never the local disk. It carries a `pattern` and an optional `dir`, `hidden`, `dirs`, and `limit` (a whole number from 1 to the glob's maximum), and answers `{ text }` holding the glob's result lines; any other argument shape, including a `pattern` over the glob's complexity caps or holding a `..` folder, is an invalid request. The far side checks `dir` against its root before walking: a `dir` that climbs out of the root, or that passes through a link resolving outside it, is refused as an error. A `dir` of `.`, or an absolute path naming the root itself, is refused the same way, so a sender names the root with an empty `dir`, and an empty `dir` globs the root. Every other `--path` failure, such as a missing folder, a file, or a secret folder, is answered in the text, as the local glob answers it. The walk stops itself after 30 seconds, so the request keeps the normal request deadline. A version-41 peer would refuse the unknown operation only after connecting, so the handshake refuses it first.

Protocol version 43 adds `grep-files`, the read-only filesystem operation behind a content search on a remote workspace, so the search reads the remote clone and never the local disk. It carries a `pattern`, `include`, `exclude`, `literal`, `word`, `caseSensitive`, and `limit` (a whole number from 1 to the search maximum), plus an optional `path`; every field is required except `path`, and any other argument shape, including a numeric limit outside that range, is an invalid request. The far side answers `{ text }` holding the search's formatted result lines, including diagnostics, `(no matches)`, and its partial-result trailers. An omitted or empty `path` searches the root; a `path` of `.` or an absolute path naming the root itself is refused as an error, so a sender names the root with an empty `path`. The far side checks the path against its root before searching: a parent escape, an outside absolute path, or a path resolving through a link outside the root is refused as an error before the workspace is reached, while a contained absolute child is refused in the text. A contained secret path answers `(no matches)` without reading file contents, and a missing target answers `Path not found: <path>.` in the text. Inside the workspace, a malformed or empty-matching regular expression is reported before path policy and disk work, so its diagnostic wins over a secret or missing path; the central containment check still runs first, so an outside-resolving spelling is refused before that diagnostic. The search stops itself after 30 seconds, so the request keeps the normal request deadline. A version-42 peer would refuse the unknown operation only after connecting, so the handshake refuses it first.

Protocol version 44 adds the `tavily` and `tinyfish` names to the provisioning token map. A version-43
remote refuses any name outside its own credential list, so forwarding a Tavily or TinyFish key to one
would fail the whole provisioning request as malformed rather than provisioning a workspace without the
key. Exact-version refusal at the handshake reports the mismatch before a tab is provisioned. The same
version adds `web-search`, the read-only, path-free filesystem operation behind a typed `web search` on
a remote tab; it carries `query` (non-empty), `numResults` (1–20), `maxChars` (200–100000), `depth`
(`basic` or `advanced`), and `provider`, and answers `{ text }` holding the rendered results or failure
line; any other argument shape is an invalid request. The far side runs it with the merged token set of
the workspace it serves, forwarded tokens winning over the remote's own files. A search that ends in
failure answers with the single-failure line or the every-provider-failed lines, while a provider that
fails before a later provider succeeds leaves no failure line and no notification: a remote search
posts none, and its output prints only the provider that answered, so that failure is reported nowhere.

Protocol version 45 adds `apply-patch`, the mutation behind applying a whole patch on a remote workspace. It carries exactly one argument, `patchText`, holding the patch text as one base64 layer of UTF-8 decoded strictly on the far side with a leading byte order mark kept as text; any other argument shape, including an extra key, is an invalid request. The far side applies the whole patch in its own workspace with the same parser, path and content rules, and output as a local patch, and checks every section path itself rather than receiving a path list, so a section naming an escaping or protected path is answered in the text as a local failure with nothing changed. It answers `{ text }` holding the runner's success or failure lines; an empty or otherwise malformed reply is rejected as an invalid result. Because the operation names no refusal shape, a connection failure rejects with its reason instead of being reported as a failed patch. A patch is long-running, so its request keeps the long request deadline. A version-44 peer would refuse the unknown operation only after connecting, so the handshake refuses it first.

Protocol version 46 adds `web-fetch`, the read-only, path-free filesystem operation behind `web fetch` on a remote tab, typed or agent. It carries `url` (an absolute `http:` or `https:` URL, kept as typed), `format` (`markdown`, `text`, or `html`), `timeoutSeconds` (1–120), `maxChars` (200–100000), `offset` (a whole number of 0 or more), and `provider` (any string; an unknown name gets resolution's refusal line), and answers `{ text }` holding the rendered page, the redirected-to line, a refusal, or the failure lines; any other argument shape is an invalid request. The far side runs the fetch with the merged token set of the workspace it serves, forwarded tokens winning over the remote's own files. Its `local` provider reaches the remote host's network and never falls back to the machine running Janissary. It posts no notification, and a provider it disables stays disabled in the remote process until that process restarts; that process keeps its own fetch cache. A version-45 peer would refuse the unknown operation only after connecting, so the handshake refuses it first.

Protocol version 47 adds `acp-session-started`, a server-only frame carrying a transport address and the provider's session id. The far side sends it the moment the agent's `newSession` succeeds, before effort selection or configuration, so a successful handshake is reported even when effort setup later fails. `acp-ready` gains the same id as an optional field; a peer that never reported one leaves it out, and the frame still carries its sandbox state as before. A session id is kept verbatim as a nonempty string — no trimming, prefixing, or encoding — and an empty or non-string value makes the frame malformed. Readiness does not move: only the first `acp-ready` settles the readiness wait and calls the connect hook with its sandbox state, and a later ready frame is ignored even when the earlier one carried no id. The early notification neither signals readiness nor settles that wait. A near-side adapter reports a provider id at most once, taking the first live id it sees whether it arrives on the notification or on ready; a notification after an id-less ready may still supply the one id without repeating readiness. Both frames are routed only to the listener that owns the transport address. A version-46 peer cannot report an id before readiness, so a failed effort setup after an otherwise successful handshake would lose it while both ends looked healthy; the exact-version handshake refuses that pairing. The new frame is not admitted on the client-to-server side or as a channel-level frame.

Protocol version 48 adds the read-only `list-directory`, `stat-path`, `path-exists`, `head-lines`, and `tail-lines` operations, so typed `file list`, `file stat`, `file exists`, `file head`, and `file tail` on a remote tab run against the remote clone and answer with finished output text rather than raw navigator data. The first three carry a `path`, the last two a `path` and a `count`; any other argument shape is an invalid request. The far side validates containment and the secret rules before formatting and answers `{ text }` with the finished output, so local and remote wording cannot drift. A version-47 peer would refuse the new operations as unknown only after the handshake had passed, so the exact-version handshake refuses that pairing first.

Protocol version 49 adds the `mcp-call` and `mcp-result` frames, the request-and-answer pair for passing an MCP tool call back to the local Janissary process to execute over the session's existing connection. `mcp-call` carries a correlation id, a tool name, and the arguments as base64-encoded JSON; `mcp-result` carries the same correlation id, the result text as base64, and whether the call was an error. Arguments that decode to anything other than a JSON object — `null`, a string, a number, a boolean, or an array — are answered as errors reading `Malformed MCP arguments: <the arguments as sent>`, leave no call pending, and let a later valid call with the same id register and answer normally. The local side serves the `question` tool and, on a call carrying the harness's verified launch identity, the `open` and `edit` file tools described below; `memory` and `web` are answered on the remote host and are not relayed. A call naming any other tool, or whose arguments fail validation, is refused the same way: it is answered as an error with `Unknown MCP tool "<tool>".` or the validation text given in [[mcp-server]], and leaves no call pending, matching the Remote relay section of [[mcp-server]]. Version 49 also admits `mcp-cancel`. A cancellation carries the original correlation id as a non-empty plain string and tells the local side the caller has abandoned the call. A missing or empty id makes the frame malformed. A cancellation for an unknown id or for a call already answered changes nothing. The optional `received: true` field acknowledges a result and releases only its cached reply. An accepted `attach-result` can also include `mcpPending`, the list of call ids still eligible for replay. Earlier version-49 peers can omit either field and keep exchanging the original frame forms. The launch frame also carries an `mcp` flag so the far side starts its own endpoint for that harness; a remote launch never receives the local server's connection details, and a remote harness launched while the local server is not running is given no MCP. A version-48 peer would refuse these frames as unknown only after the handshake had passed, so the exact-version handshake refuses that pairing first. The optional `memory` flag rides on the spawn frame and on a session-state process as a field on existing frames, so the version stays 49.

Protocol version 50 adds an optional refusal to the handshake so a remote host running an older Node can state the version it found and the one it needs before it provisions anything. This is the single version bump for the whole memory-store feature: the later SQLite readiness and query frames travel under version 50 and do not move the constant again. The launching tab shows the refusal in its placeholder and receives a `launch-refused` notification carrying the same text. That notification follows from the host carrying a refusal in its handshake at all, so a refusal worded differently from the Node sentence above receives one too.

Protocol version 51 carries launch identity and the file-tool kind on `mcp-call`, so a version-50 peer would drop the fields the local side needs to authorize a relayed file tool. Protocol version 52 carries the harness's scoped MCP credential on the spawn frame and process state, so an attach can register again the value the harness still holds; a version-51 peer would drop the field and leave that harness's file tools refused after an adopt. Both mismatches are refused at the handshake, as with every other field one end fills in and the other must honor.

Protocol version 53 adds the delegated-child projection frames. `child-created` carries the child's far-side process id, its stable run id, its title, its harness name, its caller's far-side process id, and — when the far side knows it — its run-clone directory; `child-state` carries the run id and one lifecycle edge (`started`, `blocked`, or `resumed`); and `child-closed` carries the run id and the terminal status (`completed`, `failed`, `cancelled`, or `timed_out`). Every child frame is addressed by the process id, so the caller's session router delivers it to that child terminal's listener when the listener handles that frame and otherwise to the caller-side projection, holding it during an attach exactly as it holds output. Outside an attach, the projection opens or refreshes the run's projected tab for a creation frame and ignores a lifecycle edge or terminal status for a run it does not hold; during an attach a held frame is delivered once the child's listener registers. Every string field on a child frame is nonempty, so a frame carrying a missing or empty process id, run id, title, harness, or caller — or an empty directory where one is carried — is malformed. The frames carry nothing else: progress text, question text, and the run's answer stay on the execution host with the authoritative run record. The Attach inventory names each live delegated child by the same process and run ids, together with its title, harness name, and caller's far-side process id, so an attaching near side can project the children it never saw created. A delegated child's inventory entry also carries its run clone as the working directory, so the projected tab and the file tools it serves are rooted where the child actually runs, not at the caller's workspace. A held child frame for a process no tab claimed is handed to that projection when the attach settles, so a child created after the inventory was read is still projected. A version-52 peer would refuse all three as unknown after the handshake, so the exact-version handshake refuses that pairing first.

Protocol version 54 adds the optional catalog on the `provision` frame and the `models-catalog` client frame carrying the local model catalog as plain JSON. The local side sends its effective catalog in every `provision` frame, so a new far host has a copy before any far-side process can read or admit against it; the `attach` frame carries no catalog. Every time a remote session becomes ready — on `workspace-ready` after a provision and on an accepted `attach-result` after a reattach — the local side sends one `models-catalog` frame with its current catalog, whether or not anything changed, and that send records no notice. Whenever the local catalog's content changes while a remote session is ready and its channel is attached, the local side sends the new catalog in a `models-catalog` frame; a change event with no content change, such as a refreshing-flag toggle, sends nothing. While the link is down the far host keeps serving and admitting against the last copy it received, and the ready send brings it up to date when the session is ready again. The `provision` frame's catalog and the ready send record no notice, even when the catalog changed while that session was provisioning or reattaching; a send for a changed catalog records one `Model catalog sent to <host>.` line per distinct host that received it (see [[notifications]]). A version-53 peer would drop the provision catalog and the `models-catalog` frame after the handshake had passed, so the exact-version handshake refuses that pairing first.

Protocol version 55 changes no frame's shape. A web server started from a remote shell is launched as the remote installation's own `serve-web`, found on that installation's `bin/`, which every remote spawn has first on its `PATH` (see [[serve-web]]). A version-54 peer has neither the program nor that `PATH` entry, so it would pass the handshake and every web server tab opened from its shells would close at once. The handshake refuses that pairing instead, with the usual message to update janissary so both hosts match.

Protocol version 56 adds the `elevenlabs` name to the provisioning token map. A version-55 remote refuses any name outside its own credential list, so forwarding an ElevenLabs key to one would fail the whole provisioning request as malformed rather than provisioning a workspace without the key. The same version adds `tts`, the path-free filesystem mutation behind `tts` on a remote tab. It carries the parsed command: `kind` (`text` with a non-empty `text`, or `file` with a non-empty `path`), `provider`, an optional `model`, an optional `voice` given by exactly one of `id` or `name`, an optional `format` (`wav` or `mp3`), an optional `output`, and `play`, which is always false because playback never runs on the far side; any other argument shape, including `play` true, is an invalid request. It answers `{ text, ok }` holding the finished line, with `ok` true only for the `Wrote <path> (<seconds> s).` line. The far side runs it in the workspace it serves with the merged token set, forwarded tokens winning over the remote's own files, so the `tts file` path, `--output`, and the default output resolve against the remote workspace and the printed path is the remote one; a path outside that workspace is answered with the same refusal line the local command prints. It posts no notification, and a provider it disables stays disabled in the remote process until that process restarts. It names no refusal shape, so a connection that ends, closes, or never answers rejects the request with that reason, and an unexpected error on the far side comes back as the request's error. A version-55 peer would refuse the unknown operation only after connecting, so the handshake refuses it first.

Protocol version 57 carries a harness's keep-alive setting — its interval in whole minutes and its optional limit — on the spawn frame and on each process in a session-state reply, and as an optional field on a `child-created` frame, adds an optional `keepUnread: true` marker to `busy-transition` for a quiet keep-alive turn, and adds the `keep-alive-state` report described below, all under this one bump (see [[harness]]). A malformed setting makes the whole frame malformed, never partially accepted. A version-56 peer would drop the setting and run the harness with no keep-alive while looking healthy, and would ignore the marker and clear the local unread badge and its pending idle escalation for a turn that should leave both alone, so the handshake refuses that pairing first.

Protocol version 58 adds `read-file-chunk`, the read-only filesystem operation behind copying a remote media file in 512 KiB chunks. It carries a `path` and an `offset` (a whole number of 0 or more, up to the largest safe whole number); any other argument shape is an invalid request. The far side refuses a secret target, and a target whose real location is a protected `.git` or `.janissary` location, before reading any bytes, opens the file without blocking on a non-regular target, and answers `{ content, size, modified }` from that one open file: `content` is up to 512 KiB of base64 bytes at the offset (empty at or past the end), `size` is in bytes, and `modified` is the modification time rounded to the nearest whole millisecond. A missing target answers `open: <path>: no such file` with the path as sent, and a target that is not a regular file answers `open: <name>: not a media file.` with its basename; a file inside a `.janissary/workspace/<clone>` clone reads normally, and a protected target inside such a clone is refused relative to the clone. A version-57 peer would refuse the unknown operation only after connecting, so the handshake refuses it first.

Version 47 is one version for the whole feature set, not one bump per frame; version 48 has since taken the next bump, so 47 is no longer unreleased. The run-clone request and its answer, and the optional workspace selectors on `acp-open` and `agent-resolve`, belong to this same version and do not move the constant: a peer that speaks 47 already refuses any older one at the handshake, and bumping again would split peers that support the same frames. The version history in this section records these frames and fields as extensions of 47 and the five new file operations as version 48.

### Failures

Every failure surfaces in the placeholder tab and closes it a few seconds later, exactly as a failed
local workspace clone does:

- ssh cannot connect, or authentication fails — ssh's own text, shown verbatim, since it was already
  rendering in that terminal.
- `janus` is not on the remote's PATH.
- The host has no project root the launch can use: the path is not a git repository, the repository
  has no `origin` remote or is a clone of another repository, or a missing clone was declined or
  could not be made. The reason appears in the placeholder and is posted to the notifications feed
  (see [Missing clone](#missing-clone)).
- The two janissary installations speak different protocol versions — the message names both
  versions and says to update janissary so the hosts match. The placeholder tab shows the error,
  and the launching tab receives a `launch-refused` notification with the same message.
- The remote host runs Node older than 24.10.0 — it refuses the launch before cloning a workspace or
  starting any process, and the placeholder shows `Remote Node.js is <version>. Update it to 24.10.0
  or later.` with the installed version in place of `<version>`. The launching tab receives a
  `launch-refused` notification with that same text. Node 24.10.0 and every newer release, including
  versions outside the 24 line, launch as before.
- The ssh session ends before the workspace is ready. For a new launch this also means the host never
  got to check the launch's name, so `Cannot launch "<name>": could not check <host> for an existing
  "<name>" — <reason>.` is posted to the notifications feed as well.

The host refusing the launch's name is the one exception to that display: the placeholder closes at
once, without showing an error, and the refusal is reported only in the notifications feed (see
[Name check before provisioning](#name-check-before-provisioning)).

The host answers every refusal with the same provisioning-failure frame: a frame it cannot decode, a
frame type it does not expect, a request that needs a workspace it does not have. That frame is a
provisioning failure only until the workspace is ready (or an attach is accepted). After that it means
one request was turned away, most often a frame type a host on an older protocol does not know, and
the session is still alive. So the tab and its connection stay open, and a `remote-refused`
notification reads `Remote janus on <host> refused a request: <message>`, attributed to the first tab
still holding the connection (`reportRemoteRefusal` in `src/remote/manager-reports.ts`).

A version mismatch is refused this way for the reasons recorded in [Protocol versions](#protocol-versions), which also records what each version added.

The local channel admits `mcp-call` only while a locally recorded online harness in that session has MCP enabled. On Attach, the saved launch record supports replay before the harness tab finishes rebuilding. An attached channel without an eligible harness replies with `MCP is not enabled for this remote session.` using the call's correlation id. An `mcp-cancel` still reaches a call accepted earlier, even after the last eligible harness exits or is stopped.

Unavailable sends, explicit disconnect, transport loss, protocol failure, and channel finish settle and detach ACP listeners, including before readiness. Late frames for detached ids are ignored. A provider id already reported before such a terminal event stays observed; a later readiness failure neither erases nor replaces it. A lost core ACP session is closed locally and replaced by a later request once its channel is ready; autonomous runs retain their transport-loss termination. Durable activity capture belongs only to the initiating project's recorder. The sessions tab's existing shell/harness restoration policy is unchanged.

The handshake check is narrower for an attach than for a launch. An attach is answered by the
freshly started remote server that then relays into the parked peer, so the version it announces is
whatever is installed on that host now — not the version of the peer waiting behind it. Each parked
peer therefore records the protocol version it speaks when it starts, and the relaying server
compares it with its own before connecting. A session parked while the remote installation was
upgraded, or by an installation old enough to record no version, is never relayed into: nothing
reaches the parked peer, the attach reports a failure rather than an ended session, an automatic
reconnect keeps retrying, and the session stays parked with its record. A parked peer whose process
has already exited is still reported as ended. A terminate is the one attach that still reaches a
peer parked under another version, or under none: the relaying server never relays a terminate, but
itself sends the peer an attach request in the form every version understands and, once the peer
accepts it, the instruction to shut down. It passes on only the peer's answer and nothing the local
side sends, so the session's processes, workspace, and label are released after an upgrade without
anything else reaching the older peer. The session-state query is also bounded rather than
open-ended, so a peer that accepts an attach and then never answers settles: no answer within the
wait ends the accepted session, closes its placeholder tab, and shuts down the
remote workspace rather than leaving an uninspectable peer behind. The wait also ends at once,
without an answer, when the session ends locally while it is outstanding — its placeholder tab
closed, the session detached or terminated, or the app shutting down — rather than running out the
full wait first.

The peer's first reply line is capped at 1024 bytes before UTF-8 decoding. A longer line is discarded without forwarding or sending the peer a shutdown instruction.

Output the far side prints outside the protocol does not end the session. The remote's own error
reporting shares the connection the frames travel on, so a line that is not a frame at all is treated
as terminal output from that host and ignored, and the frames on either side of it are handled
normally. Only a frame the contract does not admit is a fault. Closing a remote tab therefore still
stops its remote work and removes its workspace when the far side has printed something of its own —
which it previously did not, because the stray line ended the connection before the instruction to
stop could reach the peer.

After the handshake, every frame is validated before dispatch. Process, workspace, and ACP session
identifiers must be nonempty strings; terminal dimensions must be positive integers; spawn modes and
optional flags must use their declared values; exit codes must be integers; transcript blocks must
all be strings, and a transcript frame's process id, when present, must be a nonempty string; and the provisioning token map accepts only known token names with nonempty string
values, as does the git identity record beside it — an unknown key or an empty value in either is a
mismatched sender rather than a field to quietly drop. Filesystem frames additionally require nonempty session and request ids, an operation from
the declared closed set, and the exact argument shape for that operation; paths and history entries
are validated before the workspace holder sees them. An ACP frame's agent command must be a nonempty
string, its argument list an array of strings (possibly empty), and its environment overrides a plain
object of string values — an array or a null is refused. Its session options, when present, must be a plain object —
an array, a null, or a scalar is refused. A reply chunk may be empty, since an agent
can legitimately stream one; a stop reason and an error message may not. An error frame's fatal flag
is required rather than optional, because an absent flag would default a dead session to recoverable.
A browser-exit frame's message is optional but, when present, must be a nonempty string; it carries
newlines, which JSON escaping keeps from being read as the end of a frame. A session-state reply
must carry an array of process entries, each with a nonempty spawn id and program and a declared
mode, and an auto-approve setting that is either absent or a boolean — a valid setting is kept, not
dropped on the way in. `autoResume` follows the same rule, and so does `mcp`, the MCP decision a
harness process was launched with, which an attach uses to show the rebuilt tab's MCP flag. `memory` follows the same rule as the memory decision a harness process was launched with. A `keepAlive` setting, present on a spawn, a session-state process, or a `child-created` frame, must hold a whole-number interval of at least 1 minute and, when a limit is present, a whole-number limit at least the interval; any other shape refuses the whole frame. The setting is kept on an offline spawn rather than dropped. The far side settles the memory store id at spawn only when the frame carries both `mcp` and `memory`: it uses the caller-supplied id for a delegated child that was given one and mints the id otherwise (see Delegated runs on the far side), and it answers memory calls on its own host (see [[agent-memory]]). A shell process carries a `shell` object
with a 32-character lowercase hexadecimal nonce, an optional offline flag, and an optional working
directory; the decoder preserves these fields and refuses malformed shell metadata. One malformed
entry makes the whole reply malformed rather than shortening the list, because a
short list is indistinguishable from a process that exited and an empty one ends the session. A
gate-event or capture-reply frame's `capturedAt` must be an integer within the range a timestamp can
represent; an out-of-range or fractional value is refused rather than accepted and later failing when
it is turned into a capture filename.
A name-refusal frame must carry a nonempty name, and its path and reason come together or not at
all, each nonempty when present; a workspace-ready frame's removed-leftover path is optional but,
when present, must be nonempty, and its cloned-root record is optional but, when present, must carry
a nonempty URL and path; its provisioning time, in milliseconds, is optional but, when present, must
be a finite, non-negative number. A provisioning request's origin is optional but, when present, must be
nonempty. A clone offer must carry a nonempty path and URL, and its home directory is optional but
nonempty when present; a clone answer's `accept` must be a boolean. A root refusal must carry one of
its declared kinds, a nonempty path, and every nonempty field that kind carries; an unknown kind is
malformed.
A run-clone request must carry a nonempty id and label and an action from the two declared values;
its answer must carry a nonempty id and, when a directory or an error is supplied, a nonempty string
for it, never both. An id-only answer is a valid release completion, and no action or label is added
to the answer. An invalid known frame is refused as `Malformed remote frame "<type>".` and an unknown
frame type is refused by name. Undeclared properties are discarded rather than forwarded to process,
workspace, ACP or run-clone handlers.

An ACP-level failure is not a channel-level fault. An agent that fails to spawn or errors mid-prompt
is reported on its own error frame and routed to the session that owns it; only a malformed or
unknown frame interrupts the channel. A caller tool that fails with no error message is sent back as
`Command failed.`, so an empty failure is still a tool result rather than a malformed frame. An
established session then attempts to attach.

A process that fails to start on the remote host is not a channel-level fault either. A pseudo-terminal
that will not start, or a persistent shell whose program is missing or not executable, is answered
as that one process exiting with code 1 (`RemoteServer.spawn` in `src/remote/serve/index.ts` and
`RemoteProcesses.spawn` in `src/remote/serve/processes/index.ts`). The far end keeps running: every other
process sharing the channel is untouched, and later requests, including a session-state query, are
still answered. A failed start sends exactly one exit for that process, and the error text itself is
not forwarded to the tab.

A remote shell can start with a status marker only in a pseudo-terminal. A request to start a piped
process with a marker returns `Malformed remote frame "spawn".`. When a marker is present at startup
or in a session-state reply, the receiver keeps only its nonce and rejects the entire message if
the nonce is missing or malformed.

A remote shell spawn uses an interactive zsh with the host's zsh startup hooks, its own marker nonce,
the same workspace sandbox and credential environment as a remote harness, and offline mode when
requested. Its requested working directory is resolved on the remote host; a path in a sibling
clone under the workspace base starts there confined to that clone, and a path outside the base
starts at the workspace root. The startup files are kept for the peer's lifetime and
removed when that peer shuts down. A shell process is reported as a shell termination when it exits,
so the owning local tab and remote session are cleaned up through the ordinary process-exit path.

#### Missing clone

A remote launch only works when the host holds a clone of *this* project: a git repository whose
`origin` names the same repository as the launching project's `origin`. Two origins name the same
repository when they share host, owner, and repository over any transport. The scp form
(`git@github.com:o/r.git`), the `ssh://` form, and the HTTPS form are equivalent, host case is
ignored, and a trailing `.git` is ignored.

When the clone is missing, the host offers to create one in exactly three cases:

- **The address names a path that does not exist** (`on host:/srv/proj` with no `/srv/proj`). The
  clone creates it, along with any missing parent folders.
- **The address names no path, and no clone of this project is found above the ssh login
  directory.** That covers finding no git repository at all, and finding one whose `origin` is a
  different repository, such as a home directory kept as a dotfiles repository.
- **The address names the remote user's home directory** (`on host:~`, or its absolute form), which
  exists and is not a git repository. It is treated exactly like the no-path case.

In the last two cases the target is a folder in the remote user's home directory named after the
repository: the `origin` URL's last path segment without `.git`, so
`git@github.com:thirtysixthspan/janissary.git` clones into `~/janissary`. Before offering, the launch
looks for that folder. When it already holds a clone of this project, the launch is rooted there with
no question asked, so after one accepted offer every later `on host` launch just works. When it is
an empty folder, the offer is made and the clone goes into it. When it is anything else, the launch
fails and nothing is offered, as it does when no usable folder name can be derived from the `origin`.

Nothing is offered, and the launch fails with the host's real reason, for an explicit path that
exists but is not a git repository (other than the home directory), a repository with no `origin`
remote, and an explicit path whose repository has a different `origin`. Nothing is offered either
when the launching project has no `origin`, and attaching a parked session never offers. Attaching,
and a detached capture, find a session rooted in the home-directory folder the same way a launch
found it.

The question is a y/n prompt in the placeholder tab's terminal, where ssh's own prompts already
render. It leaves out the host, which the tab's host chip already shows:

- For a missing path: `<path> is not a clone of this project. Clone <url> into <path>? [y/N] `
- For a home-directory target: `<home> has no clone of this project. Clone <url> into <home>/<repo-name>? [y/N] `

`y` or `Y` clones. `n`, `N`, Enter, Escape, or Ctrl-C declines. Any other key is ignored and the
prompt stays up. The deciding key is echoed as `y` or `n`. Once ssh has finished authenticating, keys
typed into the placeholder go only to a pending prompt; anything else typed there is dropped.

`<url>` is the URL that is actually cloned. The clone uses the launching project's GitHub token, the
same one forwarded for the workspace (see [What is computed where](#what-is-computed-where)), when
the `origin` is on `github.com`, and then fetches the `origin`'s HTTPS form. Otherwise it clones the
`origin` as it is, with the host's own git access. An `origin` that git would read as an option (one
starting with `-`) or as a command transport (`ext::` or `fd::`) is never handed to git: the clone
fails at once with that reason and nothing is created. The same refusal covers every workspace
clone. The clone runs silently: while it runs the
terminal shows `Cloning <url> into <path>…`, and git's own output is not shown. Once the workspace is
ready, `Cloned <url> into $root on <host>.` is posted to the notifications feed, attributed to the
launch's creator — the clone landed in that host's own project root, which `on <host>` identifies.

Two launches can reach the same missing target on the same host at the same time, such as two tabs
from one profile. Only the first shows the prompt, and it holds the target until its clone finishes.
The other waits silently, then uses the clone without asking. If the first is declined, cancelled, or
its clone fails, the waiting launch asks for itself.

If the host cannot check whether another launch is creating the same clone, the offer fails instead
of leaving the remote serve process unresponsive. A later launch can retry once the cause is resolved.

Closing the placeholder tab, or losing the ssh session, while the prompt is up counts as declining.
Doing so while the clone runs stops it. A cancelled or failed clone removes the folders it created.
An empty `~/<repo-name>` that already existed keeps its folder and loses only what the clone put in
it. Nothing that existed before the clone is touched.

Every root failure appears in the placeholder before it closes and is posted to the notifications
feed, attributed to the tab the launch was typed in. The other
repository's origin and git's error line have any embedded credential removed before they are
reported, so a token in the host's own git configuration never reaches the placeholder or the feed.
`<path>` in the declined and clone-failed lines is the folder the clone would have gone into. These
are the one launch line that keeps an absolute path: each folder named below *failed* to become
that host's root, so `$root` would misname it, and it is the one thing on the line a user can go and
fix (see [[root-path]]).

- Declined: `Cannot launch "<name>": <path> on <host> is not a clone of this project — clone declined.`
- Clone failed: `Cannot launch "<name>": cloning <url> into <path> on <host> failed — <reason>.`, where `<reason>` is git's first error line.
- Different origin: `Cannot launch "<name>": <path> on <host> is a clone of <other-url>, not <this-url>.`
- Existing path that is not a repository: `Cannot launch "<name>": <path> on <host> is not a git repository.`
- Occupied `~/<repo-name>`: `Cannot launch "<name>": <path> on <host> exists and is not a clone of this project.`
- No origin: `Cannot launch "<name>": <path> on <host> has no "origin" remote.`
- No usable folder name for a home target: `Cannot launch "<name>": cannot name a folder for <url> under <home> on <host>.`
- Missing path when the launching project has no `origin`: `Cannot launch "<name>": <path> on <host> does not exist.`
- No repository above the login directory when the launching project has no `origin`: `Cannot launch "<name>": no git repository found at or above <dir> on <host>.`

### Lifecycle and cleanup

A remote channel's lifetime is its last user's lifetime. The launching tab, every agent joined from
it through ➕, and each navigator using its workspace hold a reference. Closing one tab releases its
reference without closing the surviving tabs or ending their ssh session. A transport drop keeps those tabs, their file navigators, and their cached workspace files in place. Janissary opens a new SSH connection and attaches to the existing peer, workspace, and processes. An unreachable peer is retried with bounded delays until it becomes reachable or is confirmed to have terminated.

Reusing the launching tab's name for a new launch does not let the earlier session's readiness, errors, or recovery close or change the new session.

On the remote side a dropped connection leaves running work intact for up to seven days. Attachment cancels that expiry. Expiry or an explicit termination of the peer stops its processes and removes the workspace. Closing local tabs releases their remote resources, and when that closes the channel's last reference, janissary tells the peer to shut down immediately rather than leaving it to the seven-day wait. This still completes when the SSH transport is already closing. The wait exists only for a connection that is lost rather than deliberately terminated.

Detaching and attaching a remote shell preserves its shell and workspace across repeated reconnects. An earlier connection's delayed exit does not close the restored shell, and input or cleanup arriving after a terminal has ended is ignored.

Any additional run clones the far side made beside the main workspace (see [Run clones](#run-clones)) stay owned by that far side through a detach and are drained at its shutdown. The exception is a delegated run's leased clone: a lost link or a Detach starts the shared 60-second reconnect window, and when it expires the run is cancelled and its clone released (see [Delegated runs on the far side](#delegated-runs-on-the-far-side)).

Closing the final remote harness tab stops its harness and removes the remote workspace before the session is left behind. Terminal cleanup keeps the connection available for remote teardown, including when the application quits, and gives shutdown frames a short bounded drain before closing SSH. That drain is what delivers those frames, so nothing else takes the connection down while it runs: closing the tabs of a session that is already ending leaves the connection to the teardown that is ending it. If a joined tab still uses the workspace, closing the launching harness leaves that tab connected until its own final release.

A refused attachment for a missing session, a recorded peer process that no longer exists, or an explicit remote shell or harness exit establishes termination. A timeout or failed connection alone does not. Terminated tabs stay open with their transcripts and an explanation, and a `remote-session-terminated` notification names what went: `<what> on <host> terminated.` Nothing relaunches automatically. Explicitly terminating the shared remote connection is the one termination that reads differently: it ends recovery, shuts the peer down, and closes every tab and navigator holding the channel rather than leaving them open, and it records no notification, because the termination was the user's own instruction rather than news about the session.

Plain `ssh <destination>` tabs retain their existing close-on-exit behavior and do not use this recovery.

When a remote channel closes for good, Janissary drops its outstanding MCP questions even if their target tabs stay open. The next question from a different caller appears without a withdrawal notice or a reply to the closed channel. A recoverable transport drop keeps outstanding questions during the MCP reconnect window.

A session can also be parked deliberately. Detaching one closes every tab and navigator holding its
channel and drops the transport without telling the peer anything, so the far side runs the same
path a lost connection produces and starts its seven-day wait with its processes still running.
A remote shell's PTY is one of those processes: it is what the tab was holding the channel for, so it
outlives the transport rather than ending with it, and a parked session still holds it when the
attachment asks what survived. Ending such a shell stops whatever it was running too, so nothing is
left behind on the host when the session is shut down.
A plugin tab whose terminal Attach cannot bring back is the exception: Detach closes it first, while
the transport is still up, so its process on the far side is stopped rather than left running with
no tab. A remote web server (see [[serve-web]]) stops on Detach this way, posts no stop notice, and
does not return on Attach. Detach parks the session whichever of its tabs it was pressed on, a
server tab's own row included. When no tab Attach can bring back holds the session, Detach is
refused before anything closes, with a notification saying so, since closing those tabs would end the
session rather than park it.
Detaching is refused while a session is still provisioning: there is nothing to come back to yet.
Janissary records what it launched — the session id, the address, the workspace, and each live
process with its own label — in the project's own state directory, so a peer stays findable after the
application has been closed and reopened. That record outlives an ordinary start rather than being
swept with the rest of the state directory, and a record older than the seven-day wait is dropped
when it is read, since it describes a peer that cannot still exist.

When a session was launched through a saved host that has a port, or by a saved name, janissary writes that port and name into the record beside the address. Attaching, terminating, or asking a parked session for a capture reconnects with the saved port and name, even after the host entry has been edited to a different port or deleted altogether. Reconnection follows what was recorded at launch, so changing the catalog never redirects a session that is already parked. Records written before janissary kept this detail, and sessions launched from a typed address, still reconnect the way they always did; a record whose saved port or name is malformed is dropped when the record file is read, like any other invalid record.

A harness process launched with a keep-alive setting has that setting written into its session record, beside its other launch facts, and attaching the parked session rebuilds the launching tab with the same setting, starting at `waiting` until the far side reports its state; no keep-alive state is stored in the record. A record written before keep-alive settings were kept loads and attaches as it did before. A record whose saved setting is malformed is dropped when the record file is read, like any other invalid record, while other records in the file are kept.

Attaching a parked session opens one ssh connection and asks the peer to take it back. The
recorded launching tab is created first, so ssh's own password, passphrase, and host-key prompts
render there, and the remaining tabs are created once the peer has accepted and said what is still
running. Each attached tab takes its recorded label back, de-duplicated if something else has
claimed it meanwhile. Remote file navigators are not restored. A peer that comes back holding
nothing is told to shut down and its record dropped, rather than being left to hold a remote
workspace for a week with nothing in it. Output the peer replays before its tabs exist is held and
delivered to each tab as it is created, in the order the peer produced it, bounded by the same limit
the peer's own buffer uses, with the oldest frames dropped first when either buffer overflows; an
overflow is reported with the existing truncated-replay line. The hold
lasts only for the attach that needs it — once its tabs are built the connection is ordinary, and
output arriving for a process no tab is listening to is dropped rather than collected for a later
attach that is not coming.

When a remote shell launched the session, its SSH prompt tab is temporary. After the peer accepts,
the shell tabs return under their recorded labels when those labels are free, and the prompt tab
closes once they hold the connection. The restored shell becomes the session's launching tab, so a
later detach and attach repeats this behavior without leaving a second prompt tab open.

Attached harnesses redraw their retained terminal history immediately, including output from before detachment and while disconnected, without starting a replacement harness. Repeated reconnects replace the displayed terminal history rather than appending duplicate copies. The restored display is also available to captures and monitoring. Terminal and transcript histories have separate bounded retention; older text may be trimmed, and a trimmed terminal replay includes an earlier-history notice. A quiet terminal's retained display is not evicted by transcript activity. A rebuilt harness transcript receives its retained blocks once, while an automatic reconnect adds only missed blocks to the transcript already open.

Only surviving shell and harness processes are restored. Legacy agent-only records are retained untouched and skipped during launch restore; a mixed shell record restores its shell processes through the temporary SSH bridge and omits agent processes.

Remote shell tabs are restored around their existing PTYs on every launch and when attaching a parked session. Their last reported cwd, offline mode, and marker nonce are retained, and no navigator is reopened. The sessions tab identifies these rows as `shell`.

A session can be terminated for good from its parked state: janissary reconnects far enough to tell the
peer to shut down, which stops its processes and removes its remote workspace. This works for a
session parked before the remote installation was upgraded too, although attaching to one does not. Forgetting a parked
session removes janissary's own record and touches nothing on the far side.

When the application itself quits, each remote process, ACP session, and navigator session is told
to stop before the channel carrying that instruction is closed. Closing the channel first would
leave those instructions undeliverable and the far-side processes running until the detached peer expires.

Nothing from the remote workspace is deleted locally when a remote tab closes. Files opened from a
remote navigator are materialized in the local `.janissary/remote-files/` cache; that cache is
cleared at launch and when the channel's last reference is released.

#### Name check before provisioning

Before a new launch opens any ssh connection, its name is checked locally against open tabs and the
sessions tab (see `harness.md` § "Name clashes"). The host then checks it again before cloning, since
only the host knows what is running there.

A workspace named `<name>` on the host counts as running when a remote server peer on that host —
attached or parked — is holding a workspace under that name and its process is alive, or when a janus
instance running inside that workspace holds its lock. A peer holding a name that differs only by
case counts too (`Foo` is running while a live peer holds `foo`), so a live workspace is never
removed as a leftover on a case-insensitive filesystem. A plain shell sitting in the folder does not
count. Each remote server records the name it is provisioning before its clone starts, so a second
launch of the same name on the same host sees the first one from then on. A peer record whose process
has died is ignored, and it is left in place.

- **Running:** nothing is provisioned. For a typed name the placeholder closes at once and `Cannot launch "<name>": "<name>" is already running on <host>.` is posted. For a default name (a bare harness name, or an agent pool name) the placeholder closes and the launch is repeated silently over a fresh ssh connection under the next free name, up to 5 attempts in all. After the fifth, one refusal is posted: `Cannot launch "<first>": "<first>" through "<last>" are already running on <host>.` for a harness, or `Cannot launch agent on <host>: 5 names tried (<n1>, <n2>, …) are already running on <host>.` for an agent.
- **Leftover:** a workspace folder under the name with nothing running in it is removed, even with uncommitted or unpushed work in it, and the launch goes ahead. Once the workspace is ready, `Removed leftover workspace "<name>" on <host> ($workspace/<name>) before launching.` is posted — the same form a local leftover uses, since the clone's own name identifies it on either host.
- **Leftover that cannot be removed:** nothing is provisioned, the placeholder closes at once, and `Cannot launch "<name>": could not remove leftover workspace "<name>" on <host> ($workspace/<name>) — <reason>.` is posted. This covers a failed update of the host's Claude trust file, which is tried before the folder is touched, and a removal that fails partway, which leaves the rest in place for the next launch to try again.
- **Leftover with nothing to clone:** when the host's project root has lost its git repository or `origin` remote, the leftover is kept and the launch fails with that reason (see [Missing clone](#missing-clone)).
- **Name that is not a single folder name:** a name that is empty, `.` or `..`, or contains `/` or `\` would reach outside the host's workspace base. The host checks it before anything else, provisions and removes nothing, and answers with a workspace failure carrying `Cannot launch "<name>": a workspace name must be a single folder name — not empty, "." or "..", and without "/" or "\".`, which the placeholder shows before it closes.

These lines go to the notifications feed only, attributed to the tab the launch was typed in. Attaching a parked session is not a new launch and is never checked.

### What is computed where

A remote harness tab's permission-gate detection, auto-approve keystroke injection, busy/ready
status, subscription-limit detection, and keep-alive prompt sending are computed **server-side**, inside `janus remote-serve` —
not locally from the streamed
terminal bytes. This is what lets all of them keep working while the tab is detached (see [[harness]]
and "Detached-session auto-accept, notifications, and captures" below); the local
side is a consumer of what the remote reports, live while attached and replayed on the next attach
when it wasn't. A remote harness launched with a keep-alive setting is sent its keep-alive prompts
by the remote host itself, at its interval, whether or not a client is attached — including while
detached or the connection is down — counted from its last turn's end; its countdown starts at its
first real turn's end, or earlier at a permission prompt or usage limit after a counted submission
while it is not working, as in [[harness]]. For an ordinary remote harness tab the resume itself is
**not** done far side: a
detected limit is reported with the reset the harness stated, and the client turns that into a
scheduled entry in its own scheduler and acknowledges when the entry fires or is cancelled — because
only the client owns the clock the reset is stated in and the schedule the entry belongs to. Only
firing types the prompt; cancellation acknowledges removal without sending input to the harness (see
[[harness]] § Auto-resume after a usage limit). A limit screen that clears before its reset is
reported too, and the client withdraws the pending entry just as it would for a local tab. One that
clears while the tab is detached replays on the next attach after the limit it follows, so the
rebuilt tab has no resume pending. A delegated child is the exception: its run host owns the run, so
it keeps the continuation beside the child and schedules and writes that child's resume itself, and
no resume is reported for it to the caller's side (see [[harness]] § Delegated usage-limit
continuation). Asciicast recordings, by contrast, are still computed **locally** from the streamed
bytes, exactly as for a local harness — a detached remote harness produces no recording for the gap,
since there is no local process to write one. Detaching closes the tab's recording file and stops its
local transcript polling, and the attach that brings the tab back starts a fresh recording file
rather than appending to the one closed at detach. `harness transcript` is the other exception: its source
is the harness binary's own session record, which lives in the remote's dot directory, so the remote
reads it and pushes the rendered blocks across — for the session's own harness and for each delegated
child it runs, in the child's run clone, each process's blocks addressed by its process id so every
tab's transcript holds only its own harness's blocks.

#### Detached-session auto-accept, notifications, and captures

Auto-accept for a remote harness tab keeps clearing its own permission prompts while the session is
detached or reconnecting, exactly as it does while attached — this is not a separate opt-in, just the
existing auto-accept toggle continuing to work without a local client watching. A stand-down, where
auto-accept cannot clear a prompt, behaves the same way whether attached or not.

Notifications an auto-approval or stand-down would have raised are queued while detached and replayed
into the notifications tab on the next attach, in their original chronological order and timestamped
at when they actually happened rather than at reattach time. A replayed notification looks exactly
like a live one — no marking, grouping, or separate section sets it apart, and the Sessions tab gains
no badge or indicator for a session that had activity while detached.

Screen captures continue too: `harness capture <name>` works against a detached or reconnecting
session on demand, and one capture is automatically retained per detected permission gate during the
detached window (not every background poll). Captures land in `.janissary/captures/` the same way a
local harness's do; there is no separate browsing UI for captures taken while detached. Queued
notifications and captures taken during a detached window do not survive the session's own expiry or
an explicit Terminate — they are discarded with the session, same as everything else about it.

A detached capture starts a separate, non-interactive SSH query with a bounded deadline. Its relay
sends `shutdown` after it answers and drains that frame before closing, so the relay exits while the
queried parked peer keeps its socket and original expiry. Authentication, protocol, and timeout
failures return to the requesting transcript instead of leaving a hidden query transport running.
Each capture request carries a correlation id, so concurrent requests for the same process settle
their own replies. Losing a live transport settles its pending captures before reconnecting; a later
reply from the lost transport cannot be delivered on the replacement connection. A capture over a
live channel is bounded too: a far side that has not answered within fifteen seconds is reported to
the requesting transcript as a timed-out query, rather than leaving `harness capture` waiting with
nothing on screen until the channel closes.
The remote process state also carries each harness's auto-approve setting so a detached Attach rebuilds
the local metadata with the policy the far-side detector is still applying.

A live `busy-transition` normally reports a change in `busy` or `unread`. After a delegated write
is delivered, the far side can send a live report with the optional `unreadIfClear: true` field
when the harness next commits an eligible idle decision or shows a distinct unanswered permission
prompt.
The near side checks the tab's current badge when it applies the report. If the badge is clear and
the tab is eligible, it raises a fresh badge and starts idle escalation. If the tab is already
unread, the badge and any existing escalation deadline stay in place. See [[harness]].

A busy report for a quiet keep-alive turn carries the optional `keepUnread: true` marker instead. The
near side still shows the busy dot, but leaves any existing unread badge and its pending idle
escalation exactly as they are. A marker value other than `true` makes the frame malformed.

Readers that understand the optional field use `unread` when it is absent. Older readers ignore
`unreadIfClear` and use the required `unread` boolean. Each live report updates the far side's
duplicate-suppression baseline with the classifier's `busy` and `unread` decision. A conditional
report always represents an unread decision. Its legacy wire `unread` is `true` if the decision
differs from the baseline and `false` if it repeats an unread decision established by a live report.
An older reader therefore misses a fresh badge request when the decision repeats.

The far side discards live reports while detached. A successful attach sends one
`busy-transition` snapshot per running harness process. It carries the current `busy` value and
always carries `unread: false`, including when an unanswered permission prompt is on screen. The
snapshot omits `unreadIfClear`. When the harness is partway through a keep-alive turn, the snapshot
also carries `keepUnread: true`, and that busy snapshot leaves an existing badge in place like a
ready one; any other busy snapshot clears it. A ready snapshot leaves an existing near-side badge in place.
If a busy snapshot is followed by a live idle report during reattach, the tab reflects the later
idle status and any unread badge and escalation the live report raises.
The snapshot resets the far side's duplicate-suppression baseline to its `busy` value and
`unread: false`. An eligible conditional idle report compared with that snapshot differs from
the baseline and carries legacy `unread: true`.
Delegated terminal delivery reads current readiness without taking an attach snapshot, so
polling leaves the duplicate-suppression baseline in place.

A live keep-alive state report likewise carries the harness's current keep-alive state and updates
the tab's keep-alive indicator on the near side when it changes. The far side discards a keep-alive
state report raised while detached rather than queuing it, just as it discards live busy reports; a
report for a tab with no keep-alive setting, or already holding that state, changes nothing. On
attach, beside each running harness process's busy snapshot the far side sends exactly one
keep-alive state report carrying that process's current state, for a process launched with a
keep-alive setting; a process with no setting sends none. A
missing, empty, or non-string process id, or a missing, unknown, or non-string state, makes the
report malformed.

MCP calls a remote harness makes through the far-side server hold through a lost link for a 60-second
grace window, whether or not a call is pending when the link drops. An intentional Detach starts the
same window. A call made during an outage has the time remaining in that window. If the link returns
in time, the endpoint sends each waiting call with its original identifier immediately after the
attach replay. The local session reuses any existing question for that identifier, and only the
harness that asked receives the answer. If the window ends with no link, every waiting call fails
with `Janissary is not connected.`. Later calls fail at once with the same text and leave no question
behind until a link returns. A successful attach ends the outage even when the endpoint is idle, so a
later loss starts a new 60-second window.

The local session keeps a completed answer available while the far side can replay its call. A
receipt acknowledgement releases the stored answer as soon as the far side consumes it. If the
acknowledgement was lost, the next accepted attach retires completed results outside the far side's
pending list before replay starts. An empty list retires every completed result. Pending questions
survive this reconciliation and timed-out attach attempts. Older version-49 peers that omit the list
can still replay their calls. A result without an acknowledgement or a later pending list remains
available until the channel closes.

The file navigator's tree state, expanded rows, selection, undo/redo history, and rendering remain
local. Directory listings, row stats, watches, search candidates, git metadata, file reads and
writes, and every mutation execute on the remote against the provisioned workspace. Every accepted
path is resolved within that workspace; an escaping path is refused, including a path that follows
a symlink outside the workspace. Remote file content travels to the local cache for ordinary
openers, and editor saves travel back over the same channel.

Each remote filesystem request must include the arguments required by its selected operation. A
request with missing or malformed arguments is rejected before the operation accesses the workspace.

Typed `file list`, `file stat`, `file exists`, `file head`, and `file tail` on a remote tab are answered on the far side and read the remote workspace, but they produce their text from the same implementation the local commands use, so the two surfaces cannot disagree. Row wording, the type words `file`, `dir`, and `link`, the one-word refusals `missing`, `forbidden`, and `notdir`, and the file reader's verbose error lines are identical whichever side answers. For `file list`, `file stat`, and `file exists`, an absolute path or one that climbs out of the workspace gets `forbidden` on both surfaces with no path echoed, while `file head` and `file tail` keep the reader's verbose `Outside the workspace: <path>.` line. An unreadable directory is reported as `forbidden` on both, and a path that is neither a regular file, a directory, nor a link gets the same fallback word.

Bare `files` from a remote shell or harness uses its remote cwd when that directory is inside the
workspace, and the workspace root otherwise. During provisioning it reports
`The remote workspace is not ready yet.` and opens nothing. Relative paths resolve against that
remote cwd, `~` expands using the remote user's home, and `$root` expands to the remote workspace
root. A result outside the workspace is refused with
`"<path>" is outside the remote workspace <workspace>.` The remote home is supplied with the
workspace-ready response and retained in the local session record, so `~` continues to resolve
after an attach.

Changing a remote navigator's root does not change which file an open editor saves. Files with the same name in different remote directories stay distinct, and opening the same remote file from another navigator root reuses that file's editor. A read or create already in progress retains its original destination when the navigator moves to another directory.

An operation that can report per-path failure — a write, a move, a rename, a delete, a paste, an
undo or redo replay, singly or in batch — reports it that way whatever went wrong, including a
connection that ended before the reply arrived and an error the remote replied with. The user sees
the same per-path outcome a local tree gives for the same action, rather than the operation failing
silently as a transport error with nothing to show. An operation that returns data with nowhere to
put a reason — a listing, stats, a watch, git metadata, a pull, a search, a file read — fails
outright instead, since there is no result for it to report into.

Each operation's reply is decoded against that operation's result shape before the local navigator
receives it. A result matching none of the declared shapes is refused as a malformed frame at the
wire boundary; any other malformed reply fails the request instead of flowing into the navigator as
an unchecked value.

A reply lost to a dropped connection is reported as failed, and nothing is retried. Whether the
remote had already carried out the work before the connection ended cannot be known from the local
side, and repeating a mutation that may have run would be worse than reporting one that may have
succeeded.

A reply can also be lost without the connection ending for good — the connection drops with the
request in it and the session reconnects, or the reply is among the oldest output the detached
remote discards once its replay buffer is full. A request is therefore never left waiting forever:
one that has no reply within a minute is reported as failed the same way, with the reason that the
remote machine did not answer in time. Work that really runs on the remote — a pull, a commit, a
search, a web search that may fall back across providers, a web fetch that may try several providers, a batch move, delete, or paste, an undo or redo replay, a whole-file read or write, a text edit, and a text-to-speech render — is
given ten minutes. A request still waiting when the session reconnects is not failed early, since
the remote replays its queued replies on reattach; a reply that arrives after its request has
already been reported as failed is ignored.

A remote shell or other supported plugin tab's core ACP agent is a further exception, and it splits three ways. The **agent
process** runs on the remote, in the workspace clone, so it sees the files the tab is working on; the
remote hosts the ACP client too, so what crosses the channel is prompt text, turns, and tool steps rather
than JSON-RPC. The **autonomous tool loop** runs beside the agent in the clone, so workspace commands —
reads, writes, and edits — all resolve in the clone on the remote machine; the far side routes them
through `runWorkspaceCommandIn` in `src/acp/workspace-runner.ts`, which hands each one to the same
root-taking file service the typed command uses and adds no root, grant, or wire behavior of its own.
Its caller-side tools — `db`, `browser`, and `question` — still execute on the machine
janissary is running on, against local data and a local browser, and their results travel back as tool
results. And **which agent and model run** is decided locally and sent
across on the frame that opens the session, so one definition holds and the two installations cannot
silently disagree about the model. See [[acp]].

An ACP open can carry an optional `workspace` selector naming one ready run clone owned by this
provisioned workspace (see [Run clones](#run-clones)). A selector names only such a clone: never the
main workspace, another peer's clone, or a caller-supplied directory. With no selector the open uses
the provisioned main workspace. The chosen directory is fixed on the live session when it opens: the
agent's spawn directory, its confinement report and every loop file command all use it, and a later
lookup change or a run after the clone is released does not move it. An unknown selector is refused
before confinement, connect or session creation with a fatal `acp-error` whose message is
`Unknown remote run clone "<label>".`; the same id can open again later.

An autonomous `agent` command can select a remote execution host with `on <[user@]host[:path]>`,
whether its caller is local or already remote. With a pathless host matching an established remote
workspace, the run borrows that workspace and channel. Otherwise, including a target with an explicit
path or a different host, Janissary opens a run-only SSH connection and provisions the requested
project using the remote server's existing project-root lookup. A pathless target looks for the
caller's project from the remote SSH login directory. These connections use non-interactive SSH
authentication because a headless run has no prompt tab. A missing, unreachable, refused, or
protocol-incompatible target fails the run; remote selection never falls back to local execution.
Without `on`, a remote caller's run uses its established remote workspace. `in workspace <label>`
without `on` selects another established remote workspace.

The selected execution host resolves the task and requested skills from its workspace and its
installed Janissary tasks and skills, then returns an immutable snapshot before ACP starts. The
`agent-resolve` request carries a correlation id, task and skill names; its `agent-resolve-result`
reply carries that id and either the snapshot or an error. The snapshot gives the task's absolute path
on that host and, when the task is inside the workspace it was resolved in, its path relative to that
workspace as an optional field that does not move the protocol version. Resolution waits at most 15 seconds and
fails if the connection is lost before the reply arrives. The ACP process and its tool loop run on
the execution host, inside the run's workspace clone, so workspace commands resolve there; granted
`db`, `browser`, and `question` commands still execute on the machine running Janissary and travel
back as tool results. Command authorization,
output, questions, and other invocation context stay bound to the original caller even when execution
moves to another host. Remote activity is routed only to its run.

The `agent-resolve` request accepts the same optional `workspace` selector: with no selector it uses
the provisioned main workspace, otherwise it names one ready run clone owned by this provisioned
workspace and resolves the task and skills there, still falling back to installed tasks and skills.
An unknown selector answers with the correlated `agent-resolve-result` carrying
`error: "Unknown remote run clone \"<label>\"."` and no snapshot, before any task or skill lookup.

The run owns an ephemeral reference to its remote channel and workspace. Releasing it leaves resources
held by other tabs and runs alive; a run-only connection closes when its run releases the final
reference. Readiness is bounded to 15 seconds and remote ACP release to 5 seconds. A close without a
positive acknowledgment adds `Cleanup warning: Remote agent close was not acknowledged.` to the result.
Closing the caller, detaching the remote session, or losing transport aborts the run. The far side
stops autonomous run-only sessions on detach, while a release acknowledgment lost with transport is
reported as uncertain rather than successful.

A positive ACP close acknowledgment means the remote child process's exit was observed. The remote
waits up to five seconds for that exit; a timeout or shutdown error returns `released: false`, which
the local agent run records through its existing cleanup-warning path. During remote-server shutdown,
the workspace is removed only after all owned ACP children have exited. If bounded teardown cannot
confirm exit, the server leaves the workspace in place rather than removing it underneath a process.

Isolation is the remote's own. `remote-serve` applies the same workspace sandbox
policy the local server applies, which means isolation is active when the remote is macOS and
inactive otherwise; the remote's own isolation notice — not this machine's — is what appears in the
tab. `--offline` is likewise only meaningful where the remote's sandbox is active. The local
project's scoped `.janissary/github-token`, when configured, is forwarded in the encrypted SSH
channel's provisioning frame and injected as `GH_TOKEN` only into that remote tab's workspaced
processes; it is never written to the remote filesystem. That injection is independent of the
remote's own isolation state — a remote where the sandbox is inactive, which is every non-macOS
remote, still receives the token in its workspaced processes. If the local project has no token, the
remote's own `github-token` remains the fallback, resolved on that machine from its project's
`.janissary/` and then its home `~/.janissary/` (see [[workspaced-agent]]).

Both clones made on the remote use the same GitHub token: the workspace clone, and a project root
cloned after an accepted offer (see [Missing clone](#missing-clone)). It is used only when the
`origin` is on `github.com`, so a GitHub token is never sent to another host, and the clone then
fetches the `origin`'s HTTPS form. That lets a host with no GitHub access of its own clone a private
repository. The workspace clone uses the forwarded token when there is one and the remote's own
`github-token` otherwise. The root clone uses only the forwarded one. The token is never written to
the remote filesystem, never placed in a URL, and never stored in either clone's git config. With no
token, or an `origin` on another host, a clone uses whatever transport the remote repository's
`origin` already has, with the host's own git access. This machine's other git credentials, such as
its credential helper or ssh keys, are never used.

The local project's `.janissary/claude-token`, `.janissary/opencode-token`,
`.janissary/kilo-token`, and `.janissary/gemini-token` travel the same way, in the same map on the
same frame, and are injected as `CLAUDE_CODE_OAUTH_TOKEN`, `OPENCODE_API_KEY`, `KILO_API_KEY`, and —
for the Gemini key, both variables opencode reads — `GEMINI_API_KEY` and
`GOOGLE_GENERATIVE_AI_API_KEY` into the same processes, each
with the remote's own matching file as the same fallback, resolved the same two ways. It matters most on exactly the hosts the GitHub
token's isolation-independence describes: a Keychain and the sandbox both need macOS, so on a Linux
remote the harness has no credential store to fall back on and its own credentials file is denied,
which without a forwarded token leaves it reporting itself logged out.

`.janissary/tavily-token`, `.janissary/tinyfish-token`, and `.janissary/elevenlabs-token` travel in
that map too, with the same fallback to the remote's own matching file. They are not injected into
the tab's processes: the far-side Janissary process reads the two web keys for `web search` and
`web fetch` and the ElevenLabs key for `tts`, because no spawned process reads any of them (see
[[web-search]] and [[sandbox]]).

The git name and email of the user who opened janissary ride on the same provisioning frame, and are
injected as `GIT_AUTHOR_NAME`/`GIT_AUTHOR_EMAIL` and `GIT_COMMITTER_NAME`/`GIT_COMMITTER_EMAIL` into
the same workspaced processes, on the same isolation-independent terms. They are what a commit made
inside a remote workspace is attributed to. Without them the workspace inherits the remote account's
own git config, so an agent's commits are signed by the ssh destination rather than by the person who
asked for them — or fail outright with git's "Please tell me who you are" where that account has no
identity configured at all. A forwarded identity replaces the remote machine's own whole rather than
per field: a name from one machine paired with an email from the other belongs to nobody. Where
nothing is forwarded, the remote project's own git config stays the fallback, exactly as it was.
See [[sandbox]].

Unlike the GitHub token, neither harness credential carries a notice. A workspace with no GitHub
credential is invisible until a much later `git push` fails, which is the whole reason that notice
exists; a harness with no credential of its own says so in its own output as soon as it starts. Most
remote launches also have neither harness token configured on either machine and are working exactly
as intended, so a mirrored notice would speak on the ordinary case rather than warn about anything.

Which credential the remote workspace ended up with is reported the same way its isolation state is,
and for the same reason: only the remote knows, and the difference is otherwise invisible until a
much later `git push` fails. The notice is silent when the forwarded token is the one in use — the
ordinary case, with nothing to say — and speaks when it is not: once for a workspace running on the
remote project's own token because nothing was forwarded, and once for a workspace where neither
machine had a token to inject. When the remote has both an isolation notice and a credential notice,
the tab shows them on one line, separated by `; `.

### Appearance

The tab's label is derived exactly as it is today — the harness name or the agent name,
de-duplicated with `-2`, `-3`, … — and the host does not appear in the label or the tab strip. The
metadata row gains a chip showing the bare host at the **left of the row, ahead of the working
directory**, so the row reads "where, then what path there" — or the saved host's name in its
place when the tab was launched from a saved host, captured at launch so editing the catalog
later does not rename the row. It uses the same chip styling as the
model and effort chips, with a tooltip carrying the full destination (`Remote:
admin@devbox:/srv/proj`) either way. A harness tab names its remote workspace on its workspaced flag's
tooltip (`Workspace: <name>`, with only the part below the workspace shown as working-directory
text), since the far host's own path has no meaning to local `$root` abbreviation — and the tab
carries the workspaced flag icon like any other workspaced tab. A shell tab's row, local or
remote, shows the clone as `$workspace/<name>` (with anything inside it as
`$workspace/<name>/<rest>`).

The remote harness metadata row's ➕ action is **New shell in this workspace**. It opens a shell in
the harness's existing remote workspace and channel, inheriting its offline setting and current
working directory when that directory is still inside the workspace. During provisioning the action
is disabled and titled **Waiting for the workspace**. A remote agent retains its **New agent in this
workspace** action.

### Connections

A remote tab lists two rows: `ssh:<address>` for the transport it runs over, and
`terminal:<program>` for the process on the far side — a remote claude harness reports
`terminal:claude`, exactly as a local one does. Both are visible and separately closable, and `connections list` names the transport by the tab's label (`ssh:<label> (<address>)`);
`connections close ssh:<id>` matches the tab's label first, then the address it was launched with,
and closes the channel (and therefore the tab).

### `janus remote-serve [<project-dir>]`

The far end. It runs attached inside an ordinary ssh session and speaks a framed protocol over that
session's stdin and stdout. It takes no instance lock, opens no window, and writes no log file; the
only HTTP servers it starts listen on loopback: the e2e browser's protocol guard for each harness
launched with `-b`/`--browser`, and the one MCP endpoint shared by the harnesses that asked for one. It is not
addressable by `janus stop`, and it lives and dies with its ssh channel.

With a directory argument it is rooted exactly there, with no upward walk. Without one it walks up
from the ssh login directory looking for a git repository. Either way the root must be a git
repository with an `origin` remote.

The root is not settled at startup. The server announces itself at once, and the root is settled by
the first request that needs one: a new launch's provisioning request settles it against the
launching project's `origin` and may offer to clone it (see [Missing clone](#missing-clone)). An
attach, and a detached capture query, resolve it against the same `origin` the way a launch does, so
a session rooted in the remote user's home directory is found again, but they never offer: anything
other than an existing clone of this project is refused as a missing session. From a project with
no `origin`, they resolve it by the rules above alone. Until the root is settled, a request for the running
processes answers with an empty list, and any request that needs a workspace is refused. Losing the
ssh session before then ends the server instead of parking it, since there is nothing to park.

Once the root settles, `remote-serve` runs the launch sweeps once against it, with that host's own `logRetentionInDays`, so old captures, recordings, transcripts, activity logs, server logs, and memory stores on the remote host are deleted the way they are on the local one (see [[state-directory]]). For the activity log the host only points at the root's activity directory so that its old files can be reaped; it starts no activity recorder, so it never writes transcript text there.

Its capability surface is deliberately closed: it provisions one workspace clone, runs processes
inside it, drives one ACP agent per tab sharing its channel, tails a harness transcript, reads and watches files inside
that workspace, applies the navigator's filesystem mutations there, reads that workspace's own change set against
`HEAD` for a diff tab, serves one loopback MCP endpoint to the harnesses that asked for it, and
removes the clone on exit. It
will not open tabs, serve paths outside the provisioned workspace, run anything outside that
workspace, or accept a message outside its protocol. The ACP agent is killed before the clone is
removed, so the clone is never taken out from under a live agent, and every one of them is killed —
a shared channel's server holds one agent per tab using it.

#### MCP on the far side

A harness launched with MCP enabled gets its MCP endpoint on the remote host, inside that session's
`janus remote-serve`, without naming a remote port or setting up an ssh forward before connecting.
The remote mints its own bearer token for the endpoint and gives that endpoint and token to the
harness in its launch environment. The local server's persisted token never leaves the local
machine: it is not sent in the launch request, does not appear in the harness's environment, and is
never accepted as the far-side endpoint's credential. Only loopback clients can reach the endpoint,
and its address and token stay the same while the session is detached or reconnecting.

Exactly one endpoint is claimed per remote process. Its address and token reach a harness only after
the loopback port has bound, so no harness starts with an address nothing serves. If another process
on the host already holds that port, the collision is a contained failure of that endpoint: the
reason is reported back over the session, the colliding harness is refused with exit code 1 rather
than given an unbound address, and the remote session and its other tabs keep running. The endpoint
returns the port to the shared reservation pool as soon as the bind fails. Every harness that later
asks for MCP on that session receives the stored reason in its own tab before the same exit-code-1
refusal, so none closes without being told why. Each refused harness, the colliding one included, is
told exactly once. The reason reaches its tab when the launch is refused.

A harness waiting for that bind already holds its process id. A second launch with the same id is
ignored, as it is for a running process. Closing the tab, or ending the session, before the bind
settles means the harness never starts: no process is left running on the remote host, and the tab
is answered with exit code 1, as any launch that could not start is. Input typed and resizes made
during the wait are not lost. Once the harness starts, it gets the latest size and then the input in
the order it was typed.

The endpoint advertises the same tools as the local server. Each
question call without `audience` is passed back to the local Janissary over the session's existing connection, where the question is put to the human, and
the answer travels back to the harness that asked for it. Such a question is never answered on
the remote host, so the remote harness sees the same question panel and the same cancellation or
error text as any other harness. A delegated child's question with `audience` `caller` is the exception: it is answered on the host that owns the run, by the caller harness rather than through a panel (see [Delegated runs on the far side](#delegated-runs-on-the-far-side)). A `memory` call is the opposite: the remote host answers it from the
memory store in the remote project's `.janissary/memory/` and sends nothing over the session, so it
works while the link is down. A harness launched without MCP gets no endpoint and no MCP
variables in its environment, and a harness launched with MCP but without memory gets no memory store id.

The endpoint also advertises `open` and `edit`, which take a literal `path` and, for `edit`, an optional 1-based `line`. Their calls travel back to the local Janissary carrying the calling harness's verified launch identity; a call without it is refused, so one harness cannot open another's file. The source host resolves the target inside that harness's workspace, applies its containment, secret and protected-path rules, and refuses a file over the editor's 16 MiB ceiling before any content crosses the channel, with the `limit 16 MB` wording. The whole file then travels once into the local `.janissary/remote-files/` cache and the editor opens on that cached copy. Every save writes back to the source host over the same channel, and when the harness's channel ends its port retires and later saves are refused with `The remote connection ended.` while the draft stays in the editor.

For a question call, arguments cross the session as one encoded JSON value, so the local side reads
exactly what the far-side harness sent. A call whose arguments are not valid JSON is answered on the spot with an
error naming the bad arguments: no question is opened, and the call id is left unclaimed, so a later
valid call using that id starts a fresh question and receives its own answer rather than replaying
the error.

A call the harness abandons withdraws its question on the local tab. The far side sends a
cancellation naming that call when the harness cancels the request and when the grace window expires
with no link, before its own tool call fails. The local side aborts the pending question, so the
panel closes, `Question from <tab> withdrawn` is recorded, and the next queued question for that tab
appears. A cancellation arriving after the human answered changes nothing and records no withdrawal.
Cancellations travel even while the link is down, so one issued during an outage is delivered on a
later attach; calls themselves are still withheld during an outage and open no question for a later
attach.

#### Remote memory SQL

A harness launched with agent memory has its own SQLite store on the remote host. At launch that host uses the caller-supplied store id for a delegated child that was given one and otherwise mints the store's identity itself; it resolves it only from its own launch record, and announces readiness with a `store-ready` frame carrying the process and store ids. A client never supplies a path or a store id: a SQL request names the session and the owned process, and carries a correlation id the answer echoes. All nine database operations travel in the same `sql-request` frame family, so browsing, editing, console statements, and exports keep the same shapes and request order they have locally.

The far host refuses a request naming a process it does not own, one that has exited, or one launched without memory before it opens any store. When it accepts one, it runs the operation against that one store with a SQLite authorizer installed before the first statement: attachment, extension loading, temporary databases, and statements that would write a second file are refused, so a console statement cannot reach outside the harness-owned store. Schema reads, grid pages, row-keyed edits, bounded console reads, writes, and exports complete synchronously on that host in the SQL browser's existing sequential order; a long statement can delay later work, but a request never returns a half-finished result. A late answer to a settled request is discarded, and every request settles exactly once, including when the channel closes or loses its transport. The far host closes a harness's store handle when that harness exits or is killed, and closes every still-open store before the server shuts down. A later harness reusing the same process id opens its own store rather than inheriting the earlier one, and no handle is closed while a request is still answering; a request arriving once shutdown has begun gets the same refusal as one naming an exited process.

The result of each operation is one correlated answer carrying the existing database result shape, published once on the `databases` topic. A refusal is reported through the SQL tab's existing feedback rather than a new dialog or a line in the harness terminal. A path named by the far host is never offered as a local file. Instead the far host keeps the formatter and row limits, then sends the finished export or console result file in bounded, ordered, acknowledged chunks over the same channel, identified by the process and request ids, using the existing result-artifact frame family with no new frame type or protocol bump. The near host stages those bytes in a private temporary directory and publishes the answer with a local path only after every chunk arrives in order with its declared length and the final count matches. A single artifact is capped at 64 MiB: a transfer declaring more is refused before any bytes are staged, its staged bytes are deleted, and only that request settles with the existing failure feedback while the channel stays attached and other in-flight SQL requests answer normally. A remote CSV or JSON export then appears in the tab's finished-export list with the same name, row count, size tooltip, and newest-five bound as a local export; a remote console result appears as the ordinary one-line notification with its file link. Until the last chunk validates, no partial link or file reference exists. The near host deletes a completed artifact's staged bytes when its tab is released, its process ends, or its channel ends or settles.

Every remote request has a fifteen-second inactivity deadline that starts with the request and restarts whenever a chunk is accepted. If no reply or accepted chunk arrives within that window, the request is reported once as `Remote SQL request timed out.` through the SQL feedback, its staged bytes are discarded, and no partial download or link remains. A disconnect, a closed tab, a duplicate or out-of-order chunk, a declared-length mismatch, or a late reply after settlement likewise leaves no registered file and settles the request only once. A timed-out write stays uncertain and is never replayed automatically; a fresh request mints a new id on the attached channel and proceeds normally. The far host bounds its side of the same exchange: an answer awaiting a request and a transfer awaiting an acknowledgement each get fifteen seconds of inactivity before the cached artifact and any open stream are released, and a process exit or a closed channel releases them at once. The near-side capture reply wait and these far-side artifact windows are one shared fifteen-second schedule, so neither end moves to a different timeout on its own. An answer whose console report is malformed is refused. Local exports, local result links, and the `/open/<id>` token and allow-list guard are unchanged.

#### Run clones

Once the main workspace is ready, the far side also owns a service that can make additional shallow
clones beside it for runs sharing the channel. Each clone is made with the same merged credentials
the main workspace uses and the same depth its agents use, through the same workspace owner the main
clone lives in. A run clone's directory becomes visible only after its clone and all follow-up setup
have finished; a caller that asks earlier sees nothing and learns the directory when it is ready.
Two different run labels stay independent.

A run name is checked and reserved before any path is built from it. Names that are not a single
folder name are refused without creating or removing anything, as is a name matching the main
workspace, a name already held by this service, a name already tracked by the workspace owner, or one
whose folder or scratch sibling already exists. Names differing only by case share one folder, so a
case variant cannot race into the same target; an occupied path is never borrowed, overwritten or
cleared, and a generated run name never removes a leftover. An unknown or invalid release is a
harmless no-op, and releasing a name no longer held changes nothing.

Release hides the run clone and cancels its startup before waiting on it. A cancellation takes effect
before startup as well: if the release arrives before the clone begins, nothing is created, and if it
arrives while the clone is starting, the clone is cancelled once and its underlying work is allowed
to settle before its directory is removed. A ready clone is removed once and stops being visible at
once; concurrent or repeated releases share that removal and never remove the same directory twice.
A clone that fails or is cancelled gives its name back only after its cleanup has finished, so a
later request may retry it, and a late completion from the old attempt cannot change the retry.

The ACP, agent-resolution and run-clone requests a client may send are routed together, beside the
rest of the server's frame handling; a frame only the far side may send still receives the same
`Unexpected remote frame "<type>".` refusal, whether or not a workspace has been provisioned.

A client asks for a clone with a request carrying its own id, an action and a supplied label. The
answer carries that same id and one of three payloads: a directory for a create, nothing beyond the
id for a release, or an error; a directory and an error never travel together. A create's directory
is how the caller learns the clone is ready, and a create has no deadline — a clone can take as long
as the far side's own setup needs. A release does have a bounded wait and fails with a timeout when
the far side never answers. The near side keeps creates and releases apart even when their ids are
the same as another request family's ids, and an answer with the wrong payload for its action is
refused locally rather than taken as success. A request made before the connection is fully attached,
or after it is gone, is refused on the near side without reaching the host; a failure to write the
request settles only that request immediately, and neither that nor a near-side timeout tells the
far side to release anything, since the far side may have received the request. An error answer, a
missing workspace and a failed clone each settle only the request they answer, without faulting the
session; a malformed answer is a protocol failure. Disconnect, shutdown, transport loss and protocol
failure settle every outstanding request at once with a reason naming what happened, and settlement
clears a release's timer so a late answer cannot change it. A request is never replayed once the
transport is replaced — a caller that still wants a clone makes a fresh request with a new id. A far
side with no provisioned workspace answers each action with a correlated error instead of a general
provisioning refusal. If a failure has no message, the host replies with `Remote run clone create failed.`
for a create request or `Remote run clone release failed.` for a release request.

On shutdown the service stops admitting new clones, cancels and drains anything still starting, and
the server waits for that drain alongside ACP disposal before the guarded removal of everything the
workspace owner holds. Finished run clones stay owned until that point, so none is removed from under
a live ACP child; if ACP teardown cannot confirm that its processes exited, the run clones and the main
workspace are all kept, as today. A detached far side does not stop the service, cancel pending clones
or release ready ones on its own account — detaching only parks its session, and clones not held by a
delegated run stay on disk until shutdown. The delegated run host beside the service is separate: a lost
link or a Detach starts its shared 60-second reconnect window, and expiry cancels the outstanding runs,
cancelling a clone still provisioning and releasing a ready one once its child stops (see
[Delegated runs on the far side](#delegated-runs-on-the-far-side)). The `subagent` command is the command that
provisions and releases a run clone for each remote subagent run. An `acp-open` or `agent-resolve` request
may name that ready clone with a `workspace` selector, selecting it by its label for spawn, confinement
and task resolution.

#### Delegated runs on the far side

An attached remote harness can delegate with the same `harness` tool as a local one, and a delegated child can itself delegate. The run belongs to the host that runs the caller's terminal: its record, prompt queue, progress, pending questions, and result are kept there, and the caller's tab on the near side is a projection of it. The near side never holds a second authoritative copy.

A delegated launch that names a model is checked against the far host's copy of the local host's effective model catalog. The far host reads no catalog of its own, so neither the bundled catalog nor its project `.janissary/known-models.json` override decides admission there; the copy arrives with the session, is refreshed every time the session becomes ready and whenever the local catalog's content changes while the session is ready, and is held at its last received value while the link is down. An unknown or disabled model in that copy is refused with an invalid request before a run record or a run clone exists. An OpenCode effort with a model is admitted on the far host exactly as on the local one: the far host converts it into the model's variant when it launches the child, without checking it against the model's variants, and an OpenCode effort without a model is refused with an invalid request. When an OpenCode child is launched with a model, the far host applies the model, with any requested variant, and measures the model through the child's private session before the first prompt, exactly as the local launch does, and settles the run failed and stops the child when the session is unavailable or reports a different model.

Each delegated child is started in its own leased run clone on the remote host, labelled with the last 12 characters of its run id — the folder its tab title carries — rather than the full run id. The lease is released only after the child has stopped, so a clone is never removed under a live child; a lease that never became ready is cancelled when the run is cancelled or the session ends. A child that cannot be started at all settles its run failed and releases its lease immediately, leaving no clone behind. For a remote role attempt, a run clone that cannot be created or a child that cannot be spawned is instead that attempt's startup refusal: the attempt records the failure's error, the walk advances to the next entry under the same run ID, and no clone lease from the failed attempt remains. A remote role attempt that becomes terminal while its OpenCode session is being created likewise starts no child and leaves no run clone behind, whatever the settled outcome. The child's memory store is the remote project's: the far host mints a fresh store id at launch unless the caller supplied one, and the child's memory calls are answered there rather than relayed.

Ownership follows the process that owns the terminal, never a label alone. The process that launched a run may read it, send to it, answer it, and cancel it; the child process may report progress and complete it. When a process ends, the runs it owns are cancelled with their descendants and discarded, and a child that exits before completing settles its run as failed.

A lost link or a Detach starts the same 60-second window the far-side MCP endpoint uses, so one outage has one deadline. The runs keep executing on the host while the link is down, and the caller terminal's queued events and question prompts are held rather than written; reconnecting inside the window resumes them. When the window expires, every outstanding run is cancelled through the ordinary cancellation path, descendants included, which stops each child and releases its run clone. A launch attempted while the link is down is refused before any run record or clone exists, with the `invalid_state` refusal and the reason `Remote caller is disconnected.`, while existing runs stay readable, answerable, and cancellable on the host. Ending the session or shutting down the server cancels every run it owns, disposes the link window and run service, and discards the records, and a run clone is released once its child has stopped.

Every `harness` action and every read of a run's `harness://runs/<runId>` link is answered by the MCP endpoint on the host that owns the run, and the near side never answers one from a second record: a run created on the remote host is read, sent to, answered, cancelled, progressed, and completed there, and its link stays readable there after the child tab closes. Each endpoint applies the same per-action ownership to every call it answers, so a call with no resolved caller identity, a foreign incarnation, or an unknown run ID gets the same `run_not_found` refusal, and neither a run ID, a label, nor the shared server token confers delegation access. A projected child tab on the near side is a view of that run, not a record that can settle it, so a terminal event and the child's close are reported once from the owning host.

The far-side MCP endpoint also serves the read-only `models://catalog` and `models://catalog/{harness}` resources from the far host's copy of the local host's effective catalog (see [[mcp-server]]). The local side sends that copy in the `provision` frame, again every time the session becomes ready, and again whenever the local catalog's content changes while the session is ready and attached; the resources serve the copy and a delegated launch on that host is admitted against the same copy, so the two never disagree and a later edit to the remote override changes neither. When the copy changes the far endpoint publishes the same catalog change notifications as the local endpoint, and like the local endpoint it sends none for a run's `harness://runs/<runId>` link either, so a caller there waits for a run with the `harness` tool's `status` or `result` actions. It likewise serves the read-only roles resources by relaying every far-side read and list to the local side, never reading the far host's own roles files (see [[mcp-server]]).

A question addressed to the caller is answered on the remote host: its prompt is written into the caller's own terminal and the caller answers it through the `harness` tool, with no question panel. An ordinary question still travels back to the near side and opens the usual panel. While a harness process waits on a question call, the far host reports it as needing input, so a queued follow-up is not typed into the open question and the caller's own events wait while that caller is asking; overlapping question calls keep the process blocked until the last one settles, and delivery resumes then. Child creation, lifecycle edges, and the terminal status travel over the existing channel so the near side can project the child tab, but progress text, question text, and the final answer never do. A caller-targeted question released by an abort resolves the waiting call as cancelled and returns the run to running, even when the abort arrives while its prompt is being delivered; a later answer for it is refused.

Each projected child appears as a harness tab without taking the active tab or keyboard focus, and attaching a background child leaves the displayed harnesses in place. The caller is the tab on the same remote session that owns the named process. A live projected child with no verified same-session caller keeps its own slot in the remote launch tab's group. When neither a verified caller nor that launch tab is available to place it, the child is not projected yet: its creation is retained and it is projected when a verified caller or the launch tab becomes available, unless its run closes first. A process id this side does not hold for that session, including one owned by another session's tab, is such a child with no verified caller. When its verified immediate caller becomes available in the same remote session, the existing child tab nests under that caller (see [[tabs]] for hierarchy and sibling order) without creating a second tab. If a displayed independent child becomes nested across panes in that move and its verified caller is a centre tab, the destination pane shows its immediate parent and the vacated pane uses the existing fallback. When the caller is not a centre tab, only the group follows the caller and the displayed child stays displayed. Its terminal is the child's own process on the caller's existing channel, so output, input, resizing, and exit behave as they do for any remote harness tab. A replayed creation for the same run updates that tab instead of opening a second one. A creation frame or an Attach inventory entry carrying the child's keep-alive setting puts that setting on the projected tab, at `waiting` until the far side reports state, including a child held until its caller can be verified and only then projected. A replayed creation carrying a different setting replaces the tab's setting while keeping the state the far side last reported, a replayed creation carrying a setting onto a tab that had none starts it at `waiting`, and a replayed creation carrying no setting clears the tab's keep-alive field entirely. The creation frame carries the child's run-clone directory when the far side knows it, and the projected tab starts at that directory — a replayed creation carrying one re-roots it there — so its workspaced flag names its own workspace rather than the caller's; an Attach inventory entry does the same with the working directory it already carries. A creation without a directory projects as before, at the caller's working directory. A creation or inventory entry for a new run whose process id this side already holds for any terminal, including the caller's own, opens no tab and leaves the tab that holds that process untouched. Attaching reconciles the projected set against the live Attach inventory: children missing from the tabs are opened, matching ones are kept, and ones no longer running are closed. The far host stops naming a run in the inventory the moment that run settles, even while its child's process is still exiting, and the near side never reopens a run whose projected tab it already closed, so an attach that lands between a run's settlement and its process exit cannot bring back a closed child tab or adopt a process that is going away. The terminal status closes the tab through the ordinary tab close path, and the run's link stays readable on the owning host after it closes. A child tab closed while it is still being created leaves no terminal behind: the process registered for it is reaped with the tab instead of surviving until shutdown. Closing a projected child tab ends its terminal stream, so output that arrives for that child afterwards is not delivered to the closed tab. The far host treats that close as the deliberate end of the run's child process: the run settles `cancelled` with the reason `Child tab closed.` rather than recording the PTY exit the close causes as `failed` with `Child harness exited.`, while a child that exits on its own still settles `failed`, and the first terminal outcome stays. While a projected child is shown, its metadata row's file-navigator, new-shell, and diff actions launch with respect to the child's own run clone rather than the caller's workspace: the navigator opens at the child's clone, served by a far-side session rooted there (a root outside the far host's workspace base opens no session), the new shell starts in the child's clone, and the diff tab reads the child's changes. Until the child's run-clone directory is known, those actions fall back to the caller's workspace as they did before.

### Out of scope

- Non-workspaced remote launches — `on <address>` always implies a workspace clone.
- Multiplexing independent workspaces or independent `on <address>` launches onto one connection.
- Shipping or installing janissary on the remote.
- ssh options on the clause.
- A saved directory of remotes or completion over previously used hosts.
- `files on <address>` without an existing remote shell or harness tab.
- Cross-host file transfer, remote `open external`, and plugin-contributed selection actions in a
  remote tree.
- An alternative confinement mechanism where the remote platform has no sandbox.
- Nested remoting: a remote tab cannot itself launch `on <another-host>`.
- Restoring a remote file navigator through an attach or a launch restore.
- Probing hosts on janissary's own initiative: nothing opens an ssh connection except a pressed
  attach, a pressed end, or a launch restore.
- Arbitrating two janissary instances attaching one peer — last attach wins, and the loser enters
  its own reconnect backoff.
- `ask` in a remote **harness** tab — it is already driving its own agent binary in a terminal.
- Running an ACP agent's `db`, `browser`, and `question` commands on the remote host; those
  caller-side tools stay local.
- More than one ACP session per remote tab, and multiplexing one remote agent across tabs.
