import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { loadScriptNames } from './manifest.js';

function writeManifest(directory: string, contents: string): void {
  mkdirSync(directory, { recursive: true });
  writeFileSync(path.join(directory, 'package.json'), contents);
}

function writeJsonManifest(directory: string, value: unknown): void {
  writeManifest(directory, JSON.stringify(value));
}

describe('loadScriptNames', () => {
  it('returns exactly the scripts keys with exact-case membership, ignoring values', () => {
    const configDir = mkdtempSync(path.join(tmpdir(), 'agent-lint-missing-package-script-'));
    try {
      writeJsonManifest(configDir, { scripts: { build: 'tsc', lint: 123, test: 'vitest' } });
      const result = loadScriptNames(configDir, undefined);
      expect(result).toEqual(new Set(['build', 'lint', 'test']));
      expect(result?.has('build')).toBe(true);
      expect(result?.has('Build')).toBe(false);
      expect(result?.has('lint')).toBe(true);
    } finally {
      rmSync(configDir, { recursive: true, force: true });
    }
  });

  it('resolves the default manifest, a relative prefix, an absolute prefix, and an empty prefix', () => {
    const configDir = mkdtempSync(path.join(tmpdir(), 'agent-lint-missing-package-script-'));
    try {
      writeJsonManifest(configDir, { scripts: { build: 'default' } });
      writeJsonManifest(path.join(configDir, 'sub'), { scripts: { lint: 'relative' } });
      writeJsonManifest(path.join(configDir, 'elsewhere'), { scripts: { test: 'absolute' } });
      expect(loadScriptNames(configDir, undefined)).toEqual(new Set(['build']));
      expect(loadScriptNames(configDir, '')).toEqual(new Set(['build']));
      expect(loadScriptNames(configDir, 'sub')).toEqual(new Set(['lint']));
      expect(loadScriptNames(configDir, path.join(configDir, 'elsewhere'))).toEqual(
        new Set(['test']),
      );
    } finally {
      rmSync(configDir, { recursive: true, force: true });
    }
  });

  it('returns null for a missing manifest, a directory manifest, invalid JSON, and an empty file', () => {
    const configDir = mkdtempSync(path.join(tmpdir(), 'agent-lint-missing-package-script-'));
    try {
      const missingDir = path.join(configDir, 'missing');
      mkdirSync(missingDir, { recursive: true });
      expect(loadScriptNames(missingDir, undefined)).toBeNull();

      const directoryDir = path.join(configDir, 'directory');
      mkdirSync(path.join(directoryDir, 'package.json'), { recursive: true });
      expect(loadScriptNames(directoryDir, undefined)).toBeNull();

      const invalidDir = path.join(configDir, 'invalid');
      writeManifest(invalidDir, '{ not json');
      expect(loadScriptNames(invalidDir, undefined)).toBeNull();

      const emptyDir = path.join(configDir, 'empty');
      writeManifest(emptyDir, '');
      expect(loadScriptNames(emptyDir, undefined)).toBeNull();
    } finally {
      rmSync(configDir, { recursive: true, force: true });
    }
  });

  it('returns null for a top-level non-object document', () => {
    const configDir = mkdtempSync(path.join(tmpdir(), 'agent-lint-missing-package-script-'));
    try {
      const documents = ['[]', 'null', '"text"', '42', 'true'];
      documents.forEach((document, index) => {
        const dir = path.join(configDir, `case-${index}`);
        writeManifest(dir, document);
        expect(loadScriptNames(dir, undefined)).toBeNull();
      });
    } finally {
      rmSync(configDir, { recursive: true, force: true });
    }
  });

  it('returns an empty set, never null, when scripts is absent or not a record', () => {
    const configDir = mkdtempSync(path.join(tmpdir(), 'agent-lint-missing-package-script-'));
    try {
      const manifests: unknown[] = [
        {},
        { scripts: null },
        { scripts: 'build' },
        { scripts: 42 },
        { scripts: true },
        { scripts: ['build'] },
      ];
      manifests.forEach((manifest, index) => {
        const dir = path.join(configDir, `case-${index}`);
        writeJsonManifest(dir, manifest);
        const result = loadScriptNames(dir, undefined);
        expect(result).not.toBeNull();
        expect(result).toEqual(new Set<string>());
        expect(result?.has('build')).toBe(false);
      });
    } finally {
      rmSync(configDir, { recursive: true, force: true });
    }
  });

  it('loads once per resolved path after a rewrite', () => {
    const configDir = mkdtempSync(path.join(tmpdir(), 'agent-lint-missing-package-script-'));
    try {
      writeJsonManifest(configDir, { scripts: { build: 'first' } });
      expect(loadScriptNames(configDir, undefined)).toEqual(new Set(['build']));
      writeJsonManifest(configDir, { scripts: { lint: 'second' } });
      expect(loadScriptNames(configDir, undefined)).toEqual(new Set(['build']));
    } finally {
      rmSync(configDir, { recursive: true, force: true });
    }
  });

  it('keeps a null result after a missing manifest is created', () => {
    const configDir = mkdtempSync(path.join(tmpdir(), 'agent-lint-missing-package-script-'));
    try {
      expect(loadScriptNames(configDir, undefined)).toBeNull();
      writeJsonManifest(configDir, { scripts: { build: 'created' } });
      expect(loadScriptNames(configDir, undefined)).toBeNull();
    } finally {
      rmSync(configDir, { recursive: true, force: true });
    }
  });

  it('shares one cache entry for prefixes that normalise to the same path', () => {
    const configDir = mkdtempSync(path.join(tmpdir(), 'agent-lint-missing-package-script-'));
    try {
      writeJsonManifest(path.join(configDir, 'sub'), { scripts: { build: 'first' } });
      expect(loadScriptNames(configDir, 'sub')).toEqual(new Set(['build']));
      writeJsonManifest(path.join(configDir, 'sub'), { scripts: { lint: 'second' } });
      expect(loadScriptNames(configDir, './sub')).toEqual(new Set(['build']));
    } finally {
      rmSync(configDir, { recursive: true, force: true });
    }
  });

  it('loads a different manifest path fresh', () => {
    const configDir = mkdtempSync(path.join(tmpdir(), 'agent-lint-missing-package-script-'));
    try {
      writeJsonManifest(configDir, { scripts: { build: 'default' } });
      writeJsonManifest(path.join(configDir, 'other'), { scripts: { lint: 'other' } });
      expect(loadScriptNames(configDir, undefined)).toEqual(new Set(['build']));
      expect(loadScriptNames(configDir, 'other')).toEqual(new Set(['lint']));
      expect(loadScriptNames(configDir, undefined)).toEqual(new Set(['build']));
    } finally {
      rmSync(configDir, { recursive: true, force: true });
    }
  });
});
