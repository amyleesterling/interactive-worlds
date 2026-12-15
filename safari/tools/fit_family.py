"""Build the hide's two bind poses. Usage: python fit_family.py cheetah.glb
Source: https://amyleesterling.github.io/the-animal-game/models/test-animals/cheetah.glb
Requires numpy, scipy and Pillow. Axes are X lateral, Y up, Z noseward.
"""
import io, json, struct, sys
from pathlib import Path
import numpy as np
from scipy.sparse import coo_matrix
from scipy.sparse.csgraph import dijkstra
from PIL import Image, ImageDraw, ImageFilter

src = Path(sys.argv[1]).read_bytes()
end = 20 + struct.unpack_from('<I',src,12)[0]
g = json.loads(src[20:end])

def data(n):
    v = g['bufferViews'][n]
    start = end + 8 + v['byteOffset']
    return src[start:start + v['byteLength']]

def attr(n, size, dtype='f'):
    return np.frombuffer(data(g['accessors'][n]['bufferView']),dtype).reshape(-1,size)

p = attr(0,3)
uv = attr(1,2)
faces = attr(3,3,'I')
assert len(p) == 3599, 'Different source mesh, recheck landmarks before fitting'
p = (p - (p.min(0)+p.max(0))*.5) / np.ptp(p[:,1]) + [0,.5,0]
x,y,z = p.T

def smooth(v,lo,hi):
    t = np.clip((v-lo)/(hi-lo),0,1)
    return t*t*(3-2*t)

# Distances on the welded triangle surface keep each paw's weight from
# crossing the narrow gaps between legs. Preserve UV seams in the export.
points, weld = np.unique(p,axis=0,return_inverse=True)
weld = weld.ravel()
edges = np.unique(np.sort(weld[np.column_stack((faces.ravel(),faces[:,[1,2,0]].ravel()))],axis=1),axis=0)
a,b = edges.T
graph = coo_matrix((np.linalg.norm(points[a]-points[b],axis=1),(a,b)),shape=(len(points),)*2).tocsr()

def influence(mask,start,stop):
    d = dijkstra(graph,directed=False,indices=np.unique(weld[mask]),min_only=True)
    return 1-smooth(d[weld],start,stop)

tail = influence((z<-.225)&(np.abs(x)<.035)&(y<.658),.032,.157)
legs = {}
for front in (False,True):
    for side in (-1,1):
        seed = (x*side>0)&(y<.425)&((z>.32) if front else ((z<.02)&(z>-.239)))
        legs[front,side] = influence(seed,.035,.282)*(1-tail)
total = sum(legs.values())
for k in legs:
    legs[k] /= np.maximum(1,total)
torso = 1-sum(legs.values())-tail

# The two skins use different diffuses. Pale hairs on the nape and back
# soften the cub's spots, and the dark flanks preserve its countershading.
def cub_coat():
    image = Image.open(io.BytesIO(data(4))).convert('RGB')
    matte = Image.new('L',image.size)
    brush = ImageDraw.Draw(matte)
    mantle = smooth(y,.59,.78)*smooth(z,-.23,-.12)*(1-smooth(z,.411,.538))
    for tri in faces:
        w = float(mantle[tri].mean())
        if w>0:
            brush.polygon([tuple(q) for q in uv[tri]*image.size],fill=round(255*w))
    mask = np.asarray(matte.filter(ImageFilter.GaussianBlur(4)),np.float32)[:,:,None]/255
    rgb = np.array(image,np.float32)
    fur = np.random.default_rng(89).normal(0,14,mask.shape).astype('f')+rgb.mean(axis=2,keepdims=True)*.26
    rgb = rgb*[.85,.84,.85]*(1-mask*.85)+(fur+[154,149,142])*mask*.85
    out = io.BytesIO()
    Image.fromarray(np.clip(rgb,0,255).astype('uint8')).save(out,'JPEG',quality=91)
    return out.getvalue()

outdir = Path(__file__).resolve().parents[1]/'assets/hide'
for cub in (False, True):
    name = 'cub' if cub else 'mother'
    # Give the adult a long, lean waist and a forward neck. Cubs have
    # shorter shins and muzzles, broader feet, rounded faces and a mantle.
    leg = .68 if cub else 1.
    length = 1.05 if cub else 1.34
    depth = .91 if cub else 1.
    def Y(h):
        return leg*np.minimum(h,.44)+depth*np.maximum(h-.44,0)
    def Z(q):
        return (q-.17)*length
    head = smooth(z,.417,.535)*smooth(y,.668,.785)
    waist = smooth(z,-.065,.143)*(1-smooth(z,.24,.437))*torso
    X = x*(.98 if cub else 1.04)+x*head*(.49 if cub else .20)
    H = Y(y)+waist*(1-smooth(y,.49,.76))*(.026 if cub else .052)
    H += head*((y-.88)*(.47 if cub else .16)-(.041 if cub else .036))
    if cub:
        H += .043*smooth(y,.64,.79)*(1-smooth(z,.328,.53))*smooth(z,-.23,-.057)
    Q = Z(z)+head*((z-.566)*(.31 if cub else -.15)-(.035 if cub else -.046))
    Q += tail*(z+.203)*(.17 if cub else .06)
    # Rest landmarks in (z,y). Three segments per leg plus a flat paw.
    pivots, parents, weights = {}, {}, {}
    def bone(key,parent,q,h,w,lateral=0):
        pivots[key] = [lateral,float(h),float(q)]
        parents[key] = parent
        weights[key] = w

    neck = smooth(z+.26*(y-.72),.348,.526)*smooth(y,.495,.737)
    skull = smooth(z+.22*(y-.797),.45,.568)
    ribs = smooth(z,.005,.362)
    bone('hips',None,Z(-.09),Y(.682),torso*(1-neck)*(1-ribs))
    bone('chest','hips',Z(.31),Y(.675),torso*(1-neck)*ribs)
    bone('neck','chest',Z(.397),Y(.704),torso*neck*(1-skull))
    bone('head','neck',Z(.535)-.034,Y(.86)-.035,torso*neck*skull)
    progress = np.hypot(z+.197,y-.74)
    knots = [(-.198,.733),(-.267,.516),(-.347,.293),(-.479,.181),(-.602,.19)]
    last = np.ones(len(x))
    for i,(q,h) in enumerate(knots):
        nxt = smooth(progress,*[(.14,.28),(.34,.53),(.50,.61),(.595,.699)][i]) if i<4 else 0
        bone('tail'+str(i),'tail'+str(i-1) if i else 'hips',Z(q)+(q+.203)*(.17 if cub else .06),Y(h),tail*(last-nxt))
        last = nxt

    for (front,side),mix in legs.items():
        code = ('front' if front else 'back')+('L' if side>0 else 'R')
        sideX = side*(.067 if cub else .073)
        anchor = .423 if front else -.185
        foot = 1-smooth(y,.048,.113)
        shin = smooth(y,.045,.122)*(1-smooth(y,.243,.368))
        # A wider stance plus fuller distal limbs keep both hocks visible.
        X += mix*(side*.026+(x-.048*side)*(.25*shin+.19*foot))*(1-smooth(y,.38,.66))
        Q += mix*(z-anchor)*((.32 if cub else -.09)*foot+(.15 if cub else -.14)*shin)
        if front:
            marks = [(.443,.661),(.393,.443),(.412,.188),(.419,.063)]
            Q -= mix*.021*smooth(y,.202,.435)*(1-smooth(y,.442,.6))
        else:
            marks = [(-.09,.682),(-.032,.454),(-.191,.252),(-.179,.063)]
            Q += mix*.029*smooth(y,.26,.422)*(1-smooth(y,.454,.64))
        last = np.ones(len(x))
        for i,(q,h) in enumerate(marks):
            if i<2: h2 = marks[i+1][1]
            nxt = 1-smooth(y,h2-.073,h2+.076) if i<2 else (foot if i==2 else 0)

            bone(code+str(i),code+str(i-1) if i else ('chest' if front else 'hips'),
                 Z(q),Y(h),mix*(last-nxt),sideX)
            last = nxt

    pts = np.column_stack((X,H,Q)).astype('f')
    tri = pts[faces]
    normals = np.zeros_like(points)
    cross = np.cross(tri[:,1]-tri[:,0],tri[:,2]-tri[:,0])
    for col in faces.T: np.add.at(normals,weld[col],cross)
    normals /= np.maximum(np.linalg.norm(normals,axis=1,keepdims=True),1e-9)
    weights = np.array(list(weights.values())).T.clip(0,1)
    ids = weights.argsort(axis=1)[:,-4:][:,::-1]
    W = np.take_along_axis(weights,ids,axis=1)
    assert np.all(W.sum(1)>.9)
    W /= W.sum(axis=1,keepdims=True)
    ids[W==0] = 0

    # Store a portable skin with local rest translations and inverse binds.
    buf = bytearray()
    views, accessors, nodes = [], [], []
    def view(blob):
        views.append(dict(buffer=0,byteOffset=len(buf),byteLength=len(blob)))
        buf.extend(blob)
        buf.extend(bytes(-len(buf)%4))
        return len(views)-1
    def acc(arr,kind,bounds=False):
        rec = dict(bufferView=view(arr.tobytes()),type=kind,count=len(arr),
                   componentType={'f':5126,'H':5123,'B':5121}[arr.dtype.char])
        if kind!='MAT4':
            views[-1]['target'] = 34963 if kind=='SCALAR' else 34962
        if bounds: rec.update(min=arr.min(0).tolist(),max=arr.max(0).tolist())
        accessors.append(rec)
        return len(accessors)-1
    prim = dict(attributes=dict(POSITION=acc(pts,'VEC3',True),NORMAL=acc(normals[weld].astype('f'),'VEC3'),
                 TEXCOORD_0=acc(uv,'VEC2'),JOINTS_0=acc(ids.astype('B'),'VEC4'),
                 WEIGHTS_0=acc(W.astype('f'),'VEC4')),indices=acc(faces.ravel().astype('H'),'SCALAR'),material=0)
    for k,point in pivots.items():
        delta = np.array(point)-pivots.get(parents[k],0)
        nodes.append(dict(name=k,translation=delta.tolist()))
        if parents[k]:
            nodes[list(pivots).index(parents[k])].setdefault('children',[]).append(len(nodes)-1)
    inv = np.tile(np.eye(4,dtype='f'),(len(nodes),1,1))
    inv[:,3,:3] = -np.array(list(pivots.values()))
    skin = dict(skeleton=0,joints=list(range(len(nodes))),inverseBindMatrices=acc(inv,'MAT4'))
    nodes.append(dict(mesh=0,skin=0,name=name))
    tex = view(cub_coat() if cub else data(4))
    doc = dict(asset=dict(version='2.0'),scene=0,scenes=[dict(nodes=[0,len(nodes)-1])],
               nodes=nodes,meshes=[dict(primitives=[prim])],skins=[skin],materials=g['materials'],
               textures=[dict(source=0)],images=[dict(bufferView=tex,mimeType='image/jpeg')],
               buffers=[dict(byteLength=len(buf))],bufferViews=views,accessors=accessors)
    meta = json.dumps(doc,separators=(',',':')).encode()
    meta += b' '*(-len(meta)%4)
    output = struct.pack('<4sIII4s',b'glTF',2,28+len(meta)+len(buf),len(meta),b'JSON')+meta
    output += struct.pack('<I4s',len(buf),b'BIN\0')+buf
    (outdir/(name+'.glb')).write_bytes(output)
    print(name,len(output),pts.min(0),pts.max(0))
