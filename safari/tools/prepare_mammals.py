"""Prepare the elephant, warthog and lion skins for Safari's landmark-based rigs.

Usage: python prepare_mammals.py /path/to/the-animal-game/generated
Optional second argument: destination directory for a test bake.

Requires NumPy, SciPy, scikit-image, trimesh, Pillow, fast-simplification,
point-cloud-utils, xatlas, numba and opencv-python. Input coordinates and
the fitted landmarks correspond to two 4,432-triangle Meshy originals and
the 20,819-triangle lion in safari-assets.
"""
from pathlib import Path
import json
import struct
import sys

import cv2
import fast_simplification as simp
import numpy as np
import point_cloud_utils as pcu
import trimesh as tm
import xatlas
from numba import njit
from scipy import ndimage
from skimage.measure import marching_cubes

def status(*args): print(*args,flush=True)


def import_model(path):
    scene=tm.load(path,force='scene',process=False)
    if len(scene.geometry)!=1:status('input meshes',len(scene.geometry))
    src=scene.to_geometry()
    if not hasattr(src.visual,'uv'):raise ValueError(path)
    tex=np.array(src.visual.material.baseColorTexture.convert('RGB'))
    v=np.array(src.vertices,dtype=np.float64,order='C')
    f=np.array(src.faces,dtype=np.int32,order='C')
    u=np.array(src.visual.uv)
    return v,f,u,tex



def sculpture(src,idx,target,k):
    pitch=1./(307 if k=='lion' else 382)
    raw=tm.Trimesh(src,idx,process=False)
    # Use the outer envelope of the skin. A narrow closing bridges the
    # T-junctions on the decimated flanks without filling tusks or toes.
    vox=raw.voxelized(pitch)
    mask=np.pad(vox.matrix,8)
    status('surface',mask.shape,mask.sum())
    mask=ndimage.binary_fill_holes(ndimage.binary_closing(mask,iterations=2 if k=='lion' else 3))
    # The flank openings join an otherwise enclosed interior. Close nearby
    # surface sheets slice by slice before filling the interior in 3D.
    for plane in [1,2,0]:
        pal=np.moveaxis(mask,plane,0)
        for i in range(len(pal)):pal[i]|=ndimage.binary_fill_holes(pal[i])
    mask=ndimage.binary_fill_holes(mask)
    if k=='african-elephant':
        # Separate the two columns through the arched breast, including
        # the inner edges of the front pads lost in the source decimation.
        x,y,z=np.ogrid[:mask.shape[0],:mask.shape[1],:mask.shape[2]]
        x=(x-8)*pitch+vox.translation[0]
        y=(y-8)*pitch+vox.translation[1]
        z=(z-8)*pitch+vox.translation[2]
        width=.013+np.clip((y+.458)*.23,0,.012)+np.minimum(.024,9.6*(z-.169)**2)
        carve=(z>.023)&(z<.27)&(abs(x)<width)&(y<-.111-89*x*x)
        mask[carve]=False
        mask=ndimage.binary_opening(mask,iterations=2)
    status('volume',mask.sum())
    field=ndimage.gaussian_filter(mask.astype('f'),1.04 if k=='lion' else 1.19,truncate=3)
    if k=='african-elephant':
        y,z=np.mgrid[:field.shape[1],:field.shape[2]]
        y=(y-8)*pitch+vox.translation[1];z=(z-8)*pitch+vox.translation[2]
        w=np.clip((y-.008)*17,0,1)*np.clip((.11-z)*13,0,1)*np.clip((z+.44)*18,0,1)
        smooth=ndimage.gaussian_filter(mask.astype('f'),3.65,truncate=3)
        field+=(smooth-field)*w[None,:,:]
    v,f,_,_=marching_cubes(field,.46,allow_degenerate=False)
    v=(v.astype('d')-8)*pitch+vox.translation
    f=f[:,::-1].copy()
    m=tm.Trimesh(v,f,process=True)
    if m.body_count>1:m=max(m.split(only_watertight=False),key=lambda p:p.area)
    status('march',len(m.faces),m.is_volume,m.bounds)
    tm.smoothing.filter_taubin(m,lamb=.46,nu=.4,iterations=12)
    v,f=simp.simplify(np.array(m.vertices),np.array(m.faces,dtype='i'),target_count=target,agg=5)
    m=tm.Trimesh(v,f,process=True)
    tm.smoothing.filter_taubin(m,lamb=.43,nu=.28,iterations=6)
    if not m.is_volume:m.fix_normals()
    status('result',m.bounds,m.is_volume,m.is_watertight)
    return np.ascontiguousarray(m.vertices),np.ascontiguousarray(m.faces,dtype=np.int32)



def chart(v,f,size):
    a=xatlas.Atlas()
    a.add_mesh(v.astype('f'),f.astype('i'))
    opt=xatlas.PackOptions();opt.padding=6;opt.resolution=size;opt.bilinear=True
    co=xatlas.ChartOptions();co.max_iterations=2
    a.generate(chart_options=co,pack_options=opt)
    orig,idx,uv=a[0]
    status('atlas',len(orig),len(idx),a.chart_count,round(a.utilization,3))
    return orig,idx,uv


@njit(cache=True)
def raster(vertices,tri,tc,side):
    mesh=np.zeros((side,side,3),dtype=np.float32)
    mask=np.zeros((side,side),dtype=np.uint8)
    for row in tri:
        i,j,k=row
        x0,y0=tc[i];x1,y1=tc[j];x2,y2=tc[k]
        a=x1-x0;b=y1-y0;c=x2-x0;d=y2-y0
        det=a*d-b*c
        if abs(det)<1e-10: continue
        for y in range(max(0,int(min(y0,y1,y2))),min(side,int(max(y0,y1,y2))+1)):
            for x in range(max(0,int(min(x0,x1,x2))),min(side,int(max(x0,x1,x2))+1)):
                s=((x-x0)*d-(y-y0)*c)/det;t=(a*(y-y0)-b*(x-x0))/det
                if s<0 or t<0 or s+t>1:continue
                for h in range(3):mesh[y,x,h]=vertices[i,h]*(1-s-t)+vertices[j,h]*s+vertices[k,h]*t
                mask[y,x]=1
    return mesh,mask


def project(src,idx,uv,tex,mesh,mask):
    h,w=tex.shape[:2]
    ids=np.flatnonzero(mask)
    pts=mesh.reshape(-1,3)[ids].astype('d')
    sourceUV=np.zeros([mask.size,2],'f')
    for j in range(0,len(pts),320000):
        dist,tt,bc=pcu.closest_points_on_mesh(pts[j:j+320000],src,idx)
        st=np.einsum('ij,ijk->ik',bc,uv[idx[tt]])
        sourceUV[ids[j:j+320000]]=st
    sourceUV=sourceUV.reshape(*mask.shape,2)
    sourceUV[:,:,0]=sourceUV[:,:,0]*w-.5
    sourceUV[:,:,1]=(1-sourceUV[:,:,1])*h-.5
    rgb=cv2.remap(tex,sourceUV,None,cv2.INTER_LINEAR,borderMode=cv2.BORDER_REPLICATE)
    _,nearest=cv2.distanceTransformWithLabels(1-mask,cv2.DIST_L2,5,labelType=cv2.DIST_LABEL_PIXEL)
    gap=mask==0;rgb[gap]=rgb.reshape(-1,3)[ids[nearest[gap]-1]]
    return rgb


def saveglb(path,pos,norm,tc,faces,albedo,name='skin'):
    # Carry a single WebP texture inside each GLB so the 3D loader and
    # cache cannot pair it with the old model revision by accident.
    buf=[];views=[];acc=[]
    def pack(data):
        off=sum(map(len,buf))
        views.append(dict(buffer=0,byteOffset=off,byteLength=len(data)))
        buf.append(data+b'\0'*((-len(data))%4))
        return len(views)-1
    def accessor(a,ty,fmt):
        v=pack(np.ascontiguousarray(a).tobytes())
        row=dict(bufferView=v,componentType=fmt,count=len(a),type=ty)
        if not acc:row.update(min=a.min(0).tolist(),max=a.max(0).tolist())
        acc.append(row)
        return len(acc)-1
    attrs=dict(POSITION=accessor(pos.astype('<f4'),'VEC3',5126),NORMAL=accessor(norm.astype('<f4'),'VEC3',5126),TEXCOORD_0=accessor(tc.astype('<f4'),'VEC2',5126))
    ix=accessor(faces.ravel().astype('<u2' if len(pos)<65536 else '<u4'),'SCALAR',5123 if len(pos)<65536 else 5125)
    tex=cv2.imencode('.webp',albedo[:,:,::-1],[cv2.IMWRITE_WEBP_QUALITY,95])[1].tobytes()
    pic=pack(tex)
    binary=b''.join(buf)
    d=dict(asset=dict(version='2.0',generator='Safari rig preparation'),scenes=[dict(nodes=[0])],scene=0,
        nodes=[dict(mesh=0,name=name)],meshes=[dict(primitives=[dict(attributes=attrs,material=0,indices=ix)])],
        materials=[dict(doubleSided=True,pbrMetallicRoughness=dict(roughnessFactor=.87,metallicFactor=0,baseColorTexture=dict(index=0)))],
        textures=[dict(extensions=dict(EXT_texture_webp=dict(source=0)))],
        images=[dict(bufferView=pic,mimeType='image/webp')],extensionsRequired=['EXT_texture_webp'],extensionsUsed=['EXT_texture_webp'],
        buffers=[dict(byteLength=len(binary))],bufferViews=views,accessors=acc)
    j=json.dumps(d,separators=(',',':')).encode()
    j+=b' '*((-len(j))%4)
    path.write_bytes(struct.pack('<4sIII4s',b'glTF',2,28+len(j)+len(binary),len(j),b'JSON')+j+struct.pack('<I4s',len(binary),b'BIN\0')+binary)
    status(path.name,'vertices',len(pos),'faces',len(faces),'bytes',path.stat().st_size)



def smooth(x,a,b):
    t=np.clip((x-a)/(b-a),0,1)
    return t*t*(3-2*t)



def wart(x,y,z):
    mask=smooth(abs(x),.038,.061)
    return mask*(.045*np.exp(-((y-.071)/.023)**2-((z-.312)/.027)**2)
       +.026*np.exp(-((y+.002)/.024)**2-((z-.324)/.021)**2)
       +.012*np.exp(-((y-.038)/.02)**2-((z-.364)/.017)**2))



def sculpt(v,is_elephant):
    x,y,z=v.T.copy()
    u=(y-y.min())/np.ptp(y)
    phase=smooth(u,.52,.081)
    if is_elephant:
        xf=smooth(z,.05,.11)*smooth(z,.276,.226)
        xh=smooth(z,-.45,-.4)*smooth(z,-.13,-.22)
        # Offset the stance, open the position of the ears and curve their lip.
        v[:,2]+=np.sign(x)*phase*(-.047*xf+.038*xh)
        v[:,0]+=np.sign(x)*phase*(.016*xf+.005*xh)
        ears=smooth(abs(x),.135,.238)*smooth(y,.063,.146)*smooth(z,.076,.171)
        v[:,0]+=np.sign(x)*ears*.012
        v[:,2]+=ears*(.027+.0045*np.sin(y*87.1))
        v[:,1]+=.005*ears*np.sin(z*98+x*53)
        # The original tail and the trunk both end in a sharp point.
        tip=smooth(z,.398,.325)*smooth(y,-.146,-.216)*smooth(z,.23,.294)
        # Thicken the two opposed lips at the tip of the trunk.
        v[:,0]+=tip*np.sign(x)*smooth(abs(x),0,.011)*.007
        v[:,2]+=tip*.009
        v[:,1]+=tip*.008+tip*(y+.265)*.35
    else:
        xf=smooth(z,.021,.074)*smooth(z,.265,.219)
        xh=smooth(z,-.446,-.393)*smooth(z,-.147,-.28)
        v[:,2]+=np.sign(x)*phase*(-.044*xf+.038*xh)
        # Tighten the belly ahead of the stifle. Flare the cheek, below
        # the eye, and carry the lower bosses toward the upper tusks.
        belly=smooth(y,.16,-.09)*smooth(z,-.328,-.21)*smooth(z,.079,-.098)
        v[:,1]+=.047*belly*smooth(u,.19,.344)
        v[:,0]-=x*belly*.05
        v[:,0]+=np.sign(x)*wart(x,y,z)
        v[:,1]+=.13*wart(x,y,z)
        # Stouter lower forelegs and gaskins.
        v[:,0]+=(.15*xf*(x-np.sign(x)*.055)+.09*xh*(x-np.sign(x)*.079))*phase
        v[:,2]+=(.15*xf*(z-.116)+.075*xh*(z+.345))*phase
    return v



def color_mesh(mesh,mask,albedo,ele):
    data=albedo[mask>0].astype('f')
    X=mesh[mask>0]
    x,y,z=X.T
    rng=np.random.default_rng(325)
    field=rng.standard_normal((97,97,97),dtype='f')
    def noise(size,shift):
        return ndimage.map_coordinates(field,X.T*size+shift,order=1,mode='wrap')
    low=noise(13.7,31.1)
    mid=noise(51.04,1.03)
    fine=noise(164.3,18.77)
    grain=noise(493.6,9.43)
    if ele:
        # The damaged area of the old flank contains projected inner skin.
        # Carry a continuous diffuse colour across it as a function of the
        # animal's original 3D position. All charts sample the same field.
        side=smooth(abs(x),.027,.103)*smooth(y,-.037,.065)*smooth(z,.176,.103)*smooth(z,-.471,-.382)
        rgb=np.array([118.,105.,97.],'f')+(22*y-8+1.3*low)[:,None]
        light=data[:,1]*.83+.124*data[:,0]+.046*data[:,2]
        dust=np.clip((light-62)*.119,0,12)
        tusk=smooth(data[:,0],158,198)*smooth(z,.321,.399)*smooth(y,.16,.08)
        grey=np.stack((light+7+dust*.41,light+1.5,light-5-dust*.4),axis=1)
        grey=grey*(1-side[:,None])+rgb*side[:,None]
        # Surface wrinkles: two frequencies of small channels plus folds
        # around the feet. Preserve the source wrinkles on the trunk.
        furrow=np.exp(-np.square((mid+.17*low+.12*fine)*6.0))
        fissure=np.exp(-np.square((fine+.16*mid+.28*grain)*4.7))
        rings=y*390+1.08*low+.65*mid
        ankle=smooth(y,-.16,-.32)*(np.cos(rings)+np.cos(1.97*rings))*3.6
        relief=1.24*low+2.5*mid+4.4*fine+6.21*grain-9*furrow-15.5*fissure+5.94+ankle
        grey+=relief[:,None]*(.65+.46*side[:,None])
        data=grey*(1-tusk[:,None])+(data*np.array([.90,1.04,1.34]))*tusk[:,None]
    else:
        tusk=smooth(data[:,0],158,191)*smooth(z,.351,.396)
        boss=np.clip(wart(x,y,z)*26,0,1)
        shade=1-.21*boss-.12*smooth(y,.05,.182)*smooth(z,.055,.302)
        grey=data[:,1]*.78+data[:,0]*.22
        warm=data*.38+grey[:,None]*.62
        warm+=np.stack((.85*low,1.56*mid,-.7*low),axis=1)
        relief=2.2*low+2.9*mid+3.8*fine+4.4*grain
        data=((shade[:,None]*warm)+relief[:,None])*(1-tusk[:,None])+(data*np.array([.865,.956,1.18]))*tusk[:,None]
    albedo[mask>0]=np.clip(np.rint(data),0,255).astype('uint8')
    _,nearest=cv2.distanceTransformWithLabels(1-mask,cv2.DIST_L2,5,labelType=cv2.DIST_LABEL_PIXEL)
    gap=mask==0
    albedo[gap]=albedo[mask>0][nearest[gap]-1]
    return albedo

def build(source, destination, name):
    elephant = name == 'african-elephant'
    lion = name == 'lion'
    folder = 'safari-assets' if lion else 'meshy-tests'
    src, idx, uv, texture = import_model(source / folder / (name + '.glb'))
    if len(idx) != (20819 if lion else 4432):
        raise ValueError('Unexpected revision for ' + name)
    target = 55500 if lion else 47600 if elephant else 33500
    positions, faces = sculpture(src, idx, target, name)
    # Bake the original texture before changing the stance or reshaping the
    # head. Only seams need to be duplicated in the final vertex stream.
    chart_ids, triangles, tc = chart(positions, faces, 2048)
    xyz, mask = raster(positions[chart_ids], triangles, tc * 2048 - .5, 2048)
    color = project(src, idx, uv, texture, xyz, mask)
    if lion:
        # Preserve the original eye and jaw landmarks in standing heights.
        positions = ((positions - positions.min(0)) * np.ptp(src, axis=0) /
                     np.ptp(positions, axis=0) + src.min(0))
        albedo = color
    else:
        positions = sculpt(positions.copy(), elephant)
        albedo = color_mesh(xyz, mask, color, elephant)
    mesh = tm.Trimesh(positions, faces, process=False)
    if not mesh.is_volume or not mesh.is_watertight:
        raise ValueError('Open surface in ' + name)
    saveglb(destination / (name + '.glb'), mesh.vertices[chart_ids],
            mesh.vertex_normals[chart_ids], tc, triangles, albedo, name)


if __name__ == '__main__':
    if len(sys.argv) not in (2, 3):
        raise SystemExit(__doc__)
    root = Path(__file__).resolve().parents[1]
    dest = Path(sys.argv[2]) if len(sys.argv) == 3 else root / 'assets' / 'models'
    dest.mkdir(parents=True, exist_ok=True)
    for animal in ('african-elephant', 'common-warthog', 'lion'):
        build(Path(sys.argv[1]), dest, animal)
