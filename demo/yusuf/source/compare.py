"""Plain-material comparison renders and silhouette checks for Yusuf's blockout."""

import sys

sys.dont_write_bytecode = True

import math
from pathlib import Path

import bpy
import numpy as np
from mathutils import Matrix, Vector

SOURCE_DIR = Path(__file__).resolve().parent
ROOT = SOURCE_DIR.parents[2]
if str(SOURCE_DIR) not in sys.path:
    sys.path.insert(0, str(SOURCE_DIR))

import build

REFERENCE_VIEWS = {
    'front': 'agent-images/yusuf/south-generated.png',
    'right-profile': 'agent-images/yusuf/south-west-generated.png',
    'rear': None,
}
ALL_REFERENCES = [
    'agent-images/yusuf/south-generated.png',
    'agent-images/yusuf/south-east-generated.png',
    'agent-images/yusuf/south-west-generated.png',
]
TARGET = Vector((-0.19, -0.03, 1.25))
RESOLUTION = (640, 800)
ORTHO_SCALE = 2.85
VIEW_ANGLES = {
    'front': 'camera on -Y (front), azimuth 0 deg, elevation 0 deg',
    'right-profile': "camera on -X (Yusuf's own right), azimuth -90 deg, elevation 0 deg",
    'rear': 'camera on +Y (rear), azimuth 180 deg, elevation 0 deg',
    'three-quarter': 'camera at azimuth -25 deg (front-right), elevation 8 deg',
}


def parse_args(argv):
    args = argv[argv.index('--') + 1:] if '--' in argv else []
    output_dir = 'temp/yusuf-study'
    index = 0
    while index < len(args):
        arg = args[index]
        if arg == '--output-dir':
            index += 1
            if index >= len(args):
                raise SystemExit('error: --output-dir requires a path')
            output_dir = args[index]
        elif arg.startswith('--output-dir='):
            output_dir = arg.split('=', 1)[1]
        else:
            raise SystemExit(f'error: unknown argument {arg}')
        index += 1
    return resolve_output(output_dir)


def resolve_output(raw):
    path = Path(raw)
    if not path.is_absolute():
        path = ROOT / path
    resolved = path.resolve()
    root = ROOT.resolve()
    if root not in resolved.parents:
        raise SystemExit(f'error: study destination must stay inside the workspace: {raw}')
    forbidden = (root / 'demo' / 'yusuf').resolve()
    if resolved == forbidden or forbidden in resolved.parents:
        raise SystemExit(f'error: study destination must be outside demo/yusuf/: {raw}')
    return resolved


def setup_render(output_dir):
    scene = bpy.context.scene
    scene.render.engine = 'BLENDER_WORKBENCH'
    scene.render.resolution_x = RESOLUTION[0]
    scene.render.resolution_y = RESOLUTION[1]
    scene.render.resolution_percentage = 100
    scene.render.film_transparent = True
    scene.render.image_settings.file_format = 'PNG'
    scene.render.image_settings.color_mode = 'RGBA'
    scene.render.image_settings.color_depth = '8'
    shading = scene.display.shading
    shading.light = 'STUDIO'
    shading.color_type = 'MATERIAL'
    shading.show_shadows = False
    shading.show_cavity = True
    shading.cavity_type = 'BOTH'
    shading.show_object_outline = False
    shading.show_specular_highlight = True

    camera_data = bpy.data.cameras.new('StudyCamera')
    camera_data.type = 'ORTHO'
    camera_data.ortho_scale = ORTHO_SCALE
    camera = bpy.data.objects.new('StudyCamera', camera_data)
    scene.collection.objects.link(camera)
    scene.camera = camera
    return scene, camera


def aim_camera(camera, azimuth_deg, elevation_deg, distance=7.0):
    azimuth = math.radians(azimuth_deg)
    elevation = math.radians(elevation_deg)
    offset = Vector((
        math.sin(azimuth) * math.cos(elevation),
        -math.cos(azimuth) * math.cos(elevation),
        math.sin(elevation),
    )) * distance
    camera.location = TARGET + offset
    direction = TARGET - camera.location
    camera.rotation_euler = direction.to_track_quat('-Z', 'Y').to_euler()


def render_still(scene, output_dir, name):
    path = output_dir / f'{name}.png'
    scene.render.filepath = str(path)
    bpy.ops.render.render(write_still=True)
    return path


def image_pixels(path):
    image = bpy.data.images.load(str(path), check_existing=False)
    width, height = image.size
    pixels = np.array(image.pixels[:], dtype=np.float32).reshape(height, width, 4)
    return pixels


def reference_mask(path):
    pixels = image_pixels(path)
    rgb = pixels[..., :3]
    luminance = rgb.mean(axis=-1)
    saturation = rgb.max(axis=-1) - rgb.min(axis=-1)
    return (luminance < 0.85) | (saturation > 0.12)


def render_mask(path):
    pixels = image_pixels(path)
    alpha = pixels[..., 3]
    if alpha.min() < 0.98:
        return alpha > 0.5
    rgb = pixels[..., :3]
    background = rgb[0, 0]
    return np.abs(rgb - background).max(axis=-1) > 0.05


def normalized_mask(mask, size=96):
    ys, xs = np.nonzero(mask)
    if len(xs) == 0:
        return np.zeros((size, size), dtype=bool), 1.0
    crop = mask[ys.min():ys.max() + 1, xs.min():xs.max() + 1]
    height, width = crop.shape
    rows = np.linspace(0, height - 1, size).round().astype(int)
    cols = np.linspace(0, width - 1, size).round().astype(int)
    return crop[rows][:, cols], width / height


def compare_silhouette(view_name, render_path, reference_path):
    rendered = normalized_mask(render_mask(render_path))
    reference = normalized_mask(reference_mask(reference_path))
    intersection = np.logical_and(rendered[0], reference[0]).sum()
    union = np.logical_or(rendered[0], reference[0]).sum()
    iou = intersection / union if union else 0.0
    print(
        f'compare {view_name}: silhouette IoU {iou:.3f}; '
        f'render aspect {rendered[1]:.3f}, reference aspect {reference[1]:.3f}'
    )


def reset_pose(rig):
    for pose_bone in rig.pose.bones:
        pose_bone.rotation_mode = 'XYZ'
        pose_bone.location = (0.0, 0.0, 0.0)
        pose_bone.rotation_euler = (0.0, 0.0, 0.0)
        pose_bone.scale = (1.0, 1.0, 1.0)
        for constraint in list(pose_bone.constraints):
            pose_bone.constraints.remove(constraint)
    bpy.context.view_layer.update()


def pose_breath(rig):
    chest = rig.pose.bones['chest']
    chest.location = (0.0, 0.014, 0.0)
    chest.scale = (1.045, 1.02, 1.05)


def pose_look(rig, direction):
    sign = 1.0 if direction == 'left' else -1.0
    rig.pose.bones['neck'].rotation_euler = (0.0, sign * math.radians(8.0), 0.0)
    rig.pose.bones['head'].rotation_euler = (0.0, sign * math.radians(24.0), 0.0)
    for side in ('L', 'R'):
        rig.pose.bones[f'eye.{side}'].rotation_euler = (0.0, 0.0, sign * math.radians(11.0))


def _bone_parented_target(name, rig, bone_name, world_point):
    empty = bpy.data.objects.new(name, None)
    bpy.context.scene.collection.objects.link(empty)
    bone = rig.data.bones[bone_name]
    parent_matrix = rig.matrix_world @ bone.matrix_local @ Matrix.Translation((0.0, bone.length, 0.0))
    empty.parent = rig
    empty.parent_type = 'BONE'
    empty.parent_bone = bone_name
    empty.matrix_parent_inverse = parent_matrix.inverted()
    empty.location = world_point
    return empty


def pose_staff_rock(rig, angle_deg):
    staff = rig.pose.bones['staff']
    staff.rotation_euler = (math.radians(angle_deg), 0.0, 0.0)
    right_target = _bone_parented_target('GripTarget_R', rig, 'staff', (build.figure.STAFF_X, build.figure.STAFF_Y, build.figure.RIGHT_GRIP_Z))
    left_target = _bone_parented_target('GripTarget_L', rig, 'staff', (build.figure.STAFF_X, build.figure.STAFF_Y, build.figure.LEFT_GRIP_Z))
    for side, target in (('R', right_target), ('L', left_target)):
        hand = rig.pose.bones[f'hand.{side}']
        constraint = hand.constraints.new('IK')
        constraint.target = target
        constraint.chain_count = 3
        constraint.use_rotation = False
    bpy.context.view_layer.update()


def clear_pose_helpers():
    for name in ('GripTarget_R', 'GripTarget_L'):
        obj = bpy.data.objects.get(name)
        if obj is not None:
            bpy.data.objects.remove(obj, do_unlink=True)


def main():
    output_dir = parse_args(sys.argv)
    for relative in ALL_REFERENCES:
        reference = ROOT / relative
        if not reference.is_file():
            raise SystemExit(f'error: missing reference view {relative}')
    output_dir.mkdir(parents=True, exist_ok=True)
    rig = build.build_scene()
    scene, camera = setup_render(output_dir)

    for name in ('front', 'right-profile', 'rear'):
        aim_camera(camera, {'front': 0.0, 'right-profile': -90.0, 'rear': 180.0}[name], 0.0)
        path = render_still(scene, output_dir, name)
        print(f'capture {name}: {VIEW_ANGLES[name]} -> {path.relative_to(ROOT)}')
        reference = REFERENCE_VIEWS[name]
        if reference is not None:
            compare_silhouette(name, path, ROOT / reference)
        else:
            print('compare rear: no side or back reference exists; inspected directly')

    aim_camera(camera, -25.0, 8.0)
    reset_pose(rig)
    pose_breath(rig)
    path = render_still(scene, output_dir, 'pose-breath')
    print(f'capture pose-breath: inhale peak, chest scale 1.045/1.02/1.05, lift 0.014 m -> {path.relative_to(ROOT)}')

    for direction in ('left', 'right'):
        reset_pose(rig)
        pose_look(rig, direction)
        path = render_still(scene, output_dir, f'pose-look-{direction}')
        print(f'capture pose-look-{direction}: head 24 deg, neck 8 deg, eyes 11 deg leading ({direction}) -> {path.relative_to(ROOT)}')

    for label, angle in (('forward', 2.5), ('back', -2.5)):
        clear_pose_helpers()
        reset_pose(rig)
        pose_staff_rock(rig, angle)
        path = render_still(scene, output_dir, f'pose-staff-rock-{label}')
        print(f'capture pose-staff-rock-{label}: staff {angle:+.1f} deg about planted foot, 3-quarter view -> {path.relative_to(ROOT)}')
    clear_pose_helpers()
    reset_pose(rig)


if __name__ == '__main__':
    main()
