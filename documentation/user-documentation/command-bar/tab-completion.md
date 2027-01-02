# Tab completion

Press `Tab` to complete the token just before the cursor. One match replaces the token, adding `/` for a directory or a space for a file. Several matches fill in their longest common prefix and open a **completions** picker above the command bar. No match leaves the line alone.

In the picker, press `↑` or `↓` to move the selection and `Return` to accept it, or click a row. The candidate replaces the partial word. If it's now the only match, it gets the trailing space or `/` a sole match gets. Press `Escape` to close the picker and keep the line as it is. Typing closes it too, so you can keep narrowing the line and press `Tab` again.

In a shell tab, a failed completion request reports a shell plugin failure and can close the tab. The typed line isn't guaranteed to survive that failure.

Type `help s`, then press `Tab` to see matching help pages.

## Complete the current token

<img class="agent-float" src="/agents/ahmed-south-west.png" alt="" />

`Tab` completes the token at the cursor, wherever it appears in a command. A command can span several lines: press `Shift+Enter` to add a line, then complete a word on that line. Words on earlier lines still set the command and argument position, so `ls`, `Shift+Enter`, then `do` and `Tab` gives `ls docs/`.

## Command-specific suggestions

| Context | Candidates |
|---|---|
| The first word of a command | Names and aliases of enabled application commands, then matching paths |
| The target of [`send`](/user-documentation/command-bar/send), [`queue`](/user-documentation/command-bar/queue), `close` / `exit`, or [`schedule … in <tab>`](/user-documentation/command-bar/scheduling#scheduling-into-another-tab) | Labels and display titles of open tabs, including hidden tabs |
| After `tab`, or at the target of a `tab` subcommand | The eight subcommands, then open tab labels and display titles; names with spaces are quoted |
| After a target in `tab pane` or `tab dock` | `left` and `right` |
| The first argument of `monitor` or `unmonitor` | Monitor persona names and `ask`; current monitor names and `--all` for `unmonitor` |
| `monitor ask <name>` | Names of monitors running from this tab |
| Later target arguments of `monitor` or `unmonitor` | Labels of other action tabs, then `group:<n>` for each action-tab group |
| The target of [`connections close`](/user-documentation/command-bar/connections) | Open connection strings, the same ones `connections list` prints (`sqlite:my-db`, `shell:bash`, `acp:ask:opencode/big-pickle`, `browser:w1`, `ssh:devbox`, `terminal:vim`) |
| After `browser` | Browser subcommands; after `browser use` or `browser window close`, the current tab's open window IDs |
| After `web` | `search` and `fetch`; after a search query, the flags not yet used, `basic` and `advanced` after `--depth`, `auto` and the provider names after `--provider`; after a fetch URL, the flags not yet used, `markdown`, `text`, and `html` after `--format`, `auto` and the provider names after `--provider` |
| After `harness <name>`, at `--model` | That harness's known model names; `--model` may appear anywhere after its name |
| The destination of `ssh`, the name after `hosts remove`, or the token after `on` in `shell`, `harness`, or `agent` | Saved host names, matched without regard to case |
| After `syntax` or `search` | `theme` then theme names, or `transcript` |
| After `help` | Markdown help page names, including `commands` and `keys` |
| At the first name after `execute`, or a bare `edit` target | Project runscript names; a bare `edit` target also offers matching paths |
| After `file` | `glob`, `grep`, `read`, `list`, `ls`, `stat`, `exists`, `head`, and `tail`; then the flags and paths for the chosen subcommand |
| In a `files` command | Matching clause words before paths, tab labels and display titles, detail modes, sidebar sides, and open navigator labels |
| Anywhere else | Filesystem paths relative to the tab's working directory |

Target completion offers both labels and display titles, including hidden tabs. Names that differ only by case appear once, keeping the first spelling in tab order. A `tab` target with spaces is quoted, and so are `send` and `queue` targets; both commands accept a quoted multi-word name. `close` suggestions stay unquoted because that command reads the full target remainder. `schedule … in <tab>` still offers spaced titles without quotes and reads one whitespace-delimited target token, so use the tab's label there. Monitor target suggestions include hidden action tabs, exclude the current tab and display titles, and list group selectors in ascending order. You can still type a display title as a monitor target.

At the first word, Tab offers enabled command names and aliases before matching paths, so `bro` can become `browser`. It offers names only for a non-empty word that holds no `/`, `\`, or quote, so an empty word and a token starting with `!` or `/` keep ordinary path completion. Matching is case-sensitive, so `bro` completes but `BRO` offers nothing. A disabled command or subcommand is left out, and Tab offers no argument or path suggestions under a disabled command. Some commands are different forms of the same feature and share one on/off setting, so turning that feature off hides every form and alias of it. A line starting with `!` runs in the shell with ordinary path completion and is never filtered. While `help` is enabled, its pages still list and complete disabled commands.

For `web search`, flags appear only once the query is on the line, so `web search -` on its own leaves the line unchanged. After the query, Tab offers the flags you haven't used: `--results`, `--max-chars`, `--depth`, and `--provider`. The query and the values of `--results` and `--max-chars` get no suggestions. After `--depth` you get `basic` and `advanced`; after `--provider`, `auto` and the provider names. Command names and flags match case-sensitively here too.

For `web fetch`, flags appear only once the URL is on the line, so `web fetch -` leaves the line unchanged. After the URL, Tab offers the flags you haven't used: `--format`, `--timeout`, `--max-chars`, `--offset`, and `--provider`. The URL and the number values get no suggestions. After `--format` you get `markdown`, `text`, and `html`. After `--provider` you get `auto` and the provider names, `local` included, which `web search` never offers. A subcommand you turn off in the **Commands** tab isn't suggested, and neither are its flags, but the other one still is. Under any other `web` subcommand, Tab offers nothing and doesn't fall back to filesystem paths.

## Complete saved host names

Press `Tab` at an `ssh` destination, after `hosts remove`, or after the `on` clause in `shell`, `harness`, or `agent` to complete a saved host name. For example, `ssh dev` can fill in `ssh devbox`. Names match without regard to case, and a single match uses the spelling you saved. Several matches extend the prefix you typed with the characters they share from the first match, keeping the case you typed.

A host name completes only when the token is empty or bare, made only of letters, digits, dots, underscores, and hyphens, and your cursor sits at its end. A leading hyphen works too, so `ssh -` can match a saved name that starts with `-`. A token with `@` or `:`, an unfinished quoted token, or a cursor in the middle of a word keeps ordinary completion. `ssh` offers names only when the destination is the last thing on the line, so a trailing remote command keeps ordinary completion too.

For `shell`, `harness`, and `agent`, the word right before the token must be `on`, and that clause must really name the host. Completion stays away from group selectors, harness capture and transcript targets, a trailing `with` prompt, and anything inside an agent task or its parameters. Text after your cursor stays where it is, so you can complete a host before you finish writing later launch clauses. A single match adds a trailing space only when your cursor is at the end of the line. With no match, filesystem paths take over. A missing or unusable hosts file offers no names and reports nothing. If the project file is unusable but your personal catalog works, its names are offered; a usable project catalog wins otherwise.

## Complete paths and clauses

<img class="agent-float left" src="/agents/orhan-south.png" alt="" />

In a `files` command, matching clause words appear before matching paths. The once-only `in`, `on`, and `with` clauses disappear after you use them. View keywords stay available, and bare `left` or `right` is offered only once, before an `in` or `on` clause. `print` appears only as the first word. After `in`, `Tab` offers open tab labels and display titles; after `on`, it offers `left` and `right`; after `with`, it offers `name`, `size`, `modified`, and `permissions`; after `print`, it offers open file-navigator labels. Once you enter the one target for `files print`, `Tab` leaves the line unchanged and does not offer filesystem paths.

After a view clause, paths complete relative to the local working directory named by an earlier `in <label>`, or to the current tab's directory when there is no `in` clause. An unknown or remote `in` target gives no path suggestions and does not fall back to the current directory. A path that follows the finished clauses, the trailing root path, uses ordinary filesystem completion. A quoted `in` label is decoded for this lookup. Paths and names with spaces or quotes are wrapped in double quotes, with embedded double quotes escaped. An open quote at the cursor leaves the line unchanged; whitespace inside a quoted directory stays in the path token, so `files expand "my dir"/ne` can complete a child there. After a completed quoted path and a space, clause suggestions return.

`help` completes page names only as its first argument. An unmatched prefix or a leading `/` gives no help-page candidates and does not fall through to filesystem completion. Later arguments use the ordinary completion chain. While `help` is enabled, disabled commands keep their pages and complete normally.

Run `execute <name>` to execute a project runscript. It offers runscript names only in its first name slot. A bare `edit <name>` combines runscript names with matching paths; a path, file extension, or `:line` target uses filesystem completion, and an exact file target takes precedence over a runscript name. Both read the current project's runscript catalog. If that catalog is missing or can't be read safely, no runscript names are offered; `edit` still offers matching paths.

Path completion lists your home directory for `~` and keeps the tilde in the completed token. A bare `~` works like `~/`, so `ls ~` can complete to `ls ~/projects/`. Dotfiles stay hidden unless the partial name starts with `.`.

## Complete `file` arguments

<img class="agent-float" src="/agents/demir-south.png" alt="" />

Type `file g` and press `Tab` to pick between `glob` and `grep`. What comes next depends on the subcommand: `read` completes paths and two flags, `glob` completes directories after `--path`, and `grep` offers seven flags before the pattern.

For `file read`, paths complete against the root the command reads from: your workspace, or the project directory when the tab has no workspace. That is not the shell's current directory, so a completed path names the file the command actually reads. After `--`, Tab offers `--offset` and `--limit`. The value after either flag gets no suggestion.

For `file glob`, Tab after `--` offers `--dirs`, `--hidden`, `--limit`, and `--path`. The word after `--path` completes directory names only. The pattern and the `--limit` value get nothing.

For `file grep`, Tab after `--` offers the seven flags `--case-sensitive`, `--exclude`, `--include`, `--limit`, `--literal`, `--path`, and `--word`. After `--path`, it completes files and directories. The pattern, and the values after `--include`, `--exclude`, and `--limit`, get no suggestions. Flags are lowercase only, so a capitalized word starts the pattern instead. If the word after `--include`, `--exclude`, `--limit`, or `--path` looks like a flag, a `--`, or pattern text, Tab still treats it as that flag's value once you've moved past it, and flag completion resumes after it. Once the pattern starts, nothing later on the line completes either.

`file list`, `file ls`, `file stat`, and `file exists` complete paths. `file head` and `file tail` complete paths too, but nothing after `-n`, and `-n` itself is never offered. A subcommand you turn off in the **Commands** tab isn't suggested. `file glob` directories, `file grep` paths, and the path arguments of `file list`, `file ls`, `file stat`, `file exists`, `file head`, and `file tail` complete against the same root `file read` uses. Under any other `file` subcommand, Tab offers nothing and doesn't fall back to filesystem paths.

On a remote tab, the `file` subcommands and their flags still complete, but no paths or directory names are offered.
