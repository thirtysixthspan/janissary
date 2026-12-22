import { existsSync, readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import path from 'node:path';
import { loadOpencodeOauth } from './opencode-oauth.js';

// The credentials a project can hand its workspaced tabs, one row per file under `.janissary/` —
// the project's own, or the user's `~/.janissary/` when the project has no file of its own.
// Adding one is a row here plus its spec and documentation — the loader, the sandbox injection, the
// remote forwarding, and the per-token fallback all walk this table rather than naming credentials
// one at a time. Same property `sandbox/paths.ts` has for its path lists, for the same reason: four
// credentials arrived by hand-editing nine files each before this existed.
//
// `env` is a list because a credential is set under every variable its consumer reads, not under one
// canonical name — see the gemini row, where the difference is the whole reason the column is a list.
//
// `spawn` is the one opt-out: it defaults to true, and a row that sets it false names a credential
// only the janissary process reads. Such a row is still loaded at startup and still forwarded to a
// remote, but no spawned shell, harness, or ACP agent is handed it. The janissary-process-only
// keys use it: the two web provider keys and the ElevenLabs key. `web search`, `web fetch`, and `tts`
// run in the janissary process and read them through `getProjectTokens`, so a spawn has no use for
// any of those variables.
//
// Every file is user-provisioned and read-only to janissary: absent by default, and absent means no
// injection and a workspace that behaves exactly as it did before the file existed.
export const PROJECT_TOKENS = [
  {
    name: 'github',
    file: 'github-token',
    // A narrowly-scoped GitHub fine-grained PAT (Contents + Pull requests write, Metadata read).
    // The only row whose variable is not self-sufficient: `gh` also reads a config file the sandbox
    // denies, so `workspaceCredentialEnv` pairs this one with a `GH_CONFIG_DIR` redirect.
    env: ['GH_TOKEN'],
  },
  {
    name: 'claude',
    file: 'claude-token',
    // A long-lived Claude Code subscription token (`claude setup-token`). Needed where the machine
    // has no usable Keychain, because the credentials file the CLI falls back to is a denied secret
    // path — so on Linux a workspaced harness has nothing else to authenticate with.
    env: ['CLAUDE_CODE_OAUTH_TOKEN'],
  },
  {
    name: 'opencode',
    file: 'opencode-token',
    // An OpenCode API key, the variable the OpenCode Zen and OpenCode Go providers declare. Static:
    // no refresh, no expiry. Required inside a workspace rather than optional, since opencode's own
    // credential store is a denied secret path.
    env: ['OPENCODE_API_KEY'],
  },
  {
    name: 'kilo',
    file: 'kilo-token',
    // A Kilo API key for the Kilo gateway, which an opencode harness can route through. Static like
    // the OpenCode key: no refresh, no expiry. The variable is the one Kilo's own gateway docs use;
    // a workspace cannot read opencode's credential store, so the key has to arrive as a variable.
    env: ['KILO_API_KEY'],
  },
  {
    name: 'gemini',
    file: 'gemini-token',
    // A Google AI API key. The Google provider's route into a workspace, for the same reason: its
    // key lives in opencode's denied store. Two variables because opencode reads two different ones
    // at two different moments: it *detects* a configured Google provider from any of
    // `GOOGLE_API_KEY`, `GOOGLE_GENERATIVE_AI_API_KEY`, or `GEMINI_API_KEY`, but the request itself
    // loads the key from `GOOGLE_GENERATIVE_AI_API_KEY` alone. Setting only the file's namesake made
    // the provider look configured and then fail at the first prompt with that variable reported
    // missing. `GOOGLE_API_KEY` is not set: it is a third spelling for detection, never read on a
    // request. All three pass the environment scrub, so anyone exporting one is still unaffected.
    env: ['GEMINI_API_KEY', 'GOOGLE_GENERATIVE_AI_API_KEY'],
  },
  {
    name: 'tavily',
    file: 'tavily-token',
    // A Tavily API key for the bundled `web search` and `web fetch` providers. Both run in the
    // janissary process, which reads the key through `getProjectTokens`; no spawned process reads it,
    // so the row opts out of the spawn environment.
    env: ['TAVILY_API_KEY'],
    spawn: false,
  },
  {
    name: 'tinyfish',
    file: 'tinyfish-token',
    // A TinyFish API key for the bundled `web search` and `web fetch` providers, on the same terms as
    // the Tavily row.
    env: ['TINYFISH_API_KEY'],
    spawn: false,
  },
  {
    name: 'elevenlabs',
    file: 'elevenlabs-token',
    // An ElevenLabs API key for the bundled `tts` provider. The `tts` command runs in the janissary
    // process, which reads the key through `getProjectTokens`; no spawned process reads it, so the
    // row opts out of the spawn environment on the same terms as the Tavily row.
    env: ['ELEVENLABS_API_KEY'],
    spawn: false,
  },
] as const;

export type ProjectTokenRow = (typeof PROJECT_TOKENS)[number];

// Whether a spawned process is handed this row's credential. True unless the row opts out, which
// only the janissary-process-only rows do: the two search rows and the ElevenLabs row.
export function isSpawnedCredential(row: ProjectTokenRow): boolean {
  return 'spawn' in row ? row.spawn : true;
}

export type ProjectTokenName = (typeof PROJECT_TOKENS)[number]['name'];

// Only the credentials this project actually configured. A name is absent rather than present-and-
// undefined, so a caller can spread the record without planting empty variables in an environment.
export type ProjectTokens = Partial<Record<ProjectTokenName, string>>;

let tokens: ProjectTokens = {};

// A credential read from one directory's `.janissary/`. Takes the containing directory rather than
// the project, because the same read serves the project's own directory and the user's home. A file
// holding only whitespace answers exactly as a missing one does: nothing to inject.
function readToken(containingDir: string, file: string): string | undefined {
  const tokenPath = path.join(containingDir, '.janissary', file);
  if (!existsSync(tokenPath)) return undefined;
  return readFileSync(tokenPath, 'utf8').trim() || undefined;
}

// Read every configured token once, at startup — `main.ts` for the local server, `runRemoteServer`
// for the far end of a remote session. Replaces the cache outright rather than merging into it, so
// loading a second project never leaves the first one's credentials behind.
//
// The project is asked first and the user's `~/.janissary/` second, which is the whole of the
// override: a project file wins by being consulted first, not by anything comparing the two. A
// credential belongs to the person more often than to the checkout, so the home copy is what serves
// every project on the machine, and a project needing a different one says so with a file. `home` is
// a parameter so a test can point it somewhere empty instead of at the machine's real credentials.
export function loadProjectTokens(projectDir: string, home: string = homedir()): ProjectTokens {
  loadOpencodeOauth(home);
  const loaded: ProjectTokens = {};
  for (const { name, file } of PROJECT_TOKENS) {
    const value = readToken(projectDir, file) ?? readToken(home, file);
    if (value) loaded[name] = value;
  }
  tokens = loaded;
  return tokens;
}

export function getProjectTokens(): ProjectTokens {
  return tokens;
}
