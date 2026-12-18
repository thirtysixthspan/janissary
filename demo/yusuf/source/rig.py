from math import cos, pi, sin, tau

import bpy
from mathutils import Vector

from head import EYES, HEAD_PIVOT


STAFF_FOOT = (-0.39, -0.435, 0)
POSES = {
    'Root': (0, 0, 0),
    'Chest': (0, 0.02, 1.33),
    'Head': HEAD_PIVOT,
    'Eye.L': EYES[0],
    'Eye.R': EYES[1],
    'Staff': STAFF_FOOT,
}
PARENTS = {'Chest': 'Root', 'Head': 'Chest', 'Eye.L': 'Head', 'Eye.R': 'Head', 'Staff': 'Root'}


def smooth_step(value):
    t = min(max(value, 0), 1)
    return t * t * (3 - 2 * t)


def glance(time):
    def look(start):
        return smooth_step((time - start) / 1.5) - smooth_step((time - start - 3.0) / 1.5)
    return 0.25 * (look(1.8) - look(12.4))


class Rig:
    def __init__(self):
        data = bpy.data.armatures.new('Yusuf skeleton')
        self.object = bpy.data.objects.new('Yusuf rig', data)
        bpy.context.collection.objects.link(self.object)
        bpy.context.view_layer.objects.active = self.object
        self.object.select_set(True)
        bpy.ops.object.mode_set(mode='EDIT')
        for name, position in POSES.items():
            bone = data.edit_bones.new(name)
            bone.head = position
            bone.tail = Vector(position) + Vector((0, 0, 0.1))
            if name in PARENTS:
                bone.parent = data.edit_bones[PARENTS[name]]
        bpy.ops.object.mode_set(mode='OBJECT')

    def bind(self, obj, bone, weight=None, other='Root'):
        obj.parent = self.object
        modifier = obj.modifiers.new('Yusuf skeleton', 'ARMATURE')
        modifier.object = self.object
        group = obj.vertex_groups.new(name=bone)
        if weight is None:
            group.add(list(range(len(obj.data.vertices))), 1, 'REPLACE')
            return
        rest = obj.vertex_groups.new(name=other)
        for vertex in obj.data.vertices:
            influence = min(1, max(0, weight(vertex)))
            if influence:
                group.add([vertex.index], influence, 'REPLACE')
            if influence < 1:
                rest.add([vertex.index], 1 - influence, 'REPLACE')

    def bind_new(self, before, bone):
        for obj in set(bpy.context.collection.objects) - before:
            if obj.type == 'MESH':
                self.bind(obj, bone)

    def animate(self, banner_parts):
        scene = bpy.context.scene
        scene.render.fps = 24
        scene.frame_start = 0
        scene.frame_end = 480
        bones = self.object.pose.bones
        for name in POSES:
            bones[name].rotation_mode = 'XYZ'
        for frame in range(0, 481, 2):
            time = frame / 24
            breath = (1 - cos(tau * time / 4)) / 2
            chest = bones['Chest']
            chest.location.y = 0.011 * breath
            chest.scale = (1 + 0.013 * breath, 1, 1 + 0.022 * breath)
            head = bones['Head']
            head.rotation_euler.y = glance(time)
            for name in ('Eye.L', 'Eye.R'):
                bones[name].rotation_euler.y = (glance(time + 0.21) - 0.77 * glance(time)) * 0.86
                bones[name].keyframe_insert(data_path='rotation_euler', frame=frame, group=name)
            staff = bones['Staff']
            staff.rotation_euler.x = 0.026 * sin(tau * time / 10)
            chest.keyframe_insert(data_path='location', frame=frame, group='Chest')
            chest.keyframe_insert(data_path='scale', frame=frame, group='Chest')
            head.keyframe_insert(data_path='rotation_euler', frame=frame, group='Head')
            staff.keyframe_insert(data_path='rotation_euler', frame=frame, group='Staff')
            for obj in banner_parts:
                for index, phase in enumerate((0, pi / 2)):
                    morph = obj.data.shape_keys.key_blocks[index + 1]
                    wind = tau * 3 * time / 20
                    envelope = 0.82 + 0.18 * cos(tau * 2 * time / 20)
                    morph.value = 0.48 * envelope * sin(wind + phase) - (0.48 if index else 0)
                    morph.keyframe_insert(data_path='value', frame=frame)
        self.object.animation_data.action.name = 'Resting idle'
        scene.frame_set(0)
