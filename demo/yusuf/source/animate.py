"""Yusuf's baked 20-second resting idle and banner ruffle animation."""

import math

import bpy
from mathutils import Matrix, Quaternion, Vector

import rig
from figure import JOINTS, STAFF_X, STAFF_Y

FPS = 30
FRAME_START = 0
FRAME_END = 600
DURATION = 20.0
TAU = 2.0 * math.pi
ACTION_NAME = 'Yusuf_Idle'
STAFF_ROCK = math.radians(0.5)
SPINE_LIFT = 0.012
CHEST_SCALE = (0.022, 0.010, 0.024)
NECK_LOOK = math.radians(7.0)
HEAD_LOOK = math.radians(20.0)
EYE_LOOK = math.radians(11.0)
LOOK_LEAD = 0.15

ROTATION_BONES = (
    'neck',
    'head',
    'eye.L',
    'eye.R',
    'staff',
    *rig.BANNER_BONES,
    'upper_arm.R',
    'forearm.R',
    'hand.R',
    'upper_arm.L',
    'forearm.L',
    'hand.L',
)


def _smoothstep(value):
    value = min(1.0, max(0.0, value))
    return value * value * (3.0 - 2.0 * value)


def _look_curve(t):
    t %= DURATION
    if t < 2.0:
        return 0.0
    if t < 3.5:
        return _smoothstep((t - 2.0) / 1.5)
    if t < 5.5:
        return 1.0
    if t < 7.0:
        return 1.0 - _smoothstep((t - 5.5) / 1.5)
    if t < 9.0:
        return 0.0
    if t < 10.5:
        return -_smoothstep((t - 9.0) / 1.5)
    if t < 12.5:
        return -1.0
    if t < 14.0:
        return -1.0 + _smoothstep((t - 12.5) / 1.5)
    return 0.0


def _breath_curve(t):
    return 0.5 - 0.5 * math.cos(TAU * t / 4.0)


def _banner_angles(t):
    s4 = math.sin(TAU * t / 4.0)
    s5 = math.sin(TAU * t / 5.0)
    s10 = math.sin(TAU * t / 10.0)
    s20 = math.sin(TAU * t / 20.0)
    z_angles = (
        0.0042 * s5 + 0.0014 * s10,
        0.0040 * s4 + 0.0016 * s5,
        0.0044 * s5 + 0.0014 * s4,
    )
    x_angles = (
        0.0024 * s4 + 0.0010 * s20,
        0.0022 * s5 + 0.0010 * s4,
        0.0026 * s10 + 0.0010 * s5,
    )
    return tuple(zip(z_angles, x_angles))


def _transform_point(matrix, point):
    return matrix.to_3x3() @ point + matrix.translation


def _staff_delta(angle):
    pivot = Vector((STAFF_X, STAFF_Y, 0.0))
    return Matrix.Translation(pivot) @ Matrix.Rotation(angle, 4, 'X') @ Matrix.Translation(-pivot)


def _arm_rest(side):
    shoulder = Vector(JOINTS[f'shoulder.{side}'])
    elbow = Vector(JOINTS[f'elbow.{side}'])
    wrist = Vector(JOINTS[f'wrist.{side}'])
    upper = elbow - shoulder
    forearm = wrist - elbow
    u0 = (wrist - shoulder).normalized()
    perp = upper - u0 * upper.dot(u0)
    perp.normalize()
    return {
        'shoulder': shoulder,
        'elbow': elbow,
        'wrist': wrist,
        'upper_dir': upper.normalized(),
        'forearm_dir': forearm.normalized(),
        'upper_len': upper.length,
        'forearm_len': forearm.length,
        'perp': perp,
    }


def _solve_arm(arm, delta, lift):
    start = arm['shoulder'] + Vector((0.0, 0.0, lift))
    target = _transform_point(delta, arm['wrist'])
    l1 = arm['upper_len']
    l2 = arm['forearm_len']
    span = target - start
    distance = span.length
    min_reach = abs(l1 - l2) + 1e-4
    max_reach = l1 + l2 - 1e-3
    if distance < min_reach or distance > max_reach:
        clamped = min(max_reach, max(min_reach, distance))
        target = start + span.normalized() * clamped
        span = target - start
        distance = span.length
    direction = span / distance
    along = (l1 * l1 - l2 * l2 + distance * distance) / (2.0 * distance)
    height = math.sqrt(max(0.0, l1 * l1 - along * along))
    perp = arm['perp'] - direction * arm['perp'].dot(direction)
    if perp.length < 1e-8:
        perp = direction.cross(Vector((0.0, 0.0, 1.0)))
        if perp.length < 1e-8:
            perp = direction.cross(Vector((1.0, 0.0, 0.0)))
    perp.normalize()
    elbow = start + direction * along + perp * height
    return start, elbow, target


def _aim_matrix(rest_matrix, rest_head, rest_dir, new_head, new_dir):
    rotation = rest_dir.rotation_difference(new_dir).to_matrix().to_4x4()
    return Matrix.Translation(new_head) @ rotation @ Matrix.Translation(-rest_head) @ rest_matrix


def _basis_euler(parent_pose, parent_rest, bone_rest, desired):
    pre = parent_pose @ parent_rest.inverted() @ bone_rest
    basis = pre.inverted() @ desired
    return basis.to_quaternion().to_euler('XYZ')


def _banner_euler(rest_matrix, z_angle, x_angle):
    world = Quaternion((0.0, 0.0, 1.0), z_angle) @ Quaternion((1.0, 0.0, 0.0), x_angle)
    rest = rest_matrix.to_quaternion()
    local = rest.inverted() @ world @ rest
    return local.to_euler('XYZ')


def build_animation(rig_obj):
    scene = bpy.context.scene
    scene.render.fps = FPS
    scene.render.fps_base = 1.0
    scene.frame_start = FRAME_START
    scene.frame_end = FRAME_END
    pose = rig_obj.pose.bones
    rest = {bone.name: bone.matrix_local.copy() for bone in rig_obj.data.bones}
    arms = {side: _arm_rest(side) for side in ('R', 'L')}
    for pose_bone in pose:
        pose_bone.rotation_mode = 'XYZ'
    if rig_obj.animation_data is None:
        rig_obj.animation_data_create()
    action = bpy.data.actions.new(ACTION_NAME)
    action.use_fake_user = True
    rig_obj.animation_data.action = action
    for frame in range(FRAME_START, FRAME_END + 1):
        if frame == FRAME_START or frame == FRAME_END:
            for name in ROTATION_BONES:
                pose[name].rotation_euler = (0.0, 0.0, 0.0)
            pose['spine'].location = (0.0, 0.0, 0.0)
            pose['chest'].scale = (1.0, 1.0, 1.0)
        else:
            t = frame / FPS
            curve = _look_curve(t)
            eye_curve = _look_curve(t + LOOK_LEAD)
            breath = _breath_curve(t)
            lift = SPINE_LIFT * breath
            rock = STAFF_ROCK * math.sin(TAU * t / 10.0)
            delta = _staff_delta(rock)
            pose['neck'].rotation_euler = (0.0, NECK_LOOK * curve, 0.0)
            pose['head'].rotation_euler = (0.0, HEAD_LOOK * curve, 0.0)
            pose['eye.L'].rotation_euler = (0.0, 0.0, EYE_LOOK * eye_curve)
            pose['eye.R'].rotation_euler = (0.0, 0.0, EYE_LOOK * eye_curve)
            pose['staff'].rotation_euler = (rock, 0.0, 0.0)
            for name, (z_angle, x_angle) in zip(rig.BANNER_BONES, _banner_angles(t)):
                pose[name].rotation_euler = _banner_euler(rest[name], z_angle, x_angle)
            pose['spine'].location = (0.0, lift, 0.0)
            pose['chest'].scale = tuple(1.0 + CHEST_SCALE[i] * breath for i in range(3))
            shoulder_lift = Matrix.Translation((0.0, 0.0, lift))
            for side in ('R', 'L'):
                arm = arms[side]
                start, elbow, wrist = _solve_arm(arm, delta, lift)
                upper_rest = rest[f'upper_arm.{side}']
                forearm_rest = rest[f'forearm.{side}']
                hand_rest = rest[f'hand.{side}']
                shoulder_rest = rest[f'shoulder.{side}']
                upper_pose = _aim_matrix(
                    upper_rest, arm['shoulder'], arm['upper_dir'], start, (elbow - start).normalized()
                )
                forearm_pose = _aim_matrix(
                    forearm_rest, arm['elbow'], arm['forearm_dir'], elbow, (wrist - elbow).normalized()
                )
                hand_pose = delta @ hand_rest
                pose[f'upper_arm.{side}'].rotation_euler = _basis_euler(
                    shoulder_lift @ shoulder_rest, shoulder_rest, upper_rest, upper_pose
                )
                pose[f'forearm.{side}'].rotation_euler = _basis_euler(
                    upper_pose, upper_rest, forearm_rest, forearm_pose
                )
                pose[f'hand.{side}'].rotation_euler = _basis_euler(
                    forearm_pose, forearm_rest, hand_rest, hand_pose
                )
        for name in ROTATION_BONES:
            pose[name].keyframe_insert(data_path='rotation_euler', frame=frame, group=name)
        pose['spine'].keyframe_insert(data_path='location', frame=frame, group='spine')
        pose['chest'].keyframe_insert(data_path='scale', frame=frame, group='chest')
    for layer in action.layers:
        for strip in layer.strips:
            for channelbag in strip.channelbags:
                for fcurve in channelbag.fcurves:
                    for point in fcurve.keyframe_points:
                        point.interpolation = 'LINEAR'
    scene.frame_set(FRAME_START)
    bpy.context.view_layer.update()
    return action
