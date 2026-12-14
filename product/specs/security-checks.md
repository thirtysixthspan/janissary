# Security checks

`npm run security` is the developer security gate. It runs the secrets scan, then the dependency vulnerability audit.

### Secrets scan

`npm run security:secrets` scans the working tree and git history for committed credentials with gitleaks, a standalone tool installed separately from the project's npm dependencies. When gitleaks is installed, its own output appears unchanged and the command exits with gitleaks's own status, so a reported leak fails the command and stops the gate.

The scan reads the repository's gitleaks config, which extends the default rules. One supplied test key is allowlisted in that config so test material does not fail the scan, and every other credential the default rules match is still reported and fails the gate.

When gitleaks is not installed, the command does not fail. It prints a warning that gitleaks is not installed and secrets were not scanned, says how to install it, and exits successfully. The security gate then goes on to the dependency audit.

### Dependency audit

`npm run security:deps` audits the locked production dependencies for known vulnerabilities.

### agent-lint dependency pins

The `agent-lint` package installs separately from the root package. Its install pins the same older cache-related transitive dependency versions as the root install, so a fresh agent-lint install cannot resolve the compromised cache families' newer releases, and neither install's lockfile contains a known-malicious version.
