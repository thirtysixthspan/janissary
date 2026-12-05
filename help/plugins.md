### plugins

Print one status line per bundled tab plugin in the current transcript. Each line shows its required API version and state; active plugins also show their activation time, and disabled plugins show the recorded reason. This covers tab plugins only. Editor plugins are a separate bundled family for shortcuts inside the editor tab. They open no tab, show no UI of their own, and do not appear in this list.

**Usage**

`plugins`

**Use cases**

- See which bundled plugins are installed and enabled.
- Diagnose why a plugin has been disabled.

**Examples**

- `plugins` prints the bundled plugin statuses without opening a tab.
