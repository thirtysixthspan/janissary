### plugins

Print one status line per bundled tab plugin in the current transcript. Each line shows its required API version and state; active plugins also show their activation time, and disabled plugins show the recorded reason. This covers tab plugins only. Editor plugins are a separate bundled family for shortcuts inside the editor tab. They open no tab, show no UI of their own, and do not appear in this list.

A plugin has `1000 ms` to start when first used, and its openers, commands, and intents each have `5000 ms` to finish; a handler over its limit is disabled with `handler timed out after 5000 ms`. A plugin tab that has not loaded and mounted its view within five seconds of appearing is disabled with `client activation timed out after 5000 ms`. Each tab holds at most 256 outstanding queue receipts; taking another line is a non-fatal refusal with the queue unchanged, and the plugin stays enabled. A plugin terminal using zsh hooks reports `Cannot start a terminal with zsh hooks: the nonce is not 32 lowercase hex characters.` when its hook nonce is malformed; no terminal starts, and the plugin stays enabled. A plugin command matches its first token case-insensitively on a word boundary.

**Usage**

`plugins`

**Use cases**

- See which bundled plugins are installed and enabled.
- Diagnose why a plugin has been disabled.

**Examples**

- `plugins` prints the bundled plugin statuses without opening a tab.
