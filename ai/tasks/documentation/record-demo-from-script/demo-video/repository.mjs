import { copyFileSync, lstatSync, mkdirSync, readFileSync, readdirSync, realpathSync, rmSync, statSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { recordedDriver } from './driver.mjs';
import { attachedBrowserFromEnv } from './session.mjs';

const PART = /^[A-Za-z0-9._-]+$/;
const DOT_ONLY = /^\.+$/;
const REPOSITORY = /^[A-Za-z0-9._-]+\/[A-Za-z0-9._-]+$/;
const DEMO_NAME = /^[a-z0-9-]+$/;
const CREDENTIAL_ARGS = ['-c', 'credential.helper=', '-c', 'credential.helper=!gh auth git-credential'];
const NO_DEFAULT_MESSAGE = 'No demo repository is set, and this project\'s origin isn\'t on GitHub. Add "demos": { "repository": "owner/name" } to .janissary/config.json and restart Janissary.';

function succeeded(result) {
  return Boolean(result) && result.status === 0 && !result.error;
}

function stdoutOf(result) {
  return typeof result?.stdout === 'string' ? result.stdout : '';
}

function accessMessage(repository) {
  return `Can't read and write ${repository.repository}. Create it if it doesn't exist, and give the project's GitHub token read and write access to its contents.`;
}

export function parseGitHubRepository(value) {
  if (typeof value !== 'string' || value.length === 0) return null;
  for (const char of value) {
    const code = char.codePointAt(0) ?? 0;
    if (code <= 32 || code === 127 || char === '\\') return null;
  }
  let segments;
  if (value.includes('://')) {
    let url;
    try {
      url = new URL(value);
    } catch {
      return null;
    }
    if ((url.protocol !== 'https:' && url.protocol !== 'ssh:') || url.hostname.toLowerCase() !== 'github.com' || url.search !== '' || url.hash !== '') return null;
    segments = url.pathname.replace(/^\//, '').replace(/\/+$/, '').split('/');
  } else {
    const match = /^(?:[^@/\s:]+@)?([^/:\s]+):(.*)$/.exec(value);
    if (match === null || match[1].toLowerCase() !== 'github.com') return null;
    segments = match[2].replace(/\/+$/, '').split('/');
  }
  if (segments.length !== 2 || segments.includes('')) return null;
  const [owner, rawName] = segments;
  const name = rawName.endsWith('.git') ? rawName.slice(0, -4) : rawName;
  return PART.test(owner) && !DOT_ONLY.test(owner) && PART.test(name) ? { owner, name } : null;
}

export function resolveRepository(root, env, run) {
  const setting = env?.JANISSARY_DEMOS_REPOSITORY;
  if (typeof setting === 'string' && REPOSITORY.test(setting)) {
    const [owner, name] = setting.split('/');
    if (!DOT_ONLY.test(owner)) {
      return { owner, name, repository: setting, url: `https://github.com/${owner}/${name}.git` };
    }
  }
  const origin = run('git', ['remote', 'get-url', 'origin'], { cwd: root, env });
  const parsed = succeeded(origin) ? parseGitHubRepository(stdoutOf(origin).trim()) : null;
  if (parsed === null) throw new Error(NO_DEFAULT_MESSAGE);
  const name = `${parsed.name}-demos`;
  return { owner: parsed.owner, name, repository: `${parsed.owner}/${name}`, url: `https://github.com/${parsed.owner}/${name}.git` };
}

function readPlaywrightVersion(clientPath) {
  let directory = path.dirname(path.resolve(clientPath));
  for (;;) {
    let text;
    try {
      text = readFileSync(path.join(directory, 'package.json'), 'utf8');
    } catch {
      const parent = path.dirname(directory);
      if (parent === directory) return null;
      directory = parent;
      continue;
    }
    try {
      const parsed = JSON.parse(text);
      return typeof parsed?.version === 'string' && parsed.version !== '' ? parsed.version : null;
    } catch {
      return null;
    }
  }
}

export function checkPrerequisites(env, run) {
  for (const tool of ['ffmpeg', 'ffprobe']) {
    if (!succeeded(run(tool, ['-version'], { env }))) {
      throw new Error(`${tool} is missing from PATH. Install ${tool} and try again.`);
    }
  }
  let browser;
  try {
    browser = attachedBrowserFromEnv(env ?? {});
  } catch (error) {
    throw new Error(error instanceof Error ? error.message : 'no attached browser: JANISSARY_BROWSER_WS_ENDPOINT and JANISSARY_PLAYWRIGHT must both be set. Relaunch this tab with -b.', { cause: error });
  }
  const version = readPlaywrightVersion(browser.clientPath);
  const match = version === null ? null : /^(\d+)\.(\d+)(?:\.(\d+))?/.exec(version.trim());
  if (version === null || match === null) {
    throw new Error('Can\'t read the attached Playwright version. Update Janissary, install the matching Chromium and restart.');
  }
  const major = Number(match[1]);
  const minor = Number(match[2]);
  if (major < 1 || (major === 1 && minor < 64)) {
    throw new Error(`Attached Playwright version ${version} is below 1.64. Update Janissary, install the matching Chromium and restart.`);
  }
  return { clientPath: browser.clientPath, version };
}

function gitIn(directory, args, env, run, network = false) {
  const commandArguments = network ? [...CREDENTIAL_ARGS, '-C', directory, ...args] : ['-C', directory, ...args];
  return run('git', commandArguments, { cwd: directory, env });
}

function persistCredentials(demosDirectory, env, run) {
  const reset = gitIn(demosDirectory, ['config', '--local', '--replace-all', 'credential.helper', ''], env, run);
  if (!succeeded(reset)) throw new Error('Can\'t configure credentials for demos/.');
  const added = gitIn(demosDirectory, ['config', '--local', '--add', 'credential.helper', '!gh auth git-credential'], env, run);
  if (!succeeded(added)) throw new Error('Can\'t configure credentials for demos/.');
}

function assertReadAccess(root, repository, env, run) {
  const result = run('git', [...CREDENTIAL_ARGS, 'ls-remote', repository.url, 'HEAD'], { cwd: root, env });
  const hasHead = succeeded(result) && stdoutOf(result).split('\n').some((line) => line.trim().split(/\s+/).at(-1) === 'HEAD');
  if (!hasHead) throw new Error(accessMessage(repository));
}

function assertWriteAccess(demosDirectory, repository, env, run) {
  const result = gitIn(demosDirectory, ['push', '--dry-run', repository.url, 'HEAD:refs/heads/demo-video-access-check'], env, run, true);
  if (!succeeded(result)) throw new Error(accessMessage(repository));
}

export function ensureDemosIgnored(root, env, run) {
  const topLevel = run('git', ['rev-parse', '--show-toplevel'], { cwd: root, env });
  if (!succeeded(topLevel) || stdoutOf(topLevel).trim() === '') return;
  let worktree = path.resolve(root, stdoutOf(topLevel).trim());
  try {
    worktree = realpathSync(worktree);
  } catch {
    worktree = path.resolve(root, stdoutOf(topLevel).trim());
  }
  let rootReal = path.resolve(root);
  try {
    rootReal = realpathSync(rootReal);
  } catch {
    rootReal = path.resolve(root);
  }
  const relative = path.relative(worktree, path.join(rootReal, 'demos')).split(path.sep).join('/');
  if (relative === '' || relative === '..' || relative.startsWith('../') || path.posix.isAbsolute(relative)) return;
  if (succeeded(gitIn(worktree, ['check-ignore', '--quiet', '--', `${relative}/`], env, run))) return;
  const tracked = gitIn(worktree, ['ls-files', '--', relative], env, run);
  if (!succeeded(tracked)) throw new Error('Can\'t check whether demos/ is tracked in the containing repository.');
  if (stdoutOf(tracked).trim() !== '') {
    throw new Error('demos/ is tracked by the containing repository. Untrack demos/ before pulling the demo repository.');
  }
  const excludePath = gitIn(worktree, ['rev-parse', '--git-path', 'info/exclude'], env, run);
  const excludeText = succeeded(excludePath) ? stdoutOf(excludePath).trim() : '';
  if (excludeText === '') throw new Error('Can\'t find the containing repository\'s exclude file.');
  const absoluteExclude = path.resolve(worktree, excludeText);
  let existing;
  try {
    existing = readFileSync(absoluteExclude, 'utf8');
  } catch {
    existing = '';
  }
  const anchored = `/${relative}/`;
  if (existing.split('\n').includes(anchored)) return;
  mkdirSync(path.dirname(absoluteExclude), { recursive: true });
  const separator = existing.length > 0 && !existing.endsWith('\n') ? '\n' : '';
  writeFileSync(absoluteExclude, `${existing}${separator}${anchored}\n`);
}

export function listDemos(demosDirectory) {
  let entries;
  try {
    entries = readdirSync(demosDirectory, { withFileTypes: true });
  } catch {
    return [];
  }
  const names = [];
  for (const entry of entries) {
    if (!entry.isDirectory() || !DEMO_NAME.test(entry.name)) continue;
    try {
      if (!statSync(path.join(demosDirectory, entry.name, 'script.md')).isFile()) continue;
    } catch {
      continue;
    }
    names.push(entry.name);
  }
  return names.toSorted((left, right) => left.localeCompare(right));
}

function pathExists(candidate) {
  try {
    lstatSync(candidate);
    return true;
  } catch {
    return false;
  }
}

function statusPath(line) {
  let raw = line.length > 3 ? line.slice(3) : line.trim();
  if (raw.includes(' -> ')) raw = raw.split(' -> ').at(-1) ?? raw;
  if (raw.startsWith('"') && raw.endsWith('"') && raw.length >= 2) {
    try {
      const parsed = JSON.parse(raw);
      if (typeof parsed === 'string') return parsed;
    } catch {
      return raw.slice(1, -1);
    }
  }
  return raw;
}

function canonicalPath(candidate) {
  const resolved = path.resolve(candidate);
  try {
    return realpathSync(resolved);
  } catch {
    return resolved;
  }
}

export function verifyCloneIdentity(demosDirectory, repository, env, run) {
  const foreign = () => new Error(`demos/ is not a shallow clone of ${repository.repository}. Leaving it untouched.`);
  if (!succeeded(gitIn(demosDirectory, ['rev-parse', '--is-inside-work-tree'], env, run))) throw foreign();
  const topLevel = gitIn(demosDirectory, ['rev-parse', '--show-toplevel'], env, run);
  if (!succeeded(topLevel) || stdoutOf(topLevel).trim() === '') throw foreign();
  if (canonicalPath(stdoutOf(topLevel).trim()) !== canonicalPath(demosDirectory)) throw foreign();
  const shallow = gitIn(demosDirectory, ['rev-parse', '--is-shallow-repository'], env, run);
  if (!succeeded(shallow) || stdoutOf(shallow).trim() !== 'true') throw foreign();
  const expandedResult = gitIn(demosDirectory, ['remote', 'get-url', 'origin'], env, run);
  let parsedOrigin = succeeded(expandedResult) ? parseGitHubRepository(stdoutOf(expandedResult).trim()) : null;
  if (parsedOrigin === null) {
    const originResult = gitIn(demosDirectory, ['config', '--get', 'remote.origin.url'], env, run);
    parsedOrigin = succeeded(originResult) ? parseGitHubRepository(stdoutOf(originResult).trim()) : null;
  }
  if (parsedOrigin === null || parsedOrigin.owner.toLowerCase() !== repository.owner.toLowerCase() || parsedOrigin.name.toLowerCase() !== repository.name.toLowerCase()) throw foreign();
  const headResult = gitIn(demosDirectory, ['rev-parse', 'HEAD'], env, run);
  if (!succeeded(headResult) || stdoutOf(headResult).trim() === '') throw foreign();
  return stdoutOf(headResult).trim();
}

function classifyExisting(demosDirectory, repository, env, run) {
  const foreign = () => new Error(`demos/ is not a shallow clone of ${repository.repository}. Leaving it untouched.`);
  const headSha = verifyCloneIdentity(demosDirectory, repository, env, run);
  const upstreamResult = gitIn(demosDirectory, ['rev-parse', '@{upstream}'], env, run);
  if (!succeeded(upstreamResult) || stdoutOf(upstreamResult).trim() === '') throw foreign();
  const upstreamSha = stdoutOf(upstreamResult).trim();
  const upstreamRefResult = gitIn(demosDirectory, ['rev-parse', '--abbrev-ref', '@{upstream}'], env, run);
  if (!succeeded(upstreamRefResult) || stdoutOf(upstreamRefResult).trim() === '') throw foreign();
  const upstreamRef = stdoutOf(upstreamRefResult).trim();
  const branch = upstreamRef.includes('/') ? upstreamRef.slice(upstreamRef.indexOf('/') + 1) : upstreamRef;
  if (branch === '') throw foreign();
  const status = gitIn(demosDirectory, ['status', '--porcelain'], env, run);
  if (!succeeded(status)) throw foreign();
  const firstStatusLine = stdoutOf(status).split('\n').find((line) => line.trim() !== '');
  if (firstStatusLine !== undefined) {
    throw new Error(`demos/${statusPath(firstStatusLine)} has uncommitted changes. Commit, stash or remove it before pulling demos.`);
  }
  const unpushed = gitIn(demosDirectory, ['rev-list', headSha, `^${upstreamSha}`], env, run);
  if (!succeeded(unpushed)) throw foreign();
  if (stdoutOf(unpushed).trim() !== '') throw new Error('demos/ has unpushed commits. Push them before pulling demos.');
  return { branch, headSha, upstreamRef, upstreamSha };
}

export function pullDemos(root, env, run) {
  const workspaceRoot = path.resolve(root);
  const demosDirectory = path.join(workspaceRoot, 'demos');
  const repository = resolveRepository(workspaceRoot, env, run);
  checkPrerequisites(env, run);
  let action;
  if (pathExists(demosDirectory)) {
    const classification = classifyExisting(demosDirectory, repository, env, run);
    assertReadAccess(workspaceRoot, repository, env, run);
    assertWriteAccess(demosDirectory, repository, env, run);
    ensureDemosIgnored(workspaceRoot, env, run);
    if (!succeeded(gitIn(demosDirectory, ['remote', 'set-url', 'origin', repository.url], env, run))) {
      throw new Error(`Can't set the origin of demos/ to ${repository.repository}.`);
    }
    persistCredentials(demosDirectory, env, run);
    const fetched = gitIn(demosDirectory, ['fetch', '--depth', '1', 'origin', classification.branch], env, run, true);
    if (!succeeded(fetched)) throw new Error(`Can't fetch ${repository.repository} into demos/.`);
    const fetchedHead = gitIn(demosDirectory, ['rev-parse', 'FETCH_HEAD'], env, run);
    if (!succeeded(fetchedHead) || stdoutOf(fetchedHead).trim() === '') throw new Error(`Can't fetch ${repository.repository} into demos/.`);
    const fetchedSha = stdoutOf(fetchedHead).trim();
    if (fetchedSha === classification.headSha) {
      action = 'current';
    } else {
      if (!succeeded(gitIn(demosDirectory, ['reset', '--hard', fetchedSha], env, run))) {
        throw new Error('Can\'t update demos/ to the latest commit.');
      }
      action = 'updated';
    }
  } else {
    const cloned = run('git', [...CREDENTIAL_ARGS, 'clone', '--depth', '1', repository.url, demosDirectory], { cwd: workspaceRoot, env });
    if (!succeeded(cloned)) throw new Error(accessMessage(repository));
    persistCredentials(demosDirectory, env, run);
    assertWriteAccess(demosDirectory, repository, env, run);
    ensureDemosIgnored(workspaceRoot, env, run);
    action = 'cloned';
  }
  return { action, demos: listDemos(demosDirectory), name: repository.name, owner: repository.owner, repository: repository.repository };
}

function describeKinds(kinds) {
  return kinds.length < 2 ? kinds.join('') : `${kinds.slice(0, -1).join(', ')} and ${kinds.at(-1)}`;
}

export function pushDemos(root, env, run, name, clipFileNames) {
  const workspaceRoot = path.resolve(root);
  const demosDirectory = path.join(workspaceRoot, 'demos');
  if (!pathExists(demosDirectory)) {
    throw new Error('demos/ does not exist. Pull the demo repository before pushing.');
  }
  const repository = resolveRepository(workspaceRoot, env, run);
  const startingSha = verifyCloneIdentity(demosDirectory, repository, env, run);
  const status = gitIn(demosDirectory, ['status', '--porcelain'], env, run);
  if (!succeeded(status)) {
    throw new Error('demos/ is not a git clone. Pull the demo repository before pushing.');
  }
  const firstStatusLine = stdoutOf(status).split('\n').find((line) => line.trim() !== '');
  if (firstStatusLine !== undefined) {
    throw new Error(`demos/${statusPath(firstStatusLine)} has uncommitted changes. Commit, stash or remove it before pushing.`);
  }
  const narrationDirectory = path.join(demosDirectory, name, 'narration');
  const waitingNarrationDirectory = path.join(workspaceRoot, 'temp', 'demos', name, 'narration');
  const copies = [];
  const seenFileNames = new Set();
  for (const fileName of clipFileNames) {
    if (seenFileNames.has(fileName)) continue;
    seenFileNames.add(fileName);
    const waitingPath = path.join(waitingNarrationDirectory, fileName);
    const committedPath = path.join(narrationDirectory, fileName);
    const waitingExists = pathExists(waitingPath);
    if (!waitingExists && !pathExists(committedPath)) {
      throw new Error(`narration clip ${fileName} is in neither temp/demos/${name}/narration/ nor demos/${name}/narration/`);
    }
    if (waitingExists) {
      copies.push({
        destination: committedPath,
        preexisting: pathExists(committedPath),
        relative: `${name}/narration/${fileName}`,
        source: waitingPath,
      });
    }
  }
  const waitingCaptionsPath = path.join(workspaceRoot, 'temp', 'demos', name, 'captions.vtt');
  if (pathExists(waitingCaptionsPath)) {
    const committedCaptionsPath = path.join(demosDirectory, name, 'captions.vtt');
    copies.push({
      destination: committedCaptionsPath,
      preexisting: pathExists(committedCaptionsPath),
      relative: `${name}/captions.vtt`,
      source: waitingCaptionsPath,
    });
  }
  const driverText = recordedDriver(path.join(workspaceRoot, 'temp', 'demos', name), path.join(demosDirectory, name, 'script.md'));
  if (driverText !== null) {
    const committedDriverPath = path.join(demosDirectory, name, 'driver.mjs');
    copies.push({
      content: driverText,
      destination: committedDriverPath,
      preexisting: pathExists(committedDriverPath),
      relative: `${name}/driver.mjs`,
    });
  }
  if (copies.length === 0) return { action: 'nothing-to-push', files: [], name };
  const copied = [];
  const restoreClone = () => {
    gitIn(demosDirectory, ['reset', '--hard', startingSha], env, run);
    for (const copy of copied) {
      if (!copy.preexisting) rmSync(copy.destination, { force: true });
    }
  };
  const relativePaths = copies.map((copy) => copy.relative);
  try {
    for (const copy of copies) {
      copied.push(copy);
      mkdirSync(path.dirname(copy.destination), { recursive: true });
      if (copy.content === undefined) copyFileSync(copy.source, copy.destination);
      else writeFileSync(copy.destination, copy.content);
    }
    if (!succeeded(gitIn(demosDirectory, ['add', '--', ...relativePaths], env, run))) {
      throw new Error(`Can't stage the waiting files for ${name} in demos/.`);
    }
    const staged = gitIn(demosDirectory, ['diff', '--cached', '--name-only', '--', ...relativePaths], env, run);
    if (!succeeded(staged)) throw new Error(`Can't check the staged files for ${name} in demos/.`);
    const stagedFiles = stdoutOf(staged).split('\n').map((line) => line.trim()).filter((line) => line !== '');
    if (stagedFiles.length === 0) return { action: 'nothing-to-push', files: [], name };
    const kinds = [
      stagedFiles.some((file) => file.startsWith(`${name}/narration/`)) && 'narration',
      stagedFiles.includes(`${name}/captions.vtt`) && 'captions',
      stagedFiles.includes(`${name}/driver.mjs`) && 'driver',
    ].filter(Boolean);
    const subject = `chore(${name}): add ${describeKinds(kinds)}`;
    if (!succeeded(gitIn(demosDirectory, ['commit', '--quiet', '--message', subject], env, run))) {
      throw new Error(`Can't commit the waiting files for ${name} in demos/.`);
    }
    if (!succeeded(gitIn(demosDirectory, ['push', 'origin', 'HEAD'], env, run))) {
      throw new Error(`Can't push ${name} to the demo repository. The waiting files remain in temp/demos/${name}/.`);
    }
    return { action: 'pushed', files: stagedFiles, name, subject };
  } catch (error) {
    restoreClone();
    throw error;
  }
}
