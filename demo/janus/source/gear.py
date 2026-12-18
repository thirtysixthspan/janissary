"""The standard and the axe: staff with turned brass fittings, the sanjak, and the battle-axe.

The staff is turned on a lathe: a brass ferrule at the foot, a wooden shaft with brass bands
where the banner is tied, and a turned brass finial. The banner is a cloth grid carrying two
UV sets: the texture layout, and its cloth coordinates (s, v) in metres, which the page uses
to recompute the breeze every frame. The axe hangs head-down from a leather loop at the sash.
"""

import math

import bpy
import numpy as np

import banner
import banner_art
import clothes
import meshkit as mk
import pose
import sdf
import texkit

BAND_Z = (1.548, 1.79, 2.035, 2.272)


def _lathe_object(name, profile, segments=32):
    grid = mk.lathe(profile, segments=segments, centre=(pose.STAFF_X, pose.STAFF_Y, 0.0))
    obj = mk.object_from_grid(name, grid, closed_u=True)
    return obj


def build_staff():
    r = pose.STAFF_RADIUS
    shaft = _lathe_object("Staff", [(r * 0.99, 0.08), (r, 0.3), (r * 0.985, 1.3), (r * 0.96, 2.31)], 32)
    mk.add_subdivision(shaft, 1)
    brass = []
    ferrule = [(0.0, 0.0), (0.011, 0.0), (0.018, 0.004), (0.0205, 0.012), (0.0203, 0.064), (0.0222, 0.072),
               (0.0222, 0.08), (0.0196, 0.086), (0.0186, 0.09)]
    brass.append(_lathe_object("Ferrule", ferrule))
    for z in BAND_Z:
        prof = [(r * 0.98, z - 0.011), (0.0212, z - 0.009), (0.0218, z - 0.006), (0.0225, z),
                (0.0218, z + 0.006), (0.0212, z + 0.009), (r * 0.98, z + 0.011)]
        brass.append(_lathe_object("Band", prof))
    finial = [(r * 0.96, 2.296), (0.023, 2.3), (0.0245, 2.306), (0.0245, 2.314), (0.0185, 2.319), (0.0165, 2.326),
              (0.022, 2.335), (0.0275, 2.348), (0.0272, 2.356), (0.02, 2.366), (0.0115, 2.371), (0.0105, 2.375),
              (0.0145, 2.38), (0.019, 2.389), (0.0185, 2.397), (0.0125, 2.406), (0.0055, 2.416), (0.0, 2.42)]
    brass.append(_lathe_object("Finial", finial, 36))
    fittings = mk.join(brass, "StaffBrass")
    mk.add_subdivision(fittings, 1)
    return shaft, fittings


def build_banner():
    p = banner.PARAMS
    pts = banner.shape(0.0)
    s, v = banner.cloth_coords()
    rows, cols = pts.shape[:2]
    # Local frame: x outward (world -X), y forward (world -Y), z up the staff.
    local = np.stack([pts[..., 0], pts[..., 2], pts[..., 1]], axis=-1)
    uv_tex = np.stack(np.meshgrid((s) / (p["width"] + p["fringe"]), (v + p["fringe"]) / (p["height"] + p["fringe"])), -1)
    obj = mk.object_from_grid("Banner", local, closed_u=False, uv=uv_tex)
    cloth_uv = np.stack(np.meshgrid(s, v), -1)
    layer = obj.data.uv_layers.new(name="Cloth")
    loops = _grid_loop_uv(rows, cols, cloth_uv)
    layer.data.foreach_set("uv", loops.astype(np.float32).reshape(-1))
    obj.location = (pose.STAFF_X, pose.STAFF_Y, pose.BANNER_HOIST_BOTTOM)
    obj.rotation_euler = (0.0, 0.0, math.pi)
    for key, value in p.items():
        obj["banner_" + key] = value
    obj["banner_ds"] = float(s[1] - s[0])
    obj["banner_dv"] = float(v[1] - v[0])
    return obj


def _grid_loop_uv(rows, cols, uv):
    r = np.arange(rows - 1)[:, None]
    c = np.arange(cols - 1)[None, :]
    quad = np.stack([uv[r, c], uv[r, c + 1], uv[r + 1, c + 1], uv[r + 1, c]], axis=2)
    return quad.reshape(-1, 2)


def banner_material():
    colour, alpha, normal, mr = banner_art.design(1024)
    mat = bpy.data.materials.new("Banner")
    mat.use_backface_culling = False
    mat.surface_render_method = "DITHERED"
    nt = mat.node_tree
    bsdf = nt.nodes.get("Principled BSDF")
    cimg = nt.nodes.new("ShaderNodeTexImage")
    cimg.image = texkit.image("Banner_colour", colour, alpha=alpha)
    nt.links.new(cimg.outputs["Color"], bsdf.inputs["Base Color"])
    nt.links.new(cimg.outputs["Alpha"], bsdf.inputs["Alpha"])
    nimg = nt.nodes.new("ShaderNodeTexImage")
    nimg.image = texkit.image("Banner_normal", normal, colour=False)
    nmap = nt.nodes.new("ShaderNodeNormalMap")
    nmap.inputs["Strength"].default_value = 0.8
    nt.links.new(nimg.outputs["Color"], nmap.inputs["Color"])
    nt.links.new(nmap.outputs["Normal"], bsdf.inputs["Normal"])
    mimg = nt.nodes.new("ShaderNodeTexImage")
    mimg.image = texkit.image("Banner_mr", mr, colour=False)
    sep = nt.nodes.new("ShaderNodeSeparateColor")
    nt.links.new(mimg.outputs["Color"], sep.inputs["Color"])
    nt.links.new(sep.outputs["Green"], bsdf.inputs["Roughness"])
    nt.links.new(sep.outputs["Blue"], bsdf.inputs["Metallic"])
    tint = texkit.srgb_to_linear(texkit.hex_rgb("#e04a55")) * 0.45
    bsdf.inputs["Sheen Weight"].default_value = 1.0
    bsdf.inputs["Sheen Tint"].default_value = (*tint, 1.0)
    bsdf.inputs["Sheen Roughness"].default_value = 0.3
    return mat


def axe_frame():
    """Haft top (at the loop) and bottom (at the head), clear of the skirt."""
    top = clothes.surface_point(clothes.SKIRT, math.radians(-42), 0.935, offset=0.035)
    bottom = clothes.surface_point(clothes.SKIRT, math.radians(-31), 0.545, offset=0.05)
    axis = (bottom - top) / np.linalg.norm(bottom - top)
    radial = np.array([math.cos(math.radians(-36)), math.sin(math.radians(-36)), 0.0])
    radial = radial - axis * (radial @ axis)
    radial /= np.linalg.norm(radial)
    along = np.cross(axis, radial)
    return top, bottom, axis, radial, along


def build_axe():
    top, bottom, axis, radial, along = axe_frame()
    length = float(np.linalg.norm(bottom - top))
    rot = sdf.rot_from(x=along, z=axis)
    haft = [(0.0118, 0.0), (0.0135, 0.03), (0.0138, length * 0.5), (0.0132, length - 0.01), (0.012, length + 0.012)]
    grid = mk.lathe([(r, h) for r, h in haft], segments=24)
    haft_obj = mk.object_from_grid("AxeHaft", grid @ rot.T + top, closed_u=True)
    mk.add_subdivision(haft_obj, 1)
    fittings = []
    cap = [(0.0, 0.03), (0.012, 0.028), (0.0175, 0.02), (0.0185, 0.01), (0.0155, 0.0), (0.0142, -0.006),
           (0.0148, -0.012), (0.0136, -0.016)]
    fittings.append(mk.object_from_grid("AxeCap", mk.lathe([(r, -h) for r, h in cap], 24) @ rot.T + top, closed_u=True))
    for frac in (0.12, 0.62):
        h0 = length * frac
        prof = [(0.0128, h0 - 0.007), (0.0152, h0 - 0.005), (0.0158, h0), (0.0152, h0 + 0.005), (0.0128, h0 + 0.007)]
        fittings.append(mk.object_from_grid("AxeBand", mk.lathe(prof, 24) @ rot.T + top, closed_u=True))
    brass = mk.join(fittings, "AxeBrass")
    mk.add_subdivision(brass, 1)
    head = build_axe_head(bottom - axis * 0.035, axis, radial, along)
    loop = build_axe_loop(top, axis, radial, along)
    return haft_obj, brass, head, loop


def build_axe_head(centre, axis, radial, along):
    lo = centre - 0.13
    hi = centre + 0.13
    vol = sdf.Volume(lo, hi, 0.0007)
    x, y, z = vol.coords()
    px, py, pz = x - centre[0], y - centre[1], z - centre[2]
    u = px * along[0] + py * along[1] + pz * along[2]
    v = px * axis[0] + py * axis[1] + pz * axis[2]
    w = px * radial[0] + py * radial[1] + pz * radial[2]
    au = np.abs(u)
    edge = -0.024 + np.sqrt(np.maximum(0.112**2 - v * v, 0))
    reach = np.clip(au / 0.088, 0, 1)
    height = 0.017 + 0.05 * reach**2.2
    thick = 0.0125 * (1 - reach) ** 1.3 + 0.0012
    blade = np.maximum(np.maximum(au - edge, np.abs(v) - height), np.abs(w) - thick / 2)
    eye_box = np.maximum(np.maximum(au - 0.02, np.abs(v) - 0.027), np.abs(w) - 0.0105)
    d = sdf.smin(blade, eye_box - 0.002, 0.006)
    hole = np.sqrt(np.maximum(au, 0) ** 2 + w * w) - 0.0118
    d = np.maximum(d, -np.maximum(hole, np.abs(v) - 0.03))
    vol.d = d.astype(np.float32)
    return vol.mesh("AxeHead")


def build_axe_loop(top, axis, radial, along):
    centre = top + axis * 0.03
    pts = []
    for t in np.linspace(0, 2 * math.pi, 40):
        pts.append(centre + along * 0.0185 * math.cos(t) + radial * (0.0175 * math.sin(t) - 0.002))
    strap = [centre - radial * 0.019, centre - radial * 0.021 - axis * 0.025, top - axis * 0.075 - radial * 0.012]
    vol = sdf.Volume(np.min(pts + strap, axis=0) - 0.03, np.max(pts + strap, axis=0) + 0.03, 0.0009)
    vol.union(sdf.Tube(pts, 0.0045, squash=(axis, 0.45)))
    vol.union(sdf.Tube(strap, [0.006, 0.0058, 0.0056], squash=(radial, 0.4)), 0.004)
    return vol.mesh("AxeLoop")
