import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

const readJson = (relative) => JSON.parse(readFileSync(path.resolve(relative), 'utf8'));

const rootPackage = readJson('package.json');
const rootLockfile = readJson('package-lock.json');
const agentPackage = readJson('agent-lint/package.json');
const agentLockfile = readJson('agent-lint/package-lock.json');
const blocklist = readJson('security/known-malicious-packages.json');

const MIRRORED_OVERRIDES = ['keyv', 'flat-cache', 'file-entry-cache', '@keyv/serialize', '@keyv/bigmap'];
const PINNED_VERSIONS = { 'file-entry-cache': '8.0.0', 'flat-cache': '4.0.1', keyv: '4.5.4' };
const BANNED_NAMES = new Set(['cacheable', 'hookified', 'qified', 'hashery']);
const BANNED_PREFIXES = ['@cacheable/', '@keyv/'];

function packageName(lockfilePath) {
  const marker = 'node_modules/';
  const rest = lockfilePath.slice(lockfilePath.lastIndexOf(marker) + marker.length);
  const segments = rest.split('/');
  return segments[0].startsWith('@') ? `${segments[0]}/${segments[1]}` : segments[0];
}

function eslintVersion(lockfile) {
  return lockfile.packages?.['node_modules/eslint']?.version;
}

function lockedPackages() {
  return Object.entries(agentLockfile.packages ?? {})
    .filter(([lockfilePath]) => lockfilePath.includes('node_modules/'))
    .map(([lockfilePath, entry]) => ({ name: packageName(lockfilePath), version: entry.version }));
}

describe('agent-lint dependency pins', () => {
  it('mirrors the root overrides for the cache families', () => {
    for (const name of MIRRORED_OVERRIDES) {
      expect(agentPackage.overrides?.[name]).toBe(rootPackage.overrides[name]);
    }
  });

  it('holds no package from the compromised cache families', () => {
    const offenders = lockedPackages()
      .filter(({ name }) => BANNED_NAMES.has(name) || BANNED_PREFIXES.some((prefix) => name.startsWith(prefix)))
      .map(({ name, version }) => `${name}@${version}`);
    expect(offenders).toEqual([]);
  });

  it('holds no exact known-malicious version', () => {
    const blocked = new Set();
    for (const campaign of blocklist.campaigns) {
      const packages = campaign.packages ?? {};
      for (const [name, versions] of Object.entries(packages)) {
        for (const version of versions) blocked.add(`${name}@${version}`);
      }
    }
    const offenders = lockedPackages().map(({ name, version }) => `${name}@${version}`).filter((spec) => blocked.has(spec));
    expect(offenders).toEqual([]);
  });

  it('resolves eslint at the same version as the root lockfile', () => {
    expect(eslintVersion(agentLockfile)).toBe(eslintVersion(rootLockfile));
  });

  it('resolves the cache chain at the root-pinned versions', () => {
    const locked = lockedPackages();
    for (const [name, version] of Object.entries(PINNED_VERSIONS)) {
      const versions = [...new Set(locked.filter((entry) => entry.name === name).map((entry) => entry.version))];
      expect(versions).toEqual([version]);
    }
  });
});
