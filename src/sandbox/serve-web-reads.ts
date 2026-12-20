import { existsSync } from 'node:fs';
import path from 'node:path';
import { dualPath } from './resolve.js';
import { packageTreeReadDirs, type AdapterReadDir } from './role-adapter-reads.js';

// What `bin/serve-web` runs, carved in read-only so a web server started from a workspaced shell can
// start inside the sandbox: the compiled server in `dist/serve-web/`, the source in `src/serve-web/`
// with the checkout's `tsx` closure for an unbuilt checkout, and the install's `package.json`, which
// Node reads to decide that the launcher and the compiled server are ES modules. A directory that
// is not there, as in a published install without dev dependencies, adds no carve-in for it.

export type ServeWebReads = {
  // `dist/serve-web/`, `src/serve-web/`, and the `tsx` closure, for whichever exist.
  dirs: AdapterReadDir[];
  // The install's own `package.json` file, carved in as one literal file rather than the root.
  packageJson: AdapterReadDir;
};

function tsxClosure(installRoot: string): AdapterReadDir[] {
  const tsxDir = path.join(installRoot, 'node_modules', 'tsx');
  if (!existsSync(path.join(tsxDir, 'package.json'))) return [];
  try {
    return packageTreeReadDirs(tsxDir);
  } catch {
    return [];
  }
}

export function serveWebReads(installRoot: string): ServeWebReads {
  const dirs = [path.join(installRoot, 'dist', 'serve-web'), path.join(installRoot, 'src', 'serve-web')]
    .filter((dir) => existsSync(dir))
    .map((dir) => dualPath(dir));
  return { dirs: [...dirs, ...tsxClosure(installRoot)], packageJson: dualPath(path.join(installRoot, 'package.json')) };
}

export function serveWebReadParams(reads: ServeWebReads): string[] {
  return [
    '-D', `SERVE_WEB_PACKAGE_JSON_L=${reads.packageJson.literal}`,
    '-D', `SERVE_WEB_PACKAGE_JSON_R=${reads.packageJson.real}`,
    ...reads.dirs.flatMap((dirs, index) => [
      '-D', `SERVE_WEB_READ_${index}_L=${dirs.literal}`,
      '-D', `SERVE_WEB_READ_${index}_R=${dirs.real}`,
    ]),
  ];
}

// The rule lines naming those params, inside `installReadRule`'s read allow.
export function serveWebReadRules(dirCount: number): string {
  const dirs = Array.from({ length: dirCount }, (_, index) => `  (subpath (param "SERVE_WEB_READ_${index}_L"))\n  (subpath (param "SERVE_WEB_READ_${index}_R"))`);
  return ['  (literal (param "SERVE_WEB_PACKAGE_JSON_L"))', '  (literal (param "SERVE_WEB_PACKAGE_JSON_R"))', ...dirs].join('\n');
}
