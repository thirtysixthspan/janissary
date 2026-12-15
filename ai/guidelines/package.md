# Package updates

**Check package updates against the supply-chain blocklist before changing their versions.** The list lives in [`security/known-malicious-packages.json`](../../security/known-malicious-packages.json) and is enforced by:

```bash
$janissary/scripts/run.mjs check-malicious-package <pkg>@<version> ...          # gate package update targets
$janissary/scripts/run.mjs check-malicious-package --audit ./package-lock.json  # scan this checkout's lockfile
$janissary/scripts/run.mjs check-malicious-package --audit ./some.lock.json     # scan a named lockfile
```

The bare `--audit` scans the lockfile beside the script. Run through `$janissary`, that's the installation's own lockfile, not the checkout you're working in, so name the lockfile you mean. The gate reads the file it is given, resolved against the working directory, and prints the file it audited.

For a package update target, exit codes are `0` clean, `2` BLOCKED (an exact known-malicious release), `3` QUARANTINED (a package or scope from a compromised maintainer account, at a version not yet known to be bad), and `1` when the check itself failed. Do not install or update a BLOCKED version, and do not update to a QUARANTINED version; choose a different update target. A quarantined version already pinned in the lockfile may be installed as part of the existing dependency tree. In `--audit` mode, quarantined entries are reported but do not fail the audit; exact known-malicious versions still fail it. A failed check is never permission to proceed.

Every package-update playbook in `ai/tasks/` runs this gate before touching `node_modules/`. When a new incident is disclosed, add a campaign object to the JSON rather than editing the script.
