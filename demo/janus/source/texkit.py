"""Procedural, tileable surface textures built with numpy.

Every texture is periodic, so it tiles without seams. Each material gets a height field that
becomes its normal map, a base colour that varies around the material's anchor colour, and a
roughness map. Colours are authored in sRGB and converted to linear when stored, because
Blender keeps float image pixels linear.
"""

import math

import bpy
import numpy as np


def srgb_to_linear(c):
    c = np.asarray(c, dtype=np.float64)
    return np.where(c <= 0.04045, c / 12.92, ((c + 0.055) / 1.055) ** 2.4)


def hex_rgb(value):
    value = value.lstrip("#")
    return np.array([int(value[i : i + 2], 16) / 255.0 for i in (0, 2, 4)])


def freq_grid(n):
    f = np.fft.fftfreq(n) * n
    fx, fy = np.meshgrid(f, f)
    return fx, fy


def spectral(n, seed, low=1.0, high=None, beta=1.0, aniso=(1.0, 1.0)):
    """Periodic noise with a power-law spectrum between `low` and `high` cycles per tile."""
    rng = np.random.default_rng(seed)
    white = rng.standard_normal((n, n))
    fx, fy = freq_grid(n)
    r = np.sqrt((fx * aniso[0]) ** 2 + (fy * aniso[1]) ** 2)
    r[0, 0] = 1.0
    amp = 1.0 / r**beta
    amp[r < low] = 0.0
    if high is not None:
        amp *= np.exp(-((r / high) ** 4))
    out = np.real(np.fft.ifft2(np.fft.fft2(white) * amp))
    out -= out.mean()
    return out / (out.std() + 1e-9)


def cells(n, count, seed):
    """Periodic Worley distance to the nearest feature point (0 at the point, ~1 at edges)."""
    rng = np.random.default_rng(seed)
    pts = rng.random((count, 2)) * n
    yy, xx = np.mgrid[0:n, 0:n].astype(np.float64)
    best = np.full((n, n), np.inf)
    second = np.full((n, n), np.inf)
    for px, py in pts:
        dx = np.abs(xx - px)
        dy = np.abs(yy - py)
        dx = np.minimum(dx, n - dx)
        dy = np.minimum(dy, n - dy)
        d = np.sqrt(dx * dx + dy * dy)
        second = np.where(d < best, best, np.minimum(second, d))
        best = np.minimum(best, d)
    cell = math.sqrt(n * n / count)
    return best / cell, (second - best) / cell


def normal_from_height(h, strength):
    dx = (np.roll(h, -1, axis=1) - np.roll(h, 1, axis=1)) * 0.5 * strength
    dy = (np.roll(h, -1, axis=0) - np.roll(h, 1, axis=0)) * 0.5 * strength
    nz = np.ones_like(h)
    norm = np.sqrt(dx * dx + dy * dy + nz * nz)
    # Image rows run bottom-up in Blender, so +row is +V, matching OpenGL normal maps.
    return np.stack([-dx / norm, -dy / norm, nz / norm], axis=-1) * 0.5 + 0.5


def tint(anchor_hex, variation, spread=0.12, warm=None):
    """Base colour: the anchor in sRGB, brightened and darkened by a [-1, 1] field."""
    base = hex_rgb(anchor_hex)[None, None, :]
    v = np.clip(variation, -3, 3)[..., None]
    col = base * (1.0 + spread * v)
    if warm is not None:
        col = col + warm[None, None, :] * np.clip(variation, 0, 3)[..., None] * 0.04
    return np.clip(col, 0.0, 1.0)


def image(name, rgb, alpha=None, colour=True):
    """Store an sRGB (or data) array as a Blender image. Arrays are row 0 = bottom.

    Colour space and alpha mode are set before the pixels: changing either afterwards makes
    Blender regenerate a generated image's buffer and lose them.
    """
    h, w = rgb.shape[:2]
    img = bpy.data.images.new(name, w, h, alpha=alpha is not None, float_buffer=False)
    img.colorspace_settings.name = "sRGB" if colour else "Non-Color"
    img.alpha_mode = "STRAIGHT"
    rgba = np.ones((h, w, 4), dtype=np.float32)
    rgba[..., :3] = rgb
    if alpha is not None:
        rgba[..., 3] = alpha
    img.pixels.foreach_set(rgba.reshape(-1))
    img.pack()
    return img


def rough_map(values):
    """Pack a roughness array into the green channel of a metallic-roughness style image."""
    r = np.clip(values, 0.02, 1.0)
    return np.stack([np.zeros_like(r), r, np.zeros_like(r)], axis=-1)


class Tex:
    def __init__(self, colour, normal, rough, alpha=None):
        self.colour = colour
        self.normal = normal
        self.rough = rough
        self.alpha = alpha


def wool_twill(n=512, seed=1, anchor="#1d4424", repeats=48):
    """Diagonal twill ribs with fibre fuzz and gentle fading."""
    yy, xx = np.mgrid[0:n, 0:n] / n
    rib = np.sin(2 * math.pi * repeats * (xx + yy))
    rib = np.sign(rib) * np.abs(rib) ** 0.6
    yarn = spectral(n, seed, low=repeats * 0.8, high=repeats * 4, beta=0.5)
    fuzz = spectral(n, seed + 1, low=60, high=220, beta=0.3)
    patch = spectral(n, seed + 2, low=1, high=6, beta=1.5)
    fulled = spectral(n, seed + 3, low=10, high=70, beta=1.0)
    h = rib * 0.45 + yarn * 0.2 + fuzz * 0.15 + fulled * 0.5
    col = tint(anchor, patch * 0.35 + h * 0.14 + fuzz * 0.12, spread=0.2)
    return Tex(col, normal_from_height(h, 1.1), rough_map(0.9 + 0.05 * patch))


def felt(n=512, seed=11, anchor="#e2d8bb"):
    fibre = spectral(n, seed, low=40, high=260, beta=0.2)
    clump = spectral(n, seed + 1, low=6, high=40, beta=1.0)
    stain = spectral(n, seed + 2, low=1, high=5, beta=1.5)
    h = fibre * 0.35 + clump * 0.65
    col = tint(anchor, clump * 0.25 + fibre * 0.1 + stain * 0.35, spread=0.07)
    col = col * (1 - 0.04 * np.clip(stain, 0, 2))[..., None]
    return Tex(col, normal_from_height(h, 0.5), rough_map(0.93 + 0.04 * fibre))


def silk(n=512, seed=21, anchor="#8a1219", repeats=96):
    yy, xx = np.mgrid[0:n, 0:n] / n
    warp = np.sin(2 * math.pi * repeats * xx)
    weft = np.sin(2 * math.pi * repeats * yy)
    weave = warp * 0.5 + weft * 0.3
    slub = spectral(n, seed, low=8, high=60, beta=0.8, aniso=(0.25, 1.0))
    patch = spectral(n, seed + 1, low=1, high=6, beta=1.5)
    h = weave * 0.4 + slub * 0.6
    col = tint(anchor, slub * 0.2 + patch * 0.3, spread=0.14)
    return Tex(col, normal_from_height(h, 0.45), rough_map(0.5 + 0.06 * slub))


def leather(n=512, seed=31, anchor="#66401f"):
    f1, edge = cells(n, 900, seed)
    grain = -np.exp(-edge * 6)
    crease = spectral(n, seed + 1, low=3, high=30, beta=1.2, aniso=(1.0, 0.3))
    crease = -np.abs(crease) ** 0.5
    scuff = spectral(n, seed + 2, low=2, high=24, beta=1.0)
    h = grain * 0.45 + crease * 0.55
    col = tint(anchor, scuff * 0.4 + crease * 0.25, spread=0.18)
    lighten = np.clip(scuff - 0.8, 0, 2)[..., None] * 0.18
    col = np.clip(col + lighten * np.array([0.5, 0.42, 0.33])[None, None, :], 0, 1)
    rough = 0.62 + 0.08 * scuff - 0.05 * crease
    return Tex(col, normal_from_height(h, 1.1), rough_map(rough))


def wood(n=512, seed=41, anchor="#4a2c14"):
    yy, xx = np.mgrid[0:n, 0:n] / n
    wobble = spectral(n, seed, low=1, high=8, beta=1.5, aniso=(1.0, 0.15))
    rings = np.sin(2 * math.pi * (xx * 18 + wobble * 0.35))
    fibre = spectral(n, seed + 1, low=20, high=200, beta=0.5, aniso=(1.0, 0.08))
    h = rings * 0.35 + fibre * 0.65
    col = tint(anchor, rings * 0.35 + fibre * 0.2 + wobble * 0.25, spread=0.22)
    return Tex(col, normal_from_height(h, 0.6), rough_map(0.55 + 0.08 * fibre))


def brass(n=512, seed=51, anchor="#9d7526"):
    mottle = spectral(n, seed, low=2, high=30, beta=1.2)
    pits = spectral(n, seed + 1, low=60, high=240, beta=0.3)
    h = mottle * 0.3 + pits * 0.2
    col = tint(anchor, mottle * 0.5, spread=0.16)
    patina = np.clip(mottle - 0.9, 0, 2)[..., None]
    col = col * (1 - 0.3 * patina) + patina * np.array([0.22, 0.25, 0.17])[None, None, :] * 0.3
    rough = 0.32 + 0.12 * np.clip(mottle, -1, 2) + 0.05 * pits
    return Tex(np.clip(col, 0, 1), normal_from_height(h, 0.25), rough_map(rough))


def steel(n=512, seed=61, anchor="#8b8d8f"):
    brushed = spectral(n, seed, low=4, high=256, beta=0.3, aniso=(1.0, 0.02))
    scratch = spectral(n, seed + 1, low=30, high=256, beta=0.2, aniso=(0.05, 1.0))
    stain = spectral(n, seed + 2, low=1, high=8, beta=1.4)
    h = brushed * 0.6 + np.clip(scratch - 2.0, 0, 3) * 0.4
    col = tint(anchor, brushed * 0.2 + stain * 0.4, spread=0.12)
    rough = 0.34 + 0.06 * brushed + 0.06 * stain
    return Tex(col, normal_from_height(h, 0.25), rough_map(rough))


def skin(n=512, seed=71, anchor="#b47846"):
    pore = -np.exp(-((cells(n, 1400, seed + 3)[0]) * 3.0) ** 2)
    wrinkle = spectral(n, seed + 1, low=6, high=60, beta=0.9, aniso=(1.0, 0.4))
    blotch = spectral(n, seed + 2, low=2, high=16, beta=1.3)
    h = pore * 0.5 + wrinkle * 0.35
    warm = np.array([0.6, 0.15, 0.05])
    col = tint(anchor, blotch * 0.45 + wrinkle * 0.1, spread=0.1, warm=warm)
    rough = 0.52 + 0.06 * blotch - 0.08 * pore
    return Tex(col, normal_from_height(h, 0.7), rough_map(rough))


def hair_strands(n=512, seed=81, anchor="#4c4a47", grey=0.45):
    """Strand texture, strands running along V. Colour mixes dark hair with grey strands."""
    strands = spectral(n, seed, low=24, high=200, beta=0.3, aniso=(1.0, 0.02))
    clump = spectral(n, seed + 1, low=4, high=24, beta=1.0, aniso=(1.0, 0.1))
    greymask = spectral(n, seed + 2, low=20, high=120, beta=0.3, aniso=(1.0, 0.02)) > (1.2 - grey * 2)
    dark = hex_rgb("#2b2825")
    light = hex_rgb("#b8b4ad")
    base = hex_rgb(anchor)
    col = np.where(greymask[..., None], light[None, None, :], dark[None, None, :]) * 0.55 + base * 0.45
    col = col * (1 + 0.18 * strands[..., None])
    h = strands * 0.7 + clump * 0.3
    return Tex(np.clip(col, 0, 1), normal_from_height(h, 1.2), rough_map(0.5 + 0.1 * strands))


def card_alpha(n, seed, density=220, taper_power=1.0):
    """Alpha for hair cards: strands along V, root (v=0) solid, tips tapering to fine ends."""
    yy, xx = np.mgrid[0:n, 0:n] / n
    lengths = 0.65 + 0.35 * np.random.default_rng(seed).random(density)
    idx = np.clip((xx * density).astype(int), 0, density - 1)
    strand_len = lengths[idx]
    centre = (np.floor(xx * density) + 0.5) / density
    width = np.abs(xx - centre) * density
    along = yy / strand_len
    thin = (1 - along) ** taper_power
    a = np.clip((0.5 * thin + 0.25 - width) * 4, 0, 1) * (along < 1)
    edge = np.clip(np.minimum(xx, 1 - xx) * 12, 0, 1)
    return np.clip(a * edge, 0, 1)


def feather(n=512, seed=91, anchor="#8c2a26"):
    """A tapered feather vane: rachis along V at u=0.5, barbs angled toward the tip."""
    yy, xx = np.mgrid[0:n, 0:n] / n
    across = np.abs(xx - 0.5) * 2
    outline = 0.95 * np.sin(np.clip(yy, 0, 1) * math.pi * 0.92 + 0.12) ** 0.8 * (1 - yy * 0.25)
    inside = across < outline
    barb_phase = (yy * 90 - across * 28)
    barbs = 0.5 + 0.5 * np.cos(2 * math.pi * barb_phase)
    ragged = spectral(n, seed, low=8, high=80, beta=0.6)
    edge_soft = np.clip((outline - across) * 14 + ragged * 0.25, 0, 1)
    gaps = np.clip(barbs * 1.6 - 0.1 + ragged * 0.2, 0, 1)
    alpha = edge_soft * np.where(across > outline * 0.65, gaps, 1.0) * inside
    rachis = np.exp(-((xx - 0.5) / 0.012) ** 2)
    col = tint(anchor, ragged * 0.4 + barbs * 0.3 - across * 0.4, spread=0.2)
    col = col * (1 - 0.25 * rachis[..., None]) + rachis[..., None] * hex_rgb("#c9a58a") * 0.25
    h = barbs * (1 - rachis) * 0.6 + rachis * 1.0
    return Tex(np.clip(col, 0, 1), normal_from_height(h, 0.8), rough_map(0.7 + 0.1 * ragged), alpha)


def fringe(n=256, seed=101, anchor="#9d7526"):
    """Gold-thread fringe: twisted threads hanging along V from the top (v=1) edge."""
    yy, xx = np.mgrid[0:n, 0:n] / n
    threads = 40
    centre = (np.floor(xx * threads) + 0.5) / threads
    width = np.abs(xx - centre) * threads
    rng = np.random.default_rng(seed)
    lens = 0.75 + 0.25 * rng.random(threads)
    idx = np.clip((xx * threads).astype(int), 0, threads - 1)
    hang = (1 - yy) / lens[idx]
    twist = 0.5 + 0.5 * np.sin(2 * math.pi * (yy * 26 + xx * threads * 0.5))
    a = np.clip((0.42 - width) * 6, 0, 1) * (hang < 1)
    head = yy > 0.86
    a = np.where(head, 1.0, a)
    col = tint(anchor, twist * 0.6 - 0.2, spread=0.25)
    h = twist * a
    return Tex(col, normal_from_height(h, 1.5), rough_map(0.4 + 0.1 * twist), a)


def eye(n=256, iris_hex="#4b2c17"):
    """Eyeball texture in equirectangular UVs: iris centred at u=0.5 (front), v=0.5."""
    yy, xx = np.mgrid[0:n, 0:n] / n
    lon = (xx - 0.5) * 2 * math.pi
    lat = (yy - 0.5) * math.pi
    # Angular distance from the front direction.
    d = np.arccos(np.clip(np.cos(lat) * np.cos(lon), -1, 1))
    iris_r, pupil_r = 0.47, 0.17
    sclera = hex_rgb("#c4b39a")
    vessel = spectral(n, 7, low=12, high=90, beta=0.6)
    col = np.ones((n, n, 3)) * sclera
    col = col * (1 - 0.06 * np.clip(vessel, 0, 3)[..., None]) + np.clip(vessel - 1.8, 0, 2)[..., None] * np.array([0.12, 0.0, 0.0])
    col = col * (1 - 0.25 * np.clip((d - 0.9) / 0.7, 0, 1))[..., None]
    rays = spectral(n, 8, low=30, high=120, beta=0.3, aniso=(1.0, 0.05))
    iris = hex_rgb(iris_hex) * (1 + 0.35 * rays[..., None]) * (0.75 + 0.5 * (d / iris_r))[..., None]
    ring = np.clip((d - iris_r * 0.78) / (iris_r * 0.22), 0, 1)[..., None]
    iris = iris * (1 - 0.65 * ring)
    in_iris = (d < iris_r)[..., None]
    col = np.where(in_iris, iris, col)
    col = np.where((d < pupil_r)[..., None], np.array([0.02, 0.015, 0.012]), col)
    return Tex(np.clip(col, 0, 1), None, rough_map(np.full((n, n), 0.25)))
