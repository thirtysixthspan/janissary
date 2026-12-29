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
