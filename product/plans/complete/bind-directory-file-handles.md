# Bind directory file handles to their grants

**Complexity: 6/10** — about 285 added lines, seven requirements, and ten verification scenarios (p=5.99)

## Goal

Keep each directory file open bound to the granted directory on hosts that provide confined path resolution. Keep serving on other hosts using the existing JavaScript checks.

## Requirements

1. Resolve files under a verified directory descriptor, as requested by “bind each directory file handle to the granted directory throughout resolution.”
2. Apply the same confinement to nested index requests.
3. Preserve contained relative symlinks where the native primitive permits them.
4. Use the JavaScript path when the addon or host capability is unavailable, per “use it when supported otherwise ignore.”
5. Keep native request denials final, per “never retry the same denied request through the fallback.”
6. Build the native capability in source and published installs without a mandatory compiler or a third-party dependency.
7. Serve only regular file descriptors and release acquired handles on refusal, success, and disconnect.

## Design decisions

- Probe the installed addon with controlled paths to verify kernel confinement independently of HTTP requests.
- Check the grant's device and inode on a directory descriptor and use that descriptor for confined file and index resolution.
- Try an index beneath the grant before opening the requested path as a file, so directories need only search permission. Only a non-directory result for the index lookup selects the file lookup.
- Use the existing content sniffing and range streaming with the resulting open descriptor.
- Keep the native addon build optional and local to the machine running the directory handler, including remote peers.
- Explain why the stream leaves descriptor ownership with the handler and why the capability probe checks both acceptance and refusal.
- Treat an inconclusive native lookup during concurrent changes as a refusal.

## Preserved behavior

1. A replaced directory grant returns 404. “refuses a replaced grant root without reading the replacement index” in `src/directory-server/request.test.ts` guards against serving its replacement.
2. “serves a byte window with range and safety headers” in `src/directory-server/request.test.ts` guards against changing range bytes and response headers.
3. “answers a satisfiable Range with 206, Content-Range, and just that slice” in `src/open/route.test.ts` guards registered-file delivery.
4. The Host and Origin checks still reject non-loopback requests before opening a file, as covered by the non-loopback cases in `src/directory-server/request.test.ts`.

## Assumptions

1. `src/directory-server/request-path.ts:7` defines `DirectoryGrant` with a root, device, and inode.
2. `src/directory-server/request.ts:30` creates the handler on the host serving the directory.

## Existing functionality

1. `src/directory-server/request-path.ts:52` implements the fallback's resolved path, file identity, and root checks.
2. `src/open/route.ts:27` streams from the acquired handle with `autoClose: false`.
3. `scripts/postinstall.mjs:1` runs during source and published installs.

## Implementation steps

1. Add the first-party Node-API addon, an install hook, and a manual optional build command. Run `$janissary/scripts/run.mjs check-diff`.
2. Select native confinement by a host probe, retain the JavaScript path, and adapt native descriptors to the existing sniffing and streaming path. Run `$janissary/scripts/run.mjs check-diff`.
3. Add the tests below and update `product/specs/serve.md` with host capability, fallback, and request refusal behavior. Run `$janissary/scripts/run.mjs check-diff`.

## Tests

- In `src/directory-server/request.test.ts`, exercise the installed addon using contained files, relative symlinks, indexes, refused paths, nonregular targets, range streaming, and descriptor cleanup. Use deterministic doubles for capability errors and for asserting that a denied native open cannot reach the JavaScript opener. Continue to run the existing tests with the fallback selected.

## Out of scope

The remaining PR backlog items, response policy changes, and the remote protocol.

## Verification

Run `$janissary/scripts/run.mjs check-diff`, build with `npm run build:directory-confinement`, and run the directory HTTP and registered-file suites. Confirm the installed addon tests execute on macOS and check the package contents with `npm pack --dry-run --ignore-scripts`. The native fixtures should return the expected bytes and reject out-of-grant targets, and the mocked native denial must leave the fallback opener untouched. Record Linux runtime coverage separately.

The scoped diff gate passed. On macOS 26.6.2, the installed addon passed the kernel probe and all nine native HTTP cases ran. The focused directory, registered-file, and app HTTP suites passed all 101 cases, including the JavaScript fallback and native denial checks. The npm tarball contained the source and build script. In an extracted package, postinstall succeeded with a missing compiler and the loader chose the fallback. Ordinary postinstall built the addon, and the compiled loader selected it. Linux native runtime was unavailable in this workspace. This work unit's directory handler was exercised over a loopback HTTP test listener. The serve command and its remote transport are later work units.
