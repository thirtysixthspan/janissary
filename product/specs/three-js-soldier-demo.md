# Three.js soldier demo

### Vendored library integrity

The demo's bundled 3D library is an exact pinned build whose contents are verified before the automated checks evaluate it. Any change to the bundled bytes makes the check fail first, even a change that would preserve the library's apparent version and features, so a tampered or corrupted bundle cannot pass silently.

The bundle can be rebuilt from its pinned upstream release through the project's scripted generation path. That path verifies the release against the supply-chain blocklist before downloading anything, rebuilds the bundle and its upstream license beside it, and reports the rebuilt bundle's fingerprint. A rebuild that reproduces the pinned fingerprint leaves the demo unchanged; a different fingerprint must be reviewed and re-pinned deliberately.

### Startup outcomes

If the bundled 3D viewer library fails to load, the centered message slot shows `This demo could not load its 3D viewer.` instead of staying on the loading line. If WebGL is unavailable in the browser — including when the browser's WebGL probe itself throws instead of returning a context — or the renderer fails to start, the slot instead shows `This demo requires WebGL, which is unavailable in this browser.`

The message slot is a polite live region, so assistive technology announces the change when a failure sentence replaces the loading line. When the first frame renders successfully, the message slot is hidden and the page records that the first frame has rendered, so a later script load failure does not replace the rendered scene with a failure sentence and no success announcement is expected.
