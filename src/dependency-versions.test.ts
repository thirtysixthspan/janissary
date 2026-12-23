import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

type Lockfile = {
  packages: Record<string, { version?: string }>;
};

const lockfilePath = path.join(import.meta.dirname, '..', 'package-lock.json');

function atLeast(version: string, minimum: string): boolean {
  const [major = 0, minor = 0, patch = 0] = version.split('.').map(Number);
  const [minMajor = 0, minMinor = 0, minPatch = 0] = minimum.split('.').map(Number);
  if (major !== minMajor) return major > minMajor;
  if (minor !== minMinor) return minor > minMinor;
  return patch >= minPatch;
}

function installedVersions(name: string): string[] {
  const lockfile = JSON.parse(readFileSync(lockfilePath, 'utf8')) as Lockfile;
  return Object.entries(lockfile.packages)
    .filter(([entry]) => entry.endsWith(`node_modules/${name}`))
    .map(([, pkg]) => pkg.version ?? '');
}

function expectAtLeast(name: string, minimum: string): void {
  const installed = installedVersions(name);
  expect(installed.length).toBeGreaterThan(0);
  expect(installed.filter((version) => !atLeast(version, minimum))).toEqual([]);
}

describe('installed production dependencies', () => {
  it('has dompurify at least 3.5.0 everywhere, so GHSA-hrxw-jjj6-2g2j stays fixed', () => {
    expectAtLeast('dompurify', '3.5.0');
  });

  it('has ws at least 8.23.0 everywhere, so GHSA-37g9-w4hg-h9qr stays fixed', () => {
    expectAtLeast('ws', '8.23.0');
  });

  it('has cross-spawn at least 7.1.1 everywhere, so GHSA-w3gc-668g-rf8f stays fixed', () => {
    expectAtLeast('cross-spawn', '7.1.1');
  });

  it('has hono at least 4.13.26 everywhere, so GHSA-fchq-xxfc-3c5m stays fixed', () => {
    expectAtLeast('hono', '4.13.26');
  });
});
