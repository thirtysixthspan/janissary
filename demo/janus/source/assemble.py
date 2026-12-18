"""Build every part, give it materials, and bind it to the skeleton.

Parts that bend with the idle (kaftan, head and neck, forearms and hands) are skinned. Parts
that move rigidly ride a bone: the eyes, the headgear and facial hair on the head, the staff
and banner on the staff bone, the frogging on the breathing chest, and the wrist bands on the
hands. Everything below the sash stays still and simply follows the armature object.
"""

import time

import bpy

import cards
import clothes
import fittings
import gear
import hands
import head
import headgear
import materials as mat
import meshkit as mk
import rig


class Figure:
    def __init__(self):
        self.objects = {}
        self.armature = None

    def add(self, obj, role, bone=None):
        self.objects[obj.name] = (obj, role, bone)
        return obj


def decimate(obj, target_faces):
    faces = len(obj.data.polygons)
    if faces <= target_faces:
        return
    mod = obj.modifiers.new("Decimate", "DECIMATE")
    mod.ratio = target_faces / faces
    mk.apply_modifiers(obj)


def _timed(label, fn, *args):
    t = time.time()
    out = fn(*args)
    print("  %-14s %.1fs" % (label, time.time() - t))
    return out


def build_parts(fig):
    kaftan = _timed("kaftan", clothes.build_kaftan)
    kaftan_field = kaftan[0][1]
    skin, skin_field = _timed("head", head.build_head)
    decimate(skin, 46000)
    mat.assign(skin, "skin")
    fig.add(skin, "skinned")
    hair, hair_field = _timed("hair", head.build_hair, skin_field, kaftan_field)
    decimate(hair, 34000)
    mat.assign(hair, "hair")
    fig.add(hair, "rigid", "head")
    fig.add(_hair_cards(hair_field), "rigid", "head")
    for side in ("R", "L"):
        eye = head.build_eye(side)
        mat.assign(eye, "eye")
        fig.add(eye, "rigid", "eye." + side)
        arm = _timed("arm " + side, hands.build_arm, side)
        decimate(arm, 34000)
        mat.assign(arm, "hands")
        fig.add(arm, "skinned")
        band = fittings.build_wristband(side)
        decimate(band, 3000)
        mat.assign(band, "brass")
        fig.add(band, "rigid", "hand." + side)
    bork, braid = _timed("bork", headgear.build_bork)
    decimate(bork, 24000)
    mat.assign(bork, "felt")
    fig.add(bork, "rigid", "head")
    decimate(braid, 8000)
    mat.assign(braid, "brass")
    fig.add(braid, "rigid", "head")
    kasik, top = headgear.build_kasiklik()
    mat.assign(kasik, "brass")
    fig.add(kasik, "rigid", "head")
    plume = headgear.build_plume(top)
    mat.assign(plume, "plume")
    fig.add(plume, "rigid", "head")
    (upper, upper_field), (skirt, skirt_field), trim = kaftan
    for obj, field, target in ((upper, upper_field, 60000), (skirt, skirt_field, 42000)):
        decimate(obj, target)
        _two_materials(obj, "kaftan", "lining")
        clothes.classify_lining(obj, field)
    fig.add(upper, "skinned")
    fig.add(skirt, "static")
    decimate(trim, 9000)
    mat.assign(trim, "trim")
    fig.add(trim, "static")
    buttons, frogs = _timed("frogging", fittings.build_frogging)
    decimate(buttons, 3000)
    decimate(frogs, 9000)
    mat.assign(buttons, "brass")
    mat.assign(frogs, "brass")
    fig.add(buttons, "rigid", "breath")
    fig.add(frogs, "rigid", "breath")
    sash, knot = _timed("sash", clothes.build_sash)
    decimate(sash, 30000)
    mat.assign(sash, "sash")
    fig.add(sash, "static")
    tails = _timed("tails", clothes.sash_tails, knot)
    decimate(tails, 14000)
    mat.assign(tails, "sash")
    fig.add(tails, "static")
    salvar = _timed("salvar", clothes.build_salvar)
    decimate(salvar, 30000)
    mat.assign(salvar, "salvar")
    fig.add(salvar, "static")
    for side in ("R", "L"):
        boot, cap, sole, iron = _timed("boot " + side, clothes.build_boot, side)
        decimate(boot, 16000)
        decimate(cap, 4000)
        decimate(sole, 4000)
        decimate(iron, 6000)
        mat.assign(boot, "leather")
        mat.assign(cap, "leather_dark")
        mat.assign(sole, "leather_dark")
        mat.assign(iron, "iron")
        for o in (boot, cap, sole, iron):
            fig.add(o, "static")
    staff, brass = gear.build_staff()
    mat.assign(staff, "wood")
    mat.assign(brass, "brass")
    fig.add(staff, "rigid", "staff")
    fig.add(brass, "rigid", "staff")
    flag = gear.build_banner()
    mat.register("banner", gear.banner_material())
    flag.data.materials.append(mat.get("banner"))
    fig.add(flag, "rigid", "staff")
    haft, axe_brass, axe_head, loop = _timed("axe", gear.build_axe)
    mat.assign(haft, "wood")
    mat.assign(axe_brass, "brass")
    decimate(axe_head, 6000)
    mat.assign(axe_head, "steel")
    decimate(loop, 3000)
    mat.assign(loop, "leather")
    for o in (haft, axe_brass, axe_head, loop):
        fig.add(o, "static")


def _hair_cards(hair_field):
    """Soft strand ends under the squared beard."""
    edge = head.beard_edge(hair_field)
    obj = cards.strip("HairCards", edge, (0.0, -0.34, -0.94), 0.012, segments=4, curl=-0.05, u_scale=6.0)
    mat.assign(obj, "haircard")
    return obj


def _two_materials(obj, outer, inner):
    mat.assign(obj, outer)
    obj.data.materials.append(mat.get(inner))


def bind(fig):
    arm = rig.build_armature()
    fig.armature = arm
    for obj, role, bone in fig.objects.values():
        mk.apply_modifiers(obj)
        if role == "skinned":
            co = mk.vertices(obj)
            if obj.name == "Head":
                weights = rig.head_weights(co)
            elif obj.name.startswith("Arm."):
                weights = rig.arm_weights(co, obj.name[-1])
            else:
                weights = rig.torso_weights(co)
            rig.apply_weights(obj, weights, arm)
        elif role == "rigid":
            rig.parent_to_bone(obj, arm, bone)
        else:
            rig.parent_static(obj, arm)
    _timed("idle bake", rig.bake_idle, arm)


def build_figure():
    fig = Figure()
    build_parts(fig)
    bind(fig)
    bpy.context.view_layer.update()
    return fig
