import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { copyFileSync, existsSync, linkSync, readFileSync, rmSync } from 'node:fs';
import path from 'node:path';
import { resolveRepository, verifyCloneIdentity } from './repository.mjs';

function defaultRun(command, args, options = {}) {
  const result = spawnSync(command, args, { cwd: options.cwd, env: options.env ?? process.env, encoding: 'utf8' });
  return { status: result.status ?? 1, stdout: result.stdout ?? '', stderr: result.stderr ?? '', error: result.error };
}

function succeeded(result) {
  return Boolean(result) && result.status === 0 && !result.error;
}

function stdoutOf(result) {
  return typeof result?.stdout === 'string' ? result.stdout : '';
}

function oneLine(text) {
  return String(text ?? '').replaceAll(/\s+/g, ' ').trim();
}

function failureDetail(result) {
  const stderr = oneLine(result?.stderr);
  if (stderr !== '') return stderr;
  if (result?.error instanceof Error) return oneLine(result.error.message);
  return oneLine(stdoutOf(result));
}

function ghFailure(action, result) {
  const detail = failureDetail(result);
  throw new Error(detail === '' ? action : `${action}: ${detail}`);
}

function reportedDigest(value) {
  if (typeof value !== 'string') return '';
  const trimmed = value.trim().toLowerCase();
  return trimmed.startsWith('sha256:') ? trimmed.slice('sha256:'.length) : trimmed;
}

export function releaseDemo(root, env, run = defaultRun, name) {
  if (typeof name !== 'string' || name === '') throw new Error('release needs a demo name');
  if (typeof root !== 'string' || root === '') throw new Error('release needs a workspace root');
  const workspaceRoot = path.resolve(root);
  const demosDirectory = path.join(workspaceRoot, 'demos');
  const outputDirectory = path.join(workspaceRoot, 'temp', 'demos', name);
  const repository = resolveRepository(workspaceRoot, env, run);
  const repoSlug = repository.repository;
  const files = [
    { realName: `${name}.mp4`, localPath: path.join(outputDirectory, `${name}.mp4`), display: `temp/demos/${name}/${name}.mp4` },
    { realName: `${name}.vtt`, localPath: path.join(outputDirectory, 'captions.vtt'), display: `temp/demos/${name}/captions.vtt` },
  ];
  for (const file of files) {
    if (!existsSync(file.localPath)) throw new Error(`${file.display}: no such file`);
  }
  const commit = verifyCloneIdentity(demosDirectory, repository, env, run);
  if (!/^[0-9a-fA-F]{40}$/.test(commit)) {
    throw new Error('demos/ HEAD: cannot be read');
  }
  const commitSha = commit.toLowerCase();

  function gh(args, action) {
    const result = run('gh', args, { cwd: workspaceRoot, env });
    if (!succeeded(result)) ghFailure(action, result);
    return result;
  }

  function listRelease() {
    const result = run('gh', ['release', 'view', name, '--json', 'assets,url', '--repo', repoSlug], { cwd: workspaceRoot, env });
    if (!succeeded(result)) return null;
    let parsed;
    try {
      parsed = JSON.parse(stdoutOf(result));
    } catch {
      throw new Error(`cannot read release ${name} in ${repoSlug}`);
    }
    const assetsByName = new Map();
    const listedAssets = Array.isArray(parsed?.assets) ? parsed.assets : [];
    for (const asset of listedAssets) {
      if (typeof asset?.name === 'string' && asset.name !== '') assetsByName.set(asset.name, asset);
    }
    const url = typeof parsed?.url === 'string' && parsed.url !== '' ? parsed.url : `https://github.com/${repoSlug}/releases/tag/${name}`;
    return { assetsByName, url };
  }

  function ensureRelease() {
    const listed = listRelease();
    if (listed !== null) return listed;
    const result = gh(['release', 'create', name, '--title', name, '--notes', '', '--repo', repoSlug], `failed to create release ${name} in ${repoSlug}`);
    const createdUrl = stdoutOf(result).split('\n').map((line) => line.trim()).find((line) => line.startsWith('https://'));
    return { assetsByName: new Map(), url: createdUrl ?? `https://github.com/${repoSlug}/releases/tag/${name}` };
  }

  function deleteAsset(assetName) {
    gh(['release', 'delete-asset', name, assetName, '--yes', '--repo', repoSlug], `failed to delete ${assetName} from release ${name}`);
  }

  function assetId(asset) {
    const match = /\/assets\/(\d+)$/.exec(asset?.apiUrl ?? '');
    return match ? match[1] : asset?.id;
  }

  function renameAsset(id, newName, action) {
    const result = run('gh', ['api', '--method', 'PATCH', `repos/${repository.owner}/${repository.name}/releases/assets/${id}`, '-f', `name=${newName}`], { cwd: workspaceRoot, env });
    if (!succeeded(result)) ghFailure(action, result);
    return result;
  }

  function stageUpload(file, tmpName) {
    const stagingPath = path.join(outputDirectory, tmpName);
    rmSync(stagingPath, { force: true });
    try {
      linkSync(file.localPath, stagingPath);
    } catch {
      copyFileSync(file.localPath, stagingPath);
    }
    return stagingPath;
  }

  function replaceFile(file) {
    const tmpName = `${file.realName}.tmp`;
    const oldName = `${file.realName}.old`;
    const stagingPath = stageUpload(file, tmpName);
    try {
      gh(['release', 'upload', name, stagingPath, '--repo', repoSlug], `failed to upload ${tmpName}`);
    } finally {
      rmSync(stagingPath, { force: true });
    }
    const listed = listRelease();
    if (listed === null) throw new Error(`cannot read release ${name} in ${repoSlug}`);
    const uploaded = listed.assetsByName.get(tmpName);
    if (uploaded === undefined) throw new Error(`${tmpName}: uploaded asset not found`);
    const localDigest = createHash('sha256').update(readFileSync(file.localPath)).digest('hex');
    if (reportedDigest(uploaded.digest) !== localDigest) {
      throw new Error(`${file.realName}: uploaded digest does not match the local file`);
    }
    const oldAsset = listed.assetsByName.get(file.realName);
    if (oldAsset !== undefined) {
      renameAsset(assetId(oldAsset), oldName, `failed to rename ${file.realName} aside`);
    }
    try {
      renameAsset(assetId(uploaded), file.realName, `failed to rename ${tmpName} into place`);
    } catch (error) {
      if (oldAsset !== undefined) {
        const rollback = run('gh', ['api', '--method', 'PATCH', `repos/${repository.owner}/${repository.name}/releases/assets/${assetId(oldAsset)}`, '-f', `name=${file.realName}`], { cwd: workspaceRoot, env });
        if (!succeeded(rollback)) throw new Error(`${error.message}; failed to restore ${file.realName}`, { cause: error });
      }
      throw error;
    }
    if (oldAsset !== undefined) deleteAsset(oldName);
  }

  const release = ensureRelease();
  for (const file of files) {
    for (const suffix of ['.tmp', '.old']) {
      const leftover = `${file.realName}${suffix}`;
      if (release.assetsByName.has(leftover)) deleteAsset(leftover);
    }
  }
  for (const file of files) replaceFile(file);
  gh(['release', 'edit', name, '--notes', commitSha, '--repo', repoSlug], `failed to set notes on release ${name}`);
  return { name, repository: repoSlug, url: release.url, commit: commitSha };
}
