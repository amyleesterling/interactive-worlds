import {pool,kopjes} from './trees.js';
import {reserve} from './navigation.js';
// North is up. The small arrow always shows the vehicle's heading, even
// while looking out of the side of the jeep.
export function drawMap(canvas,p,animals){
  const c=canvas.getContext('2d'), scale=canvas.width/200;
  c.setTransform(scale,0,0,scale,canvas.width/2,canvas.height/2);
  c.clearRect(-100,-100,200,200);
  function circle(x,z,r,color,fill=true,w=1){
    c.beginPath();c.arc(x,z,r,0,2*Math.PI);
    if(fill){c.fillStyle=color;c.fill();}
    else{c.strokeStyle=color;c.lineWidth=w;c.stroke();}
  }
  circle(0,0,98,'rgba(7,36,38,.85)');
  circle(0,0,80,'#638778',false,2);
  circle(0,0,15,'#decba2',false,2);
  c.fillStyle='white';c.font='bold 15px sans-serif';c.textAlign='center';c.fillText('N',0,-82);
  c.translate(-reserve.x,0);
  circle(pool.x,pool.z,pool.r,'#67c5e7');
  for(const k of kopjes)circle(k.x,k.z,k.r,'#ba8061');
  for(const a of animals){
    const pos=a.parent.position;
    circle(pos.x,pos.z,a===p.closest?4:2.75,a===p.closest?'#ffda83':'#fff3cd');
  }
  c.translate(p.x,p.z);c.rotate(p.heading);
  c.beginPath();c.moveTo(0,-12);c.lineTo(8,8);c.lineTo(0,5);c.lineTo(-8,8);c.closePath();
  c.fillStyle='#73ffee';c.strokeStyle='#08282e';c.lineWidth=2;c.stroke();c.fill();
}
