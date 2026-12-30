# Main fixture

See missing/prose.mjs and missing/prose.sh in prose.
`missing/span.mjs` and `missing/span.sh` in spans.
```bash
node missing/fenced.mjs
bash missing/fenced.sh
```
`missing/twice.mjs` and `missing/twice.mjs` again.
`tools/build.mjs`, `./tools/build.mjs`, and `$janissary/tools/build.mjs` exist.
`$janissary/missing/build.mjs` is missing.
`tools/folder.mjs` names a directory.
`manifest.mjs` is a bare file name.
`missing/<script>.mjs` and `missing/*.sh` hold placeholders.
`$root/missing/x.mjs`, `tools/$name.mjs`, and `~/missing/x.sh` are filled in by the shell.
`--log=missing/x.mjs` and `origin/master:missing/x.mjs` are not plain paths.
`missing/a.mjs` comes before an ignored path.
`ignored/b.mjs` is ignored.
`missing/c.mjs` comes after an ignored path.
`./Tools/Build.mjs` differs only in case.
`./scripts/run.mjs check-diff`, `./scripts/run.mjs pr-commit`, and `./scripts/run.mjs plain` exist.
`./scripts/run.mjs check-dif` is missing.
```bash
$janissary/scripts/run.mjs check-dif
```
Run ./scripts/run.mjs check-dif in plain text.
`./scripts/run.mjs e2e` names a directory.
`./scripts/run.mjs e2e/session.mjs` exists beside the runner.
`./scripts/run.mjs Check-Diff` differs only in case.
`$janissary/scripts/run.mjs Check-Diff` differs only in case.
`bash missing/first.sh && ./scripts/run.mjs check-dif && bash missing/last.sh` mixes both kinds.
`$root/scripts/run.mjs check-dif` and `$root/scripts/run.mjs e2e/other.mjs` have an unknown runner.
`./scripts/run.mjs E2E` matches only a directory in another case.
`bash missing/x.sh$SUFFIX`, `bash missing/x.sh.$ENV`, `bash missing/x.sh"$suffix"`, `bash missing/x.sh"-$env"`, and `bash "missing/x.sh"$suffix` run into a variable.
`--log="missing/x.sh"` and `--log='missing/x.sh'` are quoted option values.
`./scripts/run.mjs check-"$kind"` runs into a quoted variable.
`bash "$dir" "missing/x.sh"` quotes a separate path.
`x=$(node "missing/x.mjs")` quotes a path inside a substitution.
`{"cwd":"$dir","command":"missing/x.mjs"}` quotes a JSON value.
`bash -x missing/x.sh` and `node a.mjs --log missing/x.sh` name a path after an option.
Run ./scripts/run.mjs e2e/session.mjs first, then ./scripts/run.mjs e2e/gone.mjs in plain text.
`./scripts/run.mjs "e2e/session.mjs"` and `./scripts/run.mjs 'e2e/session.mjs'` quote the name.
`./scripts/run.mjs e2e/session.mjs$X` and `./scripts/run.mjs e2e/session.mjs<x>` run into a variable and a placeholder.
`./scripts/run.mjs ./e2e/session.mjs` starts at the runner's directory.
`./scripts/run.mjs check-diff missing/x.sh` and `./scripts/run.mjs --log missing/x.sh` name a path later in the command.
Use ./scripts/run.mjs `missing/x.sh` in separate spans, or ./scripts/run.mjs
missing/x.sh on the next line.
```bash
# Then run ./scripts/run.mjs check-diff.
# Then run ./scripts/run.mjs check-dif.
```
```bash
bash /tmp/install.sh && node "/opt/missing/x.mjs" && bash missing/x.sh
```
`bash /tmp/install.sh` is a command in a span, and /opt/missing/x.mjs is in prose.
`/scripts/run.mjs check-dif` and `/opt/tool/scripts/run.mjs check-dif missing/x.sh` have a runner outside the project.
`bash "$dir/"missing/x.sh`, `bash $dir/"missing/x.sh"`, `bash $(cat root)missing/x.sh`, `bash "$(pwd)/"missing/x.sh`, and `bash "$(dirname "$0")/"missing/x.sh` join a relative path to a shell value.
`"$dir/"scripts/run.mjs check-dif` joins a relative runner to a shell value.
`<checkout>/scripts/run.mjs check-dif missing/x.sh` has a placeholder in the runner's path.
`./scripts/run.mjs Pr-Commit` differs only in case from a `.sh` script.
`./scripts/run.mjs Plain` differs only in case from a script with no extension.
`"$janissary/scripts/run.mjs" check-dif` and `'./scripts/run.mjs' check-dif` quote the runner.
`"$root/scripts/run.mjs" check-dif` quotes a runner in an unknown directory.
`"$janissary/scripts/run.mjs" e2e/session.mjs` exists, and "./scripts/run.mjs" e2e/gone.mjs is in plain text.
`config/setup.sh.template` and `lib/index.mjs.map` have a second suffix.
Run missing/x.sh. _Then run missing/x.sh._
`cd scripts && node e2e/session.mjs` changes directory first.
`git add scripts/run.mjs scripts/check-diff.mjs`, `wc -l scripts/run.mjs main.md`, and `git add ./scripts/run.mjs tools` take the runner as a file.
`git add scripts/run.mjs missing/x.sh` and `git add "scripts/run.mjs" "missing/x.sh"` add a missing file beside the runner.
`node ./scripts/run.mjs check-dif`, `LOG=1 ./scripts/run.mjs check-dif`, and `git add scripts/run.mjs && ./scripts/run.mjs check-dif` run the runner.
Run git add scripts/run.mjs missing/x.sh in plain text.
```js
import { openSession } from './session.mjs';
import './setup.mjs';
export * from '../missing/helpers.mjs';
import {
  first,
  second as other,
} from "./missing/names.mjs";
import a from './a.mjs'; import b from 'package/b.mjs';
const lazy = await import('./lazy.mjs');
const { c } = require('./c.mjs');
```
```
import { openSession } from './session.mjs';
```
`import { openSession } from './session.mjs'` is an import in a span.
```
node "./missing/x.mjs"
npm run import "./missing/x.mjs"
export MODE=fast # copied from "./missing/x.sh"
const script = './missing/x.mjs';
```
```bash
node -e "import('./missing/x.mjs')"
node --input-type=module -p "run(); import './missing/x.mjs'"
node --eval 'require("./missing/x.mjs")'
```
In plain text, import './missing/x.mjs' is checked.
`missing/x.sh.<env>` and `missing/x.sh<env>` run into a placeholder, and so does missing/x.sh.<env> in plain text.
`missing/x.sh{,.bak}`, `missing/x.sh*`, and `missing/x.sh?` run into a brace or a glob character.
**Run missing/x.sh** is in bold. Is it missing/x.sh? It is missing/x.sh<br>on two lines.
`bash missing/x.sh>out.log` and `bash missing/x.sh<in.txt` redirect, and `/* missing/x.sh*/` closes a comment.
`config/setup.sh.1` has a numbered suffix.
`grep '"' "$f" "missing/x.sh"` and `cut -d'"' -f1 "$f" "missing/x.sh"` hold a double quote in single quotes.
Don't set "$dir" or 'missing/x.sh' and don't quote $dir or "missing/x.sh" in plain text.
`bash "$dir/my files/"missing/x.sh` joins a path to a quoted directory with a space.
`echo "$dir` opens a quote, and `node "missing/x.mjs"` is another span.
Don't put "users' $dir" before "missing/x.sh".
```bash
node -e "const x = require('./missing/x.mjs')"
node -e "run()" --log="require('./missing/option.mjs')"
```
`node -p "const x = import('./missing/y.mjs')"`
```bash
true&&./scripts/run.mjs check-diff
true&scripts/run.mjs gone
true&&scripts/run.mjs gone
scripts/a.sh&&scripts/b.sh
LOG=1&&"missing/x.sh"
```
