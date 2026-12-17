import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, renameSync, rmSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export function buildDirectoryConfinement() {
  if (process.platform !== 'darwin' && process.platform !== 'linux') return;
  const source = fileURLToPath(new URL('../native/directory-open/confinement.c', import.meta.url));
  const output = path.join(path.dirname(source), 'dist', 'directory-open.node');
  const pending = `${output}.${process.pid}.tmp`;
  try {
    const prefixes = [process.env.npm_config_nodedir, path.dirname(process.execPath), '/usr', '/usr/local'];
    const headers = prefixes.filter(Boolean)
      .flatMap((prefix) => [path.resolve(prefix, 'include/node'), path.resolve(prefix, '../include/node'), prefix])
      .find((directory) => existsSync(path.join(directory, 'node_api.h')));
    if (!headers) throw new Error('Node-API headers are unavailable');

    mkdirSync(path.dirname(output), { recursive: true });
    const linking = process.platform === 'darwin' ? ['-bundle', '-undefined', 'dynamic_lookup'] : ['-shared'];
    const result = spawnSync(process.env.CC || 'cc', [
      '-std=c11', '-O2', '-fPIC', '-Wall', '-Wextra', '-Werror', ...linking, '-I', headers, source, '-o', pending,
    ], { encoding: 'utf8' });
    if (result.status !== 0) throw new Error(result.error?.message ?? result.stderr.trim());
    renameSync(pending, output);
  } catch (error) {
    console.warn('Optional directory confinement build skipped.', error.message);
  } finally {
    try {
      rmSync(pending, { force: true });
    } catch {
      // The pending output is never loaded.
    }
  }
}

if (import.meta.main) buildDirectoryConfinement();
