// The import boundaries of concrete server tab plugins, and of the host modules that live in a
// plugin's directory or in a directory of their own. `eslint.plugin-boundaries.mjs` places these
// blocks first and explains the whole set. For one rule, the last block matching a file wins, so a
// narrower block follows a wider one.
const serverPluginImports = {
  regex: String.raw`^\.\./(?!(?:api/index\.js|files\.js|\.\./openers/(?:web-target|numbered-sibling)\.js|\.\./error-text\.js|\.\./shared/application-commands\.js|\.\./search/(?:compile-matcher|filter-paths|matching-worker|matcher-worker-protocol|search-files|types)\.js)$)`,
  message: 'Server tab plugins must use src/plugins/api/index.ts capabilities instead of host internals.',
};

// The directories under `src/plugins/` that group host modules and hold no concrete plugin. Their
// modules keep the access of a host module directly under `src/plugins/`, and no concrete plugin can
// reach them. `api/` is a host directory too, but it is the published contract and has its own rules.
export const hostDirectories = ['host', 'launch', 'origin', 'remote'];
const hostDirectoryFiles = hostDirectories.map((name) => `src/plugins/${name}/*.ts`);
const nestedHostFiles = ['src/plugins/api/topics/*.ts', 'src/plugins/launch/tab/*.ts'];

// The path back to the host depends on the directory depth. Beyond it, only manifests
// are public to the host, and the directories it owns keep access to one another.
function hostDirectoryRule(files, hostPath) {
  return {
    files,
    ignores: ['**/*.test.ts'],
    rules: {
      'no-restricted-imports': ['error', {
        patterns: [{
          regex: String.raw`^${hostPath}(?!(?:\.\.|api|${hostDirectories.join('|')})/)[^/]+/(?!manifest\.js$)`,
          message: 'A host directory may statically import only a plugin manifest; behavior loads through src/plugins/loaders.ts.',
        }],
      }],
    },
  };
}

// The host modules behind the connections topic. `runtime` matches what each one may import as a value,
// and `types` lists what it may import only as a type.
const connectionsTopicModules = [
  {
    file: 'topic.ts',
    runtime: String.raw`\.\./\.\./bus|\./topic-(?:actions|rows)`,
    types: ['../../managers.js', '../api/topics/connections.js'],
  },
  {
    file: 'topic-actions.ts',
    runtime: String.raw`\.\./\.\./(?:acp-records/model|connection/list|controller/connection-records)|\./topic-rows`,
    types: ['../../managers.js', '../../protocol/connections.js', '../api/topics/connections.js'],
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

export const serverPluginBoundaries = [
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
    ignores: ['src/plugins/api/**', ...hostDirectoryFiles, ...nestedHostFiles, '**/*.test.ts', '**/*.test.tsx'],
    rules: {
      'no-restricted-imports': ['error', { patterns: [serverPluginImports] }],
    },
  },
  hostDirectoryRule(hostDirectoryFiles, String.raw`\.\./`),
  hostDirectoryRule(nestedHostFiles, String.raw`\.\./\.\./`),
  // The commands and models topics belong to the host. Their neighbours still use the published
  // capabilities, even though a sibling import would otherwise let them reach the adapter directly.
  {
    files: ['src/plugins/commands/*.ts', 'src/plugins/models/*.ts'],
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
          regex: String.raw`^(?!(?:\.\./\.\./(?:managers|bus|application-commands)\.js|\.\./api/topics/commands\.js)$)`,
          caseSensitive: true,
          message: 'The commands topic adapter may import only its host dependencies and topic types.',
        }],
        paths: ['../../managers.js', '../../bus.js', '../api/topics/commands.js'].map((name) => ({
          name,
          allowTypeImports: true,
          message: 'The commands topic adapter must use a type-only import here.',
        })),
      }],
    },
  },
  {
    files: ['src/plugins/models/topic.ts'],
    rules: {
      'no-restricted-imports': ['error', {
        patterns: [{
          regex: String.raw`^(?!(?:\.\./\.\./(?:managers|bus)\.js|\.\./api/topics/models\.js)$)`,
          caseSensitive: true,
          message: 'The models topic adapter may import only its host dependencies and topic types.',
        }],
        paths: ['../../managers.js', '../api/topics/models.js'].map((name) => ({
          name,
          allowTypeImports: true,
          message: 'The models topic adapter must use a type-only import here.',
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
  // The hosts tab keeps its ssh config exchange one directory deeper, where `../` is still its own
  // plugin and `../../` is the host. The exchange reaches its plugin's own files, the published API,
  // the shared file operations, and the shared caught-error formatter.
  {
    files: ['src/plugins/hosts/ssh/*.ts'],
    ignores: ['**/*.test.ts'],
    rules: {
      'no-restricted-imports': ['error', {
        patterns: [{
          ...serverPluginImports,
          regex: String.raw`^\.\./(?!(?:(?:[\w-]+/)*[\w-]+|\.\./(?:api/index|files|\.\./error-text))\.js$)`,
          caseSensitive: true,
        }],
      }],
    },
  },
  // The search tab keeps its scope decision one directory deeper, under the same rule as the ssh
  // exchange. Beyond its plugin's own files it reaches only the published API and, as a type, the
  // shared search request.
  {
    files: ['src/plugins/search/scope/*.ts'],
    ignores: ['**/*.test.ts'],
    rules: {
      'no-restricted-imports': ['error', {
        patterns: [{
          ...serverPluginImports,
          regex: String.raw`^\.\./(?!(?:(?:[\w-]+/)*[\w-]+|\.\./(?:api/index|\.\./search/types))\.js$)`,
          caseSensitive: true,
        }],
        paths: [{
          name: '../../../search/types.js',
          allowTypeImports: true,
          message: 'The search scope modules must use a type-only import here.',
        }],
      }],
    },
  },
];
