### edit

Open a file in the editor, optionally at a line. If no exact file exists, a bare existing project runscript name opens that runscript instead.

**Usage**

`edit <file>[:line]`

**Use cases**

- Read or change a project file.
- Open a runscript for editing by its name.

**Examples**

- `edit src/main.ts` opens a file in the editor.
- `edit shop.sqlite` opens the database in the SQL tab. `.sqlite3` and `.db` also open there.
- `edit $root/src/main.ts` opens a file by its project-root path. A path can also start with `~` for your home directory, as in `edit ~/notes.txt`.
- `edit src/main.ts:42` opens the file at line 42. If the file is already open, its tab takes focus and the cursor moves to the start of that line, every time you run it.
- `edit` with no file prints `Usage: edit <file>`.

The editor holds the whole file in memory and refuses a file over 16 MB: `edit: <file> is <size> — too large to edit in-app (limit 16 MB).` It accepts text only, refusing files that are not valid UTF-8 or that contain NUL bytes. That check runs again each time the editor loads a file, so a file that has become invalid since its tab opened is refused too, however you opened the editor.
