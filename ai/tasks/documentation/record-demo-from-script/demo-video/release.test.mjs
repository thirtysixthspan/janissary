import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createRepo, git, gitEnv } from '../../../../../scripts/git-fixture.mjs';
import { releaseDemo } from './release.mjs';

const REPO = 'owner/demos-test';
const ENV = { JANISSARY_DEMOS_REPOSITORY: REPO };
const RELEASE_URL = `https://github.com/${REPO}/releases/tag/example`;
const OLD_MP4 = 'old mp4\n';
const OLD_VTT = 'old vtt\n';
const NEW_MP4 = 'new video bytes\n';
const NEW_VTT = 'WEBVTT\n\nnew captions\n';

let root;
let demosSha;

function sha256(content) {
  return createHash('sha256').update(content).digest('hex');
}

function makeFakeGh(config = {}) {
  const state = {
    exists: config.exists ?? true,
    notes: config.notes ?? 'old-notes',
    nextId: 1,
    assets: new Map(),
  };
  const addAsset = (name, content) => {
    const id = state.nextId;
    state.nextId += 1;
    state.assets.set(id, { id, name, content, digest: `sha256:${sha256(content)}` });
  };
  const listedAsset = (asset) => {
    if (config.omitApiUrl) return { id: asset.id, name: asset.name, digest: asset.digest };
    if (config.nonNumericApiUrl) return { id: asset.id, apiUrl: `https://api.github.com/repos/${REPO}/releases/assets/pending`, name: asset.name, digest: asset.digest };
    return { id: `RA_fake${asset.id}`, apiUrl: `https://api.github.com/repos/${REPO}/releases/assets/${asset.id}`, name: asset.name, digest: asset.digest };
  };
  if (state.exists && config.seedOld !== false) {
    addAsset('example.mp4', OLD_MP4);
    addAsset('example.vtt', OLD_VTT);
  }
  const leftovers = config.leftovers ?? [];
  for (const leftover of leftovers) addAsset(leftover, `leftover ${leftover}\n`);
  const calls = [];
  let viewCalls = 0;
  const run = (command, args, options = {}) => {
    if (command === 'git') {
      const result = spawnSync('git', args, { cwd: options.cwd, env: gitEnv, encoding: 'utf8' });
      return { status: result.status ?? 1, stdout: result.stdout ?? '', stderr: result.stderr ?? '', error: result.error };
    }
    if (command !== 'gh') throw new Error(`unexpected command ${command}`);
    if (args[0] === 'release') {
      const subcommand = args[1];
      const tag = args[2];
      if (subcommand === 'view') {
        calls.push(`view:${tag}`);
        viewCalls += 1;
        if (config.failViewOnCall === viewCalls) return { status: 1, stdout: '', stderr: `view exploded on call ${viewCalls}\n` };
        if (config.corruptViewOnCall === viewCalls) return { status: 0, stdout: 'not json\n', stderr: '' };
        if (!state.exists) return { status: 1, stdout: '', stderr: 'release not found\n' };
        const assets = [...state.assets.values()].filter((asset) => asset.name !== config.omitFromListing).map((asset) => listedAsset(asset));
        return { status: 0, stdout: `${JSON.stringify({ url: RELEASE_URL, assets })}\n`, stderr: '' };
      }
      if (subcommand === 'create') {
        calls.push(`create:${tag}`);
        if (config.failCreate) return { status: 1, stdout: '', stderr: `create exploded for ${tag}\n` };
        if (state.exists) return { status: 1, stdout: '', stderr: 'release already exists\n' };
        state.exists = true;
        state.notes = '';
        return { status: 0, stdout: `${RELEASE_URL}\n`, stderr: '' };
      }
      if (subcommand === 'upload') {
        const filePath = args[3];
        const assetName = path.basename(filePath);
        calls.push(`upload:${assetName}`);
        const realName = assetName.replace(/\.tmp$/, '');
        if (config.failUploadFor === realName) return { status: 1, stdout: '', stderr: `upload exploded for ${realName}\n` };
        if ([...state.assets.values()].some((asset) => asset.name === assetName)) return { status: 1, stdout: '', stderr: `${assetName} already exists\n` };
        const content = readFileSync(filePath, 'utf8');
        const id = state.nextId;
        state.nextId += 1;
        const digest = config.corruptDigestFor === realName ? `sha256:${'0'.repeat(64)}` : `sha256:${sha256(content)}`;
        state.assets.set(id, { id, name: assetName, content, digest });
        return { status: 0, stdout: '', stderr: '' };
      }
      if (subcommand === 'delete-asset') {
        const assetName = args[3];
        calls.push(`delete-asset:${assetName}`);
        if (config.failDeleteFor === assetName) return { status: 1, stdout: '', stderr: `delete-asset exploded for ${assetName}\n` };
        const asset = [...state.assets.values()].find((candidate) => candidate.name === assetName);
        if (asset === undefined) return { status: 1, stdout: '', stderr: `${assetName} not found\n` };
        state.assets.delete(asset.id);
        return { status: 0, stdout: '', stderr: '' };
      }
      if (subcommand === 'edit') {
        const notes = args[args.indexOf('--notes') + 1];
        calls.push(`edit:${tag}:${notes}`);
        if (config.failEdit) return { status: 1, stdout: '', stderr: `edit exploded for ${tag}\n` };
        state.notes = notes;
        return { status: 0, stdout: '', stderr: '' };
      }
    } else if (args[0] === 'api') {
      const endpoint = args[3];
      const assetId = Number(endpoint.split('/').at(-1));
      const newName = args[5].slice('name='.length);
      const asset = state.assets.get(assetId);
      calls.push(`rename-asset:${asset?.name ?? assetId}->${newName}`);
      if (asset === undefined) return { status: 1, stdout: '', stderr: 'asset not found\n' };
      let failure = '';
      if (config.failRenameAsideFor !== undefined && newName === `${config.failRenameAsideFor}.old`) {
        failure = `rename aside exploded for ${config.failRenameAsideFor}\n`;
      } else if (config.failRenameIntoPlaceFor !== undefined && asset.name === `${config.failRenameIntoPlaceFor}.tmp` && newName === config.failRenameIntoPlaceFor) {
        failure = `rename into place exploded for ${config.failRenameIntoPlaceFor}\n`;
      } else if (config.failRollbackFor !== undefined && asset.name === `${config.failRollbackFor}.old` && newName === config.failRollbackFor) {
        failure = `rollback exploded for ${config.failRollbackFor}\n`;
      }
      if (failure !== '') return { status: 1, stdout: '', stderr: failure };
      asset.name = newName;
      return { status: 0, stdout: '{}\n', stderr: '' };
    }
    throw new Error(`unexpected gh args ${args.join(' ')}`);
  };
  const assetContents = () => Object.fromEntries([...state.assets.values()].toSorted((a, b) => a.name.localeCompare(b.name)).map((asset) => [asset.name, asset.content]));
  return { calls, run, state, assetContents };
}

function releaseWith(fake) {
  return releaseDemo(root, ENV, fake.run, 'example');
}

async function catchRelease(fake) {
  let error;
  try {
    releaseWith(fake);
  } catch (error_) {
    error = error_;
  }
  expect(error).toBeInstanceOf(Error);
  return error;
}

beforeEach(() => {
  root = mkdtempSync(path.join(os.tmpdir(), 'demo-video-release-'));
  const source = createRepo('demo-video-release-demos-', ['README.md']);
  git(root, ['clone', '--depth', '1', '--quiet', `file://${source}`, path.join(root, 'demos')]);
  rmSync(source, { recursive: true, force: true });
  git(path.join(root, 'demos'), ['remote', 'set-url', 'origin', `https://github.com/${REPO}.git`]);
  demosSha = git(path.join(root, 'demos'), ['rev-parse', 'HEAD']).trim();
  mkdirSync(path.join(root, 'temp', 'demos', 'example'), { recursive: true });
  writeFileSync(path.join(root, 'temp', 'demos', 'example', 'example.mp4'), NEW_MP4);
  writeFileSync(path.join(root, 'temp', 'demos', 'example', 'captions.vtt'), NEW_VTT);
});

afterEach(() => {
  rmSync(root, { recursive: true, force: true });
});

describe('releaseDemo', () => {
  it('creates a missing release and puts both files under their real names with the demos HEAD as notes', () => {
    const fake = makeFakeGh({ exists: false, seedOld: false, notes: '' });

    const result = releaseWith(fake);

    expect(result).toEqual({ name: 'example', repository: REPO, url: RELEASE_URL, commit: demosSha });
    expect(fake.assetContents()).toEqual({ 'example.mp4': NEW_MP4, 'example.vtt': NEW_VTT });
    expect(fake.state.notes).toBe(demosSha);
    expect(fake.calls).toEqual([
      'view:example',
      'create:example',
      'upload:example.mp4.tmp',
      'view:example',
      'rename-asset:example.mp4.tmp->example.mp4',
      'upload:example.vtt.tmp',
      'view:example',
      'rename-asset:example.vtt.tmp->example.vtt',
      `edit:example:${demosSha}`,
    ]);
    const digests = Object.fromEntries([...fake.state.assets.values()].map((asset) => [asset.name, asset.digest]));
    expect(digests).toEqual({ 'example.mp4': `sha256:${sha256(NEW_MP4)}`, 'example.vtt': `sha256:${sha256(NEW_VTT)}` });
    expect(existsSync(path.join(root, 'temp', 'demos', 'example', 'example.mp4.tmp'))).toBe(false);
    expect(existsSync(path.join(root, 'temp', 'demos', 'example', 'example.vtt.tmp'))).toBe(false);
    expect(readFileSync(path.join(root, 'temp', 'demos', 'example', 'example.mp4'), 'utf8')).toBe(NEW_MP4);
    expect(readFileSync(path.join(root, 'temp', 'demos', 'example', 'captions.vtt'), 'utf8')).toBe(NEW_VTT);
  });

  it('replaces both files in exact upload, digest, aside, into-place and delete order, setting notes only after both', () => {
    const fake = makeFakeGh();

    const result = releaseWith(fake);

    expect(result.url).toBe(RELEASE_URL);
    expect(result.commit).toBe(demosSha);
    expect(fake.assetContents()).toEqual({ 'example.mp4': NEW_MP4, 'example.vtt': NEW_VTT });
    expect(fake.state.notes).toBe(demosSha);
    expect(fake.calls).toEqual([
      'view:example',
      'upload:example.mp4.tmp',
      'view:example',
      'rename-asset:example.mp4->example.mp4.old',
      'rename-asset:example.mp4.tmp->example.mp4',
      'delete-asset:example.mp4.old',
      'upload:example.vtt.tmp',
      'view:example',
      'rename-asset:example.vtt->example.vtt.old',
      'rename-asset:example.vtt.tmp->example.vtt',
      'delete-asset:example.vtt.old',
      `edit:example:${demosSha}`,
    ]);
  });

  it('falls back to the listed id for every rename when listings omit apiUrl', () => {
    const fake = makeFakeGh({ omitApiUrl: true });

    const result = releaseWith(fake);

    expect(result).toEqual({ name: 'example', repository: REPO, url: RELEASE_URL, commit: demosSha });
    expect(fake.assetContents()).toEqual({ 'example.mp4': NEW_MP4, 'example.vtt': NEW_VTT });
    expect(fake.state.notes).toBe(demosSha);
    expect(fake.calls).toEqual([
      'view:example',
      'upload:example.mp4.tmp',
      'view:example',
      'rename-asset:example.mp4->example.mp4.old',
      'rename-asset:example.mp4.tmp->example.mp4',
      'delete-asset:example.mp4.old',
      'upload:example.vtt.tmp',
      'view:example',
      'rename-asset:example.vtt->example.vtt.old',
      'rename-asset:example.vtt.tmp->example.vtt',
      'delete-asset:example.vtt.old',
      `edit:example:${demosSha}`,
    ]);
  });

  it('falls back to the listed id for every rename when listings give apiUrl a non-numeric ending', () => {
    const fake = makeFakeGh({ nonNumericApiUrl: true });

    const result = releaseWith(fake);

    expect(result).toEqual({ name: 'example', repository: REPO, url: RELEASE_URL, commit: demosSha });
    expect(fake.assetContents()).toEqual({ 'example.mp4': NEW_MP4, 'example.vtt': NEW_VTT });
    expect(fake.state.notes).toBe(demosSha);
    expect(fake.calls).toEqual([
      'view:example',
      'upload:example.mp4.tmp',
      'view:example',
      'rename-asset:example.mp4->example.mp4.old',
      'rename-asset:example.mp4.tmp->example.mp4',
      'delete-asset:example.mp4.old',
      'upload:example.vtt.tmp',
      'view:example',
      'rename-asset:example.vtt->example.vtt.old',
      'rename-asset:example.vtt.tmp->example.vtt',
      'delete-asset:example.vtt.old',
      `edit:example:${demosSha}`,
    ]);
  });

  it('clears leftover tmp and old assets after ensuring the release and before the first upload, leaving real names untouched by the clearing', () => {
    const fake = makeFakeGh({ leftovers: ['example.mp4.tmp', 'example.mp4.old', 'example.vtt.tmp', 'example.vtt.old'] });

    releaseWith(fake);

    expect(fake.calls.slice(0, 6)).toEqual([
      'view:example',
      'delete-asset:example.mp4.tmp',
      'delete-asset:example.mp4.old',
      'delete-asset:example.vtt.tmp',
      'delete-asset:example.vtt.old',
      'upload:example.mp4.tmp',
    ]);
    expect(fake.calls).not.toContain('delete-asset:example.mp4');
    expect(fake.calls).not.toContain('delete-asset:example.vtt');
    expect(fake.assetContents()).toEqual({ 'example.mp4': NEW_MP4, 'example.vtt': NEW_VTT });
    expect(fake.state.notes).toBe(demosSha);
  });

  it('leaves both old files serving and sets no notes when the mp4 upload fails before its swap', async () => {
    const fake = makeFakeGh({ failUploadFor: 'example.mp4' });

    const error = await catchRelease(fake);

    expect(error.message).toBe('failed to upload example.mp4.tmp: upload exploded for example.mp4');
    expect(fake.assetContents()).toEqual({ 'example.mp4': OLD_MP4, 'example.vtt': OLD_VTT });
    expect(fake.state.notes).toBe('old-notes');
    expect(fake.calls).toEqual(['view:example', 'upload:example.mp4.tmp']);
    expect(existsSync(path.join(root, 'temp', 'demos', 'example', 'example.mp4.tmp'))).toBe(false);
  });

  it('stops before any rename aside on an mp4 digest mismatch, with the old pair serving and notes unchanged', async () => {
    const fake = makeFakeGh({ corruptDigestFor: 'example.mp4' });

    const error = await catchRelease(fake);

    expect(error.message).toBe('example.mp4: uploaded digest does not match the local file');
    expect(fake.assetContents()).toEqual({ 'example.mp4': OLD_MP4, 'example.mp4.tmp': NEW_MP4, 'example.vtt': OLD_VTT });
    expect(fake.state.notes).toBe('old-notes');
    expect(fake.calls).toEqual(['view:example', 'upload:example.mp4.tmp', 'view:example']);
  });

  it('leaves the mp4 new and the vtt old with unchanged notes when the vtt upload fails after the mp4 swap', async () => {
    const fake = makeFakeGh({ failUploadFor: 'example.vtt' });

    const error = await catchRelease(fake);

    expect(error.message).toBe('failed to upload example.vtt.tmp: upload exploded for example.vtt');
    expect(fake.assetContents()).toEqual({ 'example.mp4': NEW_MP4, 'example.vtt': OLD_VTT });
    expect(fake.state.notes).toBe('old-notes');
    expect(fake.calls.at(-1)).toBe('upload:example.vtt.tmp');
    expect(fake.calls.some((call) => call.startsWith('edit:'))).toBe(false);
  });

  it('leaves that old asset under its real name and attempts no rename into place when renaming it aside fails', async () => {
    const fake = makeFakeGh({ failRenameAsideFor: 'example.mp4' });

    const error = await catchRelease(fake);

    expect(error.message).toBe('failed to rename example.mp4 aside: rename aside exploded for example.mp4');
    expect(fake.assetContents()).toEqual({ 'example.mp4': OLD_MP4, 'example.mp4.tmp': NEW_MP4, 'example.vtt': OLD_VTT });
    expect(fake.state.notes).toBe('old-notes');
    expect(fake.calls).toEqual([
      'view:example',
      'upload:example.mp4.tmp',
      'view:example',
      'rename-asset:example.mp4->example.mp4.old',
    ]);
  });

  it('restores the old asset real name when renaming the new asset into place fails', async () => {
    const fake = makeFakeGh({ failRenameIntoPlaceFor: 'example.mp4' });

    const error = await catchRelease(fake);

    expect(error.message).toBe('failed to rename example.mp4.tmp into place: rename into place exploded for example.mp4');
    expect(fake.assetContents()).toEqual({ 'example.mp4': OLD_MP4, 'example.mp4.tmp': NEW_MP4, 'example.vtt': OLD_VTT });
    expect(fake.state.notes).toBe('old-notes');
    expect(fake.calls).toEqual([
      'view:example',
      'upload:example.mp4.tmp',
      'view:example',
      'rename-asset:example.mp4->example.mp4.old',
      'rename-asset:example.mp4.tmp->example.mp4',
      'rename-asset:example.mp4.old->example.mp4',
    ]);
  });

  it('fails naming the create failure and uploads nothing when creating the missing release fails', async () => {
    const fake = makeFakeGh({ exists: false, seedOld: false, failCreate: true });

    const error = await catchRelease(fake);

    expect(error.message).toBe('failed to create release example in owner/demos-test: create exploded for example');
    expect(fake.assetContents()).toEqual({});
    expect(fake.state.notes).toBe('old-notes');
    expect(fake.calls).toEqual(['view:example', 'create:example']);
  });

  it('fails naming the delete failure and uploads nothing when clearing a leftover asset fails', async () => {
    const fake = makeFakeGh({ leftovers: ['example.mp4.tmp', 'example.mp4.old'], failDeleteFor: 'example.mp4.tmp' });

    const error = await catchRelease(fake);

    expect(error.message).toBe('failed to delete example.mp4.tmp from release example: delete-asset exploded for example.mp4.tmp');
    expect(fake.assetContents()).toEqual({
      'example.mp4': OLD_MP4,
      'example.mp4.old': 'leftover example.mp4.old\n',
      'example.mp4.tmp': 'leftover example.mp4.tmp\n',
      'example.vtt': OLD_VTT,
    });
    expect(fake.state.notes).toBe('old-notes');
    expect(fake.calls).toEqual(['view:example', 'delete-asset:example.mp4.tmp']);
  });

  it('leaves the swapped mp4 new and its old asset aside when deleting the aside old asset fails', async () => {
    const fake = makeFakeGh({ failDeleteFor: 'example.mp4.old' });

    const error = await catchRelease(fake);

    expect(error.message).toBe('failed to delete example.mp4.old from release example: delete-asset exploded for example.mp4.old');
    expect(fake.assetContents()).toEqual({ 'example.mp4': NEW_MP4, 'example.mp4.old': OLD_MP4, 'example.vtt': OLD_VTT });
    expect(fake.state.notes).toBe('old-notes');
    expect(fake.calls).toEqual([
      'view:example',
      'upload:example.mp4.tmp',
      'view:example',
      'rename-asset:example.mp4->example.mp4.old',
      'rename-asset:example.mp4.tmp->example.mp4',
      'delete-asset:example.mp4.old',
    ]);
  });

  it('leaves both new files serving with the old notes when setting the notes fails', async () => {
    const fake = makeFakeGh({ failEdit: true });

    const error = await catchRelease(fake);

    expect(error.message).toBe('failed to set notes on release example: edit exploded for example');
    expect(fake.assetContents()).toEqual({ 'example.mp4': NEW_MP4, 'example.vtt': NEW_VTT });
    expect(fake.state.notes).toBe('old-notes');
    expect(fake.calls).toEqual([
      'view:example',
      'upload:example.mp4.tmp',
      'view:example',
      'rename-asset:example.mp4->example.mp4.old',
      'rename-asset:example.mp4.tmp->example.mp4',
      'delete-asset:example.mp4.old',
      'upload:example.vtt.tmp',
      'view:example',
      'rename-asset:example.vtt->example.vtt.old',
      'rename-asset:example.vtt.tmp->example.vtt',
      'delete-asset:example.vtt.old',
      `edit:example:${demosSha}`,
    ]);
  });

  it('fails naming the unreadable release when the listing after the mp4 upload fails', async () => {
    const fake = makeFakeGh({ failViewOnCall: 2 });

    const error = await catchRelease(fake);

    expect(error.message).toBe(`cannot read release example in ${REPO}`);
    expect(fake.assetContents()).toEqual({ 'example.mp4': OLD_MP4, 'example.mp4.tmp': NEW_MP4, 'example.vtt': OLD_VTT });
    expect(fake.state.notes).toBe('old-notes');
    expect(fake.calls).toEqual(['view:example', 'upload:example.mp4.tmp', 'view:example']);
  });

  it('fails naming the unreadable release when the listing after the mp4 upload is not JSON', async () => {
    const fake = makeFakeGh({ corruptViewOnCall: 2 });

    const error = await catchRelease(fake);

    expect(error.message).toBe(`cannot read release example in ${REPO}`);
    expect(fake.assetContents()).toEqual({ 'example.mp4': OLD_MP4, 'example.mp4.tmp': NEW_MP4, 'example.vtt': OLD_VTT });
    expect(fake.state.notes).toBe('old-notes');
    expect(fake.calls).toEqual(['view:example', 'upload:example.mp4.tmp', 'view:example']);
  });

  it('fails naming the uploaded asset when the listing after the mp4 upload misses it', async () => {
    const fake = makeFakeGh({ omitFromListing: 'example.mp4.tmp' });

    const error = await catchRelease(fake);

    expect(error.message).toBe('example.mp4.tmp: uploaded asset not found');
    expect(fake.assetContents()).toEqual({ 'example.mp4': OLD_MP4, 'example.mp4.tmp': NEW_MP4, 'example.vtt': OLD_VTT });
    expect(fake.state.notes).toBe('old-notes');
    expect(fake.calls).toEqual(['view:example', 'upload:example.mp4.tmp', 'view:example']);
  });

  it('strands the old asset aside and reports both failures when the rollback rename fails', async () => {
    const fake = makeFakeGh({ failRenameIntoPlaceFor: 'example.mp4', failRollbackFor: 'example.mp4' });

    const error = await catchRelease(fake);

    expect(error.message).toBe('failed to rename example.mp4.tmp into place: rename into place exploded for example.mp4; failed to restore example.mp4');
    expect(error.cause).toBeInstanceOf(Error);
    expect(error.cause.message).toBe('failed to rename example.mp4.tmp into place: rename into place exploded for example.mp4');
    expect(fake.assetContents()).toEqual({ 'example.mp4.old': OLD_MP4, 'example.mp4.tmp': NEW_MP4, 'example.vtt': OLD_VTT });
    expect(fake.state.notes).toBe('old-notes');
    expect(fake.calls).toEqual([
      'view:example',
      'upload:example.mp4.tmp',
      'view:example',
      'rename-asset:example.mp4->example.mp4.old',
      'rename-asset:example.mp4.tmp->example.mp4',
      'rename-asset:example.mp4.old->example.mp4',
    ]);
  });

  it('fails before any gh call when the mp4 input is missing', async () => {
    rmSync(path.join(root, 'temp', 'demos', 'example', 'example.mp4'));
    const fake = makeFakeGh();

    const error = await catchRelease(fake);

    expect(error.message).toBe('temp/demos/example/example.mp4: no such file');
    expect(fake.calls).toEqual([]);
    expect(fake.assetContents()).toEqual({ 'example.mp4': OLD_MP4, 'example.vtt': OLD_VTT });
  });

  it('fails before any gh call when the captions input is missing', async () => {
    rmSync(path.join(root, 'temp', 'demos', 'example', 'captions.vtt'));
    const fake = makeFakeGh();

    const error = await catchRelease(fake);

    expect(error.message).toBe('temp/demos/example/captions.vtt: no such file');
    expect(fake.calls).toEqual([]);
    expect(fake.assetContents()).toEqual({ 'example.mp4': OLD_MP4, 'example.vtt': OLD_VTT });
  });

  it('fails before any gh call for a plain demos/ directory inside the containing repository', async () => {
    rmSync(path.join(root, 'demos'), { recursive: true, force: true });
    git(root, ['init', '--quiet', '--initial-branch=master']);
    writeFileSync(path.join(root, 'README.md'), 'containing repository\n');
    git(root, ['add', '--all']);
    git(root, ['commit', '--quiet', '--no-verify', '--message', 'chore: containing commit']);
    const containingSha = git(root, ['rev-parse', 'HEAD']).trim();
    mkdirSync(path.join(root, 'demos'));
    writeFileSync(path.join(root, 'demos', 'keep.txt'), 'keep me\n');
    const fake = makeFakeGh();

    const error = await catchRelease(fake);

    expect(error.message).toBe(`demos/ is not a shallow clone of ${REPO}. Leaving it untouched.`);
    expect(fake.calls).toEqual([]);
    expect(fake.state.notes).toBe('old-notes');
    expect(fake.assetContents()).toEqual({ 'example.mp4': OLD_MP4, 'example.vtt': OLD_VTT });
    expect(readFileSync(path.join(root, 'demos', 'keep.txt'), 'utf8')).toBe('keep me\n');
    expect(git(root, ['rev-parse', 'HEAD']).trim()).toBe(containingSha);
  });

  it('fails before any gh call for a shallow clone of another repository', async () => {
    git(path.join(root, 'demos'), ['remote', 'set-url', 'origin', 'https://github.com/someone/other.git']);
    const fake = makeFakeGh();

    const error = await catchRelease(fake);

    expect(error.message).toBe(`demos/ is not a shallow clone of ${REPO}. Leaving it untouched.`);
    expect(fake.calls).toEqual([]);
    expect(fake.state.notes).toBe('old-notes');
    expect(fake.assetContents()).toEqual({ 'example.mp4': OLD_MP4, 'example.vtt': OLD_VTT });
    expect(git(path.join(root, 'demos'), ['rev-parse', 'HEAD']).trim()).toBe(demosSha);
  });

  it('fails before any gh call for a full non-shallow clone of the demo repository', async () => {
    rmSync(path.join(root, 'demos'), { recursive: true, force: true });
    const source = createRepo('demo-video-release-full-', ['README.md']);
    git(root, ['clone', '--quiet', `file://${source}`, path.join(root, 'demos')]);
    rmSync(source, { recursive: true, force: true });
    git(path.join(root, 'demos'), ['remote', 'set-url', 'origin', `https://github.com/${REPO}.git`]);
    const fake = makeFakeGh();

    const error = await catchRelease(fake);

    expect(error.message).toBe(`demos/ is not a shallow clone of ${REPO}. Leaving it untouched.`);
    expect(fake.calls).toEqual([]);
    expect(fake.state.notes).toBe('old-notes');
    expect(fake.assetContents()).toEqual({ 'example.mp4': OLD_MP4, 'example.vtt': OLD_VTT });
  });

  it('fails before any gh call when demos/ is missing', async () => {
    rmSync(path.join(root, 'demos'), { recursive: true, force: true });
    const fake = makeFakeGh();

    const error = await catchRelease(fake);

    expect(error.message).toBe(`demos/ is not a shallow clone of ${REPO}. Leaving it untouched.`);
    expect(fake.calls).toEqual([]);
    expect(fake.assetContents()).toEqual({ 'example.mp4': OLD_MP4, 'example.vtt': OLD_VTT });
  });
});
