"""Armature, skin weights and the 20-second idle loop.

The idle has three motions, all with periods that divide 20 seconds so the
whole clip loops exactly: breathing every 4 s, the staff rocking every 10 s
(twice per loop) and a left-right glance every 20 s. The banner bones add a
light ruffle with 5 s and 10 s components.
"""

import math

import bpy
from mathutils import Quaternion

from yusuf_body import STAFF_X, STAFF_Y

FPS = 24
LOOP_FRAMES = 20 * FPS

BONES = {
    "root": ((0, 0, 0), (0, 0, 0.15), None, False),
    "pelvis": ((0, 0, 0.92), (0, 0, 1.02), "root", True),
    "spine": ((0, 0, 1.02), (0, 0, 1.18), "pelvis", True),
    "chest": ((0, 0, 1.18), (0, 0, 1.42), "spine", True),
    "neck": ((0, 0, 1.42), (0, 0, 1.56), "chest", True),
    "head": ((0, 0, 1.56), (0, 0, 1.78), "neck", True),
    "eye.L": ((0.039, -0.09, 1.658), (0.039, -0.12, 1.658), "head", True),
    "eye.R": ((-0.039, -0.09, 1.658), (-0.039, -0.12, 1.658), "head", True),
    "shoulder.L": ((0.05, 0, 1.4), (0.23, -0.01, 1.41), "chest", True),
    "upper_arm.L": ((0.23, -0.01, 1.41), (0.19, -0.12, 1.15), "shoulder.L", True),
    "forearm.L": ((0.19, -0.12, 1.15), (-0.25, -0.2, 1.07), "upper_arm.L", True),
    "hand.L": ((-0.25, -0.2, 1.07), (-0.34, -0.23, 1.055), "staff", True),
    "shoulder.R": ((-0.05, 0, 1.4), (-0.23, -0.01, 1.41), "chest", True),
    "upper_arm.R": ((-0.23, -0.01, 1.41), (-0.305, -0.11, 1.2), "shoulder.R", True),
    "forearm.R": ((-0.305, -0.11, 1.2), (-0.338, -0.225, 1.3), "upper_arm.R", True),
    "hand.R": ((-0.338, -0.225, 1.3), (-0.34, -0.24, 1.33), "staff", True),
    "thigh.L": ((0.1, 0, 0.95), (0.1, 0, 0.55), "pelvis", True),
    "shin.L": ((0.1, 0, 0.55), (0.1, 0, 0.33), "thigh.L", True),
    "foot.L": ((0.1, 0, 0.33), (0.1, -0.13, 0.06), "shin.L", True),
    "thigh.R": ((-0.1, 0, 0.95), (-0.1, 0, 0.55), "pelvis", True),
    "shin.R": ((-0.1, 0, 0.55), (-0.1, 0, 0.33), "thigh.R", True),
    "foot.R": ((-0.1, 0, 0.33), (-0.1, -0.13, 0.06), "shin.R", True),
    "staff": ((STAFF_X, STAFF_Y, 0), (STAFF_X, STAFF_Y, 2.5), "root", True),
    "banner_0": ((STAFF_X, STAFF_Y - 0.07, 2.25), (-0.18, STAFF_Y - 0.07, 2.0), "staff", True),
    "banner_1": ((-0.18, STAFF_Y - 0.07, 2.0), (-0.3, STAFF_Y - 0.07, 1.7), "banner_0", True),
    "banner_2": ((-0.3, STAFF_Y - 0.07, 1.7), (-0.38, STAFF_Y - 0.07, 1.45), "banner_1", True),
    "banner_3": ((-0.38, STAFF_Y - 0.07, 1.45), (-0.42, STAFF_Y - 0.07, 1.3), "banner_2", True),
}


def build_armature():
    arm_data = bpy.data.armatures.new("YusufRig")
    arm = bpy.data.objects.new("YusufRig", arm_data)
    bpy.context.collection.objects.link(arm)
    bpy.context.view_layer.objects.active = arm
    bpy.ops.object.mode_set(mode="EDIT")
    created = {}
    for name, (head, tail, parent, deform) in BONES.items():
        bone = arm_data.edit_bones.new(name)
        bone.head = head
        bone.tail = tail
        bone.use_deform = deform
        created[name] = bone
    for name, (_, _, parent, _) in BONES.items():
        if parent:
            created[name].parent = created[parent]
    bpy.ops.object.mode_set(mode="OBJECT")
    return arm


def apply_weights(obj, spec):
    groups = {}

    def group(name):
        if name not in groups:
            groups[name] = obj.vertex_groups.new(name=name)
        return groups[name]

    for vertex in obj.data.vertices:
        if callable(spec):
            weights = spec(vertex.co)
        elif isinstance(spec, str):
            weights = {spec: 1.0}
        else:
            weights = spec
        for name, weight in weights.items():
            if weight > 1e-4:
                group(name).add([vertex.index], weight, "REPLACE")


def bind(mesh, arm):
    mod = mesh.modifiers.new("Armature", "ARMATURE")
    mod.object = arm
    mesh.parent = arm


def _smoothstep(t):
    return t * t * (3 - 2 * t)


_LOOK_KEYS = [(0, 0), (1, 0), (2.5, 1), (5, 1), (6.5, 0), (8, 0), (9.5, -1), (12, -1), (13.5, 0), (20, 0)]


def _look(t):
    t = t % 20
    for (t0, v0), (t1, v1) in zip(_LOOK_KEYS, _LOOK_KEYS[1:]):
        if t0 <= t <= t1:
            if t1 == t0:
                return v1
            return v0 + (v1 - v0) * _smoothstep((t - t0) / (t1 - t0))
    return 0.0


def _key(pb, frame, quat=None, scale=None):
    if quat is not None:
        pb.rotation_quaternion = quat
        pb.keyframe_insert("rotation_quaternion", frame=frame, group=pb.name)
    if scale is not None:
        pb.scale = scale
        pb.keyframe_insert("scale", frame=frame, group=pb.name)


def animate(arm):
    scene = bpy.context.scene
    scene.render.fps = FPS
    scene.frame_start = 0
    scene.frame_end = LOOP_FRAMES
    pose = arm.pose.bones
    for bone in pose:
        bone.rotation_mode = "QUATERNION"

    for frame in range(0, LOOP_FRAMES + 1, 3):
        t = frame / FPS
        breath = math.sin(2 * math.pi * t / 4)
        _key(pose["chest"], frame, scale=(1 + 0.004 * breath, 1 + 0.007 * breath, 1 + 0.004 * breath))
        look = _look(t)
        _key(pose["neck"], frame, quat=Quaternion((0, 1, 0), 0.10 * look) @ Quaternion((1, 0, 0), 0.004 * breath))
        _key(pose["head"], frame, quat=Quaternion((0, 1, 0), 0.16 * look) @ Quaternion((1, 0, 0), 0.03 * look))
        lead = _look(t + 0.2)
        for eye in ("eye.L", "eye.R"):
            _key(pose[eye], frame, quat=Quaternion((0, 0, 1), 0.09 * lead))
        rock = 0.0045 * math.sin(2 * math.pi * t / 10)
        _key(pose["staff"], frame, quat=Quaternion((1, 0, 0), rock))
        for i in range(4):
            ruffle = 0.006 * math.sin(2 * math.pi * t / 5 + i * 0.9) + 0.004 * math.sin(2 * math.pi * t / 10 + i * 1.7)
            side = 0.003 * math.sin(2 * math.pi * t / 5 + i * 1.3 + 0.6)
            _key(pose["banner_%d" % i], frame, quat=Quaternion((1, 0, 0), ruffle) @ Quaternion((0, 0, 1), side))

    action = arm.animation_data.action
    action.name = "Idle"
    for fcurve in _iter_fcurves(action):
        for kp in fcurve.keyframe_points:
            kp.interpolation = "BEZIER"
            kp.handle_left_type = "AUTO_CLAMPED"
            kp.handle_right_type = "AUTO_CLAMPED"
    return action


def _iter_fcurves(action):
    curves = list(getattr(action, "fcurves", []))
    if curves:
        return curves
    for layer in getattr(action, "layers", []):
        for strip in layer.strips:
            bags = getattr(strip, "channelbags", None)
            if bags is None:
                continue
            for bag in bags:
                curves.extend(bag.fcurves)
    return curves
