// The plugin architecture's import boundaries, as lint rules.
//
// Six layers, each with its own rule because each has a different neighbour it must not reach: a
// concrete tab plugin (server and client), the host's plugin infrastructure, core, a concrete editor
// plugin, the client plugin host, and a concrete overlay plugin. Together they enforce the two
// architectural promises `ai/guidelines/plugins.md` makes — plugins depend only on a published
// contract, and concrete behavior is reachable only through a lazy loader map, never a static import
// that would drag it into startup or the client entry chunk.
//
// Every block below is exercised by `src/eslint-plugin-boundaries.test.ts`, with a rejected and an
// allowed case each: a regex that stops matching disables its rule silently, and the first symptom
// would otherwise be a plugin's chunk folded into the entry bundle.
//
// A note on `import()`: `no-restricted-imports` inspects static import declarations only, so the
// literal `import('./video/activate.js')` in `loaders.ts` and `import('./video/index')` in
// `registry.tsx` are deliberately untouched by the rules below. That is the whole point — those two
// maps are the only sanctioned way in, and everything else is closed.
const serverPluginImports = {
  regex: String.raw`^\.\./(?!(?:api/index\.js|files\.js|\.\./openers/(?:web-target|numbered-sibling)\.js|\.\./error-text\.js|\.\./shared/application-commands\.js|\.\./search/(?:compile-matcher|filter-paths|matching-worker|matcher-worker-protocol|search-files|types)\.js)$)`,
  message: 'Server tab plugins must use src/plugins/api/index.ts capabilities instead of host internals.',
};

const hostPluginImports = {
  regex: String.raw`^\./(?!api/)[^/]+/(?!manifest\.js$)|^\.\./(?:[^/]+/activate|commands/topic|connections/topic(?:-actions|-rows)?)\.js$`,
  message: 'Host plugin infrastructure may statically import only a plugin manifest; behavior loads through src/plugins/loaders.ts.',
};

// The host modules behind the connections topic. `runtime` matches what each one may import as a value,
// and `types` lists what it may import only as a type.
const connectionsTopicModules = [
  {
    file: 'topic.ts',
    runtime: String.raw`\.\./\.\./bus|\./topic-(?:actions|rows)`,
    types: ['../../managers.js', '../api/topics-connections.js'],
  },
  {
    file: 'topic-actions.ts',
    runtime: String.raw`\.\./\.\./(?:acp-records/model|connection/list|controller/connection-records)|\./topic-rows`,
    types: ['../../managers.js', '../../protocol/connections.js', '../api/topics-connections.js'],
  },
  {
    file: 'topic-rows.ts',
    runtime: String.raw`\.\./\.\./(?:connection/catalog|acp/role|remote/address)`,
    types: [
      '../../managers.js', '../../connection/types.js', '../../protocol/connections.js',
      '../../protocol/tab.js', '../../tab/types.js',
    ],
  },
];

export const pluginBoundaries = [
  // Concrete plugin implementations receive only their public host API, their own files, and
  // external/Node modules. The documented host utilities are pure functions with a caller on each
  // side of the boundary: the file operations every file-backed plugin composes out of the capability
  // primitives — external open and size lookup — the web-target normalizer that core's profile
  // relaunch and the page plugin must agree on to the character, the numbered-sibling writer used by
  // the video plugin for captured frames, and the caught-error text formatter shared by server and
  // client call sites. Search's pure
  // matcher, worker, and path-filter modules also live in core so remote filesystem operations and
  // the search plugin apply the same rules without the host importing plugin behavior.
  // The size formatter is deliberately absent: it reaches a plugin through `files.js`, so a plugin
  // spelling out its own stat-and-format block again would be caught here.
  {
    files: ['src/plugins/*/**/*.ts', 'src/plugins/*/*.ts'],
    ignores: ['src/plugins/api/**', '**/*.test.ts', '**/*.test.tsx'],
    rules: {
      'no-restricted-imports': ['error', { patterns: [serverPluginImports] }],
    },
  },
  // The commands topic belongs to the host. Its neighbours still use the published capabilities,
  // even though a sibling import would otherwise let them reach the adapter directly.
  {
    files: ['src/plugins/commands/*.ts'],
    ignores: ['**/*.test.ts'],
    rules: {
      'no-restricted-imports': ['error', {
        patterns: [serverPluginImports],
        paths: [{ name: './topic.js', message: serverPluginImports.message }],
      }],
    },
  },
  {
    files: ['src/plugins/commands/topic.ts'],
    rules: {
      'no-restricted-imports': ['error', {
        patterns: [{
          regex: String.raw`^(?!(?:\.\./\.\./(?:managers|bus|application-commands)\.js|\.\./api/topics-commands\.js)$)`,
          caseSensitive: true,
          message: 'The commands topic adapter may import only its host dependencies and topic types.',
        }],
        paths: ['../../managers.js', '../../bus.js', '../api/topics-commands.js'].map((name) => ({
          name,
          allowTypeImports: true,
          message: 'The commands topic adapter must use a type-only import here.',
        })),
      }],
    },
  },
  // The connections topic is split across three host modules, under the same rule as the commands
  // topic: the tab beside them reaches none of them, and each one reaches only what it needs.
  {
    files: ['src/plugins/connections/*.ts'],
    ignores: ['**/*.test.ts'],
    rules: {
      'no-restricted-imports': ['error', {
        patterns: [serverPluginImports],
        paths: ['./topic.js', './topic-actions.js', './topic-rows.js'].map((name) => ({
          name,
          message: serverPluginImports.message,
        })),
      }],
    },
  },
  ...connectionsTopicModules.map(({ file, runtime, types }) => ({
    files: [`src/plugins/connections/${file}`],
    rules: {
      'no-restricted-imports': ['error', {
        patterns: [{
          regex: String.raw`^(?!(?:${runtime})\.js$)(?!(?:${types.map((name) => name.replaceAll('.', String.raw`\.`)).join('|')})$)`,
          caseSensitive: true,
          message: 'The connections topic adapter may import only its host dependencies and topic types.',
        }],
        paths: types.map((name) => ({
          name,
          allowTypeImports: true,
          message: 'The connections topic adapter must use a type-only import here.',
        })),
      }],
    },
  })),
  // `../shared.css` is the one other thing a client plugin may reach for: the stylesheet holding the
  // rules more than one plugin renders and no host component does. It is part of the plugin layer,
  // not host internals, and it carries no behavior — a stylesheet cannot reach back into the host.
  // Each plugin loads it from its own entry so the shared plugin look stays inside the lazy chunk.
  {
    files: ['web/src/plugins/*/**/*.ts', 'web/src/plugins/*/**/*.tsx', 'web/src/plugins/*/*.ts', 'web/src/plugins/*/*.tsx'],
    ignores: ['**/*.test.ts', '**/*.test.tsx'],
    rules: {
      'no-restricted-imports': ['error', {
        patterns: [{
          regex: String.raw`^(?:\.\./(?!(?:api|shared\.css)$)|@shared/(?!(?:error-text|plugins/[^/]+/shared)$))`,
          message: 'Client tab plugins must use their client API, an import-free shared contract, and the shared plugin stylesheet.',
        }],
      }],
    },
  },
  // The host's own plugin infrastructure. It is exempt from the core rule below because it composes
  // manifests and loader maps, which would otherwise trip it — but that exemption must not become a
  // hole: a static import of behavior here defeats the lazy loader map exactly as it would in core.
  // The API directory belongs to the host. Of the concrete plugin modules, only a manifest
  // may be reached directly. The API sits one level deeper than the rest of the host.
  {
    files: ['src/plugins/*.ts', 'src/plugins/api/*.ts'],
    ignores: ['**/*.test.ts'],
    rules: {
      'no-restricted-imports': ['error', { patterns: [hostPluginImports] }],
    },
  },
  {
    files: ['src/plugins/topics.ts'],
    rules: {
      'no-restricted-imports': ['error', {
        patterns: [{
          ...hostPluginImports,
          regex: String.raw`^(?!\./(?:commands|connections)/topic\.js$)(?:${hostPluginImports.regex})`,
        }],
      }],
    },
  },
  // Core may know manifests and host infrastructure, but concrete behavior enters only through
  // the literal lazy loader maps. This keeps behavior out of startup and the client entry chunk.
  {
    files: ['src/**/*.ts', 'src/**/*.tsx'],
    ignores: ['src/plugins/**'],
    rules: {
      'no-restricted-imports': ['error', {
        patterns: [{
          regex: String.raw`plugins/[^/]+/activate\.js$`,
          message: 'Load concrete server plugin behavior through src/plugins/loaders.ts.',
        }],
      }],
    },
  },
  {
    files: ['web/src/**/*.ts', 'web/src/**/*.tsx'],
    ignores: ['web/src/plugins/**'],
    rules: {
      'no-restricted-imports': ['error', {
        patterns: [{
          regex: 'plugins/[^/]+/index$',
          message: 'Load concrete client plugins through web/src/plugins/registry.tsx.',
        }],
      }],
    },
  },
  // The editor-plugin layer, which copies the tab-plugin architecture — a versioned api module, a
  // static declaration table, lazy loaders, per-plugin failure isolation — and needs the same
  // boundary to make "plugins depend only on a published contract" hold by construction. `../api` is
  // the whole surface: the buffer helpers a plugin composes with (selection bounds, text extraction,
  // word ranges, offset conversion) are published there rather than reached for in the editor's own
  // model and offset modules. Tests are exempt as they are for the two rules above — a plugin's test
  // legitimately drives `applyPluginResult` against a real `EditorState`.
  {
    files: ['web/src/editor/plugins/*/**/*.ts', 'web/src/editor/plugins/*/**/*.tsx'],
    ignores: ['**/*.test.ts', '**/*.test.tsx'],
    rules: {
      'no-restricted-imports': ['error', {
        patterns: [{
          regex: String.raw`^\.\./(?!api$)`,
          message: 'Editor plugins must use web/src/editor/plugins/api.ts instead of the editor\'s internals.',
        }],
      }],
    },
  },
  // The client plugin host itself. It is reachable from the entry bundle, so a runtime import of any
  // plugin's shared contract would ship that plugin's guards eagerly and defeat the lazy chunk.
  // Type-only imports are fine — they are erased before the bundler ever sees them. The second
  // pattern is the same guard for a plugin's own entry: `registry.tsx` reaches one only through a
  // literal `import()`, and a static import there would fold the whole plugin into the entry bundle.
  {
    files: ['web/src/plugins/*.ts', 'web/src/plugins/*.tsx'],
    ignores: ['**/*.test.ts', '**/*.test.tsx'],
    rules: {
      'no-restricted-imports': ['error', {
        patterns: [{
          regex: '^@shared/plugins/',
          allowTypeImports: true,
          message: 'The client plugin host must not pull a plugin shared contract into the entry bundle.',
        }, {
          regex: String.raw`^\./[^/]+/`,
          message: 'The client plugin host must reach a plugin entry only through the literal import() in registry.tsx.',
        }],
      }],
    },
  },
  // A concrete overlay plugin: the popup that floats above the command line. Its whole vocabulary is
  // `api.ts` — a declaration, a chord, a command word, and one paste capability — plus two things it
  // cannot do without: the capture seam every copy in the application already publishes to, which is
  // the plugin's data source, and its own files. Reaching for the pickers, the context menu, the
  // command bar, or the window key handler would be a plugin reimplementing host plumbing, and every
  // one of those is reachable the supported way instead.
  {
    files: ['web/src/overlay-plugins/*/**/*.ts', 'web/src/overlay-plugins/*/**/*.tsx'],
    ignores: ['**/*.test.ts', '**/*.test.tsx'],
    rules: {
      'no-restricted-imports': ['error', {
        patterns: [{
          regex: String.raw`^\.\.(?!(?:/\.\./shared/clipboard-captures|/api)$)`,
          message: 'Overlay plugins must use web/src/overlay-plugins/api.ts capabilities instead of host internals.',
        }],
      }],
    },
  },
];
