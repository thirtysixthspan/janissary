#!/usr/bin/env node
// Regenerate the vendored Three.js global bundle for the Janissary soldier demo.
//
//   ./scripts/run.mjs vendor-three-global
//
// Gates three@0.187.0 on the malicious-package blocklist, packs that exact
// release into a scratch directory under temp/, bundles the
// upstream module and core builds plus RoomEnvironment with the repository
// esbuild as a minified IIFE exposing the global THREE, copies the upstream
// LICENSE beside the bundle, and prints the final bundle's SHA-256. Run from
// the project root after installing dependencies. A blocked, quarantined, or
// failed gate stops the run before anything is downloaded or written.

import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';

const VERSION = '0.187.0';
const TARGET_DIR = path.resolve('demo/janus/vendor/three-0.187.0');
const TARGET_BUNDLE = path.join(TARGET_DIR, 'three.global.js');
const TARGET_LICENSE = path.join(TARGET_DIR, 'LICENSE');
const ENTRY_SOURCE = [
  "export * from './package/build/three.module.js';",
  "export * from './package/build/three.core.js';",
  "export { RoomEnvironment } from './package/examples/jsm/environments/RoomEnvironment.js';",
  '',
].join('\n');

try {
  execFileSync(process.execPath, [path.join(import.meta.dirname, 'run.mjs'), 'check-malicious-package', `three@${VERSION}`], { stdio: 'inherit' });
} catch (error) {
  process.exit(typeof error.status === 'number' ? error.status : 1);
}

const esbuildBin = path.join(process.cwd(), 'node_modules', '.bin', 'esbuild');
if (!existsSync(esbuildBin)) {
  console.error(`vendor-three-global: no esbuild at ${esbuildBin}; run npm install in this project first.`);
  process.exit(1);
}

const scratchParent = path.resolve('temp');
mkdirSync(scratchParent, { recursive: true });
const scratch = mkdtempSync(path.join(scratchParent, 'vendor-three-'));
try {
  execFileSync('npm', ['pack', `three@${VERSION}`, '--pack-destination', scratch], { stdio: 'ignore' });
  const tarball = path.join(scratch, `three-${VERSION}.tgz`);
  if (!existsSync(tarball)) {
    throw new Error(`npm pack did not produce ${tarball}`);
  }
  execFileSync('tar', ['-xzf', tarball, '-C', scratch], { stdio: 'inherit' });
  const packageDir = path.join(scratch, 'package');
  const entryPath = path.join(scratch, 'entry.js');
  writeFileSync(entryPath, ENTRY_SOURCE);
  const bundledPath = path.join(scratch, 'three.global.js');
  execFileSync(esbuildBin, [entryPath, '--bundle', '--minify', '--format=iife', '--global-name=THREE', `--outfile=${bundledPath}`], { stdio: 'inherit' });
  const coreSource = readFileSync(path.join(packageDir, 'build/three.core.js'), 'utf8');
  const banner = coreSource.match(/^\/\*\*[\s\S]*?\*\//)?.[0];
  if (!banner) {
    throw new Error('upstream core build has no leading license banner');
  }
  mkdirSync(TARGET_DIR, { recursive: true });
  const bundle = Buffer.concat([Buffer.from(`${banner}\n`, 'utf8'), readFileSync(bundledPath)]);
  writeFileSync(TARGET_BUNDLE, bundle);
  copyFileSync(path.join(packageDir, 'LICENSE'), TARGET_LICENSE);
  console.log(createHash('sha256').update(bundle).digest('hex'));
} finally {
  rmSync(scratch, { recursive: true, force: true });
}
