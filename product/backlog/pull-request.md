<!-- This file is for maintaining work items tied to a pull request and lives on a pull request's own branch while that pull request is open. It should be empty on master, holding no more than this comment and the heading. -->

# pull-request

* Share the hostname extractor that the public destination check and its guarded transport duplicate.

Existing Issue: The new destination check and the new transport each define the same bracket-stripping hostname extractor, so two security-critical layers parse the URL host independently. Severity: 3/10

Existing Risk: 4/10 - A later edit to one extractor, such as a different treatment of bracketed IPv6 or a trailing dot, makes the initial destination check validate one host while the connection-time guard validates another and reopens a bypass of the public-only boundary.

Proposal Risk: 1/10 - One shared helper covered by tests leaves both layers calling the same parser and changes no fetch behavior.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2306 "Share hostname extraction between the public destination guard and its guarded transport". Add one exported hostname helper, for example urlHost(url: URL): string, in a small new module under src/web/fetch, and replace the identical private hostOf functions in src/web/fetch/public-destination.ts and src/web/fetch/public-transport.ts with calls to it. The inline extraction in src/web/providers/local-rules.ts has the same shape and may use the helper too, but keep that file's trailing-dot handling and HTTP-upgrade rule unchanged; leave that part out if it would widen the work. Add colocated tests for the helper covering an ordinary hostname, an uppercase hostname, a bracketed IPv6 literal, and a bracketed IPv4-mapped literal, and rerun the existing public-addresses, public-destination, public-transport, public-registry, and local-rules suites untouched so the initial check and the connection-time check are proven to see the same host.
