import { startCancellableGit } from './cancellable.js';
import { cloneUrlError, isGitHubUrl, toHttpsUrl } from './repository-url.js';

// The one `git clone` every clone janissary makes goes through: a local `-w` workspace, a remote
// workspace, and a remote project root. Run via `spawn` (no shell) rather than `execSync` so it
// never blocks the event loop and so the child can be killed on cancel.

// Set only on the clone's own child, so the token never appears in an argument list or on disk.
const TOKEN_VARIABLE = 'JANUS_CLONE_GITHUB_TOKEN';

// An inline credential helper answering every `get` with the token from the child's environment.
// It is quoted for the shell git runs `!` helpers through, so `$JANUS_CLONE_GITHUB_TOKEN` expands
// there and not here.
const TOKEN_HELPER = `!f() { test "$1" = get && echo username=x-access-token && echo "password=$${TOKEN_VARIABLE}"; }; f`;

export type GitCloneOptions = {
  // A GitHub credential to clone with. Used only when the URL is on github.com, which then fetches
  // its HTTPS form; ignored for every other host, so a GitHub token is never sent anywhere else.
  githubToken?: string;
  // Keep git's stderr so a failure can report git's own first error line.
  keepStderr?: boolean;
  // How many commits to fetch. git then takes only the branch `HEAD` names on the remote; without a
  // depth the clone holds every branch in full.
  depth?: number;
};

export type GitCloneHandle = {
  // Resolves once `git clone` exits cleanly.
  ready: Promise<void>;
  // Kills the clone if it is still running. A no-op once it has settled.
  cancel: () => void;
};

function cloneCommand(url: string, target: string, options: GitCloneOptions): { args: string[]; env?: NodeJS.ProcessEnv } {
  const { githubToken, keepStderr, depth } = options;
  const cloneOptions = depth === undefined ? [] : [`--depth=${depth}`, '--single-branch'];
  if (githubToken === undefined || !isGitHubUrl(url)) {
    // A clone whose errors are being kept runs where no terminal can answer git, so a credential
    // prompt fails it instead of hanging it.
    return { args: ['clone', ...cloneOptions, '--', url, target], ...(keepStderr && { env: { ...process.env, GIT_TERMINAL_PROMPT: '0' } }) };
  }
  // The empty value first resets every inherited helper (the reset `finishProvisioning` explains),
  // so the token is the only credential this clone can offer; a `git -c` value is never written to
  // the clone's own config.
  return {
    args: ['-c', 'credential.helper=', '-c', `credential.helper=${TOKEN_HELPER}`, 'clone', ...cloneOptions, '--', toHttpsUrl(url), target],
    env: { ...process.env, GIT_TERMINAL_PROMPT: '0', [TOKEN_VARIABLE]: githubToken },
  };
}

// A URL git would read as an option or as a command transport is refused before anything spawns,
// so a crafted origin cannot run a command on the machine doing the clone. The refusal settles
// `ready` the way a failed clone does, and there is nothing to cancel.
export function startGitClone(url: string, target: string, options: GitCloneOptions = {}): GitCloneHandle {
  const refusal = cloneUrlError(url);
  if (refusal !== undefined) return { ready: Promise.reject(new Error(`Refusing to clone ${url}: ${refusal}.`)), cancel: () => {} };
  const { args, env } = cloneCommand(url, target, options);
  return startCancellableGit(args, { operation: 'clone', env, keepStderr: options.keepStderr });
}
