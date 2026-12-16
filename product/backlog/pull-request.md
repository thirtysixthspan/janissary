<!-- This file is for maintaining work items tied to a pull request and lives on a pull request's own branch while that pull request is open. It should be empty on master, holding no more than this comment and the heading. -->

# pull-request

* Add the missing collar, waistband, and boot-foot lofts to the runtime loft assertions so every lofted part is pinned by name and geometry.

Existing Issue: The new named-loft runtime test lists ten of the fourteen loft meshes the demo builds, leaving the linen collar and waistband asserted only by name in the detail test and each boot foot asserted nowhere, so a boot foot can disappear or the collar or waistband can stop being a loft while every loft test still passes. Severity: 3/10

Existing Risk: 3/10 - A later edit that deletes a boot foot or converts the collar or waistband to a non-loft mesh passes the automated checks, leaving the loss to be caught only by manual browser inspection.

Proposal Risk: 1/10 - The added names are deterministic runtime facts about geometry the harness already builds, but they still cannot prove real WebGL rendering or placement, so manual inspection remains necessary.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2645 "add the missing collar, waistband, and boot-foot lofts to the runtime loft assertions". In scripts/demo-janus.test.mjs, extend the part-name list in the test that builds the named loft meshes with runtime buffer geometry with 'linen-collar', 'waistband', 'right-boot-foot', and 'left-boot-foot', so the existing assertions require a runtime mesh carrying one of the harness buffer geometries for every loft mesh instance built in demo/janus/soldier.js, including the boot feet built inside the per-side boot loop. Keep the hierarchy, detail, geometry-invariant, palette, no-network, startup, and vendored-bundle tests unchanged, and change no behavior in demo/janus/soldier.js. Verify with the diff-scoped check for scripts/demo-janus.test.mjs and confirm the startup success, palette-anchor, no-network, and vendored-bundle tests still pass untouched.
