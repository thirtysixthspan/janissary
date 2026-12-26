# janus init installs known-models.json

**Complexity: 2/10** — ~8 added lines, 1 file, 3 requirements (p=3.84)

## Goal

A project can replace the bundled model catalog with `.janissary/known-models.json`, but a user has to write that file from scratch or wait for a delete or refresh in the models tab to create it. `janus init` should install it, so a new project has its catalog on disk, ready to edit. The scope is the init command, its spec, and the public pages that describe the file.

## Requirements

1. When `.janissary/known-models.json` does not exist, `janus init` creates it. ("janus init should install .janissary/known-models.json")
2. The installed file loads as the project's catalog and lists the same models, with the same flags, as the bundled one.
3. When the file exists, `janus init` leaves it byte for byte as it was, even when its content is not a valid catalog.

## Design decisions

- An existing file is kept without a question, as `launcher.json` is. The request asks for a question only for `config.json`, and deletions and refreshes from the models tab live in this file.
- The content is the bundled catalog passed through the encoder the models tab uses, so the file has the format later writes produce.
- The file stays ignored by the rules init adds to `.gitignore`, so the commit offer does not list it. It joins the list of init files so that a project that tracks it is still handled correctly.
- An installed catalog replaces the bundled one, so models added by a later Janissary release do not reach the project until a refresh. That follows from the request, and the setup page says so.

## Preserved behavior

1. A project without the file must still use the bundled catalog. Pinned by `uses the bundled catalog when no override exists` in `src/models/catalog-file.test.ts`.
2. A second `janus init` must not overwrite a user's `launcher.json`. Pinned by `seeds launcher defaults once and preserves a launcher file on later init` in `src/project/init.test.ts`.

## Assumptions

1. `src/models/catalog-file.ts` `export function readCatalog` treats a valid project file as a wholesale replacement of the bundled catalog.

## Existing functionality

1. `src/project/init.ts` `function stateFiles()` lists the `.janissary/` files that init writes once and never overwrites.
2. `src/models/catalog-file.ts` `export const BUNDLED_MODEL_CATALOG` and `export function encodeModelCatalog` supply the content.

## Implementation steps

In `src/project/init.ts`, add `known-models.json` to `stateFiles()` with the encoded bundled catalog, add its path to `initFilePaths()`, and update the comments that name the seeded files. Run `$janissary/scripts/run.mjs check-diff`.

Update `product/specs/cli.md`, `product/specs/models-tab.md`, and the setup and models pages in `documentation/user-documentation/`. Run `$janissary/scripts/run.mjs check-diff`.

## Tests

`src/project/init.test.ts`:

- A fresh init installs a file that `readCatalog` accepts as the project's override and that equals the bundled catalog (requirements 1, 2).
- An existing file with invalid content is unchanged after init (requirement 3).

## Out of scope

- Merging new bundled models into an existing file, and fetching current models during init.

## Verification

Run `$janissary/scripts/run.mjs check-diff`. Then run `janus init` in a scratch directory, delete one model from `.janissary/known-models.json`, and run init again. The file exists after the first run, and the deletion survives the second. A missing file or a restored model is a failure.
