# Roles

Name what kind of work you are about to do once, and keep the model choices and commands for `ask` and `tell` beside the name.

```
roles
```

Run `roles` to open the roles tab, or to return to the one you already have open. It opens in the center strip and is never docked. It opens on no file and claims no file types, so this command is the only way to reach it.

## Set up your roles

<img class="agent-float" src="/agents/dogan-south-west.png" alt="" />

The tab opens with your role cards and the line above them names the file you are editing — `~/.janissary/roles.json`, or your project's own file when it has one. Add enabled harness/model choices and native commands for `ask` and `tell` from each card. To refresh or manage model choices, open the [Models tab](/user-documentation/tab-types/models).

A role has a name, a description, an ordered list of model choices, and native commands it makes available to `ask` or `tell` prompts. The description is plain text: write what the role is for, so you or an agent can tell `planning` from `research` at a glance. The `ask` and `tell` commands use their matching role; the `subagent` command reads a named role's ordered model choices and native grants, so any role with enabled model choices can be launched by name. Selecting, editing, or reordering a card launches no harness on its own.

If neither your project nor your home folder has a `roles.json` file, opening the tab creates eight roles for you: **planning**, **research**, **code review**, **implementation**, **documentation**, **ask**, **tell**, and **user-interface**. Their descriptions are the text you see on each card:

* **planning**: Research and development of plans for new product features.
* **research**: Research, comparison, and information gathering for a task or question.
* **code review**: Review of code changes for correctness, style, and risk.
* **implementation**: Implementation of an approved plan or a described change.
* **documentation**: Writing and updating specs, plans, and user or developer documentation.
* **ask**: When you ask a question via ACP.
* **tell**: When you tell a model to carry out a task via ACP.
* **user-interface**: When you ask a model to arrange the user interface via ACP.

Ask and tell start with the same three model choices. Ask can read a file from the workspace, find workspace files by path, find text inside workspace files, list a folder with `file list`, describe a path with `file stat`, check whether a path exists with `file exists`, read the first or last lines of a file with `file head` and `file tail`, list and query databases, browse to a page and read its content, search the web, read a web page, and ask or approve a question, and can print the roles with `roles list`. Tell starts with those commands plus database create/delete, browser eval, writing and editing workspace files, applying a patch that changes several files at once, speaking text or a text file into an audio file with `tts text` and `tts file`, and launching another agent with `subagent`.

The built-in `tell` role grants thirty-six of the thirty-eight native commands. It leaves out `tab` and `memory export`. User-interface starts with the same three model choices and grants only `tab`, which lets an agent arrange tabs. A saved `tell` role keeps its existing grants. Add `tts text`, `tts file`, or `subagent` explicitly if the role lacks a command you need.

**Research**, **code review**, **implementation**, and **documentation** start with no model choices, so give them enabled entries before you use them; their descriptions are guidance for you, not instructions the app runs. Planning and Research grant `roles list`; code review, implementation, and documentation start without command grants. Planning comes with two model choices, and the rest start without any. If either file already exists, the tab uses it instead and does not add the defaults; an existing roles file is not changed, so a saved tell keeps the grants it lists. A file holding just `{}` counts as a file: it means you chose zero roles, so the tab shows none.

## Add a model to a role

Each card has **Models** and **Commands** sections. Click **Add model** in the Models section, pick the harness, then type to search for the model. The field offers only the harness's enabled models. Typing finds a contiguous run of characters, ignores case, and shows the best matches first, at most ten, with the matching characters marked in the list. Moving the pointer over a row highlights it, and clicking a row fills the field. Press `Tab` to replace the text with a single match, or with the common prefix shared by several matches when that prefix adds characters. Press `Return` on a highlighted row to fill the field with that model, then press `Return` again to add it. With no row highlighted, `Return` adds the entry when the field holds an exact enabled model id. With the field blank, the list shows at most ten models your roles use most, counting each role once per model and only enabled models, or `type to search` when none are used; text that matches nothing shows `No matching models`. Changing the harness clears the model text. Press **Add** when the field holds an exact model id, which is the only time it becomes available. The effort picker starts on `default` and returns to it when you change the harness or reopen the picker, so a choice never carries over to an entry you did not make it for.

The **Models** list has the accessible name `Models of role <name>` for screen readers. When a role has no model choices, the section shows a muted `No models` row.

The tab re-reads the model catalog when it opens or comes into focus, after each edit, and whenever the catalog or the Commands settings change, so a catalog refreshed in another window or edited by hand appears without running `models`.

Both the model and command pickers focus their first control when they open. In the model field, the first `Escape` closes the candidate list and the next `Escape` closes the picker; in the command picker, `Escape` closes it directly. Adding, canceling, or pressing `Escape` returns focus to the button you opened them from.

Each choice row carries an effort dropdown: `default`, `low`, `medium`, `high`, `xhigh`, or `max`. `default` stores no effort at all for that choice; the other levels are the same ones the **New harness** dialog offers. If a hand-written role has another effort value, that value stays visible as an option in its dropdown. Change it whenever you like: the tab saves as you go. If saving fails, it shows `Could not write roles.json at <path>.` and preserves your previous file and the choices on screen. An effort on a `claude` entry is saved with the choice but ignored by Claude's ACP adapter, so it has no effect on the `ask` or `tell` prompts that use it. A `codex` entry does use its level as a reasoning-effort setting.

## Grant commands to a role

In the **Commands** section, choose **Add command**, select a native command, and press **Add**. **Add** stays disabled until you select a command, and **Cancel** closes the picker. The picker only offers commands the role does not already have. If another client changes the role's commands while the picker is open, a selection that is no longer available clears, and the picker closes when there is nothing left to add. Remove a command with its **Remove `<command>`** control; removing a command removes every duplicate copy from the file. When all native commands are granted, **Add command** is hidden.

A granted command that is currently disabled is dimmed and carries the tooltip `Disabled application-wide` when it is off everywhere or `Disabled for agents` when only its agent access is off. A disabled parent command is off everywhere for every command beneath it, so those commands also read `Disabled application-wide`. The grant stays in your roles file, and the picker still offers the command.

Grants appear in the native command order, with duplicate grants kept side by side and any unknown hand-written values last. An unknown command is dimmed with the tooltip `Not a native command`, and you can still remove it. The **Commands** list has the accessible name `Commands of role <name>` for screen readers, and a role with no grants shows a muted `No commands` row.

If an update leaves no commands left to add while the picker is open, or removes the focused **Add command** button, focus moves to the **Commands** heading. In a narrow pane, command text wraps so the remove control stays in view.

The built-in **ask** role can read a file from the workspace, find workspace files by path, find text inside workspace files, list a folder with `file list`, describe a path with `file stat`, check whether a path exists with `file exists`, read the first or last lines of a file with `file head` and `file tail`, read and query databases, browse to a page and read its content, search the web, read a web page, and ask or approve a question. Ask can read files but not change them. **Tell** inherits those commands, including reading a file, and can also create or delete databases, evaluate browser pages, write and edit workspace files, apply a patch that changes several files at once, speak text with `tts text` or a text file with `tts file`, and run `subagent`. A granted `subagent` line launches another agent with a named role's model choices and native commands; see the [subagent command reference](/user-documentation/command-reference/subagent) for its syntax. A saved tell role needs an explicit `subagent` grant to do this. You can adjust either list for your workflow. The built-in **user-interface** role grants only `tab`, so an agent using it can focus, move, split, and dock tabs; no other default role grants `tab`. A role with an empty command list gives its prompts no native tools.

## Reorder and remove

Drag an entry row onto another row in the same card to move it. Drag a role's handle onto another card — its model rows included — to move the role itself. A card outlines while a compatible drag is over it. There are no drag targets for the model catalog: add models with the picker instead. To remove an entry, click the trash can icon on its row. To remove a role, click the trash can icon in the top right of its card. Removing your last role is allowed; the tab then reads `No roles yet.` and keeps an **Add role** button.

If an entry names a model that is disabled or no longer in the catalog, it stays in your roles file and appears dimmed with the tooltip `Not in the model catalog`. Enable or restore the model through the [Models tab](/user-documentation/tab-types/models), or edit the entry by hand.

When adding a role, pressing `Enter` and then clicking away while the same name is still pending sends it only once. You can enter and submit a different name while that request is pending; it may be added independently. If the earlier request succeeds after you have typed a newer name, your newer draft and the **Add role** control stay in place. The add-role field closes as soon as the role exists.

If another edit changes the entry list before your removal, reorder, or effort change arrives, the tab shows the current choices and says `The entries of role "<name>" changed elsewhere — retry the edit on the current list. Nothing was written.` Retry using the refreshed list; the refused edit leaves the file untouched.

<img class="agent-float left" src="/agents/mahir-south-east.png" alt="" />

Names are matched ignoring case, so two roles can never end up named `Review` and `review` — the second one is refused with `A role named "<name>" already exists.` and nothing is saved. A refused name stays in the field it was typed in, so you can fix the typo and commit again without retyping it. Numeric names such as `10` and `2`, and names such as `__proto__`, keep their descriptions, choices, and the order you give them.

## Use your roles with a project

Roles you write yourself live in `~/.janissary/roles.json` and are yours everywhere. Drop a `.janissary/roles.json` into a project and it **replaces** your home roles for that project entirely — nothing is merged, so a project either shows your project's roles or your home ones, never a mixture. The line above the cards always tells you which file you are looking at.

## How changes are saved

Every edit is written to the file in effect before the tab redraws, so what you see is what the file holds. There is no Save button and nothing left unsaved. Two quick edits are applied one after the other, with the second reading the file the first wrote.

A name or description changes in place. Press `Enter` or click away to save it, or `Escape` to put the old text back. A field you have not typed in follows a change saved in another window and writes nothing when you later click away. A field holding your own draft keeps your typing. If the stored text moves underneath that draft, the stored text replaces it and the tab reports `The description of "<name>" changed elsewhere — showing the stored one.` A refused edit leaves your text in place so you can correct it, and the refusal line clears on your next edit, whether that edit is accepted or refused. Adding a command a role already has, or removing one it does not have, leaves the file unchanged.

## Edit the file by hand

`roles.json` is a plain JSON object. Each key is a role name, and the keys keep the order you see in the tab. A role holds a `description` string, an `entries` list, and a `commands` list. Each entry names a `harness` and a `model`, and carries an `effort` only when you picked one. The command list contains the native commands that role can run through ACP:

```json
{
  "planning": {
    "description": "Research and development of plans for new product features.",
    "entries": [
      { "harness": "codex", "model": "gpt-6-sol", "effort": "xhigh" },
      { "harness": "claude", "model": "claude-opus-5-5", "effort": "xhigh" }
    ],
    "commands": []
  }
}
```

An effort outside the dropdown's levels is kept as written. The tab drops four kinds of damage when it reads a hand-written file:

* A role that isn't an object with a `description` string and an `entries` list.
* An entry with no `harness` or no `model`, or with an `effort` that isn't a string.
* A role whose `commands` field is not a list of strings.
* A role whose name is empty once trimmed, or matches an earlier role ignoring case.

Whenever the tab saves, it keeps the file's existing permissions. If a save fails, your previous file is left as it was.

## When something goes wrong

<img class="agent-float" src="/agents/idris-south-west.png" alt="" />

If the file in effect cannot be read, is not valid JSON, or is not an object of roles, the tab falls back — from a project file to your home file, and from a home file to the built-in defaults. It tells you in one line which file broke and what you are looking at instead, such as `roles.json is not valid JSON at <path> — showing default roles.` The other two openings are `roles.json could not be read at <path>` and `roles.json is not a set of roles at <path>`. The broken file is left exactly as it is. When the defaults are all you are looking at, the line above the cards reads `No roles file in effect`, and the tab refuses every edit with `roles.json at <path> is unusable — fix the file before editing roles.` so a fix you have not made yet is never overwritten. Once it has fallen back to a file that is whole, that file is the one you are editing: keep editing it, and the broken one still stays exactly as it is.

If only part of a file is damaged — one role, or one model entry — the rest opens and the line says how much was dropped, for example `roles.json dropped 2 malformed roles or entries at <path> — showing the rest of this file.` That file is still the one being edited, so edits are refused there too, with the same `is unusable` message, until you repair it by hand.

If the app cannot read the command restrictions when you open the tab, it reports `invalid commands topic data` and opens nothing. If they become unreadable later, the tab ignores the bad update and keeps the restrictions it last showed.

If no file exists and the tab can't create `~/.janissary/roles.json`, it shows the default roles with `roles.json could not be created at <path> — showing default roles.` Edits are refused the same way.

If you type a description while another window changes it, the newer saved description replaces your draft when the change reaches this tab, and the tab reports `The description of "<name>" changed elsewhere — showing the stored one.` If the change arrives too late for the tab to notice it first, the app reports `The description of role "<name>" changed elsewhere — nothing was written.` Review the saved text, then enter your change again.

You can always open the file itself in an editor if you would rather fix it by hand. The tab reads the file again every time you open it, so hand edits and tab edits can take turns without fighting.

Run `roles` without an argument to open or return to the roles tab. `roles list` prints the roles to the transcript as pretty-printed JSON instead of opening a tab. The output is one object with a top-level `roles` array, so a script can read the whole listing as a single value. It refreshes the model catalog and reads the file in effect without creating one, so hand edits and model changes show up. Each role shows its name, description, the enabled model choices in the order you gave them, and its native commands in file order; model choices whose harness or model is no longer enabled are left out. Each `models` entry has the inner shape `{harness, model}` plus an `effort` only when the entry stores one. `roles list` is a native command granted by default to `ask`, `tell`, `planning`, and `research`. Any other argument, such as `roles left`, reports `Usage: roles`; extra words after `roles list` report `Usage: roles list`.

## Use ask and tell with roles

`ask <prompt>` asks the ask role's models to answer a question. `tell <prompt>` asks the tell role's models to carry out a task and report what they did. Each role's model order and command grants are read for every prompt. They keep separate conversations, so one ask and one tell prompt can run at the same time. Use `ask reset` or `tell reset` to start a fresh conversation for only that role. See [Query ACP from a shell](/user-documentation/advanced-agents/acp-agent) for prompt behavior and connection controls.

When a prompt begins with its role's own name, in any case, that leading word is dropped before the model sees it. Only one whole word is dropped, and a leading word that merely begins with the name is kept: with the `ask` role, `ask asking` sends `asking`. With nothing left after the name, the reply is `Usage: <role> <prompt>.`

The built-in `ask` and `tell` roles also grant `notify`, so an agent can post a line to your [notifications](/user-documentation/tab-types/notifications#post-your-own-line-with-notify) feed from a final `janissary` fenced block. A saved role keeps only the grants it lists, so add `notify` there if you want that.

Any role with enabled model choices can be launched by name with `subagent`, which reads that role's ordered model choices and native grants. Selecting, editing, or reordering a card still launches no harness, and a role's description stays a human label rather than an instruction the app follows. Reordering roles or model choices uses drag and drop. Adding and removing roles, models, and commands can be done without a pointer.

## Resolve a role by name

A role name is matched without surrounding spaces and without regard to case, and the name reported back is the spelling stored in the file in effect. A name resolves when it is one of the built-in roles or is in that file. The per-role MCP resource is stricter: its `{role}` segment is percent-decoded and matched only against the names in the file in effect, so a built-in role absent from that file does not match there. Because a project file replaces your home file wholesale, a custom role saved only at home does not resolve while a project file is present, even when that file is empty. An unrecognized name is reported as unknown with the text you gave, trimmed. A recognized name returns its entries and grants read fresh, without creating a file, for `ask`, `tell`, `subagent`, and personas.

A role in the file with no model choices uses the built-in choices while keeping its own command grants. An empty or missing command list grants no tools. A role whose model choices are all disabled does not fall back to the built-in models.
