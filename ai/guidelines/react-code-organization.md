# React code organization

Use these rules under `web/src/`. Surface conflicts for a design decision. The [file-size rule](code-guidelines.md#file-size) and [direct-import rule](imports-and-barrel-files.md) also apply.

## 1. Organize by feature, not by file type

Place each feature's components, hooks, pure modules, types, and tests together in a product-named directory such as `editor/` or `file-navigator/`. Keep small feature directories flat. Add subdirectories when file count makes a feature hard to scan. Never put a feature-owned file in a type-named bucket such as `components/`, `hooks/`, or `utils/`, and create only subdirectories the feature uses.

## 2. Colocate; promote to shared only on the second consumer

Keep a helper used by one component beside that component. Move code to shared only when a second feature actually needs it and the shared module can remain independent of all features. If sharing would require a feature-specific branch or flag, keep separate helpers. Move the file and update importers in the same change. Leave no copy or re-export at the old path.

## 3. Dependencies flow one way: shared → feature → app

| Layer | Imports within the app |
| --- | --- |
| Generic UI primitives, framework-free utilities, wire types, and cross-cutting hooks in shared | Shared only |
| Feature | Its own files and shared |
| App shell (routing, layout, providers, composition) | Features and shared |

Never import across features or into the app shell from a lower layer. Move genuinely shared code to shared, coordinate in the app shell, or merge the features. Maintain a lint zone for each layer and feature directory in the [ESLint import boundary configuration](../../eslint.client-feature-zones.mjs).

## 4. The feature boundary is the directory, not an index file

Follow the [direct-import rule](imports-and-barrel-files.md) inside and outside features. Name intended entry points by purpose, such as the top-level component or the feature's hook.

## 5. Components render; they do not decide

A presentational component renders props and calls callbacks. Give it only the data it renders and the callbacks it invokes. Keep data fetching, protocol access, global state reads, service instances, and whole application state objects out of it. If the prop list grows unwieldy, check whether the component needs splitting.

A feature component composes views, calls hooks, and wires intents. Move data shaping, business rules, protocol calls, and persistence to hooks or plain modules. Keep decisions out of JSX, especially any rule that needs its own unit test. Use one component per file, named for what it renders. Extract a subcomponent or hook when the file approaches the [line limit](code-guidelines.md#file-size).

## 6. Hooks are the seam between logic and view

Use `use*` only for functions that call a React hook. Give each hook one purpose and name it, such as `useTranscriptScroll`. Generic lifecycle wrappers such as `useMount` and `useUpdateEffect` can hide dependencies from the linter. Keep them out of new code. A hook manages reactive state, subscriptions, and effect cleanup, then returns a small result that expresses its purpose. Keep sorting, formatting, parsing, and matching in plain functions that can run conditionally and be tested independently. Use a plain event handler for an effect that needs no subscription or lifecycle.

Two hook calls have independent state. Lift shared state to a common owner or provide it through context. Extract a hook when logic repeats, an effect obscures the component, or the name clarifies the intent. A couple of duplicated lines can stay local.

## 7. Service classes are framework-free and injected

Keep React imports, hooks, JSX, component dependencies, and render timing assumptions out of services. Separate pure parsing, validation, and computation from socket, storage, timer, and DOM effects. Use a class for per-instance state and lifecycle. Use plain functions for stateless logic.

Create each service instance once at the app boundary. Inject it through props for narrow reach or through a context provider for wide reach. Forbid component construction of services and direct imports of service singletons so tests can substitute instances. Prefer subscriptions that return unsubscribe functions over polling. Pair acquisition and teardown in one `dispose()`. The owning hook bridges notifications into React state and disposes the service in its effect cleanup. Use the [shared wire contract](architecture-principles.md) §7 for service inputs and outputs.

## 8. The four layers, and what each may know

| Layer | Contains | May import |
| --- | --- | --- |
| Pure module | Parsing, formatting, matching, reducers | Pure modules |
| Service | Protocol clients, sessions, caches, lifecycle | Pure modules |
| Hook | React state, effects, subscriptions | Services, pure modules |
| Component | Markup, event wiring | Hooks, other components, pure modules |

Keep service access behind hooks. Colocate tests and follow [Testing practices](testing-practices.md#writing-and-placing-tests) for each layer.

## Applying this

For a new feature, default to a feature directory with plain modules for pure logic, a service for stateful work, a named hook, and thin components. Keep additions and cohesive extractions inside the feature directory. If a change appears to need a sibling import, resolve which layer should own that work under §3 before adding it. Surface any request that requires a cross-feature import or business logic in a component.
