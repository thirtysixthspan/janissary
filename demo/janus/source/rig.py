"""Skeleton, skin weights, and the 20-second resting idle.

The idle is solved analytically per frame and baked as keys: the chest breathes every 4 s
(1.5 % deeper, 1 % wider, shoulders and head up 3 mm), the head glances 25 degrees to his left
then his right once per 20 s with the eyes leading, and the staff rocks under 1 degree about
its planted foot every 10 s. Both hands are rigid with the staff, so a two-bone solve finds
the elbows each frame and the grips never slip. At time 0 every bone is at rest.
"""

import math

import bpy
import numpy as np
from mathutils import Matrix, Vector

import meshkit as mk
import pose

FPS = 24
PERIOD = 20.0
FRAMES = int(FPS * PERIOD)


def _bones():
    ny = pose.NECK_AXIS[1]
    b = {
        "root": ((0, 0, 0), (0, 0, 0.25), None),
        "spine": ((0, 0, 0.95), (0, 0, 1.2), "root"),
        "chest": ((0, 0, 1.2), (0, 0.01, 1.44), "spine"),
        "breath": ((0, 0.0, 1.27), (0, 0.0, 1.33), "spine"),
        "neck": ((0, ny, 1.47), (0, ny, 1.56), "chest"),
        "head": ((0, ny, 1.56), (0, ny, 1.76), "neck"),
        "staff": ((pose.STAFF_X, pose.STAFF_Y, 0), (pose.STAFF_X, pose.STAFF_Y, pose.STAFF_TOP), "root"),
    }
    import head as head_mod

    for side in ("R", "L"):
        c = Vector(head_mod.EYE[side])
        b["eye." + side] = (tuple(c), tuple(c + Vector((0, -0.02, 0))), "head")
        s, e, w = pose.arm_chain(side)
        f, _, _ = pose.hand_frame(side)
        sx = -0.03 if side == "R" else 0.03
        b["clavicle." + side] = ((sx, 0.0, 1.44), tuple(s), "chest")
        b["upperarm." + side] = (tuple(s), tuple(e), "clavicle." + side)
        b["forearm." + side] = (tuple(e), tuple(w), "upperarm." + side)
        b["hand." + side] = (tuple(w), tuple(w + f * 0.08), "forearm." + side)
    return b


def build_armature():
    data = bpy.data.armatures.new("Rig")
    arm = bpy.data.objects.new("Yusuf", data)
    mk.collection().objects.link(arm)
    bpy.context.view_layer.objects.active = arm
    with bpy.context.temp_override(active_object=arm, object=arm, selected_objects=[arm]):
        bpy.ops.object.mode_set(mode="EDIT")
        for name, (h, t, parent) in _bones().items():
            eb = data.edit_bones.new(name)
            eb.head = h
            eb.tail = t
            eb.roll = 0.0
            if parent:
                eb.parent = data.edit_bones[parent]
        bpy.ops.object.mode_set(mode="OBJECT")
    return arm


# Timing ----------------------------------------------------------------------------------

def breath(t):
    return 0.5 - 0.5 * math.cos(2 * math.pi * t / 4.0)


def _ease(x):
    x = min(max(x, 0.0), 1.0)
    return x * x * (3 - 2 * x)


def look(t):
    """Head yaw in radians: + is toward his own left. Centre, left, centre, right, centre."""
    t = t % PERIOD
    amp = math.radians(25.0)
    if t < 2.0:
        return 0.0
    if t < 3.5:
        return amp * _ease((t - 2.0) / 1.5)
    if t < 6.5:
        return amp
    if t < 8.0:
        return amp * (1 - _ease((t - 6.5) / 1.5))
    if t < 11.0:
        return 0.0
    if t < 12.5:
        return -amp * _ease((t - 11.0) / 1.5)
    if t < 15.5:
        return -amp
    if t < 17.0:
        return -amp * (1 - _ease((t - 15.5) / 1.5))
    return 0.0


def eye_offset(t):
    lead = look(t + 0.3) * 1.18 - look(t)
    return max(min(lead, math.radians(14)), math.radians(-14))


def staff_tilt(t):
    return math.radians(0.85) * math.sin(2 * math.pi * t / 10.0)


# Posing ----------------------------------------------------------------------------------

def _about(point, rot3):
    return Matrix.Translation(point) @ rot3.to_4x4() @ Matrix.Translation(-point)


def _swing(a, b):
    return a.normalized().rotation_difference(b.normalized()).to_matrix()


def _solve_elbow(s, w, e_rest, s_rest, w_rest):
    axis_rest = (w_rest - s_rest).normalized()
    pole = (e_rest - s_rest) - axis_rest * (e_rest - s_rest).dot(axis_rest)
    d = w - s
    dist = min(d.length, pose.UPPER_ARM + pose.FOREARM - 1e-5)
    axis = d.normalized()
    a = (pose.UPPER_ARM**2 - pose.FOREARM**2 + dist**2) / (2 * dist)
    h = math.sqrt(max(pose.UPPER_ARM**2 - a * a, 0.0))
    perp = (pole - axis * pole.dot(axis)).normalized()
    return s + axis * a + perp * h


def posed_matrices(t, rest):
    m = {name: mat.copy() for name, mat in rest.items()}
    lift = Matrix.Translation((0, 0, 0.003 * breath(t)))
    b = breath(t)
    bh = rest["breath"].translation
    scale = Matrix.Diagonal((1 + 0.01 * b, 1 + 0.015 * b, 1.0)).to_4x4()
    m["breath"] = Matrix.Translation(bh) @ scale @ Matrix.Translation(-bh) @ rest["breath"]
    m["chest"] = lift @ rest["chest"]
    yaw = look(t)
    pivot = (lift @ rest["neck"]).translation
    rz = lambda a: Matrix.Rotation(a, 3, "Z")  # noqa: E731
    m["neck"] = _about(pivot, rz(yaw * 0.4)) @ lift @ rest["neck"]
    m["head"] = _about(pivot, rz(yaw)) @ lift @ rest["head"]
    for side in ("R", "L"):
        eye_rest = lift @ rest["eye." + side]
        turned = _about(pivot, rz(yaw)) @ eye_rest
        m["eye." + side] = _about(turned.translation, rz(eye_offset(t))) @ turned
    foot = rest["staff"].translation
    tilt = Matrix.Rotation(staff_tilt(t), 3, "X")
    staff_m = _about(foot, tilt)
    m["staff"] = staff_m @ rest["staff"]
    for side in ("R", "L"):
        m["clavicle." + side] = lift @ rest["clavicle." + side]
        s_rest = rest["upperarm." + side].translation
        e_rest = rest["forearm." + side].translation
        w_rest = rest["hand." + side].translation
        s = (lift @ s_rest.to_4d()).to_3d()
        w = (staff_m @ w_rest.to_4d()).to_3d()
        e = _solve_elbow(s, w, e_rest, s_rest, w_rest)
        m["upperarm." + side] = _about_to(rest["upperarm." + side], s_rest, s, _swing(e_rest - s_rest, e - s))
        m["forearm." + side] = _about_to(rest["forearm." + side], e_rest, e, _swing(w_rest - e_rest, w - e))
        m["hand." + side] = _about_to(rest["hand." + side], w_rest, w, tilt)
    return m


def _about_to(rest_m, p_rest, p_new, rot3):
    return Matrix.Translation(p_new) @ rot3.to_4x4() @ Matrix.Translation(-p_rest) @ rest_m


def bake_idle(arm):
    scene = bpy.context.scene
    scene.render.fps = FPS
    scene.frame_start = 0
    scene.frame_end = FRAMES
    bones = arm.data.bones
    rest = {b.name: b.matrix_local.copy() for b in bones}
    action = bpy.data.actions.new("Idle")
    arm.animation_data_create()
    arm.animation_data.action = action
    animated = ["chest", "breath", "neck", "head", "eye.R", "eye.L", "staff"]
    for side in ("R", "L"):
        animated += ["clavicle." + side, "upperarm." + side, "forearm." + side, "hand." + side]
    for frame in range(FRAMES + 1):
        t = frame / FPS
        posed = posed_matrices(t, rest)
        for name in animated:
            bone = bones[name]
            if bone.parent is None:
                basis = rest[name].inverted() @ posed[name]
            else:
                pn = bone.parent.name
                basis = (posed[pn] @ rest[pn].inverted() @ rest[name]).inverted() @ posed[name]
            pb = arm.pose.bones[name]
            pb.rotation_mode = "QUATERNION"
            loc, rot, scl = basis.decompose()
            pb.location = loc
            pb.rotation_quaternion = rot
            pb.scale = scl
            pb.keyframe_insert("location", frame=frame)
            pb.keyframe_insert("rotation_quaternion", frame=frame)
            pb.keyframe_insert("scale", frame=frame)
    scene.frame_set(0)
    return action


# Weights ---------------------------------------------------------------------------------

def _seg_param(p, a, b):
    ab = b - a
    t = ((p - a) @ ab) / (ab @ ab)
    closest = a + np.clip(t, 0, 1)[:, None] * ab
    return t, np.linalg.norm(p - closest, axis=1)


def torso_weights(co):
    z = co[:, 2]
    x, y = co[:, 0], co[:, 1]
    chest = mk.smoothstep(1.08, 1.22, z)
    w = {"spine": 1 - chest, "chest": chest}
    bump = (mk.smoothstep(0.19, 0.12, np.abs(x)) * mk.smoothstep(1.12, 1.2, z) * mk.smoothstep(1.43, 1.35, z)
            * mk.smoothstep(0.02, -0.04, y + 0.0 * x))
    back = mk.smoothstep(0.19, 0.12, np.abs(x)) * mk.smoothstep(1.12, 1.2, z) * mk.smoothstep(1.43, 1.35, z) * \
        mk.smoothstep(0.0, 0.05, y)
    b = np.maximum(bump, back) * 0.9
    for k in w:
        w[k] = w[k] * (1 - b)
    w["breath"] = b
    for side in ("R", "L"):
        s, e, wr = (pose.as_np(v) for v in pose.arm_chain(side))
        tu, du = _seg_param(co, s, e)
        tf, df = _seg_param(co, e, wr)
        near_upper = mk.smoothstep(0.1, 0.07, du) * mk.smoothstep(-0.35, 0.12, tu)
        near_fore = mk.smoothstep(0.09, 0.065, df) * (tf > -0.05)
        elbow = mk.smoothstep(-0.25, 0.2, tf)
        arm_w = np.maximum(near_upper, near_fore)
        fore = arm_w * np.where(df < du, elbow, 0.0)
        upper = arm_w - fore
        clav = upper * mk.smoothstep(0.15, -0.1, tu) * 0.5
        upper = upper - clav
        for k in list(w):
            w[k] = w[k] * (1 - arm_w)
        w["upperarm." + side] = upper
        w["forearm." + side] = fore
        w["clavicle." + side] = clav
    return w


def arm_weights(co, side):
    s, e, wr = (pose.as_np(v) for v in pose.arm_chain(side))
    t, _ = _seg_param(co, e, wr)
    hand = mk.smoothstep(0.93, 1.02, t)
    return {"forearm." + side: 1 - hand, "hand." + side: hand}


def head_weights(co):
    z = co[:, 2]
    y = co[:, 1]
    chest = 1 - mk.smoothstep(1.455, 1.5, z)
    head = np.maximum(mk.smoothstep(1.5, 1.555, z), mk.smoothstep(-0.03, -0.06, y) * mk.smoothstep(1.46, 1.49, z))
    head = np.minimum(head, 1 - chest)
    neck = np.clip(1 - chest - head, 0, 1)
    return {"chest": chest, "neck": neck, "head": head}


def apply_weights(obj, weights, arm):
    total = sum(weights.values())
    total = np.where(total < 1e-6, 1.0, total)
    for name, w in weights.items():
        w = np.clip(w / total, 0, 1)
        if w.max() < 1e-3:
            continue
        vg = obj.vertex_groups.new(name=name)
        q = np.round(w * 255).astype(int)
        for level in np.unique(q):
            if level == 0:
                continue
            idx = np.nonzero(q == level)[0].tolist()
            vg.add(idx, level / 255.0, "REPLACE")
    mod = obj.modifiers.new("Armature", "ARMATURE")
    mod.object = arm
    obj.parent = arm


def parent_to_bone(obj, arm, bone):
    world = obj.matrix_world.copy()
    obj.parent = arm
    obj.parent_type = "BONE"
    obj.parent_bone = bone
    bpy.context.view_layer.update()
    obj.matrix_world = world


def parent_static(obj, arm):
    world = obj.matrix_world.copy()
    obj.parent = arm
    obj.matrix_world = world
