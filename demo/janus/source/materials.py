"""Principled BSDF materials for every surface, built from the procedural textures.

Textures tile in real-world units: object UVs are authored in metres, and `assign` divides
them by the material's tile size, so the exporter writes plain UVs and no texture transform.
Base colours are anchored to the palette the plan samples from the Yusuf south view.
"""

import bpy
import numpy as np

import texkit

PALETTE = {
    "kaftan": "#1d4424",
    "lining": "#123019",
    "trim": "#2c5a33",
    "sash": "#8a1219",
    "felt": "#e2d8bb",
    "salvar": "#3f2a18",
    "leather": "#66401f",
    "brass": "#9d7526",
    "wood": "#4a2c14",
    "skin": "#b47846",
    "hair": "#4c4a47",
    "plume": "#8c2a26",
    "steel": "#8b8d8f",
    "iron": "#4a4846",
}

_cache = {}
_tiles = {}


def _node_material(name, tex, metallic=0.0, sheen=0.0, sheen_rough=0.5, normal_strength=1.0,
                   specular=0.5, alpha=False, double_sided=False, coat=0.0, base_factor=None, sheen_hex="#ffffff"):
    mat = bpy.data.materials.new(name)
    mat.use_backface_culling = not double_sided
    nt = mat.node_tree
    bsdf = nt.nodes.get("Principled BSDF")
    if bsdf is None:
        bsdf = nt.nodes.new("ShaderNodeBsdfPrincipled")
        nt.links.new(bsdf.outputs[0], nt.nodes["Material Output"].inputs[0])
    colour = nt.nodes.new("ShaderNodeTexImage")
    colour.image = texkit.image(name + "_colour", tex.colour, alpha=tex.alpha, colour=True)
    if base_factor is not None:
        mix = nt.nodes.new("ShaderNodeMix")
        mix.data_type = "RGBA"
        mix.blend_type = "MULTIPLY"
        mix.inputs["Factor"].default_value = 1.0
        nt.links.new(colour.outputs["Color"], mix.inputs[6])
        mix.inputs[7].default_value = (*base_factor, 1.0)
        nt.links.new(mix.outputs[2], bsdf.inputs["Base Color"])
    else:
        nt.links.new(colour.outputs["Color"], bsdf.inputs["Base Color"])
    if alpha and tex.alpha is not None:
        nt.links.new(colour.outputs["Alpha"], bsdf.inputs["Alpha"])
        mat.surface_render_method = "DITHERED"
    if tex.normal is not None:
        nimg = nt.nodes.new("ShaderNodeTexImage")
        nimg.image = texkit.image(name + "_normal", tex.normal, colour=False)
        nmap = nt.nodes.new("ShaderNodeNormalMap")
        nmap.inputs["Strength"].default_value = normal_strength
        nt.links.new(nimg.outputs["Color"], nmap.inputs["Color"])
        nt.links.new(nmap.outputs["Normal"], bsdf.inputs["Normal"])
    rimg = nt.nodes.new("ShaderNodeTexImage")
    rimg.image = texkit.image(name + "_rough", tex.rough, colour=False)
    sep = nt.nodes.new("ShaderNodeSeparateColor")
    nt.links.new(rimg.outputs["Color"], sep.inputs["Color"])
    nt.links.new(sep.outputs["Green"], bsdf.inputs["Roughness"])
    bsdf.inputs["Metallic"].default_value = metallic
    bsdf.inputs["Specular IOR Level"].default_value = specular
    if sheen > 0:
        # glTF has no sheen weight: the exporter writes the tint as the sheen colour, so the
        # weight is folded into the tint.
        tint = texkit.srgb_to_linear(texkit.hex_rgb(sheen_hex)) * sheen
        bsdf.inputs["Sheen Weight"].default_value = 1.0
        bsdf.inputs["Sheen Roughness"].default_value = sheen_rough
        bsdf.inputs["Sheen Tint"].default_value = (*tint, 1.0)
    if coat > 0:
        bsdf.inputs["Coat Weight"].default_value = coat
        bsdf.inputs["Coat Roughness"].default_value = 0.05
    return mat


def _build(key):
    p = PALETTE
    if key == "kaftan":
        return _node_material("Kaftan", texkit.wool_twill(anchor=p["kaftan"]), sheen=0.2, sheen_rough=0.75, normal_strength=1.3, specular=0.3, sheen_hex="#6f9a74"), 0.07
    if key == "lining":
        return _node_material("Lining", texkit.wool_twill(seed=3, anchor=p["lining"], repeats=64), sheen=0.2, double_sided=True, sheen_hex="#4f7a55"), 0.06
    if key == "trim":
        return _node_material("Trim", texkit.silk(seed=4, anchor=p["trim"], repeats=64), sheen=0.3, sheen_hex="#7fae84"), 0.05
    if key == "sash":
        return _node_material("Sash", texkit.silk(anchor=p["sash"]), sheen=0.4, sheen_rough=0.45, normal_strength=1.1, specular=0.35, sheen_hex="#e2525c"), 0.06
    if key == "felt":
        return _node_material("Felt", texkit.felt(anchor=p["felt"]), sheen=0.3, sheen_rough=0.7, normal_strength=0.6), 0.08
    if key == "salvar":
        return _node_material("Salvar", texkit.wool_twill(seed=5, anchor=p["salvar"], repeats=40), sheen=0.2, sheen_rough=0.75, normal_strength=1.2, specular=0.3, sheen_hex="#8a6a4c"), 0.07
    if key == "leather":
        return _node_material("Leather", texkit.leather(anchor=p["leather"]), specular=0.45, normal_strength=0.9), 0.09
    if key == "leather_dark":
        return _node_material("LeatherDark", texkit.leather(seed=33, anchor="#4a2c15"), specular=0.45, normal_strength=0.8), 0.08
    if key == "wood":
        return _node_material("Wood", texkit.wood(anchor=p["wood"]), normal_strength=0.6), 0.25
    if key == "brass":
        return _node_material("Brass", texkit.brass(anchor=p["brass"]), metallic=1.0, normal_strength=0.4), 0.05
    if key == "steel":
        return _node_material("Steel", texkit.steel(anchor=p["steel"]), metallic=1.0, normal_strength=0.4), 0.12
    if key == "iron":
        return _node_material("Iron", texkit.steel(seed=63, anchor=p["iron"]), metallic=0.9, normal_strength=0.4), 0.05
    if key == "skin":
        return _node_material("Skin", texkit.skin(anchor=p["skin"]), sheen=0.08, sheen_rough=0.4, specular=0.45, normal_strength=0.5, sheen_hex="#ffd9c4"), 0.05
    if key == "hair":
        return _node_material("Hair", texkit.hair_strands(anchor=p["hair"]), specular=0.4, normal_strength=0.8), 0.04
    if key == "haircard":
        tex = texkit.hair_strands(seed=83, anchor=p["hair"])
        tex.alpha = texkit.card_alpha(512, 84)
        return _node_material("HairCard", tex, alpha=True, double_sided=True), 1.0
    if key == "plume":
        return _node_material("Plume", texkit.feather(anchor=p["plume"]), alpha=True, double_sided=True, sheen=0.3, sheen_hex="#d07070"), 1.0
    if key == "eye":
        return _node_material("Eye", texkit.eye(), coat=1.0, specular=0.6), 1.0
    raise KeyError(key)


def get(key):
    if key == "hands" and key not in _cache:
        _cache[key] = get("skin").copy()
        _cache[key].name = "Hands"
        _tiles[key] = _tiles["skin"]
    if key not in _cache:
        _cache[key], _tiles[key] = _build(key)
    return _cache[key]


def tile(key):
    get(key)
    return _tiles[key]


def assign(obj, key):
    """Give `obj` the material and rescale its metre-based UVs to the material's tile."""
    mat = get(key)
    obj.data.materials.clear()
    obj.data.materials.append(mat)
    scale = _tiles[key]
    if obj.data.uv_layers and scale != 1.0:
        layer = obj.data.uv_layers[0]
        uv = np.empty(len(layer.data) * 2, dtype=np.float32)
        layer.data.foreach_get("uv", uv)
        layer.data.foreach_set("uv", uv / scale)
    return obj


def register(key, material, tile_size=1.0):
    _cache[key] = material
    _tiles[key] = tile_size
