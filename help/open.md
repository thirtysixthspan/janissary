### open

Open files in the application or show web pages in an embedded tab. Use `open external` to hand a file to its configured or default viewer, or a web address to the system browser.

**Usage**

`open <path>`

`open <url>`

`open page <address>`

`open page <path>`

`open external <path>`

`open external <url>`

`open external page <address>`

**Use cases**

- Open one or more project files, including supported wildcards.
- View a web page inside the application, including a bare address with `page`.
- View a local HTML file rendered as a page with `page`.
- Hand a file or web address to its configured or default external viewer.

The `external` and `page` keywords work in either order. `open` only handles known file types, so a file with no extension reports `No opener for "(none)" files.` when you open it in the app; use `edit <path>` to open it as text. `open external <path>` hands the file to your operating system instead. A terminal recording (`.cast`) opens in the recording player; it has no external viewer, so `open external` refuses it with `A terminal recording has no external viewer.` If nothing can open an external file, the message names the viewer, such as `No PDF viewer available. The file is at <file>`.

**Examples**

- `open README.md` opens the project readme.
- `open shop.sqlite` opens the database in the SQL tab. `.sqlite3` and `.db` also open there.
- `open $root/README.md` opens the same file by its project-root path. A path can also start with `~` for your home directory.
- `open https://example.com` opens a web page in the application.
- `open page example.com` opens the bare address in the application with `https://` assumed.
- `open page reports/coverage.html` shows the local file rendered in a page tab. Scripts in the file do not run, and files beside it, such as a separate stylesheet, are not loaded.
- `open external README.md` hands the file to its external viewer.
- `open external page example.com` hands the web address to the system browser.
