"""Build the continuous Cape porcupine body in its neutral bind pose.

Requires NumPy, scikit-image, trimesh and fast-simplification. The face,
fur, crest, hollow rattles and quills are groomed on this skin in porcupine.js.
All coordinates use the same local axes as the runtime skeleton.
"""
from pathlib import Path
import numpy as np
from skimage.measure import marching_cubes
import fast_simplification
import trimesh

origin = np.array([-.33, -.04, -.82])
pitch = .0046
grid = np.full(np.ceil(([.33, .78, .74] - origin) / pitch).astype(int), .18, 'f')


def ellipsoid(center, axes, blend=.025, lean=0., cut=False):
    center, axes = np.array(center), np.array(axes)
    radius = (axes + blend * 2.2) / pitch + 2
    radius[1:] = max(radius[1:])
    p = (center - origin) / pitch
    lo = np.maximum(0, np.floor(p - radius)).astype(int)
    hi = np.minimum(grid.shape, np.ceil(p + radius)).astype(int)
    box = tuple(slice(a, b) for a, b in zip(lo, hi))
    x, y, z = np.ogrid[box]
    x, y, z = [((a - b) * pitch).astype('f') for a, b in zip((x, y, z), p)]
    c, s = np.cos(lean), np.sin(lean)
    v, w = c * y - s * z, s * y + c * z
    d = (np.sqrt((x / axes[0])**2 + (v / axes[1])**2 + (w / axes[2])**2) - 1) * min(axes)
    sign = -1 if cut else 1
    old = grid[box] * sign
    grid[box] = sign * (np.minimum(old, d) - np.maximum(0, blend - abs(old-d))**2 / (4*blend))


# A compact, high rump extending into a low wedge-shaped forehead.
ellipsoid((0, .381, -.19), (.251, .263, .39))
ellipsoid((0, .379, .084), (.211, .219, .293), .093)
ellipsoid((0, .394, .275), (.173, .177, .22), .06, -.15)
ellipsoid((0, .394, .405), (.143, .142, .17), .045, -.26)
ellipsoid((0, .342, .524), (.103, .102, .16), .033, -.56)
ellipsoid((0, .265, .626), (.063, .057, .064), .019, -.56)
ellipsoid((0, .212, .581), (.061, .032, .077), .019, -.22)
ellipsoid((0, .32, -.592), (.086, .074, .118), .045, .21)

for side in (-1, 1):
    # Zygomatic arch, muzzle pads and inset orbital rim.
    ellipsoid((side*.076, .337, .449), (.069, .089, .097), .032, -.22)
    ellipsoid((side*.041, .257, .592), (.043, .045, .071), .012, -.33)
    ellipsoid((side*.102, .389, .507), (.031, .026, .030), .009, cut=True)
    ellipsoid((side*.103, .409, .496), (.024, .013, .048), .017, -.39)
    # Separate left/right stances and tuck both elbows into the breast.
    z = .239 + side*.035
    ellipsoid((side*.149, .283, z-.054), (.064, .150, .086), .04, .42)
    ellipsoid((side*.143, .147, z-.041), (.049, .117, .049), .028, -.41)
    ellipsoid((side*.14, .048, z+.017), (.051, .043, .080), .014, -.19)
    h = -.307 - side*.046
    ellipsoid((side*.164, .314, h), (.098, .168, .13), .059, -.16)
    ellipsoid((side*.174, .171, h-.035), (.066, .14, .071), .029, .46)
    ellipsoid((side*.16, .061, h-.057), (.053, .086, .049), .018, -.47)
    ellipsoid((side*.158, .043, h+.011), (.063, .043, .106), .015, -.17)
    for j in range(4):
        x = (j-1.5)
        for front in (True, False):
            cz = z if front else h
            width = .14 if front else .158
            step = .023 if front else .026
            q = cz+(.076 if front else .095)-.009*x*x
            ellipsoid((side*width+step*x, .024, q), (.0128, .023, .042), .004, -.18)

vertices, faces, _, _ = marching_cubes(grid, 0, allow_degenerate=False)
vertices = vertices*pitch+origin
vertices[:, 1] = np.maximum(vertices[:, 1], 0)
vertices, faces = fast_simplification.simplify(vertices, faces[:, ::-1].copy(), target_count=31700, agg=5)
mesh = trimesh.Trimesh(vertices, faces)
trimesh.smoothing.filter_taubin(mesh, lamb=.42, nu=.36, iterations=6)
mesh.vertices[:, 1] -= mesh.vertices[:, 1].min()
mesh.fix_normals()
assert mesh.is_volume and mesh.is_watertight
path = Path(__file__).resolve().parents[1] / 'assets' / 'models' / 'cape-porcupine.glb'
path.parent.mkdir(parents=True, exist_ok=True)
mesh.export(path, file_type='glb', include_normals=True)
print(path.name, len(mesh.faces), mesh.bounds, mesh.is_watertight)
