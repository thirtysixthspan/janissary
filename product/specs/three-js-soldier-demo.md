# Three.js soldier demo

### Vendored library integrity

The demo's bundled 3D library is an exact pinned build whose contents are verified before the automated checks evaluate it. Any change to the bundled bytes makes the check fail first, even a change that would preserve the library's apparent version and features, so a tampered or corrupted bundle cannot pass silently.

The bundle can be rebuilt from its pinned upstream release through the project's scripted generation path. That path verifies the release against the supply-chain blocklist before downloading anything, rebuilds the bundle and its upstream license beside it, and reports the rebuilt bundle's fingerprint. A rebuild that reproduces the pinned fingerprint leaves the demo unchanged; a different fingerprint must be reviewed and re-pinned deliberately.
