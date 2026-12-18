"""Rebuild six more safari mammals from Amy's original meshes.

Run python safari/tools/prepare_field_animals.py /path/to/the-animal-game/generated
Optional second argument selects an output directory. Uses the dependencies of
prepare_mammals.py. The resulting +Z bind poses use standing height as one unit.
"""
import sys
from pathlib import Path

import cv2
import fast_simplification as simplify
import numpy as np
import trimesh as tm
from scipy import ndimage
from skimage.measure import marching_cubes

from prepare_mammals import import_model, chart, raster, project, saveglb, smooth

GAZELLE = 'thomsons-gazelle'
FOX = 'bat-eared-fox'
HYENA = 'spotted-hyena'
MONGOOSE = 'banded-mongoose'
BABOON = 'olive-baboon'
VERVET = 'vervet-monkey'
sources = {GAZELLE: ('meshy-tests', 4349, 533, 36000),
           FOX: ('savanna-revisions', 15637, 322, 40200),
           HYENA: ('meshy-tests', 4213, 328, 37500),
           MONGOOSE: ('savanna-expansion', 15445, 205, 38500),
           BABOON: ('savanna-expansion', 15664, 339, 38800),
           VERVET: ('savanna-expansion', 15683, 226, 39700)}


def neutral(v, f, name):
    if name == FOX:
        c, s = np.cos(.419), np.sin(.419)
        v = v @ np.array([[c, 0, -s], [0, 1, 0], [s, 0, c]])
    v = (v - (v.min(0) + v.max(0)) * .5) / np.ptp(v, axis=0)[1]
    v[:, 1] += .5
    x, y, z = v.T
    if name == HYENA:
        # Two single-sided, overlapping hair cards cross the forehead.
        card = (np.abs(x[f]).max(1) < .005) & (y[f].min(1) > .84)
        if card.sum() != 39:
            raise ValueError('Check crest against source')
        f = np.ascontiguousarray(f[~card])
    elif name in (GAZELLE, FOX):
        # In both originals the muzzle faces across a shoulder. Distribute
        # the turn over the neck and rotate teeth, eyes and ears as a unit.
        if name == GAZELLE:
            a, b, angle, move = .018, .220, .94, 0.
            m = smooth(y, .572, .739) * smooth(z, .028, .098)
            m = np.maximum(m, smooth(z, .258, .277) * smooth(y, .68, .702))
        else:
            a, b, angle, move = .066, .498, -.792, -.118
            m = smooth(y, .522, .767) * smooth(z, .15, .315)
            m = np.maximum(m, smooth(z, .5, .548) * smooth(y, .665, .717))
        c, s = np.cos(angle*m), np.sin(angle*m)
        v = np.c_[a + (x-a)*c + (z-b)*s + move*m, y, b - (x-a)*s + (z-b)*c]
    elif name == VERVET:
        # Turn the skull back over the hand line, leaving the shoulders fixed.
        m = smooth(z, .721, .928)*smooth(y, .547, .675)*smooth(x, -.34, -.077)
        c, s = np.cos(-1.136*m), np.sin(-1.136*m)
        v = np.c_[-.122 + (x+.122)*c + (z-.93)*s,
                  y, .93 - (x+.122)*s + (z-.93)*c]
    return np.ascontiguousarray(v), f


def horns(y):
    # A pair of gently swept, ridged horns emerging behind the eye line.
    t = np.clip((y - .834) / .166, 0., 1.)
    x = .031 + .019*np.sin(2.16*t)
    z = .275 + .014*np.sin(t*5.23) - .052*t*t
    radius = (.0167 - .006*t - .009*t**3) * (1 + .078*np.cos(t*93)*smooth(t, .86, .58))
    return x, z, radius


def fix_gazelle(vol, origin, step):
    x, y, z = [origin[i] + step*np.arange(n) for i, n in enumerate(vol.shape)]
    # The source has two redundant rear hooves branching below the hocks.
    lower = y < .358
    u, w = y[lower, None], z[None, :]
    # Follow the front of the cannon bone up to the hock, then join
    # it to the thigh with a single continuous taper on each side.
    front = -.308 + .037*smooth(.088-u, 0., .072) + 2.65*np.maximum(0., u-.246)**1.5
    vol[:, :lower.sum(), :] &= ~((w < -.16) & (w > front))
    for i in np.flatnonzero((y > .156) & (y < .354)):
        h = y[i]
        offset = .042 + .006*smooth(h, .235, .354)
        u = (np.abs(x[:, None]-.021) - offset) / (.009+.011*smooth(h, .194, .337))
        centre = -.329 + .061*smooth(h, .253, .393)
        v = (z[None, :]-centre) / (.010+.023*smooth(h, .221, .317))
        mask = z < -.16
        layer = vol[:, i, :][:, mask]
        distance = ndimage.distance_transform_edt(layer)-ndimage.distance_transform_edt(~layer)
        taper = 7*(1.-np.hypot(u, v[:, mask]))
        mix = smooth(h, .156, .188) * smooth(h, .354, .31)
        vol[:, i, :][:, mask] = (1.-mix)*distance + mix*taper > 0
    # Remove the three malformed spikes without cutting either ear. Work
    # in the upper part of the volume to avoid three full-size float grids.
    upper = y > .812
    X, Y, Z = x[:, None, None]-.018, y[None, upper, None], z[None, None, :]
    head = vol[:, -upper.sum():, :]
    ear = (np.abs(X) > .045) & (Z < .248 - .21*(np.abs(X)-.045)) & (Y < .885)
    cap = .855 - np.minimum(.014, 2.85*X**2)
    head[(Y > cap) & ~ear] = False
    cx, cz, r = horns(Y)
    head |= ((np.abs(X)-cx)**2+(Z-cz)**2 < r**2) & (Y > .831) & (Y <= 1.)


def fix_mongoose(vol, origin, step):
    # In the source a backwards foot connects to the tail. Transfer the
    # other shank and paw across the pelvis, then form separate thighs.
    x, y, z = [origin[i] + step*np.arange(n) for i, n in enumerate(vol.shape)]
    rear = z < -.19
    left = np.clip(np.rint((-np.abs(x)-origin[0])/step).astype(int),0,len(x)-1)
    X, Z = x[:, None], z[None, rear]
    for i, h in enumerate(y):
        if h >= .727:
            break
        layer = vol[:, i, :][:, rear]
        if h < .48:
            mirrored = layer[left] & (Z > -.805) & (abs(X) > .027)
            if h < .389:
                layer = mirrored
            else:
                mid = abs(X) < .047*smooth(h, .47, .381)
                layer = np.where((Z > -.819) & ~mid, mirrored, layer)
        edge = .638+.263*smooth(h,.394,.659)+.085*smooth(h,.408,.279)
        layer &= Z > -edge
        hip = .121 + .015*smooth(h,.48,.25)
        dz = -.548-.034*smooth(h,.414,.68)
        radius = np.maximum(0., 1.-((h-.511)/.213)**2)
        layer |= ((np.abs(X)-hip)/.081)**2+((Z-dz)/.155)**2 < radius
        vol[:, i, :][:, rear] = layer
    # The sweep runs from the sacrum to a rounded black tip. The
    # underside clears both hocks through the entire tail movement.
    rear = z < -.689
    Z = z[None, None, rear]
    t = np.clip((-Z-.689)/1.027, 0., 1.)
    width = (.092-.027*t-.025*t**3)*np.sqrt(np.clip((Z+1.716)/.051,0.,1.))
    height = .662 - .453*smooth(t,.014,.848)+.042*t*t
    axis = .058*np.sin(5.7*t) - .045*t
    vol[:, :, rear] |= ((x[:,None,None]-axis)**2+(y[None,:,None]-height)**2 < width**2)


def body(v, f, name):
    _, _, resolution, target = sources[name]
    step = 1. / resolution
    vox = tm.Trimesh(v, f, process=False).voxelized(step)
    pad = 8
    vol = np.pad(vox.matrix, pad)
    origin = vox.translation - step * pad
    # Close the fine holes between fur tufts, keeping the hollow ear
    # interiors and the gaps between the legs.
    vol = ndimage.binary_closing(vol, iterations=2 if name != FOX else 3)
    vol = ndimage.binary_fill_holes(vol)
    for plane in (1, 0, 2):
        slices = np.moveaxis(vol, plane, 0)
        for layer in slices:
            layer |= ndimage.binary_fill_holes(layer)
    vol = ndimage.binary_fill_holes(vol)
    if name == GAZELLE:
        fix_gazelle(vol, origin, step)
    if name == MONGOOSE:
        fix_mongoose(vol, origin, step)
    if name == FOX:
        # The forepaws touch along the inner toes. Keep separate footholds.
        x, y, z = np.ogrid[tuple(slice(n) for n in vol.shape)]
        x = x*step + origin[0]
        y = y*step + origin[1]
        z = z*step + origin[2]
        vol[(z > .165) & (y < .226) & (abs(x+.094) < .008)] = False
    field = ndimage.gaussian_filter(vol.astype('f'), 1.28 if name == FOX else 1., truncate=3)
    p, faces, _, _ = marching_cubes(field, .46, allow_degenerate=False)
    mesh = tm.Trimesh(p.astype('d')*step + origin, faces[:, ::-1], process=True)
    if mesh.body_count > 1:
        mesh = max(mesh.split(only_watertight=False), key=lambda m: m.area)
    tm.smoothing.filter_taubin(mesh, lamb=.44, nu=.38, iterations=10)
    p, faces = simplify.simplify(np.array(mesh.vertices), np.array(mesh.faces, 'i'),
                                 target_count=target, agg=4.0 if name == GAZELLE else 4.6)
    mesh = tm.Trimesh(p, faces, process=True)
    tm.smoothing.filter_taubin(mesh, lamb=.43, nu=.3, iterations=6)
    if not mesh.is_volume:
        mesh.fix_normals()
    if not mesh.is_volume or not mesh.is_watertight:
        raise ValueError('Check surface of ' + name)
    return np.ascontiguousarray(mesh.vertices), np.ascontiguousarray(mesh.faces, dtype='i')


def bake(root, name):
    folder, count, *_ = sources[name]
    v, f, uv, texture = import_model(root / folder / (name + '.glb'))
    if len(f) != count:
        raise ValueError('Unexpected input revision for ' + name)
    v, f = neutral(v, f, name)
    positions, faces = body(v, f, name)
    indices, triangles, tc = chart(positions, faces, 2048)
    xyz, mask = raster(positions[indices], triangles, tc * 2048 - .5, 2048)
    albedo = project(v, f, uv, texture, xyz, mask)
    return positions, faces, indices, triangles, tc, xyz, mask, albedo


def ear_profile(y, z):
    v = (y-.861)/.046
    u = (z-.525+.007*v)/.032
    return np.hypot(u*(1.-.19*v), v)


def coat(name, xyz, mask, color):
    pts = xyz[mask > 0]
    x, y, z = pts.T
    rgb = color[mask > 0].astype('f')
    light = rgb @ np.array([.28, .6, .12], 'f')
    # Sample in object space for a continuous grain across UV seams.
    rng = np.random.default_rng(31483)
    noise = rng.standard_normal((67, 67, 67)).astype('f')
    grain = ndimage.map_coordinates(noise, pts.T * 568., order=1, mode='wrap')
    fleck = ndimage.map_coordinates(noise, pts.T * 172., order=1, mode='wrap')
    if name == GAZELLE:
        rgb = .76*rgb + .24*light[:, None] + (grain*4.5 + fleck*2.4)[:, None]
        h = np.clip((y - .834) / .166, 0., 1.)
        cx, cz, _ = horns(y)
        out = np.hypot(np.abs(x-.018)-cx, z-cz)
        ring = np.cos(h*93. + .088*fleck)
        dark = 45. + 7.*grain + 3.3*fleck + (16.*ring+4.*np.sin(186*h))*smooth(h, .93, .43)
        horn = smooth(y, .843, .851) * smooth(out, .022, .013)
        rgb = rgb*(1-horn[:, None]) + (dark[:, None] + [6., 1., -1.])*horn[:, None]
    elif name == HYENA:
        # Mottled brown coat, soot-dark muzzle and a darker dorsal stripe.
        fade = smooth(z, .635, .355) * smooth(y, .94, .74)
        mid = ndimage.map_coordinates(noise, pts.T * 22., order=1, mode='wrap')
        dorsal = smooth(abs(x), .092, .013)*smooth(y, .685, .812)*smooth(z, .483, .28)
        rgb = rgb*.57 + light[:, None]*.43
        rgb *= 1.-.16*smooth(light, 58., 146.)[:, None]
        rgb *= (1.+fade*.051*mid-.25*dorsal)[:, None]
        rgb += (np.array([3., -2., -4.]) + (grain*8.6 + fleck*4.7)[:, None])
    elif name == MONGOOSE:
        # Reprojected stripes stay on the back. Give the reconstructed
        # paw the same charcoal toes as its partner, and darken the brush.
        brush = smooth(-z, .806, .973)
        toes = smooth(-z, .20, .27)*smooth(y, .452, .207)
        grey = 121.-66.*smooth(-z, 1.223, 1.62)-46.*smooth(y, .361, .036)
        mix = np.maximum(brush, toes)[:, None]
        rgb = rgb*(1.-mix) + (grey[:, None]+[9., 1., -9.])*mix
        rgb += (8.*grain + 5.*fleck)[:, None]
    elif name in (BABOON, VERVET):
        # Dark hands and wrists with a silvery olive mantle behind the head.
        face = smooth(z,.322,.50)*smooth(y,.635,.764) if name == BABOON else smooth(z,.77,.935)
        palms = smooth(y,.151,.06)*smooth(z,-.62,-.529)
        rgb *= 1.-.44*palms[:,None]
        if name == BABOON:
            rgb *= 1.-.18*face[:,None]
            body = (1.-face)*smooth(y,.073,.34)
            rgb += body[:,None]*np.array([-8.,-4.,-9.])
            # Cover the spurious eye markings on both temples with the
            # same undercoat as the adjacent hair. Darken the ear fold.
            temple = smooth(abs(x),.052,.074)*smooth(z,.539,.576)*smooth(z,.665,.628)*smooth(y,.817,.869)
            rgb = rgb*(1.-temple[:,None])+np.array([100.,86.,71.])*temple[:,None]
            r = ear_profile(y,z)
            fold = (smooth(abs(x),.075,.094)*smooth(r,1.17,.82))[:,None]
            edge = smooth(r,.27,.85)*45.
            rgb = rgb*(1.-fold)+fold*(np.array([64.,44.,36.])+edge[:,None])
        rgb += ((9.*grain + 5.*fleck)*(1.-.57*face))[:,None]
    else:
        # Retain the markings inside each ear but reduce the bright, baked
        # highlights on the long outer coat.
        back = smooth(z, .51, .356)*smooth(y, .12, .455)
        rgb = rgb*(1.-back[:, None]*.15) + (light[:, None]+[11., 2., -10.])*back[:, None]*.15
        rgb += (grain*6.4 + fleck*4.7)[:, None]
    color[mask > 0] = np.clip(np.rint(rgb), 0, 255).astype('uint8')
    _, nearest = cv2.distanceTransformWithLabels(1-mask, cv2.DIST_L2, 5, labelType=cv2.DIST_LABEL_PIXEL)
    color[mask == 0] = color[mask > 0][nearest[mask == 0]-1]
    return color


def stance(name, v):
    x, y, z = v.T
    if name == MONGOOSE:
        # Ease the forelegs out of the source's deep stretch and lengthen
        # the brush, staggering the near and far feet in opposite directions.
        front = smooth(z,.352,.825)
        near = np.tanh(x*32.)
        paw = smooth(y,.463,.074)*smooth(z,-.842,-.693)
        step = np.where(z>0., -.08*near-.115, .116*near-.039)*paw
        return np.c_[x + near*.018*paw, y,
                     z + step - .295*smooth(-z,.853,1.726)-.045*front*smooth(y,.61,.282)]
    if name == BABOON:
        # Bring the long muzzle down to the eye line. Taper the wrists
        # and retain the digits where the hands meet the ground.
        side = np.sign(x)
        skull = smooth(z,.29,.475)*smooth(y,.592,.752)
        arm = smooth(z,.129,.219)*smooth(y,.513,.291)
        wrist = arm*smooth(y,.021,.09)*(1.-.48*smooth(y,.091,.275))
        fingers = smooth(y,.081,.023)*smooth(z,-.635,-.541)
        pitch = .248*skull
        c, s = np.cos(pitch), np.sin(pitch)
        face = smooth(z,.666,.766)*skull
        r = ear_profile(y,z)
        ear = (.018*np.exp(-((r-.78)/.27)**2)-.009*np.exp(-(r/.41)**2))*smooth(abs(x),.075,.094)
        step = side*np.where(z>0.,-.054,.071)*smooth(y,.385,.031)*smooth(z,-.68,-.54)
        return np.c_[x-.295*wrist*(x-side*.09)+.014*side*arm-.12*x*face+side*ear,
                     .863+c*(y-.863)-s*(z-.483)+.019*skull,
                     .483+s*(y-.863)+c*(z-.483)+step+.037*fingers-.32*wrist*(z-.31)-.018*face]
    if name == VERVET:
        # Its long fingers curl down to the palm. Narrow the reach of
        # the trailing leg while keeping the heel off the tail.
        ahead = smooth(z,.414,.622)
        leg = smooth(y,.455,.045)*smooth(z,-.85,-.659)
        side = np.tanh((x+.124)*32.)
        neck = smooth(z,.696,1.136)*smooth(y,.485,.66)
        tail = smooth(-z,.507,1.31)
        return np.c_[x+.018*side*leg, y+.073*neck,
                     z+side*leg*(.121-.123*ahead)-.139*neck-.259*tail]
    if name == FOX:
        # The source's front legs are parallel. Spread the paws and
        # stagger them slightly, keeping the shoulder unchanged.
        foot = smooth(y, .37, .055) * smooth(z, .09, .17)
        side = np.tanh((x+.094)*140.)
        skull = smooth(z, .257, .451)*smooth(y, .531, .723)
        face = smooth(z, .426, .536)*smooth(y, .65, .75)*smooth(y, .927, .84)
        cheek = .11*face*smooth(z, .665, .568)
        return np.c_[x+.022*foot*side+(x+.051)*cheek,
                     y-.043*skull+(y-.782)*.24*face,
                     z-.038*foot*side-.043*smooth(z, .596, .734)]
    if name == GAZELLE:
        # Stagger the hooves for a clear silhouette from the side.
        step = np.where(z > -.12, -.033, .042) * np.sign(x-.020) * smooth(y, .443, .019)
        return np.c_[x, y, z + step]
    if name == HYENA:
        # Keep the ear rims round, slightly extend the muzzle and slope
        # the topline down from the shoulders to the hindquarters.
        ear = smooth(y, .729, .812)*smooth(abs(x), .094, .176)*smooth(z, .27, .414)
        y = y - .051*smooth(y, .19, .675)*smooth(z, .206, -.45) + (.036+.06*(abs(x)-.163))*ear
        x = x*(1.-.129*ear)
        z = z + .039*smooth(z, .63, .742)
        return np.c_[x, y, z]
    return v


def save(dest, name, positions, faces, indices, triangles, tc, xyz, mask, albedo):
    mesh = tm.Trimesh(stance(name, positions), faces, process=False)
    albedo = coat(name, xyz, mask, albedo)
    saveglb(dest / (name + '.glb'), mesh.vertices[indices], mesh.vertex_normals[indices],
            tc, triangles, albedo, name)


if __name__ == '__main__':
    if len(sys.argv) not in (2, 3):
        raise SystemExit(__doc__)
    root = Path(__file__).resolve().parents[1]
    dest = Path(sys.argv[2]) if len(sys.argv) == 3 else root / 'assets' / 'models'
    dest.mkdir(parents=True, exist_ok=True)
    for name in sources:
        save(dest, name, *bake(Path(sys.argv[1]), name))
