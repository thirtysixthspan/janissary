<!-- This file is for maintaining work items tied to a pull request and lives on a pull request's own branch while that pull request is open. It should be empty on master, holding no more than this comment and the heading. -->

# pull-request

* Share the kaftan skirt-edge calculation between the skirt mesh and the new binding curves instead of duplicating it.

Existing Issue: The new `Costume_Kaftan_Binding` loops in `demo/yusuf/source/costume.py` copy the skirt mesh's waist-to-hem interpolation, radial interpolation, fold, and hem-wave expressions and constants inline instead of sharing one calculation, so the same edge geometry is defined in two places. Severity: 2/10

Existing Risk: 3/10 - A future skirt profile or hem adjustment can update only the skirt loop and leave the binding tubes detached from or cutting through the kaftan front edges, a cosmetic defect the existing GLB test does not detect.

Proposal Risk: 1/10 - Extracting one pure point helper used by both loops removes the drift while producing identical coordinates, though it must preserve the current evaluation order and constants so the rebuilt model does not shift.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2655 "share the kaftan skirt-edge calculation with the binding curves". In demo/yusuf/source/costume.py, extract the per-(theta, t) computation currently duplicated between the `Costume_Kaftan_Skirt` vertex loop and the `Costume_Kaftan_Binding` control-point loop in build_kaftan into one module-level or nested helper that computes delta, split, hem_z, z, rx, ry, fold, hem_wave, and returns the (x, y, z) point. Have the skirt loop call it with each grid theta and t, and have the binding loop call it with `theta = -math.pi / 2.0 + side * 0.44` and the existing t stations (0.0, 0.34, 0.67, 1.0) so the binding uses the same lowered hem point 0.57. Keep identical constants, vertex order, faces, materials, solidify thickness, binding tube radii, segments, steps, and pelvis binding so the rebuilt demo/yusuf/yusuf.glb does not move; no test covers binding placement, so verify by rebuilding with demo/yusuf/source/build.py in headless Blender and comparing the binding points against the skirt split edge and running the existing demo-yusuf server test unchanged.
