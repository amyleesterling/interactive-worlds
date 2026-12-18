// Render the field guide from Safari's posed, high-detail animals in a browser.
// Serve the repository locally and import this module from the credits page.
import * as T from '../../vendor/three.module.min.js';
import {animal} from '../wildlife.js';
import {roster} from '../roster.js';

// Yaw, time on the idle clock, time on the narration clock, downward tilt.
const poses={
  'cape-porcupine':[-.94,4.71,3.4,.1],lion:[-.98,1.41],
  'common-warthog':[-.91,3.7,5.32],'african-elephant':[-.884,4.9,6.68],
  'bat-eared-fox':[-1.01,3.21,3.26],'spotted-hyena':[-.942,3.7,2.9],
  'thomsons-gazelle':[-.934,1.1],'vervet-monkey':[-1.02,.76],
  'olive-baboon':[-.88,.64],'banded-mongoose':[-.868,1.4,.3,.137],
  'african-monarch':[-.17,.4,0,1.06],'mopane-emperor-moth':[-.17,.4,0,1.06],
  'desert-locust':[-1.03,.4,0,.3],'lamarcks-dung-beetle':[-.85,.4,0,.48],
  'mound-building-termite':[-.91,.4,0,.49],'nile-monitor':[-1.02,.44,0,.32]
};
export async function renderGuide(onPortrait){
  const scene=new T.Scene();
  const renderer=new T.WebGLRenderer({alpha:true,antialias:true,preserveDrawingBuffer:true});
  renderer.setSize(960,960);
  const cam=new T.OrthographicCamera(-.5,.5,.5,-.5,.01,100);
  cam.position.z=4;
  const sun=new T.DirectionalLight(0xffefe0,2.8);
  sun.position.set(-2,4,4);
  const rim=new T.DirectionalLight(0xffd897,1.88);
  rim.position.set(2,3,-3);
  scene.add(sun,rim,new T.HemisphereLight(0xfffaeb,0xbda382,2.17));
  const cell=384, atlas=document.createElement('canvas');
  atlas.width=7*cell;
  atlas.height=5*cell;
  const ctx=atlas.getContext('2d');
  ctx.imageSmoothingQuality='high';
  try{
    for(const [i,id] of roster.entries()){
      const [yaw,t,cue=0,tilt=.084]=poses[id]??[-.97,.44];
      const a=await animal(id);
      try{
        scene.add(a.parent);
        a.pool.visible=false;
        await a.detail(true);
        a.parent.rotation.set(tilt,yaw,0);
        a.display.position.y=-.5*a.height;
        a.rig.update(t,0,cue);
        a.parent.updateMatrixWorld(true);
        const box=new T.Box3().setFromObject(a.display,true);
        const size=box.getSize(new T.Vector3());
        const factor=.918/Math.max(size.x,size.y);
        a.parent.scale.setScalar(factor);
        a.parent.position.copy(box.getCenter(new T.Vector3())).multiplyScalar(-factor);
        renderer.render(scene,cam);
        ctx.drawImage(renderer.domElement,(i%7)*cell,Math.floor(i/7)*cell,cell,cell);
        if(onPortrait)await onPortrait(id,renderer.domElement);
      }finally{
        a.dispose();
      }
    }
    return atlas;
  }finally{
    renderer.dispose();
  }
}
