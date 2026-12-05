### clear

Clear the current tab's output log. Only bare `clear`, with no arguments, runs the application command, so `clear all` does not clear the output log. Outside a shell tab, matching ignores case, so `Clear` and `CLEAR` work too. A successful application clear prints nothing. In a shell tab, bare `clear` is sent to zsh to clear the terminal instead, even when `clear` is disabled; use `/clear` to clear the application output log.

**Usage**

`clear`

`/clear`

**Use cases**

- Remove old output from the current tab.
- Clear a shell terminal with the ordinary shell command.

**Examples**

- `clear` clears the output log on a non-shell tab.
- `Clear` does the same thing.
- `clear all` does not run the application command.
- `/clear` clears the application output log from a shell tab.
