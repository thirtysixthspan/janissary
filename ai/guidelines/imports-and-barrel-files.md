# Imports and barrel files

Import each symbol from the file that defines it. When moving a symbol, update its importers in the same change and leave no forwarding re-export. Under `src/`, write relative NodeNext imports with `.js` for TypeScript source and `.json` for JSON. Forbid `.ts` and `.tsx` specifiers. Under `web/src/`, use extensionless TypeScript imports and retain stylesheet extensions.

A namespace is a directory of directly imported files, such as `./acp/loop.js`. Never add a barrel, meaning an `index.ts` or other module whose only job is to re-export symbols. The [namespacing task](../tasks/hygiene/improve-namespacing.md) may move an existing entry file such as `src/acp.ts` into its namespace directory as `index.ts`. It never invents an entry point.

## The one legitimate exception: a package's public API

A published library may expose one deliberate entry point via `exports` or `main`. This application has three [ESLint re-export exceptions](../../eslint.config.mjs):

- `src/protocol.ts` exposes the shared wire contract, including types defined beside their server-side owners. Clients import through `@shared/protocol` to stay independent of server file layout. Server code imports a wire type from its defining file where possible. See [Architecture principles](architecture-principles.md) §7.
- `src/plugins/api/index.ts` exposes the published tab-plugin contract.
- `src/plugins/fixture-v1/activate.ts` is frozen for compatibility. Leave it unchanged.

ESLint rejects `export … from` and `export *` in other TypeScript files under `src/`.

## Runtime import cycles

Keep static relative imports and re-exports acyclic. The server test in `scripts/import-cycles.test.mjs` checks both source trees and reports each group of mutually dependent modules. Run `npm run test:server -- scripts/import-cycles.test.mjs` to check a change. Type-only references, dynamic imports and aliases fall outside this check.
