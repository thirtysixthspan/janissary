### create

Make an empty project runscript and open it in an editor. An existing runscript opens as it is and is never overwritten.

**Usage**

`create script <name>`

**Use cases**

- Start a new runscript without creating its file by hand.
- Open an existing runscript in an editor with the same command.

**Examples**

- `create script deploy` creates `.janissary/scripts/deploy.rs` if needed and opens it.
- `create script test-suite` creates or opens the `test-suite` runscript.

The command words ignore case, so `CREATE script deploy` works. A word that only starts with `create`, such as `created`, does not match. The name does not ignore case: it must use lowercase words separated by single hyphens.

Anything else prints `Usage: create script <name>`. An invalid name prints `Invalid runscript name "<name>". Use lowercase words separated by single hyphens.` If a runscript with that name already exists, Janissary prints `Runscript "<name>" already exists.` and opens it as it is.

`Could not create runscript "<name>".` means the file could not be created safely. That includes a symlinked or non-directory `.janissary` or `.janissary/scripts`, and a symlinked or non-regular target file.
