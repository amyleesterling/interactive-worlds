import * as T from '../vendor/three.module.min.js';
import {eye} from './habitat.js';
const {clamp}=T.MathUtils;
const frame=new T.Vector3();

function subject(model){
  return frame.set(0,model.height*.5+model.display.position.y,0).applyMatrix4(model.parent.matrixWorld);
}

// Take one unstretched view in a headset. Never copy the stereo framebuffer
// or the controller overlay. The headset's own projection is left alone.
function headsetPhoto(renderer,scene,seat,model){
  const w=864,h=648,photo=document.createElement('canvas');
  photo.width=w;photo.height=h;
  const rt=new T.WebGLRenderTarget(w,h);
  rt.texture.colorSpace=T.SRGBColorSpace;
  const lens=new T.PerspectiveCamera(45,w/h,.03,850);
  lens.position.set(0,eye,0);lens.lookAt(subject(model));
  const previous=renderer.getRenderTarget(),enabled=renderer.xr.enabled,shown=seat.visible;
  const data=new Uint8Array(w*h*4);
  try{
    renderer.xr.enabled=false;seat.visible=false;
    renderer.setRenderTarget(rt);renderer.render(scene,lens);
    renderer.readRenderTargetPixels(rt,0,0,w,h,data);
  }finally{
    renderer.setRenderTarget(previous);renderer.xr.enabled=enabled;seat.visible=shown;rt.dispose();
  }
  const ctx=photo.getContext('2d'),image=ctx.createImageData(w,h);
  for(let y=0;y<h;y++)image.data.set(data.subarray(y*w*4,(y+1)*w*4),(h-y-1)*w*4);
  ctx.putImageData(image,0,0);
  return photo;
}

export function photograph(renderer,scene,seat,camera,model,manual){
  if(renderer.xr.isPresenting)return headsetPhoto(renderer,scene,seat,model);
  // Read the just-rendered canvas before the compositor clears it. Only the
  // automatic frame crops in on the animal. A shutter press keeps your view.
  const src=renderer.domElement,photo=document.createElement('canvas');
  const w=src.width,h=src.height;
  let x=0,y=0,sw=w,sh=h;
  if(!manual){
    const center=subject(model).project(camera);
    if(Math.abs(center.x)>.95||Math.abs(center.y)>.95||Math.abs(center.z)>1)return null;
    const width=model.companion?1.78:1;
    sw=Math.min(w,h*1.33,Math.max(.76*h*width,.55*w));
    sh=Math.min(h,sw*.77);
    x=clamp(w*(1+center.x)*.5-sw*.5,0,w-sw);
    y=clamp(h*(1-center.y)*.5-sh*.49,0,h-sh);
  }
  const scale=Math.min(1,(manual?1600:960)/Math.max(sw,sh));
  photo.width=Math.round(sw*scale);photo.height=Math.round(sh*scale);
  const ctx=photo.getContext('2d');
  ctx.imageSmoothingQuality='high';
  ctx.drawImage(src,x,y,sw,sh,0,0,photo.width,photo.height);
  return photo;
}
