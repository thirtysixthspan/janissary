# Tab Completion Specification

Janissary provides context-aware tab completion in the command line input, triggered by pressing the `Tab` key.

## General Behavior

When the `Tab` key is pressed, the shell attempts to complete the token immediately preceding the cursor.
- If no match is found, no action is taken.
- If a single match is found, the token is replaced with the full match (appending a trailing space for files, or a `/` for directories).
- If multiple matches are found, the token is replaced with the longest common prefix of all matches, and the user is presented with the list of possible completions. In a shell tab the list is a picker over the command bar: `↑`/`↓` move the selection, Return or a click accepts a candidate in place of the partial token, and `Escape` closes the picker without changing the line.

The completion logic determines the context based on the command and the argument position of the cursor within the command line.

A command typed over several lines with `Shift+Enter` completes the same way on every line. On a continuation line the token starts after the newline, and the words on earlier lines still set the command and the argument position: `ls`, `Shift+Enter`, `do` completes to `docs/`.

## Contextual Completion Rules

`execute` completes valid project runscript names in its single name slot. Bare `edit` targets combine runscript names with filesystem matches; paths, names containing extensions, and `:line` targets use filesystem completion. Both use the current project runscript catalog for each request. A missing or unsafe catalog contributes no runscript suggestions. Additional `execute` arguments receive no runscript suggestions.

### Application command names

At the first word of a command, completion offers the names and aliases of enabled application commands before matching filesystem paths. A command name is offered only for a non-empty bare word that contains no `/`, `\`, or quote; an empty word, a token beginning with `!` or `/`, and a token containing a path separator keep the existing filesystem completion. Candidate matching is case-sensitive.

Disabled commands and their fixed forms are not offered, and completion offers no arguments or paths under a disabled command or native child. A disabled name stays hidden even when a filesystem path with the same prefix remains available. Commands sharing a canonical name share one setting, so disabling the name hides every owner and form. A line beginning with `!` is explicit shell execution and is never filtered.

### File navigator command (`files`)

At a `files` clause position, completion offers matching bare keywords before filesystem paths in a
single candidate list. The once-only `in`, `on`, and `with` clauses are offered only until each has
been used. View keywords remain available, and bare `left`/`right` are offered when no `in` or `on`
clause has been used. `print` is offered only as the first word after `files`. After `in`, it offers
open tab labels; after `on`, `left` and `right`; after `with`, `name`, `size`, `modified`, and
`permissions`; and after `print`, labels of open file navigators only.
Once the single `files print` target has been entered, Tab leaves the line unchanged and offers no
further candidates; it does not fall back to filesystem paths.

After a view clause, paths complete relative to the local cwd named by an earlier `in <label>`, or
the issuing tab's cwd when no `in` clause was used. A missing or remote `in` target produces no path
matches and does not fall back to the issuing tab's cwd. The trailing root path is handled by
ordinary filesystem completion. A path or completed name containing whitespace or a quote is
offered wrapped in double quotes, with embedded double quotes escaped. A fully quoted `in` label is
decoded before its local cwd is looked up, so accepting a quoted label completion keeps path
suggestions rooted in that tab. If a quote is still open at the cursor, completion returns the input
unchanged with no matches. Whitespace inside a quoted directory does not end the path token, so
`files expand "my dir"/ne` completes children under `my dir`; the inserted path remains quoted when
needed. After a completed quoted path and a space, ordinary clause suggestions are available again.

The shell uses the following rules, in order of precedence:

### Help pages (`help`)

- **Context:** The first argument after `help`.
- **Candidates:** The names of markdown pages in the help directory, including `commands` and `keys`.
- **Behavior:** A matching name completes normally. A prefix with no match returns no candidates and does not fall through to filesystem path completion. A leading slash in the argument is not completed. Arguments after the first use the ordinary completion chain. While `help` is enabled, disabled commands keep their help pages and complete normally; when `help` itself is disabled, its command word and page completion are suppressed like any other disabled command.

### Tab target arguments

- **Context:** The target argument of `send`, `queue`, `close`/`exit`, `schedule … in <tab>`, and every `tab` subcommand.
- **Candidates:** Each open tab contributes its label and display title, including hidden tabs. Names duplicated without regard to case appear once, retaining the first spelling in tab order.
- **Behavior:** `tab` offers all eight subcommands, quotes target names containing whitespace, and offers `left`/`right` after `pane` and `dock`. Target completions for `send` and `queue` quote spaced display titles, and both commands read a quoted multi-word name as one target, so the suggestion is accepted whole. `close` keeps unquoted suggestions because it reads the full target remainder. `schedule` still offers spaced titles without quotes and reads one whitespace-delimited target token, so use a label there when the title has spaces.

### Monitor and unmonitor target arguments

- **Context:** The target argument of `monitor` or `unmonitor`.
- **Candidates:** The labels of other action tabs in tab order, including hidden tabs, followed by one `group:<n>` selector for each action-tab group in ascending order. Display titles are not offered.
- **Behavior:** A display title can still be typed as a target and resolves to its tab.

### 2. Connection Management (`connections close`)

- **Context:** The target argument of `connections close`.
- **Candidates:** The same `<kind>:<id>` strings `connections list` prints for the tab (e.g., `sqlite:my-db`, `shell:bash`, `acp:opencode/big-pickle`, `browser:w1`, `ssh:devbox`, `terminal:vim`).

### 3. Browser Command (`browser`)

- **Context:** The `browser` command and its subcommands.
- **Candidates & Behavior:**
    - Completes browser subcommands.
    - For commands requiring a window ID (e.g., `browser use`, `browser window close`), completes against the current tab's open browser window IDs.

### 4. Harness Model (`harness ... --model`)

- **Context:** The value following a `--model` flag on a `harness` command.
- **Candidates:** The enabled model ids in the current catalog for the harness named earlier on the same command line. Disabled models are not offered.
- **Behavior:** The `--model` flag may appear anywhere after the harness name, alongside the command's other flags and options.

### File command (`file read`, `file glob`, `file grep`, and the new subcommands)

- **Context:** The arguments of the `file` command.
- **Candidates:** The first argument offers the enabled subcommands `glob`, `grep`, `read`, `list`, `ls`, `stat`, `exists`, `head`, and `tail`; a subcommand whose row is disabled is not offered, and `ls` is offered or hidden with the `file list` row. After `file read`, a word starting with `--` offers `--offset` and `--limit`, and any other word completes a filesystem path. After `file glob`, a word starting with `--` offers `--dirs`, `--hidden`, `--limit`, and `--path`, and the word after `--path` completes directory names only. After `file grep`, a word starting with `--` offers `--case-sensitive`, `--exclude`, `--include`, `--limit`, `--literal`, `--path`, and `--word`, and the word after `--path` completes files and directory names. After `file list`, `file ls`, `file stat`, and `file exists`, every word completes a filesystem path (files and directories). After `file head` and `file tail`, a word completes a filesystem path unless it follows `-n`; the `-n` flag itself is not offered.
- **Behavior:** Paths complete against the root the read resolves against — the tab's workspace, or the project directory when the tab has no workspace — not the shell's current directory, so a completed path names the file the command reads. `file glob` directories, `file grep` paths, and the path arguments of `list`, `ls`, `stat`, `exists`, `head`, and `tail` complete against the same root. A remote tab offers no path or directory candidates; subcommands and flags still complete there. The value after `--offset` or `--limit`, the `file glob` pattern, the `file grep` pattern, the values after `file grep`'s `--include`, `--exclude`, and `--limit`, the value after `head` or `tail`'s `-n`, and any argument under a subcommand other than `read`, `glob`, `grep`, `list`, `ls`, `stat`, `exists`, `head`, or `tail`, gets no candidates and does not fall back to filesystem completion. For `file grep`, a committed flag value is consumed as a value even when it looks like a flag, a terminator, or the start of a pattern; an uppercase flag spelling is not a flag and starts the pattern, and flag completion is lowercase only. See [[application-commands]] for the rows that gate each subcommand.

### Web command (`web search`, `web fetch`)

- **Context:** The arguments of the `web` command.
- **Candidates:** The first argument offers `search` and `fetch`, each while the row its `web <word>` line resolves to is enabled. After `web search`, a word starting with `-` offers the flags not already used — `--results`, `--max-chars`, `--depth`, and `--provider` — but only after the query: the dash must not be the first word after `web search`, so `web search -` leaves the line unchanged with no candidates. After `web fetch`, a word starting with `-` offers the flags not already used — `--format`, `--timeout`, `--max-chars`, `--offset`, and `--provider` — but only after the URL, so `web fetch -` leaves the line unchanged. After `--depth`, it offers `basic` and `advanced`; after `--format`, it offers `markdown`, `text`, and `html`; after `--provider`, it offers `auto` and every provider name capable of that subcommand. `web search`'s `--provider` lists only search-capable providers, so it never offers `local`; `web fetch`'s lists every fetch-capable name, `local` included.
- **Behavior:** The query, the URL, the values of `--results`, `--max-chars`, `--timeout`, and `--offset`, and any argument of another `web` subcommand get no candidates and do not fall back to filesystem completion. With the `web` row disabled, nothing under `web` completes. A subcommand whose row is disabled isn't offered, and its arguments get no candidates; the other subcommand still completes. Candidate matching is case-sensitive, like every other completion.

### TTS command (`tts text`, `tts file`)

- **Context:** The arguments of the `tts` command.
- **Candidates:** The first argument offers `text` and `file`, each while the row its `tts <word>` line resolves to is enabled. After the text of `tts text`, or the path of `tts file`, a word starting with `-` offers the flags not already used: `--provider`, `--model`, `--voice-name`, `--voice-id`, `--format`, `--output`, and `--play`. The dash must not be the first word after the subcommand: `tts text -` leaves the line unchanged, and the first word after `tts file` is always the path. Once `--voice-name` or `--voice-id` appears, neither voice flag is offered again. After `--provider`, it offers `auto` and every TTS provider name; after `--format`, it offers the formats `tts` can write, `wav` and `mp3`, so the list matches what the command accepts. `--play` takes no value, so the word after it offers the remaining flags when it starts with `-`. The `tts file` path and the word after `--output` complete file and directory names.
- **Behavior:** Paths complete against the root the command resolves against, the tab's workspace or the project directory when the tab has none, not the shell's current directory. A remote tab offers no path candidates; subcommands, flags, and the `--provider` and `--format` values still complete there. Every word of the text, the values of `--model` and `--voice-id`, every word of a `--voice-name` value that does not start with `-`, and any argument of another `tts` subcommand get no candidates and do not fall back to filesystem completion. With the `tts` row disabled, nothing under `tts` completes. A subcommand whose row is disabled isn't offered, and its arguments get no candidates; the other subcommand still completes. The subcommand is read in any letter case, and candidate matching is case-sensitive, like every other completion.

### Saved host names

Wherever the app accepts a saved host, Tab offers names from the saved hosts catalog. That is the destination of `ssh`, the name after `hosts remove`, and the token after `on` in `shell`, `harness`, and `agent`. The token must be bare, made only of letters, digits, dots, underscores and hyphens, and the cursor must sit at its end. A leading hyphen works, so `ssh -` can still match a saved name. An address with `@` or `:`, an unfinished quoted token, and a cursor in the middle of a token all keep the usual completion.

`ssh` offers names only when the destination is the last thing on the line. Flags with a separate destination, a trailing remote command, and later words keep their existing behavior. `hosts remove` accepts the subcommand in any case. For `shell`, `harness` and `agent`, the word just before the token must be `on`, and that clause must really name the host. Completion stays away from group selectors, harness capture and transcript targets, a trailing `with` prompt, and anything inside an agent task or its parameters. Text after the cursor is left alone, so you can complete a host before writing later launch clauses.

Matching ignores case. A single match inserts the name as it was saved. With several matches, the typed prefix grows by the characters they share, taken from the first name, and the case you typed stays. A trailing space is added only when the cursor is at the end of the line. If nothing matches, ordinary filesystem completion takes over. A missing, malformed or unusable catalog offers no names and says nothing. A usable personal catalog supplies names when the project catalog is malformed, and a usable project catalog wins otherwise.

### 5. Filesystem Path Completion

- **Context:** Default fallback for all other positions.
- **Behavior:**
    - Completes based on the filesystem relative to the current working directory.
    - Supports tilde (`~`) expansion to the user's home directory. The completed token keeps the tilde, and a bare `~` completes the same as `~/`, offering the home directory's own entries (`~` + Tab can become `~/projects/`).
    - Hides hidden files (dotfiles) unless the partial name typed explicitly starts with a dot (`.`).
    - Appends a `/` if the match is a directory, and a space if it is a file.
    - In a remote shell, paths are listed in the remote workspace, relative to the shell's current directory on the remote host. This covers the default fallback and the paths offered beside command names at the first word. Entries on this machine are never offered there. A directory the remote side cannot list offers no candidates. That includes a directory outside the remote workspace, a missing one, or any directory while the remote connection is unavailable.
