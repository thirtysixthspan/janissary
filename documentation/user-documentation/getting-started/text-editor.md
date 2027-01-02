# Text Editor

<DocVideo name="use-text-editor" />

Janissary has a text editor built in, so you can read and change your project's files without leaving the window. It's handy for a quick fix, for writing notes, or for checking what a coding agent just did to a file.

Each file opens in a tab of its own, next to your terminals and agents. You type in it as you would in any other editor, and nothing on disk changes until you save.

## Open a file to read or change it

Two commands open files. Use `open` when you want to look at a file, and `edit` when you want to change it:

```
open specials.md          a Markdown file, formatted for reading
edit specials.md          the same file as text you can change
edit src/tacos.ts         a code file in the editor
edit src/cart.ts:118      the same, with the cursor on line 118
```

`open` picks a viewer to suit the file. A picture is shown, a song plays, and a Markdown file is laid out with its headings and lists. Code and other plain text have no separate viewer, so they open in the editor either way. `edit` also works on files that `open` doesn't recognize, such as a `Makefile`. If the file is already open, `edit` takes you to its tab instead of opening another, and moves to the line you asked for. When a file name and line number, such as `cart.ts:118`, appear in a terminal or an agent's reply, you can click them to go there.

See [Supported file formats](/user-documentation/command-bar/opening-files#supported-file-formats) for what opens each kind of file, and [Opening a file to change it](/user-documentation/command-bar/opening-files#opening-a-file-to-change-it-edit) for everything `edit` accepts.

## Find files in your project

The file navigator lists the files and folders in your project. Click **Open file navigator here** at the top of a terminal or agent tab to open it at the side of the window, then double-click a file to edit it.

It works the other way too. Click **Reveal in file navigator**, the folder button at the top of an editor tab, and the navigator selects the file you're editing.

Double-clicking a folder opens or closes it. A picture, song, or PDF opens in its own viewer rather than the editor. When you go from the editor to the navigator, the arrow keys then move through the list instead of your text, so you can carry on to a nearby file. Click in the editor to go back to typing. If a new file hasn't been saved yet, the folder button is dimmed, because there's nothing on disk to show.

See [File navigator](/user-documentation/tab-types/file-navigator) for searching, moving, and renaming files there, and [Reveal the file in the file navigator](/user-documentation/tab-types/editor#reveal-the-file-in-the-file-navigator) for more on the folder button.

## Write and edit code

<img class="agent-float" src="/agents/orhan-south-east.png" alt="" />

The editor colors JavaScript, TypeScript, JSON, and Markdown so the parts are easy to tell apart. Copy, paste, and undo work the way you're used to. To turn lines into a comment, select them and press `Cmd+/`. Press it again to turn them back. To indent the lines, press `Cmd+]`, and press `Cmd+[` to move them back.

You don't need to select anything to change a single line, because these shortcuts act on the line you're on. The editor picks the right comment marks for the kind of file, and indents by two spaces. Each shortcut counts as one step, so a single `Cmd+Z` undoes it however many lines it changed. A long line wraps to fit the window, so you never have to scroll sideways.

See [Keyboard input](/user-documentation/tab-types/editor#keyboard-input) for every key the editor answers to, [Comment and uncomment code](/user-documentation/tab-types/editor#comment-and-uncomment-code) for how each kind of file is commented, and [Indent and outdent lines](/user-documentation/tab-types/editor#indent-and-outdent-lines) for how tabs and spaces are treated.

## Change repeated text at once

When the same word appears in several places, you can change them all together. Put the cursor in the word and press `Cmd+D` to select it. Press `Cmd+D` again for each further match, then type the replacement once.

Every selection has its own cursor, so typing, deleting, and pasting happen in all of them. Matches must have the same capital letters, and one can sit inside a longer word, so watch what gets selected as you go. If you go one too far, press `Cmd+U` to drop the last one. Press `Escape` to go back to a single cursor. One `Cmd+Z` undoes the change everywhere.

See [Edit repeated text at once](/user-documentation/tab-types/editor#edit-repeated-text-at-once) for how copying and pasting work with several selections.

## Find a line

<img class="agent-float left" src="/agents/fariz-south-west.png" alt="" />

Press `Cmd+F` and type a few letters of the line you want. Matching lines are listed at the bottom of the tab with their line numbers. Move through them with `↑` and `↓`, and the file follows along. Press `Enter` to start typing there.

The list shows up to ten lines, so type a little more if yours isn't among them. Capital letters don't matter. The search covers the file in front of you, including changes you haven't saved. It only finds text and doesn't replace it. To change what you found, use `Cmd+D`.

See [Find a line](/user-documentation/tab-types/editor#find-a-line) for how the search behaves, and [Searching the project](/user-documentation/command-bar/project-search) to search every file at once.

## Save your work

The save button at the top of the tab lights up when you have changes that aren't saved. Click it, or press `Cmd+S` or `Ctrl+S`. The word "Saved" appears for a moment to confirm it.

If a save fails, the reason appears in the same place and your changes stay in the editor, so you can try again. Next to the save button is **Commit to origin**. It saves the file, commits just that file with Git, and pushes it to the branch you're on, which suits a small fix you want to share right away. Editor tabs don't come back after you quit Janissary, so save before you leave.

See [Saving](/user-documentation/tab-types/editor#saving) for what happens when a save goes wrong, and [Git-synced files](/user-documentation/in-depth/editor-git-sync) for files that are committed every time you save.

## Start a new file

To create a file, use `edit` with a name that doesn't exist yet:

```
edit todo.md
```

You get an empty tab to type in. The file is created the first time you save it, so closing the tab without saving leaves nothing behind.

The name is relative to the folder of the tab you type the command in, and it can include spaces without quotes. If another tab has already created a file with that name by the time you save, yours is saved under the next free name, such as `todo-2.md`, instead of replacing it. You can also create a file with the **New file** button in the file navigator.

See [Saving](/user-documentation/tab-types/editor#saving) for how the first save works, and [Creating files and directories](/user-documentation/tab-types/file-navigator#creating-files-and-directories) for doing it in the navigator.

## Drop in a list of files

You can add file names to what you're writing without typing them. Select some files in the file navigator, then drag them into the editor. Their names go in at your cursor, one on each line. It's a quick way to list the files for a task, or to tell an agent which ones to look at.

To select several files, click the first, then hold `Shift` and click the last. Hold `Cmd` instead to pick them one by one. Each name includes the folders it's in, such as `src/cart.ts`, starting from the folder the navigator shows. The names land where your cursor was, not where you let go of the mouse, and you can carry on typing right after them. The files themselves don't move, and one `Cmd+Z` takes the whole list out again.

See [Moving files by drag-and-drop](/user-documentation/tab-types/file-navigator#moving-files-by-drag-and-drop) for the other places you can drop files, and [Selecting more than one row](/user-documentation/tab-types/file-navigator#selecting-more-than-one-row) for more ways to select them.

## See changes made by other tools

The editor keeps up with the file on disk. If an agent, a command, or another program changes a file you have open, the new text appears by itself. You can keep a file in view and watch an agent work on it.

Your own typing is always safe. If you have unsaved changes when the file changes on disk, the editor leaves them alone. The next time you save, it asks whether to overwrite the other version. Choose **Cancel** to keep your text in the editor without saving it, for example while you copy out what you need.

See [When the file changes outside the editor](/user-documentation/tab-types/editor#when-the-file-changes-outside-the-editor) for how changes from two sides are handled.

## Ask for a change in plain words

You can ask an AI assistant to make an edit for you. On an empty line, type `>`, then `assistant` and what you want:

```
> assistant fix the grammar
```

The suggested edit appears in the file, with the old text struck through and the new text below it. Click the thumbs up to accept it or the thumbs down to turn it down.

The assistant reads the whole file, including changes you haven't saved, and can suggest edits anywhere in it. When it suggests several, you decide on each one separately, and you can't type in the file until you've dealt with them all. An accepted edit isn't saved until you save it, and `Cmd+Z` takes it back. Your request never becomes part of the file. The assistant uses the AI model set for the **ask** role, which you can change in the [Roles tab](/user-documentation/tab-types/roles).

See [Asking a persona for a change](/user-documentation/in-depth/editor-persona-query) for longer requests, reviewing several edits, and what the assistant remembers.

## Rename a file from its tab

Double-click the file's name on its tab, type a new one, and press `Enter`. The file itself is renamed, not just the tab.

You can keep working straight through a rename. Unsaved changes, your place in the file, and your undo history all stay as they were. A rename never replaces another file. If the name is taken, you get a notification and nothing changes. It can't move the file to another folder either.

See [Renaming a tab renames the file](/user-documentation/tab-types/editor#renaming-a-tab-renames-the-file) for the rules on names.

## Close without losing work

<img class="agent-float" src="/agents/malik-south.png" alt="" />

If you close a tab with unsaved changes, Janissary asks what to do with them. You can save them, throw them away, or cancel and keep editing.

You can answer from the keyboard: `y` saves and closes, `n` closes without saving, and `Escape` takes you back to the file. If you choose to save and the save fails, the tab stays open with your changes still in it.

See [Closing with unsaved changes](/user-documentation/tab-types/editor#closing-with-unsaved-changes) for the details.

## Learn more

- [Editor](/user-documentation/tab-types/editor): every shortcut, rule, and exception in the editor.
- [Opening files and pages](/user-documentation/command-bar/opening-files): everything `open` and `edit` can do, with each supported file type.
