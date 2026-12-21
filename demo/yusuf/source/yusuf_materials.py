"""PBR materials for Yusuf and his gear.

Colours are read from the three Yusuf views: forest green kaftan, crimson sash
and banner, white felt boerk, brown leather, brass, steel and olive skin.
Every material is a Principled BSDF so the glTF exporter carries it over.
"""

import bpy

_CACHE = {}


def srgb(hex_value):
    """Convert an sRGB hex colour to Blender's linear base colour."""
    hex_value = hex_value.lstrip("#")
    channels = [int(hex_value[i:i + 2], 16) / 255 for i in (0, 2, 4)]
    linear = []
    for c in channels:
        linear.append(c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4)
    return tuple(linear)


def _set(bsdf, name, value):
    socket = bsdf.inputs.get(name)
    if socket is not None:
        socket.default_value = value


def material(name, color, roughness=0.5, metallic=0.0, sheen=0.0, sheen_roughness=0.5,
             clearcoat=0.0, emission=None, emission_strength=0.0, ior=1.45):
    if name in _CACHE:
        return _CACHE[name]
    mat = bpy.data.materials.new(name)
    mat.use_backface_culling = False
    bsdf = mat.node_tree.nodes.get("Principled BSDF")
    r, g, b = color
    _set(bsdf, "Base Color", (r, g, b, 1.0))
    _set(bsdf, "Roughness", roughness)
    _set(bsdf, "Metallic", metallic)
    _set(bsdf, "IOR", ior)
    if sheen:
        _set(bsdf, "Sheen Weight", sheen)
        _set(bsdf, "Sheen Roughness", sheen_roughness)
        _set(bsdf, "Sheen Tint", (1.0, 0.95, 0.9, 1.0))
    if clearcoat:
        _set(bsdf, "Coat Weight", clearcoat)
        _set(bsdf, "Coat Roughness", 0.15)
    if emission is not None:
        _set(bsdf, "Emission Color", (*emission, 1.0))
        _set(bsdf, "Emission Strength", emission_strength)
    _CACHE[name] = mat
    return mat


def reset_cache():
    _CACHE.clear()


# Cloth and leather
KAFTAN = lambda: material("kaftan-green", srgb("#1F4A2B"), roughness=0.92, sheen=0.12)
KAFTAN_LINING = lambda: material("kaftan-lining", srgb("#5A231C"), roughness=0.9)
SASH = lambda: material("sash-crimson", srgb("#8C1F24"), roughness=0.55, sheen=0.4)
BANNER_SILK = lambda: material("banner-silk", srgb("#A31E26"), roughness=0.45, sheen=0.7, sheen_roughness=0.35)
FELT = lambda: material("boerk-felt", srgb("#E4DECC"), roughness=0.95, sheen=0.3)
TRIM_GOLD = lambda: material("gold-thread", srgb("#D4A94E"), roughness=0.3, metallic=1.0)
BRASS = lambda: material("brass", srgb("#B08A3E"), roughness=0.38, metallic=1.0)
STEEL = lambda: material("steel", srgb("#9AA0A6"), roughness=0.3, metallic=1.0)
LEATHER = lambda: material("leather-brown", srgb("#4A2E1B"), roughness=0.7)
LEATHER_DARK = lambda: material("leather-dark", srgb("#2E1C10"), roughness=0.8)
WOOD = lambda: material("staff-wood", srgb("#5A3A1E"), roughness=0.6)
SKIN = lambda: material("skin-olive", srgb("#B07D5C"), roughness=0.62)
SKIN_SHADOW = lambda: material("skin-shadow", srgb("#8A5C40"), roughness=0.7)
BURN = lambda: material("burn-scar", srgb("#7A3B2E"), roughness=0.55)
HAIR = lambda: material("hair-grey", srgb("#6B655C"), roughness=0.85)
HAIR_DARK = lambda: material("hair-dark", srgb("#221E1A"), roughness=0.85)
PLUME = lambda: material("plume-red", srgb("#A32430"), roughness=0.75)
EYE_WHITE = lambda: material("eye-white", srgb("#D8D0BE"), roughness=0.25)
EYE_IRIS = lambda: material("eye-iris", srgb("#3A2414"), roughness=0.2)
EYE_GLINT = lambda: material("eye-glint", (1.0, 0.97, 0.9), roughness=0.1, emission=(1.0, 0.97, 0.9), emission_strength=1.5)
TROUSER = lambda: material("salvar-brown", srgb("#3E2A1A"), roughness=0.85, sheen=0.3)
SOLE = lambda: material("boot-sole", srgb("#1E1712"), roughness=0.9)
