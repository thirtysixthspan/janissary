# Open SQLite files in the SQL tab

**Complexity: 6/10** — 14 existing modules, 8 requirements, and 11 test scenarios (p=6.14).

## Goal

Make an existing SQLite database reachable directly from `open` and the file navigator. All in-app SQLite routes should lead to the database browser for that path.

## Requirements

1. “default action on opening sqlite files from the open command” opens a local database in the SQL tab.
2. “from the file navigator open […] context menu” opens the right-clicked database in the SQL tab.
3. “from the file navigator […] edit context menu” opens the right-clicked database in the SQL tab.
4. “add open with option for sqlite files to open the file in the sqlite tab” adds the SQL opener to the chooser.
5. “also add a context” adds **Open in SQL tab** to the menu for a single SQLite row or a selection of SQLite files.
6. **Edit as text** in the chooser explicitly opens the text editor, including for selected files with their own edit action.
7. Opening the same resolved database path through another route focuses its existing SQL tab.
8. Remote navigator opens of SQLite databases explain that the browser requires a local database file.

## Design decisions

- The SQL plugin claims `.sqlite`, `.sqlite3`, and `.db` by extension. This uses the bundled opener registry and assumption 1.
- The SQL plugin uses its inline presentation for ordinary edits and the existing OS handoff for external opens.
- The navigator uses the existing selection contribution for the direct SQL action. The SQL declaration opts into single-file menus, and an all-SQLite selection opens each file in selection order.
- The chooser sends an explicit plain-text edit request so its text option retains its advertised behavior when a plugin owns ordinary edit.
- The SQL opener checks the originating navigator for a remote workspace based on assumption 2.

## Preserved behavior

1. `sql database shop` opens a named database under its registry ID and does not resolve that name as a filesystem path. Covered by `opens a database tab under the connection id, reads its schema, and issues one request`.
2. Audio selections offer **Add to playlist** for files owned by the audio plugin and do not offer the action for mixed file types. Covered by `offers nothing for a selection that mixes two plugins' file types`.
3. The navigator ignores a reply for an older menu and does not insert its action into the current one. Covered by `ignores an older reply that resolves after the current query`.

## Assumptions

1. `product/specs/sql-database.md:34` names `.db` as an extension a SQLite file can have. The extension claims are case-insensitive like other bundled openers.
2. `src/file-navigator/manager/files.ts:27` uses `materializeRemoteFile` to open a remote file from cached local content. SQL writes need to reach the actual database and its journal.

## Existing functionality

1. `src/plugins/sql/activate.ts:86` provides `openExistingFile` for path-backed SQL tabs.
2. `src/plugins/pdf/manifest.ts:19` uses `editsOwnFiles` for an opener that handles regular file edits.
3. `src/file-navigator/openers-for-row.ts:26` builds the forced chooser from the registered opener and fallback choices.
4. `src/file-navigator/selection-action.ts:55` resolves a contributed action from the files' common opener.
5. `src/open/file-manager.ts:82` applies the normal plain-text editor and sync behavior.

## Implementation steps

1. Declare the SQL extensions and edit ownership in `src/plugins/sql/manifest.ts`. In `src/plugins/sql/activate.ts`, use one local file opener for inline and edit, share the existing path-backed tab workflow, and reuse the standard external handoff. Reject remote navigator copies with a notification. Run `$janissary/scripts/run.mjs check-diff`.
2. Add an explicit plain-text chooser command in `src/protocol/file-navigator.ts` and validate it in `src/client-params/file-navigator.ts`. Use it in `src/file-navigator/openers-for-row.ts`, route it through `src/file-navigator/manager/files.ts` and the existing text editor logic in `src/open/file-manager.ts`, and retain selection-wide chooser behavior in `web/src/file-navigator/useFileNavigatorOpener.ts`. Run `$janissary/scripts/run.mjs check-diff`.
3. Allow `TabPluginSelectionAction` in `src/plugins/api.ts` to opt into single-file menus. In `src/file-navigator/selection-action.ts`, enforce the declaration for single-file offers. Exclude remote trees in `src/controller/file/navigator-selection.ts`. Add the SQL selection handler to its activation and declare the action in its manifest. In `FileNavigatorRows`, `useSelectionAction`, and `FileNavigatorTab`, query for the clicked file or current selection and retain the offered paths through activation. Run `$janissary/scripts/run.mjs check-diff`.
4. Update the `open`, `file-navigator-tab`, `sql-database`, and tab plugin specs along with the existing `open`, `edit`, and `sql` help and the corresponding public guides. Run `$janissary/scripts/run.mjs check-diff`.

## UI design

1. The navigator's **Open** and **Edit** entries open or focus the existing SQL tab for a SQLite row.
2. **Open with** puts **Open as sql** first. The explicit text and external actions follow it.
3. The navigator row menu offers **Open in SQL tab** between the opening and copy groups for eligible local files.
4. The notifications feed reports when a remote SQLite file needs to be opened locally.

## Tests

- In `src/open/file-manager.test.ts` and `src/file-navigator/openers-for-row.test.ts`, cover case-insensitive SQLite dispatch for `open` and `edit`, and verify the forced chooser choices (requirements 1–4 and 6).
- In `src/plugins/sql/activate.test.ts`, cover shared path identity and reopening, remote refusal, missing paths, and the context action opening the selected paths (requirements 5, 7, and 8).
- In `src/file-navigator/selection-action.test.ts` and `web/src/file-navigator/useSelectionAction.test.ts`, cover the single SQLite offer and dispatch, along with multi-file audio and stale responses (requirement 5).
- In `src/file-navigator/manager/files.test.ts`, cover routing the chooser's explicit text action to the plain-text editor (requirement 6).

## Out of scope

SQLite support for live remote databases and detection by file contents. `sql file <path>` remains the path for databases with other extensions.

## Verification

Run `$janissary/scripts/run.mjs check-diff`. In a test project with a database named `demo.sqlite` containing a table named `notes`, run `open demo.sqlite`. Confirm the SQL tab shows `notes`, then run `files left` from the shell tab. Select the shell tab before each action so you can see whether the SQL tab takes focus. Right-click `demo.sqlite` and try **Open**, **Edit**, **Open with** → **Open as sql**, and **Open in SQL tab**. Each action should focus the same SQL tab with the same table. A new editor, a duplicate SQL tab, or a missing menu action indicates a failure.
