<!-- This file is for maintaining work items tied to a pull request and lives on a pull request's own branch while that pull request is open. It should be empty on master, holding no more than this comment and the heading. -->

# pull-request

* Guard the install `bin/` that now heads every spawn's PATH, so a file added there cannot silently shadow a system command in every terminal.

Existing Issue: `withInstallBin` puts the whole install `bin/` first on the PATH of every spawn, confined or not, local or remote, so any executable file later committed to `bin/` with a common command's name takes precedence over the system's copy in every shell tab, harness, and agent, while nothing checks what `bin/` holds. Severity: 4/10

Existing Risk: 4/10 - A careless or malicious change that adds an executable such as `bin/git` or `bin/node` to the package hijacks that command for every process Janissary starts, including unconfined shell tabs, and no test or review signal names the effect.

Proposal Risk: 2/10 - A test fails whenever `bin/` gains an executable that is not a declared package `bin` entry. The settled decision to put the whole directory on PATH stays, so a declared entry with a colliding name would still need a reviewer to catch it.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2664 "pin the executables in the install bin/ that heads every spawn's PATH". Add a test, for example in `src/sandbox/environment.test.ts` beside `puts the install bin/ first on PATH, keeping the rest in order without repeating it`. It reads `package.json` `bin`, lists `path.join(janissaryRoot(), 'bin')`, and asserts that every file with any executable mode bit is the target of a declared `bin` entry. Today those are `janus.mjs` and `serve-web`, and the non-executable `read-log-since.mjs` and `server-log.mjs` are allowed. It also asserts that no declared entry's name collides with a short list of common system commands (`git`, `node`, `npm`, `npx`, `sh`, `bash`, `zsh`, `env`, `ls`, `python3`). Add one sentence to the PATH paragraph of `product/specs/sandbox.md` and to the comment on `withInstallBin` in `src/sandbox/environment.ts`, saying that the install's `bin/` must hold only the package's own declared executables because it shadows every later PATH entry. No change to `withInstallBin` itself.
