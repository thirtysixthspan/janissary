"""Rebuild and export Yusuf's blockout model from committed Blender scripts."""

import sys

sys.dont_write_bytecode = True

import hashlib
from pathlib import Path

import bpy

SOURCE_DIR = Path(__file__).resolve().parent
ROOT = SOURCE_DIR.parents[2]
if str(SOURCE_DIR) not in sys.path:
    sys.path.insert(0, str(SOURCE_DIR))

import animate
import banner
import costume
import export
import figure
import materials
import rig

DEFAULT_OUTPUT = 'demo/yusuf/yusuf.glb'
PLAIN_DEFAULT_OUTPUT = 'temp/yusuf-plain.glb'


def parse_args(argv):
    args = argv[argv.index('--') + 1:] if '--' in argv else []
    plain = False
    output = None
    index = 0
    while index < len(args):
        arg = args[index]
        if arg == '--plain':
            plain = True
        elif arg == '--output':
            index += 1
            if index >= len(args):
                raise SystemExit('error: --output requires a path')
            output = args[index]
        elif arg.startswith('--output='):
            output = arg.split('=', 1)[1]
        else:
            raise SystemExit(f'error: unknown argument {arg}')
        index += 1
    return plain, output


def resolve_workspace_path(raw, *, destination, refuse_demo_yusuf, refusal):
    path = Path(raw)
    if not path.is_absolute():
        path = ROOT / path
    resolved = path.resolve()
    root = ROOT.resolve()
    if root not in resolved.parents:
        raise SystemExit(f'error: {destination} must stay inside the workspace: {raw}')
    forbidden = (root / 'demo' / 'yusuf').resolve()
    if refuse_demo_yusuf and (resolved == forbidden or forbidden in resolved.parents):
        raise SystemExit(f'error: {refusal}: {raw}')
    return resolved


def resolve_output(plain, output):
    raw = output if output is not None else (PLAIN_DEFAULT_OUTPUT if plain else DEFAULT_OUTPUT)
    return resolve_workspace_path(
        raw,
        destination='output path',
        refuse_demo_yusuf=plain,
        refusal='--plain refuses a destination inside demo/yusuf/',
    )


def clear_scene():
    for obj in list(bpy.data.objects):
        bpy.data.objects.remove(obj, do_unlink=True)
    for collection in (bpy.data.meshes, bpy.data.armatures, bpy.data.materials, bpy.data.cameras, bpy.data.lights):
        for item in list(collection):
            collection.remove(item)


def build_scene(plain=False):
    clear_scene()
    figure.init_materials()
    objects = []
    objects.extend(figure.build_figure())
    objects.extend(costume.build_costume())
    objects.extend(banner.build_banner_and_equipment())
    rig_obj = rig.build_rig(objects)
    if not plain:
        materials.finish_scene(objects)
        animate.build_animation(rig_obj)
    return rig_obj


def main():
    plain, output = parse_args(sys.argv)
    target = resolve_output(plain, output)
    print(bpy.app.version_string)
    build_hash = getattr(bpy.app, 'build_hash', b'')
    if isinstance(build_hash, bytes):
        build_hash = build_hash.decode('ascii', 'replace')
    print(f'Blender build hash: {build_hash}')
    build_scene(plain)
    export.export_glb(target)
    digest = hashlib.sha256(target.read_bytes()).hexdigest()
    try:
        label = target.relative_to(ROOT.resolve())
    except ValueError:
        label = target
    print(f'SHA-256 {digest} {label}')


if __name__ == '__main__':
    main()
