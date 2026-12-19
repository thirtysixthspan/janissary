"""Yusuf's armature, head and eye controls, staff-foot control, and skin binding."""

import bpy
from mathutils import Matrix

import figure
from figure import JOINTS, STAFF_X, STAFF_Y

RIG_NAME = 'YusufRig'
BANNER_BONES = ('banner_1', 'banner_2', 'banner_3')
BANNER_TIE_X = STAFF_X - 0.026
BANNER_BONE_Z = 1.5
BANNER_BONE_STEP = 0.14


def bone_definitions():
    eyes = []
    for side, sign in (('L', 1.0), ('R', -1.0)):
        eyes.append((f'eye.{side}', (sign * figure.EYE_X, -0.155, figure.EYE_Z), (sign * figure.EYE_X, -0.205, figure.EYE_Z), 'head'))
    arms = []
    for side in ('L', 'R'):
        shoulder = JOINTS[f'shoulder.{side}']
        elbow = JOINTS[f'elbow.{side}']
        wrist = JOINTS[f'wrist.{side}']
        hand = JOINTS[f'hand.{side}']
        arms.extend([
            (f'shoulder.{side}', (JOINTS[f'shoulder.{side}'][0] * 0.28, 0.0, 1.45), shoulder, 'spine'),
            (f'upper_arm.{side}', shoulder, elbow, f'shoulder.{side}'),
            (f'forearm.{side}', elbow, wrist, f'upper_arm.{side}'),
            (f'hand.{side}', wrist, hand, f'forearm.{side}'),
        ])
    legs = []
    for side in ('L', 'R'):
        hip = JOINTS[f'hip.{side}']
        knee = JOINTS[f'knee.{side}']
        ankle = JOINTS[f'ankle.{side}']
        foot = JOINTS[f'foot.{side}']
        legs.extend([
            (f'thigh.{side}', hip, knee, 'pelvis'),
            (f'shin.{side}', knee, ankle, f'thigh.{side}'),
            (f'foot.{side}', ankle, foot, f'shin.{side}'),
        ])
    bones = [
        ('root', (0.0, 0.0, 0.0), (0.0, 0.0, 0.15), None),
        ('pelvis', (0.0, 0.0, 0.92), (0.0, 0.0, 1.06), 'root'),
        ('spine', (0.0, 0.0, 1.06), (0.0, 0.0, 1.24), 'pelvis'),
        ('chest', (0.0, 0.0, 1.24), (0.0, 0.0, 1.5), 'spine'),
        ('neck', (0.0, 0.0, 1.5), (0.0, 0.0, 1.63), 'spine'),
        ('head', (0.0, 0.0, 1.63), (0.0, 0.0, 1.94), 'neck'),
    ]
    bones.extend(eyes)
    bones.extend(arms)
    bones.extend(legs)
    bones.append(('staff', (STAFF_X, STAFF_Y, 0.0), (STAFF_X, STAFF_Y, 2.35), 'root'))
    parent = 'staff'
    for index, name in enumerate(BANNER_BONES):
        head_x = BANNER_TIE_X - index * BANNER_BONE_STEP
        tail_x = head_x - BANNER_BONE_STEP
        bones.append((name, (head_x, STAFF_Y, BANNER_BONE_Z), (tail_x, STAFF_Y, BANNER_BONE_Z), parent))
        parent = name
    return bones


def build_rig(objects=None):
    armature = bpy.data.armatures.new(RIG_NAME)
    rig = bpy.data.objects.new(RIG_NAME, armature)
    bpy.context.scene.collection.objects.link(rig)
    bpy.context.view_layer.objects.active = rig
    rig.select_set(True)
    bpy.ops.object.mode_set(mode='EDIT')
    created = {}
    for name, head, tail, parent in bone_definitions():
        bone = armature.edit_bones.new(name)
        bone.head = head
        bone.tail = tail
        bone.use_connect = False
        created[name] = bone
    for name, head, tail, parent in bone_definitions():
        if parent is not None:
            created[name].parent = created[parent]
    bpy.ops.object.mode_set(mode='OBJECT')

    mesh_objects = objects if objects is not None else [obj for obj in bpy.context.scene.objects if obj.type == 'MESH']
    bone_names = set(created)
    for obj in mesh_objects:
        groups = {group.name for group in obj.vertex_groups}
        if not groups:
            raise RuntimeError(f'mesh {obj.name} has no vertex groups')
        unknown = groups - bone_names
        if unknown:
            raise RuntimeError(f'mesh {obj.name} references unknown bones: {sorted(unknown)}')
        obj.parent = rig
        obj.matrix_parent_inverse = Matrix.Identity(4)
        modifier = obj.modifiers.new('Armature', 'ARMATURE')
        modifier.object = rig
        modifier.use_vertex_groups = True
    bpy.context.view_layer.update()
    return rig
