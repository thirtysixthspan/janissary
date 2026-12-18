"""Rebuild demo/janus/yusuf.glb from scratch.

Run headless from the repository root (see the plan's Using Blender notes):

    "$BLENDER" --background --factory-startup --python demo/janus/source/build.py -- \
        [--out demo/janus/yusuf.glb] [--stills temp/renders/pass] [--blend temp/yusuf.blend] [--fast]

The script reads only the files beside it, installs nothing, and prints the Blender version
it ran with. The committed yusuf.glb was built with Blender BUILT_WITH; another version prints a
warning, because its modifiers and exporter can produce a different model. `--stills` renders
comparison stills after the build; `--fast` skips the ambient-occlusion bake for quick shape
passes.
"""

import argparse
import os
import sys
import time

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
# Keep the committed source folder free of __pycache__.
sys.dont_write_bytecode = True

import bpy  # noqa: E402

import assemble  # noqa: E402
import checks  # noqa: E402
import export  # noqa: E402

BUILT_WITH = "5.3.1"


def parse_args():
    argv = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
    parser = argparse.ArgumentParser(prog="build.py")
    parser.add_argument("--out", default=os.path.join(os.path.dirname(HERE), "yusuf.glb"))
    parser.add_argument("--stills", default=None)
    parser.add_argument("--blend", default=None)
    parser.add_argument("--fast", action="store_true")
    parser.add_argument("--no-export", action="store_true")
    return parser.parse_args(argv)


def main():
    args = parse_args()
    print("Blender", bpy.app.version_string)
    if bpy.app.version_string != BUILT_WITH:
        print("warning: yusuf.glb was built with Blender", BUILT_WITH)
    started = time.time()
    bpy.ops.wm.read_factory_settings(use_empty=True)
    figure = assemble.build_figure()
    print("built in %.1fs" % (time.time() - started))
    checks.report(figure)
    if not args.fast:
        export.bake_occlusion(figure)
    if args.blend:
        bpy.ops.wm.save_as_mainfile(filepath=os.path.abspath(args.blend))
    if not args.no_export:
        export.write_glb(figure, os.path.abspath(args.out))
    if args.stills:
        import studio

        studio.render_stills(os.path.abspath(args.stills))
    print("done in %.1fs" % (time.time() - started))


main()
