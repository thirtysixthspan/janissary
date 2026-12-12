// The checkout a capture run photographs, resolved from the working directory rather than from
// this script's own tree. The runner may load the capture from the janissary installation
// (`$janissary/scripts/run.mjs`), whose tree a sandboxed workspace cannot read outside `ai/`
// and `scripts/` — rooting there spawned an app entry the sandbox refused with EPERM. Walking
// up from cwd finds the checkout that ships the capture fixtures; `scriptRoot` is only the
// fallback for a working directory with no such checkout above it (a host run against the
// installation itself). Everything the scripts *do* still happens in that working directory —
// see script-path.mjs for the same split.
import { existsSync } from 'node:fs';
import path from 'node:path';

const FIXTURES_RELATIVE = path.join('scripts', 'docs-screenshots', 'fixtures');

export function resolveProjectRoot(startDirectory, scriptRoot, pathExists = existsSync) {
  let directory = path.resolve(startDirectory);
  for (;;) {
    if (pathExists(path.join(directory, FIXTURES_RELATIVE))) return directory;
    const parent = path.dirname(directory);
    if (parent === directory) return scriptRoot;
    directory = parent;
  }
}
