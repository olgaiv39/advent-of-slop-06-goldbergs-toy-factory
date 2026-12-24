import { rig } from '../engine/mechanics.js';
import type { Display } from '../engine/production.js';
import type { Station } from './scene.js';

type Brush=CanvasRenderingContext2D;
export const palettes={
  metal:['#31231c','#76512e','#c49852','#e7c783','#7a5129','#301f17'],
  iron:['#101514','#2e3531','#647268','#9b9b76','#42433a','#131816'],
  walnut:['#241412','#492b21','#724731','#986645','#51311f','#271a17'],
  copper:['#2d1515','#76412e','#b97555','#df9e6d','#87503c','#3a241c'],
} as const;
type Finish=keyof typeof palettes;
const stops=[0,.18,.39,.47,.74,1];
export const TAU=Math.PI*2;
export function rampLine(slope:number){
  const length=131,span=length*Math.cos(slope),fall=length*Math.sin(slope);
  const radius=length*rig.radius/rig.length;
  return {x:-69,y:-12-fall,span,fall,radius,length};
}
export function ballAt(pose:Display['pose'],slope:number){
  const r=rampLine(slope),f=(pose?.travel??0)/rig.length;
  return {x:r.x+r.span*f,y:r.y+r.fall*f-r.radius-1,spin:pose?.spin??0,radius:r.radius};
}
export function oval(c:Brush,x:number,y:number,rx:number,ry:number,fill:string|CanvasGradient){
  c.beginPath();c.ellipse(x,y,rx,ry,0,0,TAU);c.fillStyle=fill;c.fill();
}
export function stroke(c:Brush,points:readonly (readonly [number,number])[],color:string,width=1){
  const first=points[0];if(!first)return;
  c.beginPath();c.moveTo(...first);
  for(const p of points.slice(1))c.lineTo(...p);
  c.strokeStyle=color;c.lineWidth=width;c.stroke();
}
export function shaded(c:Brush,x:number,y:number,w:number,h:number,finish:Finish='metal',radius=3,horizontal=false){
  const g=horizontal?c.createLinearGradient(x,y,x+w,y):c.createLinearGradient(x,y,x,y+h);
  palettes[finish].forEach((value,i)=>g.addColorStop(stops[i]!,value));
  c.beginPath();c.roundRect(x,y,w,h,radius);
  c.fillStyle=g;c.fill();
  c.strokeStyle='#120e0ad9';c.lineWidth=.85;c.stroke();
  stroke(c,[[x+2,y+2],[x+w-2,y+2]],'#fbe5a56b',.7);
}
function screw(c:Brush,x:number,y:number){
  oval(c,x,y,2.1,2.1,'#291c13');
  oval(c,x-.35,y-.4,1.45,1.45,'#b68a50');
  stroke(c,[[x-1.05,y+.75],[x+1,y-.85]],'#291b14',.75);
}
function feet(c:Brush,w:number,y=-1){
  shaded(c,-w/2,y-2,w,12,'iron',2);
  shaded(c,-w/2-4,y+8,w+8,5,'metal',1);
  screw(c,-w/2+6,y+3);
  screw(c,w/2-6,y+3);
}
function stand(c:Brush,x:number,y:number,length:number){
  shaded(c,x-4,y,8,length,'iron',2,true);
  shaded(c,x-8,y+length-2,16,4,'metal',1);
}
function plate(c:Brush,x:number,y:number,w:number,h:number,finish:Finish='iron'){
  shaded(c,x,y,w,h,finish,5);
  for(const a of [x+5,x+w-5])for(const b of [y+5,y+h-5])screw(c,a,b);
}
function hexBolt(c:Brush,x:number,y:number,r:number){
  c.beginPath();
  for(let i=0;i<6;i++){
    const a=TAU*i/6;
    if(i===0)c.moveTo(x+Math.cos(a)*r,y+Math.sin(a)*r);
    else c.lineTo(x+Math.cos(a)*r,y+Math.sin(a)*r);
  }
  c.closePath();c.fillStyle='#755835';c.fill();c.strokeStyle='#ecd08e';c.lineWidth=.7;c.stroke();
}
const bearings=new Map<string,HTMLCanvasElement>();
function wheelSprite(r:number,n:number,finish:Finish,flywheel:boolean) {
  const key=[r,n,finish,flywheel].join('/');
  let art=bearings.get(key);
  if(art)return art;
  const pad=r+5,size=Math.ceil(pad*2);
  art=document.createElement('canvas');
  art.width=art.height=size*2;
  const c=art.getContext('2d')!;
  c.scale(2,2);c.translate(size/2,size/2);
  const gold=c.createLinearGradient(-r,-r,r,r);
  palettes[finish].forEach((value,i)=>gold.addColorStop(stops[i]!,value));
  c.beginPath();
  if(n){
    for(let i=0;i<n;i++)for(const [fraction,delta] of [[0,-2],[.16,-2],[.24,2.05],[.66,2.05],[.78,-2],[.96,-2]] as const){
      const theta=(i+fraction)*TAU/n;
      const x=Math.cos(theta)*(r+delta),y=Math.sin(theta)*(r+delta);
      if(!i&&!fraction)c.moveTo(x,y);else c.lineTo(x,y);
    }
    c.closePath();
  }else c.arc(0,0,r,0,TAU);
  c.fillStyle=gold;c.fill();c.lineWidth=1;c.strokeStyle='#100c0b';c.stroke();
  for(const radius of [r-4.9,r-6.3]){
    if(radius<=0)continue;
    c.beginPath();c.arc(0,0,radius,0,TAU);c.strokeStyle=radius<r-6?'#735031':'#e5c27e';c.lineWidth=.65;c.stroke();
  }
  if(r>13){
    c.globalCompositeOperation='destination-out';
    for(let j=0;j<(flywheel?6:5);j++){
      c.rotate(TAU/(flywheel?6:5));
      c.beginPath();
      c.moveTo(r*.29,-r*.10);
      c.quadraticCurveTo(r*.48,-r*.13,r*.62,-r*.22);
      c.quadraticCurveTo(r*.76,-r*.04,r*.65,r*.23);
      c.quadraticCurveTo(r*.53,r*.31,r*.29,r*.12);
      c.closePath();c.fill();
    }
    c.globalCompositeOperation='source-over';
  }
  oval(c,0,0,Math.max(3,r*.22),Math.max(3,r*.22),'#ab7b41');hexBolt(c,0,0,Math.max(2,r*.13));
  bearings.set(key,art);
  return art;
}
function wheel(c:Brush,x:number,y:number,r:number,n:number,angle:number,kind:Finish='metal',flywheel=false){
  const art=wheelSprite(r,n,kind,flywheel),extent=art.width/2;
  c.save();c.translate(x,y);c.rotate(angle);
  c.drawImage(art,-extent/2,-extent/2,extent,extent);c.restore();
}
export function marble(c:Brush,x:number,y:number,r:number,spin:number){
  oval(c,x+1,y+r-.4,r*1.1,r*.35,'#0e0b0bb5');
  const g=c.createRadialGradient(x-r*.44,y-r*.46,r*.08,x,y,r);
  g.addColorStop(0,'#fff6dd');g.addColorStop(.26,'#d7c78c');
  g.addColorStop(.43,'#538178');g.addColorStop(.74,'#20534e');g.addColorStop(1,'#112726');
  oval(c,x,y,r,r,g);
  c.save();c.translate(x,y);c.rotate(spin);
  c.beginPath();c.arc(0,0,r*.68,-1.1,1.55);c.strokeStyle='#f4d293c0';c.lineWidth=.85;c.stroke();
  c.restore();oval(c,x-r*.35,y-r*.5,r*.22,r*.12,'#fff9e6');
}
function glass(c:Brush,x:number,y:number,w:number,h:number){
  const g=c.createLinearGradient(x,y,x+w,y);
  g.addColorStop(0,'#d9d4a671');g.addColorStop(.19,'#e4f2df99');g.addColorStop(.25,'#53716f38');
  g.addColorStop(.52,'#28465360');g.addColorStop(.82,'#a4b8af66');g.addColorStop(1,'#566866a9');
  c.beginPath();c.roundRect(x,y,w,h,4);c.fillStyle=g;c.fill();c.strokeStyle='#9b9d7f';c.lineWidth=.9;c.stroke();
}
function belt(c:Brush,x1:number,x2:number,y:number,phase:number,r=8){
  c.beginPath();c.roundRect(x1-r,y-r,x2-x1+2*r,r*2,r);
  c.fillStyle='#211713';c.fill();c.strokeStyle='#17120e';c.lineWidth=3;c.stroke();
  c.strokeStyle='#7d5539';c.lineWidth=2;c.stroke();
  c.save();c.setLineDash([2,4]);c.lineDashOffset=-phase*5;c.strokeStyle='#dbb08570';c.lineWidth=1;c.stroke();c.restore();
  wheel(c,x1,y,r-1,0,phase,'copper');wheel(c,x2,y,r-1,0,phase,'copper');
  screw(c,x1,y);screw(c,x2,y);
}
function pendulum(c:Brush,phase:number,wide=false){
  const pivotY=wide?-20:-77;
  c.save();c.translate(0,pivotY);c.rotate(phase);
  shaded(c,-2,0,4,wide?35:53);
  if(wide){shaded(c,-47,wide?8:35,94,7,'walnut');oval(c,31,9,7,5,'#c59c5b');}
  else {wheel(c,0,51,13,0,0);oval(c,-3,46,3,2,'#dfbe77');}
  c.restore();hexBolt(c,0,pivotY,4.5);
}
function coil(c:Brush,x1:number,x2:number,y:number){
  c.beginPath();c.moveTo(x1,y);
  const turns=36;
  for(let i=1;i<=turns;i++){
    const u=i/turns;c.lineTo(x1+(x2-x1)*u,y+Math.sin(u*TAU*8)*7);
  }
  c.strokeStyle='#191516';c.lineWidth=3;c.stroke();
  c.strokeStyle='#c9a673';c.lineWidth=1.6;c.stroke();
}
function dial(c:Brush,x:number,y:number,p:number,offline:boolean){
  oval(c,x+1,y+2,29,29,'#151616');oval(c,x,y,29,29,'#a16c37');
  oval(c,x,y,26,26,'#3f2a1c');oval(c,x,y,23,23,offline?'#a29875':'#e0cba0');
  for(let i=0;i<11;i++){
    const a=(i/10-.5)*Math.PI*1.52;
    stroke(c,[[x+Math.sin(a)*18,y-Math.cos(a)*18],[x+Math.sin(a)*(i%5===0?13:15),y-Math.cos(a)*(i%5===0?13:15)]],'#4c3b2a',.9);
  }
  const a=(p-.5)*Math.PI*1.51;
  stroke(c,[[x,y],[x+17*Math.sin(a),y-17*Math.cos(a)]],offline?'#665e51':'#7a2c20',1.45);
  hexBolt(c,x,y,2.9);
}
export function stationary(c:Brush,s:Station,housing:CanvasImageSource|null,slope:number){
  const id=s.node.id,f=s.node.family;
  c.save();
  c.fillStyle='#100d0b93';oval(c,0,6,s.width*.49,9,c.fillStyle);
  if(housing&&['gears','relay','spring','route'].includes(f)){
    c.globalAlpha=.72;c.drawImage(housing,-s.width*.45,-85,s.width*.9,81);c.globalAlpha=1;
  }
  switch(f){
    case 'feed':
      feet(c,103);stand(c,-37,-59,57);stand(c,36,-59,57);
      shaded(c,-51,-25,102,17,'walnut');
      shaded(c,-40,-87,65,56,'metal');
      c.beginPath();c.roundRect(-38,-81,61,44,4);c.fillStyle='#182a26';c.fill();
      glass(c,-36,-80,57,38);
      shaded(c,-49,-92,84,8,'copper');shaded(c,-47,-45,82,9,'metal');
      shaded(c,18,-39,36,14,'copper');break;
    case 'ramp':{
      const {x,y,span,fall}=rampLine(slope);
      feet(c,122);stand(c,-49,y+fall*20/span,-y-fall*20/span);stand(c,45,-15,14);
      stroke(c,[[x-2,y+2],[x+span,y+fall+2]],'#1b1512',9);
      stroke(c,[[x-2,y+1],[x+span,y+fall+1]],'#9e7139',6);
      stroke(c,[[x-3,y],[x+span,y+fall]],'#e0bd79',1.8);
      stroke(c,[[x-2,y-9],[x+span,y+fall-9]],'#b7d4ca62',1);
      shaded(c,42,-7,31,12,'copper');break;
    }
    case 'relay':
      feet(c,110);stand(c,-45,-55,56);stand(c,45,-55,56);
      shaded(c,-51,-57,102,6,'metal');
      if(id==='domino')shaded(c,-63,-12,126,9,'walnut');
      if(id==='pendulum'){stand(c,0,-80,39);screw(c,0,-77);}
      if(id==='seesaw'){stand(c,0,-18,17);}
      break;
    case 'gears':
      feet(c,119);stand(c,-47,-66,66);stand(c,43,-65,65);
      shaded(c,-58,-31,116,7,'iron');shaded(c,-49,-57,105,4,'copper');break;
    case 'belt':
      feet(c,114);stand(c,-47,-23,27);stand(c,47,-23,27);
      shaded(c,-58,-34,115,8,'iron');break;
    case 'counterweight':
      feet(c,122);stand(c,-59,-107,108);stand(c,52,-107,108);
      shaded(c,-67,-110,127,7,'iron');shaded(c,-44,-104,6,101,'copper');
      shaded(c,37,-104,6,101,'copper');break;
    case 'spring':
      feet(c,123);plate(c,-61,-50,21,42);plate(c,38,-50,22,42);break;
    case 'route':
      feet(c,113);stand(c,-40,-37,37);stand(c,38,-37,37);
      shaded(c,-58,-24,119,9,'copper');screw(c,1,-29);break;
    case 'assembly':
    case 'paint':
    case 'sensor':
    case 'package':
      feet(c,122);stand(c,-55,-94,94);stand(c,55,-94,94);
      shaded(c,-63,-96,126,11,'metal');shaded(c,-63,-6,128,9,'walnut');
      if(f==='paint')plate(c,-35,-82,70,53,'copper');
      if(f==='assembly')plate(c,-31,-80,62,47,'iron');
      if(f==='package')plate(c,-28,-81,56,35,'walnut');
      break;
    case 'dispatch':
      feet(c,127);stand(c,-46,-46,46);stand(c,42,-15,15);
      stroke(c,[[-57,-43],[31,-11],[65,-11]],'#221912',13);
      stroke(c,[[-57,-44],[31,-12],[65,-12]],'#9d683f',8);
      stroke(c,[[-58,-48],[32,-16],[65,-16]],'#d3a779',1.7);
      shaded(c,29,-5,40,9,'walnut');break;
  }
  c.restore();
}
export function mechanism(c:Brush,s:Station,o:Display,phase:number,slope:number){
  const p=o.progress,f=s.node.family,id=s.node.id,block=o.state==='failed',online=o.signal!=='missing signal';
  c.save();
  switch(f){
    case 'feed':
      for(let i=0;i<5;i++){
        const x=-29+(i%3)*17,y=-53-Math.floor(i/3)*14;
        marble(c,x,y,5,0);
      }
      wheel(c,20,-28,11,8,phase,'copper');
      if(o.job!==null)marble(c,26+28*p,-29,5,phase);
      break;
    case 'ramp':{
      const r=rampLine(slope),b=ballAt(o.pose,slope),pivot={x:r.x+r.span+4,y:-2};
      if(o.job!==null&&o.pose){
        const caught=b.x>=r.x+r.span-.1;
        marble(c,caught?b.x+8*Math.sin(o.pose.angle):b.x,caught?b.y+11*Math.min(1,o.pose.angle/.18):b.y,b.radius,b.spin);
      }
      c.save();c.translate(pivot.x,pivot.y);c.rotate(o.pose?.angle??0);
      shaded(c,-3,-r.length*rig.leverArm/rig.length-3,6,25,'metal');
      c.restore();hexBolt(c,pivot.x,pivot.y,4);
      break;
    }
    case 'relay':
      if(id==='domino'){
        for(let i=0;i<8;i++){
          const fold=Math.min(1,Math.max(0,p*10-i))*.99;
          c.save();c.translate(-51+i*13,-13);c.rotate(fold);
          shaded(c,-4,-27,8,28,i%2?'copper':'metal',1);
          oval(c,0,-20,1.35,1.35,'#30231b');oval(c,0,-10,1.35,1.35,'#30231b');c.restore();
        }
      }else if(id==='pendulum'||id==='seesaw') pendulum(c,Math.sin(p*TAU)*(id==='seesaw'?.19:.39),id==='seesaw');
      else belt(c,-43,43,-11,phase);
      break;
    case 'gears':
      if(id==='flywheel'){
        wheel(c,-11,-34,39,0,phase*.65,'metal',true);wheel(c,31,-13,15,0,-phase,'iron');
      }else{
        const r1=27,r2=16.2,pinion=-phase*r1/r2+Math.PI/12;
        wheel(c,-22,-33,r1,20,phase,'metal');
        wheel(c,21.2,-33,r2,12,pinion,id==='reserve'?'iron':'copper');
      }
      stroke(c,[[-22,-31],[-22,-5]],'#b79358',2.2);
      stroke(c,[[21,-30],[21,-5]],'#836644',2.2);
      belt(c,-45,45,-5,phase,4);break;
    case 'belt':belt(c,-51,51,-11,phase);break;
    case 'counterweight':{
      const lift=58*p,stageY=-17-lift,weightY=-82+lift;
      const leftPulley=-24,rightPulley=29;
      stroke(c,[[leftPulley,stageY],[leftPulley,-102],[rightPulley,-102],[rightPulley,weightY]],'#201917',4);
      stroke(c,[[leftPulley,stageY],[leftPulley,-102],[rightPulley,-102],[rightPulley,weightY]],'#b79467',1.25);
      wheel(c,leftPulley,-94,8,0,phase);wheel(c,rightPulley,-94,8,0,-phase);
      shaded(c,-43,stageY,47,7,'metal');
      if(o.signal!=='load imbalance')shaded(c,21,weightY,16,20,'iron',2,true);
      else oval(c,rightPulley,weightY,2,2,'#bc7344');
      break;
    }
    case 'spring':{
      const bend=(o.pose?.angle??0)/rig.travelLimit;
      const x=24+bend*33;
      coil(c,-42,x,-32);shaded(c,x,-43,7,23,'metal');
      stroke(c,[[x+7,-32],[50,-32],[55,-14]],'#d0a874',3);break;
    }
    case 'route':{
      c.save();c.translate(0,-29);c.rotate(Math.sin(p*Math.PI)*.52+(o.signal==='routing drift'?.38:0));
      shaded(c,-51,-4,102,8,'metal');c.restore();hexBolt(c,0,-29,5);break;
    }
    case 'assembly':{
      const press=Math.sin(p*Math.PI)**2*(id==='sander'?8:28);
      shaded(c,-5,-79+press,10,53,'iron',2,true);shaded(c,-19,-37+press,38,10,'metal');
      wheel(c,32,-62,10,10,phase);break;
    }
    case 'paint':{
      const swing=21*Math.sin(p*TAU);
      shaded(c,-43,-26,86,6,'iron');
      stroke(c,[[swing-2,-83],[swing-2,-54],[swing+8,-49]],'#d1975c',4);
      oval(c,swing+8,-46,6,2,'#d6a177');
      if(p>.2&&p<.9&&!block){
        for(let i=0;i<7;i++)oval(c,swing+8+Math.sin(i*2.7)*i*1.4,-41+(i*4+phase*6)%19,1,1,'#e4bc7394');
      }
      break;
    }
    case 'sensor':
      dial(c,0,-57,online?(o.job!==null?.18+p*.64:.17):.08, !online);
      shaded(c,-8,-34+Math.sin(p*Math.PI)*13,16,19,'metal');break;
    case 'package':{
      const down=27*Math.sin(p*Math.PI)**2;
      shaded(c,-4,-78+down,8,43,'metal');
      shaded(c,-25,-41+down,50,8,'copper');
      break;
    }
    case 'dispatch':wheel(c,-46,-37,9,9,phase);break;
  }
  c.restore();
}
