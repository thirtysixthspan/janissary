# Harness Session Recording

Every named-harness session (claude, opencode, codex — see [[harness]]) is recorded to a playable
[asciicast v3](https://docs.asciinema.org/manual/asciicast/v3/) file under `.janissary/recordings/`.
Recording is **automatic** — there is no command to start or stop it — and it captures the full timed
PTY byte stream (ANSI and all) for the whole session, so a harness's output survives after its tab
closes (which is when its own scrollback would otherwise be lost, see [[harness]] § Lifecycle).

### The three harness observers

A harness tab produces three distinct artifacts, each answering a different question:

- A **capture** (see [[harness]] § Screen capture) is a point-in-time text snapshot of the visible
  screen, written on demand by `harness capture <label>`.
- A **recording** is the entire timed PTY byte stream, written automatically — everything the
  terminal showed, in the order and at the pace it showed it.
- A **transcript** (see [[harness]] § Session transcript) is the session's linear history in
  normalized text, extracted automatically from the record the harness binary keeps in its own
  configuration directory. It is the only one of the three that carries **subagent** activity: when a
  harness dispatches a subagent, the terminal shows only a collapsed progress line, so the subagent's
  own prompts, tool calls, and results appear in neither the screen nor the recording.

### Session transcripts

Each harness records its session in its own way, and a monitored tab's transcript is read from
whichever applies:

- `claude` — one file per session in its projects directory, named after the tab's working
  directory, plus one file per subagent the session dispatched.
- `codex` — one rollout file per session, filed under the date the session started and identified by
  the working directory recorded in its header.
- `opencode` — rows in its session database, where a subagent is a session whose parent is the tab's
  own session. Discovery follows the parent chain, so a subagent spawned by a subagent appears in the transcript too, each labeled with its own session id. Both the original database layout and the rewritten table layout opencode 2.0 introduced are read, so transcripts keep working across that upgrade. The database follows the launch's data location, including the private temporary data location used by a workspace with ChatGPT OAuth, for both local and remote tabs. When private OAuth storage is available, it takes precedence over ambient data-location settings; other launches use their configured data location.

A tab follows only the session belonging to its own running harness process, starting from the moment
the tab opened: earlier sessions in the same directory are never read, and no history predating the
tab is imported. The one session that starts before its tab is a delegated OpenCode child's when the
launch names a model: Janissary creates that session just before starting the harness and attaches the
harness to it, and the child's transcript follows exactly that session, never a newer one in the same
directory. This holds for local and remote children alike. The harness's own directories are only
ever read, never written to, and a harness launched into a sandboxed workspace (`-w`) still records
its session normally.

Claude and Codex transcripts preserve UTF-8 characters even when Janissary reads part of a
character on one poll and the rest on the next. Each session and Claude subagent contributes
only complete records. If a session or subagent file shrinks, Janissary discards its unfinished
record and reads the shorter file from the start.

Entries are labeled with the subagent that produced them, so a subagent's work stays
distinguishable from the parent's once the two are interleaved.

The transcript file is `.janissary/transcripts/harness/<label>-<timestamp>.txt`, named on the same
scheme as captures and recordings. It is created **lazily, on the first entry** — a harness that
never produces one leaves no empty file — appended to for the life of the tab, and never truncated.
Closing the harness tab or quitting the application stops transcript collection and closes the file.
If opening or writing the file fails, or if more than 4 MiB would wait to reach disk, Janissary stops writing it and reports `harness transcript failed` once under the tab. Monitors continue to receive new transcript entries, and any text already saved stays available.
Transcripts survive a restart and quitting. Once per launch a background sweep that startup does not
wait for deletes `.txt` files directly in the directory whose last modification is more than
`logRetentionInDays` days before launch; a value of `0` deletes every file from earlier runs but never
one from the current run. Subfolders and files of another type are never touched, and a file that
cannot be read or deleted is skipped. Each harness tab gets its own file in that directory. The
`.janissary/harness-transcripts/` directory earlier versions wrote is no longer used or cleared.

With `"logEnabled": false` in `.janissary/config.json` (see [[application-config]]), no harness tab
writes a transcript file, whether the tab is local or remote. Monitors still receive the tab's session
transcript entries, so the in-memory stream is unchanged. `harness transcript <name>` reports
`No transcript available for "<name>" yet.`, and the tab's transcript button does nothing. The setting
is read when a harness tab opens, so a change applies to tabs opened after the next launch. The launch
sweep still runs and still ages out files an earlier session wrote.

A session record is not created the instant a harness starts; the binary writes it on its first turn,
and the tab keeps looking until it appears. For OpenCode, this includes a session in a supported
database that is created while the tab is still looking. An empty OpenCode database or a temporary
SQLite lock is retried until the session can be read or the resolution deadline expires. When no
session can be found by the deadline, the tab continues sending screen snapshots to monitors and the
notifications feed records `no harness transcript found` once for that tab (see [[notifications]]).

An unrecoverable OpenCode database error stops transcript collection on the first failed poll and
records one `could not read OpenCode session transcript: <reason>` notification under the affected
tab. Screen snapshots and transcript entries collected earlier remain available. SSH tabs get no
session transcript and issue neither diagnostic.

### Scope

Named-harness tabs opened through `harness <name>`, **ssh tabs** (`ssh <destination>`, see
[[ssh-tab]]) and **shell tabs** (`zsh` and the launch shell, see [[shell-tab]]) are recorded. Recording
is automatic for all three: there is no flag or command, and every session records from spawn to exit
unless recording is turned off in the project's config (below).

A shell tab is a plugin tab rather than a harness tab and reaches its recorder by a different path —
the host starts the terminal on the plugin's behalf and attaches a recorder once the tab has a label —
but everything else is identical: the same file format, the same directory, the same naming, the same
lazy creation, and the same notification on failure.

Recording can be turned off. A project whose `.janissary/config.json` sets `"logEnabled": false` (see
[[application-config]]) records no harness tab, local or remote, no ssh tab, and no shell tab: no file
is written, no recording-failed notification can arise, and each such tab's flag reads **not
recording** (below). The same setting turns off harness and shell transcript files, so with it false
none of the three kinds writes anything to disk; a harness tab still reads its screen, approves and
resumes, and feeds monitors exactly as before. It defaults to on. The setting is read when a tab is
opened, and the config is loaded once per launch, so a change applies from the next launch.

The shell-only `recordShellTabs` key that earlier versions read is retired: a config that still carries
it is read as if it did not, and the key is dropped from the file the next time Janissary writes the
config for another reason. A project that had set it to `false` with `logEnabled` on records shell
tabs again.

What is **not** recorded is a PTY started with `!`: `!vim`, `!htop`, and the other interactive
programs it runs full-tab on a shell tab are not recorded and get no server-side screen reader either.
The distinction is not the tab's body but how the PTY was started — a tab whose body is a terminal
records; a program the `!` command took a shell tab over to does not.

### The recording flag

Every recorded tab shows a **recording** flag in its metadata row — a film icon, on the same row as
the workspace, auto-approve and browser flags, and before them. It is the one flag in that row that is
also a control: pressing it opens the tab's recording in an asciicast player tab, following the
session while it is still running and playing it through when it is not.

The flag is drawn **plain and inert until the tab has produced output**, which is when its recording
first exists, and **green and pressable from that moment on**. A harness tab launched with `--workspace`
therefore shows the flag plain while its clone is still being made, and the same flag green once the
session starts. Shell tabs have the same recording flag for their owned terminal.

A tab opened while `"logEnabled": false` is set will never record, and its flag says so: the same film
icon, plain and never green, with the tooltip and accessible name **not recording** instead of
**recording**. It cannot be pressed or focused, and it reads that way for the tab's whole life —
including while a `--workspace` or remote harness tab is still being set up, before any session runs,
and while a shell tab is still having its workspace clone made or its remote connection opened,
before its shell starts.
A tab that will record but has produced no output yet keeps the plain **recording** flag.

The flag **outlives the session**. A harness tab stays open after its process ends, and its flag stays
green and still opens the recording, because the file is on disk and only the recorder stopped. For a
shell tab this is the failure case rather than the ordinary one: a shell tab closes when its shell
exits, so the flag remaining is what keeps a partial recording reachable after a write failure.

### File format

The file is asciicast v3 — the format `asciinema rec` writes by default, and the one `asciinema play` reads alongside the older v2. The first line is a JSON header object:

- `version`: `3`
- `term`: the terminal the session ran in — `cols` / `rows` are the dimensions the PTY was spawned at
  (updated by a resize that arrives before any output), and `type` is the PTY's terminal name
- `term.theme`: the foreground, background and sixteen ANSI colours the session was recorded under,
  or absent when the tab's terminal had not reported them by the first output
- `timestamp`: the session start time as an integer Unix epoch (seconds)
- `command`: what the session ran — a named harness writes the bare program name (e.g. `claude`), an
  ssh tab writes its whole verbatim invocation (e.g. `ssh -p 2222 admin@host`), so a stray recording
  names the host it came from, and a **shell tab** writes the shell's own path (`/bin/zsh`). An
  invocation carrying a secret in a flag value therefore puts that secret in the header.
- `title`: the tab label

`term.theme.palette` is the sixteen ANSI colours as one colon-separated list, in ANSI order, which
is the order a player's palette table is indexed by. The values are resolved from the application's
own stylesheet — the same custom properties the live terminal renders from — rather than queried from
the terminal, so what a recording carries is what the session actually looked like on screen. The
application declares all sixteen at the root of its stylesheet, defaulting to the terminal
emulator's own values; a theme that names colours of its own overrides them. The key is **omitted**
rather than written empty when a terminal reported only a foreground and background, so a recording
made before this existed keeps exactly the header it had.

There is no `env`: the terminal type moved under `term`, and it was the only variable ever captured.
There is no `idle_time_limit`: a recording plays at the timing it happened at, and a header saying
otherwise would only tell a player to rewrite it. A recording made by another tool may state one, and
it is played at its own timing regardless.

The header's `cols` and `rows` must each be a positive whole number within the safe-integer range. A
header that declares a missing, zero, negative, fractional, non-finite, or out-of-range dimension is
refused, with the reason shown on the player's metadata line. Recorded resizes apply the same rule: a
resize with a dimension outside that shape is ignored.

Every subsequent line is a JSON event array `[<interval-seconds>, "<code>", "<data>"]`, where
`interval-seconds` is the gap **since the previous event** rather than the time since the start — the
one thing v3 changed about the event stream, and the reason a v2 file has to be read differently — and
`code` is:

- `"o"` — output: one PTY `data` chunk, verbatim (control/ANSI bytes are JSON-escaped, so an ESC
  becomes ``), one event per chunk with no batching or line-splitting.
- `"r"` — resize: `data` is `"<cols>x<rows>"`, written when the terminal is resized during the
  session.
- `"x"` — exit: `data` is the session's exit status as a number, written as the last line when the
  PTY reports one. A session ended by its tab closing or by the application shutting down reports
  none, and none is invented for it.

Intervals are rounded to milliseconds with the accumulated error carried into the next one, so a long
recording's timings do not drift apart from the session they record. Keystroke input is not recorded
(output, resize, and exit only).

A **v2** file — one written by an earlier version, or by another tool — stays playable: its
top-level `width` / `height` and its absolute times are read as the older shape, and the same
timeline comes out of it.

### File naming and lifecycle

The file is `.janissary/recordings/<label>-<timestamp>.cast`, where the label is sanitized (every
character outside `[\w-]` becomes `-`) and the ISO start timestamp has its `:` and `.` replaced with
`-` — the same scheme as capture files.

The file is created **lazily, on the first output**: a harness that exits before producing any output
(e.g. a binary not found on `PATH`, whose PTY exits immediately) leaves no empty file behind. A
resize arriving before the first output only updates the pending header dimensions; it does not
create the file. The file's append stream is opened on that first output and closed when the tab
closes, its PTY exits, or the application shuts down, whichever comes first. This lifecycle applies
equally to harness, ssh, and shell recordings. Closing the
tab is enough on its own: a detached remote harness, whose PTY never reports an exit locally, stops
recording when its tab goes. A PTY that later reuses the same session id (an attach bringing the tab
back) starts a new recording file rather than appending to the earlier one.

Recordings are **kept across launches and quitting**: neither starting nor stopping the application removes one. Once per launch a background sweep that startup does not wait for deletes the `.cast` files directly in the recordings directory whose last modification is more than `logRetentionInDays` days before launch (see [[application-config]]), including a `.cast` some other tool put there. A value of `0` deletes every recording from earlier runs, but no sweep ever deletes a recording last modified at or after launch, so a recording made during the current run is kept until a later launch ages it out. Subdirectories, symbolic links, and files of any other type are never touched, and a file that cannot be read or deleted is skipped. The sweep runs whether `logEnabled` is true or false. Because recordings from earlier runs are kept, `play <name>` resolves to the newest recording of that name from any run. Capture files under `.janissary/captures/` are kept and swept by age the same way (see [[harness]] § Screen capture).

Harness, ssh and shell recordings share one directory, so telling them apart means reading a file's
header `command` field or recognizing the tab label in its name. Two concurrent sessions to the same
ssh destination are labeled `devbox` and `devbox-2`, so their recordings never collide; two shell
tabs are named from the same pool, so the same holds for them.

If a recording cannot be written at all — an unwritable recordings directory, say — the session
itself is never affected; it simply stops being recorded. Each kind of session reports the gap once in
the notifications feed for its own tab (see [[notifications]]): an **ssh tab** records a single
`ssh recording failed` line, a **harness tab** a single `harness recording failed` line, and a
**shell tab** a single `shell recording failed` line. None is ever repeated, and all three appear even
while that tab is the active one. This is distinct from `no harness transcript found`, which is about
a missing session record and never fires for an ssh or shell tab.

### Recording storage pressure

Each session allows at most 4 MiB of recording data to wait for disk writes, including its header and event text. If accepting the next event would exceed that limit, recording stops for the rest of the session and reports the same single recording-failure notification. The harness or SSH session keeps running. Its recording may be incomplete, and no exit status is added unless the process actually reported one before recording stopped.

### Retrieval

A **recording** is played back in the app by `play <file>`, which opens an **asciicast tab** showing
what the session did. `open <file>.cast` opens one too, from the command bar or from a file navigator
row, so the command is a shortcut rather than the only way in.

What plays a file is the file: `play` reads the extension and hands the recording to the tab plugin
that claims it. A file no plugin claims, or one a plugin claims without declaring it playable, is
refused by name rather than opened by whatever happens to read it. `play` with no target, a target
that is not there, and a target that is not playable are three separate answers, each one line in the
transcript the command was typed into.

A recording is reached by the **name of the session that wrote it**, not by the filename the recorder
built from that name. `play devbox` and `play devbox.cast` both answer
`.janissary/recordings/devbox-<timestamp>.cast` — the most recent one, so a session detached and
reattached is played from its newest recording — while `play
.janissary/recordings/devbox-2026-07-10T18-30-05-123Z.cast` names that file outright and is played as
written. A session's name is its tab label, which is how the `harness replay <label>` form reached one
before `play` replaced it, so the recording of a session whose tab has closed and whose scrollback went
with it is still one command away. This is equally how a shell tab's recording is found, by the name
its tab was given. See [[open]] § `play` command for the rule.

A recording is also reached **from the tab that made it**, by pressing its **recording** flag in that
tab's metadata row, which is how a session's own output is reached while its tab is still open.

The asciicast tab:

- **plays the recording from the beginning**, at the size it was recorded at, into a terminal of its
  own — the recorded columns and rows, with each recorded resize applied as it happened, rendered at
  the app's own terminal metrics, meaning its font size *and* its line height. Nothing is scaled to fit
  the tab: a recording larger than the tab is clipped rather than scrolled or shrunk, and the window is
  resized to see all of it;
- **transports**: play and pause, speed from 0.5× to 4×, one recorded event at a time forward and back,
  and a seek bar. Every one is a button as well as a chord — Space or `p`, `,` and `.`, `[` and `]` —
  and there are no markers;
- **follows a live session**: while the session is still recording, the timeline extends as output
  arrives, the metadata line reads `live` for as long as the session lasts — however long it goes
  without producing output, which for an agent between two prompts is most of the time — and reaching
  the end of what has been recorded holds the last frame and continues rather than reporting the
  playback finished;
- **plays at the timing it was recorded at**, silences at their real length. A recording is the only
  record of what a session did, and shortening the gaps would make a run that waited ten minutes
  indistinguishable from one that answered in ten seconds;
- **reproduces the session's colours**: the foreground, background and sixteen ANSI colours its header
  carries, when it carries them, and the application's own palette for any it does not — so a
  recording written before a palette was recorded still plays rather than refusing to;
- **shows what the recording is**: the command it ran, the label, when it started, how long it is, the
  session's exit status when the recording carries one, and any reason the file could not be read;
- **lets you select text and copy it** with `Cmd+C` / `Ctrl+C`;
- **pauses while it is not the visible tab**, and resumes where it stopped.

A recording that will not parse, or that has no events yet, still opens as the player, with the reason
on the metadata line.

### Reading a live recording

The initial recording load finishes before the player asks for new output. Switching away and back while a read is pending resumes from the last bytes consumed without duplicating events. Closing the player cancels its pending read; changing the recording discards late output and liveness answers from the previous one.

Files also accumulate under `.janissary/recordings/` and remain playable outside the app — `asciinema
play .janissary/recordings/<file>.cast`, which needs asciinema 3.x for a recording written by this
version, or any asciicast web player.

A **transcript** is opened in the app with `harness transcript <label>`, which shows the file as it
stands in a normal editor tab (see [[harness]] § Session transcript).

### Monitoring a harness tab

Because the harness's output is now captured, a harness-view tab can be a monitor target
(`monitor <persona> <harness-label>`). See [[monitoring]] for what the monitor receives: its latest
rendered screen plus its session transcript since the previous flush — never the raw recording.
