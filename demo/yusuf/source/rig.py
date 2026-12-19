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
CLOSEUP_REGIONS = {
    'Yusuf_CloseupFace': (
        'Body_Head',
        'Body_Jaw',
        'Body_Cheek_L',
        'Body_Cheek_R',
        'Body_Ear_L',
        'Body_Ear_R',
        'Body_NoseBridge',
        'Body_NoseTip',
        'Body_NoseWings',
        'Body_Brow_L',
        'Body_Brow_R',
        'Body_Lip',
        'Body_Mustache',
        'Body_Beard',
        'Body_BeardFlecks',
        'Body_Eye_L_Sclera',
        'Body_Eye_L_Iris',
        'Body_Eye_L_Pupil',
        'Body_Eye_R_Sclera',
        'Body_Eye_R_Iris',
        'Body_Eye_R_Pupil',
        'Costume_Bork_Cap',
        'Costume_Bork_Flap',
        'Costume_Bork_Band',
        'Costume_Kasiklik_Holder',
        'Costume_Kasiklik_Dent',
        'Costume_Plume',
        'Costume_Plume_Socket',
    ),
    'Yusuf_CloseupHand': (
        'Body_Hand_L',
        'Body_Hand_R',
        'Body_Wrist_R',
        'Body_Forearm_L',
        'Body_Burn_L',
        'Body_Bracelet_L',
    ),
    'Yusuf_CloseupBanner': ('Banner_Cloth',),
}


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
    build_closeup_nodes(rig, mesh_objects)
    bpy.context.view_layer.update()
    return rig


def build_closeup_nodes(rig, mesh_objects):
    by_name = {obj.name: obj for obj in mesh_objects}
    for node_name, mesh_names in CLOSEUP_REGIONS.items():
        missing = [name for name in mesh_names if name not in by_name]
        if missing:
            raise RuntimeError(f'{node_name} references missing meshes: {missing}')
        node = bpy.data.objects.new(node_name, None)
        node.empty_display_type = 'PLAIN_AXES'
        bpy.context.scene.collection.objects.link(node)
        node.parent = rig
        node.matrix_parent_inverse = Matrix.Identity(4)
        for name in mesh_names:
            obj = by_name[name]
            obj.parent = node
            obj.matrix_parent_inverse = Matrix.Identity(4)
