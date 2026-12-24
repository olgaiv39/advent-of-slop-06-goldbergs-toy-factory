import { HZ } from '../engine/mechanics.js';
import type { Product } from '../engine/factory.js';
import type { Display, FactoryEngine, Piece, Trace } from '../engine/production.js';
import { Camera } from './camera.js';
import { ballAt, marble, mechanism, oval, shaded, stationary, stroke } from './machinery.js';
import { along, LEVELS, sceneFor, track, WORLD } from './scene.js';
import type { Point, Scene, Station } from './scene.js';

const assetNames=['workshop','mobile-room','housing','walnut','foreground','locomotive','horse','musicBox','gift'] as const;
type Asset=typeof assetNames[number];
type Context=CanvasRenderingContext2D;
type Motion={phase:number;node:Display;tick:number};
type Location={station:Station;from:Station|null;at:number;job:number;queue:number};
type Transfer={tail:Point[];arrival:number};
const assetURL=(name:Asset)=>new URL('workshop/'+name+'.webp',document.baseURI).href;
const flags={failed:'#ae392b',blocked:'#c38243',degraded:'#ce8b45','under repair':'#9ebcb0',active:'#aac581'} as const;
const font='11px ui-monospace, Menlo, monospace';
const pointDistance=(a:Point,b:Point)=>Math.hypot(a.x-b.x,a.y-b.y);
const operational=(o:Display)=>o.state==='active'||o.state==='degraded'&&o.job!==null;
const shadowCopper='#3a271b';

function tracePath(c:Context,points:readonly Point[],color:string,weight:number,pattern:number[]=[]){
  c.save();
  c.setLineDash(pattern);
  c.beginPath();
  const start=points[0];
  if(start){c.moveTo(start.x,start.y);for(const p of points.slice(1))c.lineTo(p.x,p.y);}
  c.strokeStyle=color;c.lineWidth=weight;c.lineJoin='round';c.lineCap='round';c.stroke();c.restore();
}
export class Workshop {
  readonly camera:Camera;
  private ctx:Context;
  private scenery=document.createElement('canvas');
  private engine:FactoryEngine|null=null;
  private scene:Scene|null=null;
  private selected='ramp';
  private objects=new Map<Asset,HTMLImageElement>();
  private unpainted=new Map<Product,HTMLCanvasElement>();
  private stations=new Map<string,Motion>();
  private pieces:Piece[]=[];
  private trace:Trace[]=[];
  private lastPass=new Map<string,number>();
  private locations=new Map<number,Location>();
  private transfers=new Map<number,Transfer>();
  private buttonMap=new Map<string,HTMLButtonElement>();
  private roots=new Set<string>();
  private repairs:string[]=[];
  private overlay=false;
  private raf=0;
  private size={width:1,height:1};
  private density=1;
  private adaptive=false;
  private reduce=matchMedia('(prefers-reduced-motion: reduce)');
  private lastTick=-1;
  private lastCompleted=0;
  private timings:number[]=[];
  private longFrames=0;
  private frameCount=0;

  constructor(private viewport:HTMLElement,private canvas:HTMLCanvasElement,private labels:HTMLElement,
    private onSelection:(id:string)=>void,private onManual:()=>void,private onDelivered:(piece:Piece,product:Product,tick:number)=>void){
    const context=canvas.getContext('2d',{alpha:true});
    if(!context)throw new Error('Canvas 2D is unavailable.');
    this.ctx=context;
    this.camera=new Camera(canvas,()=>this.invalidate(),onManual,p=>this.tap(p));
    const resize=new ResizeObserver(()=>{
      const mobileBefore=this.camera.portrait;
      this.size={width:viewport.clientWidth,height:viewport.clientHeight};
      this.resizeCanvas();
      this.camera.resize(this.size.width,this.size.height);
      if(this.camera.portrait && (!mobileBefore||this.lastTick===0)) this.level(0);
      this.invalidate();
    });
    resize.observe(viewport);
    this.reduce.addEventListener('change',()=>this.invalidate());
    document.addEventListener('visibilitychange',()=>{
      if(document.hidden&&this.raf){cancelAnimationFrame(this.raf);this.raf=0;}
      if(!document.hidden)this.invalidate();
    });
    for(const name of assetNames){
      if(name==='workshop'||name==='mobile-room')continue;
      const image=new Image();
      image.decoding='async';
      image.onload=()=>{
        this.objects.set(name,image);
        if(['locomotive','horse','musicBox'].includes(name)){
          const plate=document.createElement('canvas');plate.width=image.naturalWidth;plate.height=image.naturalHeight;
          const brush=plate.getContext('2d')!;
          brush.filter='grayscale(.83) sepia(.75) brightness(.93)';brush.drawImage(image,0,0);
          this.unpainted.set(name as Product,plate);
        }
        if(name==='walnut'||name==='housing')this.cache();
        this.invalidate();
      };
      image.src=assetURL(name);
    }
  }

  private resizeCanvas(){
    this.density=this.adaptive?1:Math.min(devicePixelRatio||1,this.size.width<700?1.35:1.55);
    this.canvas.width=Math.max(1,Math.round(this.size.width*this.density));
    this.canvas.height=Math.max(1,Math.round(this.size.height*this.density));
  }
  private invalidate(){
    if(!this.raf&&!document.hidden)this.raf=requestAnimationFrame(this.paint);
  }
  select(id:string){
    this.selected=id;
    for(const [name,button] of this.buttonMap)button.setAttribute('aria-pressed',String(name===id));
    this.invalidate();
  }
  setOverlay(show:boolean){this.overlay=show;this.invalidate();}
  inference(ids:string[],actions:string[]=[]){
    this.roots=new Set(ids);this.repairs=actions;this.invalidate();
  }
  level(index:number){
    const anchors=['ramp','gear','assembly'];
    const target=this.scene?.stations.get(anchors[index]??'ramp')??
      [...(this.scene?.stations.values()??[])].find(s=>s.tier===index);
    this.camera.level(index,this.camera.portrait&&target?{x:target.x,y:target.y-37}:undefined);
  }
  focus(id:string){
    const target=this.scene?.stations.get(id);
    if(target)this.camera.focus({x:target.x,y:target.y-16});
  }
  overview(){this.camera.overview();this.invalidate();}
  follow(kind:string){
    this.camera.follow=kind;
    if(kind)this.followTarget();
  }
  private tap(point:Point){
    if(!this.scene)return;
    const target=[...this.scene.stations.values()].filter(s=>Math.abs(s.x-point.x)<s.width/2+6&&point.y>=s.y-106&&point.y<s.y+30)
      .sort((a,b)=>Math.abs(a.x-point.x)-Math.abs(b.x-point.x))[0];
    if(target)this.onSelection(target.node.id);
  }

  sync(engine:FactoryEngine){
    if(this.engine!==engine){
      this.engine=engine;this.scene=sceneFor(engine.topology);
      this.stations.clear();this.locations.clear();this.transfers.clear();this.lastPass.clear();this.pieces=[];
      this.lastTick=-1;this.lastCompleted=0;this.roots.clear();this.repairs=[];
      this.cache();
      this.buildLabels();
      if(this.camera.portrait)this.level(0);
    }
    if(this.lastTick===engine.tick)return;
    const positions=new Map<number,Point>();
    for(const [id,location] of this.locations)positions.set(id,this.position(location,this.lastTick));
    const next=engine.display();
    const tick=engine.tick;
    const pointById=new Map(next.map(o=>[o.id,o]));
    for(const o of next){
      const last=this.stations.get(o.id);
      if(last){
        if(operational(o)&&operational(last.node))last.phase+=Math.max(0,tick-last.tick)/HZ*6.4*Math.min(1.3,o.speed??1);
        if(o.job===null&&last.node.job!==null&&o.state==='idle'&&o.id==='domino')last.phase=0;
        const halted=o.state==='failed'||o.state==='under repair';
        const keepPosition=halted&&!o.pose;
        last.node=keepPosition?{...o,progress:last.node.progress}:o;
        last.tick=tick;
      }else this.stations.set(o.id,{phase:0,node:o,tick});
    }
    const previousPieces=new Map(this.pieces.map(piece=>[piece.id,piece]));
    this.pieces=engine.workpieces();
    for(const piece of this.pieces){
      if(!piece.passed||previousPieces.get(piece.id)?.passed)continue;
      const station=this.locations.get(piece.id)?.station;
      if(station?.node.family==='sensor')this.lastPass.set(station.node.id,tick);
    }
    this.trace=engine.history().slice(-340);
    const previous=this.locations;
    const jobs=new Map(next.flatMap(o=>o.job===null?[]:[[o.job,o.id]]));
    const queueIndex=new Map<number,number>();
    this.locations=new Map();
    for(const piece of this.pieces){
      if(piece.status!=='processing'&&piece.status!=='queued')continue;
      const prior=previous.get(piece.id);
      const slot=engine.topology.stages[piece.stage];
      const id=jobs.get(piece.id)??slot?.nodes.find(n=>n.id===prior?.station.node.id||pointById.get(n.id)?.state==='waiting')?.id??slot?.nodes[0]?.id;
      const station=id?this.scene!.stations.get(id):undefined;
      if(!station)continue;
      const queued=piece.status==='queued';
      const index=queued?(queueIndex.get(piece.stage)??0)+1:0;
      if(queued)queueIndex.set(piece.stage,index);
      if(!prior||prior.station.node.id!==id){
        const event=this.trace.findLast(e=>e.job===piece.id&&e.node===id&&['started','order intake','rerouted'].includes(e.type));
        const start=positions.get(piece.id);
        const to={x:station.x-40*station.direction,y:station.y};
        if(start&&prior){
          const route=track(prior.station,station);
          this.transfers.set(piece.id,{tail:[start,...route.slice(1,-1),to],arrival:event?.tick??tick});
        }
        this.locations.set(piece.id,{station,from:prior?.station??null,at:event?.tick??tick,job:piece.id,queue:index});
      }else this.locations.set(piece.id,{...prior,queue:index});
    }
    for(const [id,transfer] of this.transfers)if(tick-transfer.arrival>HZ*.48)this.transfers.delete(id);
    const deliveries=this.pieces.filter(piece=>piece.status==='complete');
    if(deliveries.length>this.lastCompleted){
      const last=deliveries.toSorted((a,b)=>(a.finished??0)-(b.finished??0)).at(-1)!;
      this.onDelivered(last,engine.config.product,tick);
      this.lastCompleted=deliveries.length;
    }
    this.lastTick=tick;
    this.followTarget();
    this.invalidate();
  }

  private buildLabels(){
    this.buttonMap.clear();
    for(const station of this.scene!.stations.values()){
      const button=document.createElement('button');
      button.type='button';
      button.className='station-label';
      button.dataset.node=station.node.id;
      button.dataset.level=String(station.tier);
      button.textContent=station.node.name;
      button.setAttribute('aria-pressed',String(station.node.id===this.selected));
      button.addEventListener('click',()=>this.onSelection(station.node.id));
      button.addEventListener('dblclick',e=>{e.stopPropagation();this.camera.manual();this.focus(station.node.id);});
      button.addEventListener('focus',()=>{
        if(button.dataset.visible==='false')this.focus(station.node.id);
      });
      this.buttonMap.set(station.node.id,button);
    }
    this.labels.replaceChildren(...this.buttonMap.values());
  }

  private followTarget(){
    if(!this.camera.following||!this.scene)return;
    let target:Point|undefined;
    if(this.camera.follow==='marble'){
      const ramp=this.scene.stations.get('ramp')!;
      const o=this.stations.get('ramp')?.node;
      if(o?.pose){const p=ballAt(o.pose,this.engine!.config.mechanics.slope);target={x:ramp.x+p.x,y:ramp.y+p.y};}
      else {const hopper=this.scene.stations.get('hopper')!;target={x:hopper.x+26,y:hopper.y-29};}
    }else if(this.camera.follow==='toy'){
      const values=[...this.locations.values()];
      const hero=values.filter(o=>o.station.tier===2&&!o.queue).sort((a,b)=>a.job-b.job)[0]??values[0];
      if(hero)target=this.position(hero,this.lastTick);
      else if(this.lastCompleted){const s=this.scene.stations.get('chute')!;target={x:s.x+29,y:s.y-11};}
    }else if(this.camera.follow==='failed'){
      const root=[...this.stations.values()].find(m=>m.node.state==='failed'||m.node.state==='blocked');
      target=root?this.scene.stations.get(root.node.id):undefined;
    }
    if(target)this.camera.track(target);
  }

  private cache(){
    if(!this.scene)return;
    const c=this.scenery.getContext('2d')!;
    const density=this.size.width>=850?1.5:1.05;
    this.scenery.width=Math.round(WORLD.width*density);
    this.scenery.height=Math.round(WORLD.height*density);
    c.scale(density,density);
    const walnut=this.objects.get('walnut');
    const housing=this.objects.get('housing')??null;
    for(const [tier,level] of LEVELS.entries()){
      const y=level.y;
      for(const x of [51,375,699,1023,1347,1549]){
        shaded(c,x-4,y+12,8,157,'iron',1,true);
        stroke(c,[[x-44,y+19],[x-3,y+48],[x+42,y+19]],'#181715',4.5);
        stroke(c,[[x-44,y+17],[x-3,y+44],[x+42,y+17]],'#7c6144',1);
      }
      shaded(c,27,y+9,WORLD.width-54,18,'walnut',2);
      if(walnut){
        c.globalAlpha=.73;
        for(let x=28;x<WORLD.width-30;x+=285)c.drawImage(walnut,0,58,walnut.naturalWidth,55,x,y+12,Math.min(285,WORLD.width-30-x),15);
        c.globalAlpha=1;
      }
      stroke(c,[[30,y+10],[WORLD.width-30,y+10]],'#bf9163',2);
      stroke(c,[[30,y+28],[WORLD.width-30,y+28]],'#18100d',3);
      c.font='700 10px Georgia, serif';c.textAlign='left';
      c.fillStyle='#bc8b50';c.fillText(String(tier+1).padStart(2,'0')+'   '+level.name.toUpperCase(),48,y+22);
    }
    for(const edge of this.scene.links){
      const piped=edge.kind!=='mechanical';
      const points=edge.points.map(p=>({x:p.x,y:p.y-(piped?1:4)}));
      if(edge.kind==='redundant'){
        tracePath(c,points,'#55453a',3,[4,3]);
      }else{
        tracePath(c,points,'#171211',piped?8:7);
        tracePath(c,points,piped?'#a16c46':'#826647',piped?5:3.5);
        tracePath(c,points,'#c9a477',1.25);
        if(edge.from.tier!==edge.to.tier){
          for(let index=1;index<points.length-1;index++){
            const p=points[index]!;
            oval(c,p.x,p.y,5,5,'#433022');oval(c,p.x,p.y-1,3.8,3.8,'#a7804f');
          }
        }
      }
    }
    for(const station of this.scene.stations.values()){
      c.save();c.translate(station.x,station.y);stationary(c,station,housing,this.engine!.config.mechanics.slope);c.restore();
    }
  }

  private position(location:Location,tick:number):Point{
    const {station,queue}=location,o=this.stations.get(station.node.id)?.node,p=o?.progress??0;
    let destination:Point;
    if(queue)destination={x:station.x-(39+12*(queue-1))*station.direction,y:station.y};
    else if(station.node.family==='counterweight')destination={x:station.x-20,y:station.y-17-58*p};
    else if(station.node.family==='dispatch')destination={x:station.x-55+120*p,y:station.y-43+32*Math.min(1,p/.72)};
    else destination={x:station.x+(-35+70*p)*station.direction,y:station.y};
    const transfer=this.transfers.get(location.job);
    if(transfer&&tick>=transfer.arrival&&tick-transfer.arrival<HZ*.4&&!this.reduce.matches){
      return along([...transfer.tail.slice(0,-1),destination],(tick-transfer.arrival)/(HZ*.4));
    }
    return destination;
  }

  private drawToy(c:Context,piece:Piece,station:Station,position:Point,product:Product,scale=1){
    const inAssembly=station.node.id==='assembly';
    const inPress=station.node.id==='pack';
    const progress=this.stations.get(station.node.id)?.node.progress??0;
    const packed=piece.packed;
    const painted=piece.painted||station.node.family==='paint'&&progress>.68;
    const assembled=piece.built||inAssembly&&progress>.42;
    const width=(packed?45:assembled?51:31)*scale;
    const x=position.x,y=position.y;
    oval(c,x,y,width*.48,2.7*scale,'#130d0bb0');
    if(assembled||packed){
      const image=(packed?this.objects.get('gift'):(painted?this.objects.get(product):this.unpainted.get(product)));
      if(image){
        const w=image instanceof HTMLImageElement?image.naturalWidth:image.width;
        const h=image instanceof HTMLImageElement?image.naturalHeight:image.height;
        const height=Math.min(width*h/w,43*scale);
        c.drawImage(image,x-width/2,y-height,width,height);
      }else shaded(c,x-width*.44,y-21*scale,width*.88,20*scale,'walnut');
    }else{
      shaded(c,x-width/2,y-9*scale,width,9*scale,'walnut',1);
      shaded(c,x-width*.32,y-17*scale,width*.68,9*scale,'walnut',1);
      stroke(c,[[x-width*.3,y-14*scale],[x+width*.29,y-14*scale]],'#d2a066',.65);
    }
    if(inPress&&progress>.50&&!packed){
      const cover=width*Math.min(1,(progress-.50)*2.1);
      shaded(c,x-width*.48,y-15*scale,cover,14*scale,'copper',1);
      if(cover>width*.55)stroke(c,[[x,y-15*scale],[x,y]],'#d6a467',2*scale);
    }
    if(this.overlay||this.camera.follow==='toy'){
      c.font='700 8px ui-monospace, Menlo, monospace';
      c.textAlign='center';c.fillStyle='#efcf8e';c.fillText('#'+String(piece.id).padStart(2,'0'),x,y+11);
    }
  }

  private signal(c:Context,s:Station,o:Display,tick:number){
    const local=o.state==='failed'||o.state==='degraded'||o.state==='blocked';
    const observedColor=(flags as Partial<Record<Display['state'],string>>)[o.state];
    const color=observedColor??'#6a5c43';
    const x=s.x+s.width*.44,y=s.y-51;
    if(local){
      stroke(c,[[x,y],[x,y-24]],'#72502d',2);
      c.beginPath();c.moveTo(x,y-24);c.lineTo(x+15,y-20);c.lineTo(x,y-14);
      c.closePath();c.fillStyle=o.state==='failed'?'#942b24':'#aa602f';c.fill();
    }
    if(observedColor&&!this.adaptive){
      const radius=o.state==='active'?10:13;
      const g=c.createRadialGradient(x,y,1,x,y,radius);
      g.addColorStop(0,color+'90');g.addColorStop(1,color+'00');
      oval(c,x,y,radius,radius,g);
    }
    oval(c,x,y,4.4,4.4,shadowCopper);oval(c,x,y-.5,2.7,2.7,color);
    if(o.queued>0){
      for(let i=0;i<o.queued;i++)oval(c,s.x-5+i*8,s.y+8,2,2,'#dca965');
    }
    if(s.node.family==='sensor'){
      const passedAt=this.lastPass.get(s.node.id);
      if(passedAt!==undefined&&tick-passedAt<HZ*1.1){
        c.save();c.translate(s.x+26,s.y-19);c.rotate(-.16);
        c.fillStyle='#254b36';c.strokeStyle='#c2b974';c.lineWidth=.8;
        c.fillRect(-18,-9,36,16);c.strokeRect(-18,-9,36,16);
        c.textAlign='center';c.font='700 7px ui-monospace, Menlo, monospace';c.fillStyle='#f7df9e';c.fillText('PASSED',0,1);c.restore();
      }
    }
  }

  private overlayPaint(c:Context){
    if(!this.scene||!this.overlay)return;
    for(const motion of this.stations.values()){
      const {node}=motion;
      const cause=node.blockedBy?this.scene.stations.get(node.blockedBy):null;
      const target=this.scene.stations.get(node.id);
      if(cause&&target)tracePath(c,track(cause,target),'#fbb46bb7',2,[5,6]);
    }
    for(const id of this.roots){
      const station=this.scene.stations.get(id);
      if(!station)continue;
      c.beginPath();c.roundRect(station.x-station.width/2,station.y-110,station.width,119,8);
      c.setLineDash([5,4]);c.strokeStyle='#ebb467';c.lineWidth=1.6;c.stroke();c.setLineDash([]);
    }
    this.repairs.forEach((id,index)=>{
      const s=this.scene!.stations.get(id);if(!s)return;
      oval(c,s.x,s.y-113,8,8,'#b4d7ba');
      c.font=font;c.fillStyle='#1b3c2b';c.textAlign='center';c.fillText(String(index+1),s.x,s.y-109);
    });
  }

  private paint=()=>{
    this.raf=0;
    if(!this.scene||!this.engine||document.hidden)return;
    const started=performance.now();
    const tick=this.engine.tick;
    this.camera.update();
    const v=this.camera.view,c=this.ctx;
    c.setTransform(this.density,0,0,this.density,0,0);
    c.clearRect(0,0,v.width,v.height);
    c.translate(v.x,v.y);c.scale(v.scale,v.scale);
    c.drawImage(this.scenery,0,0,WORLD.width,WORLD.height);
    const isVisible=(s:Station)=>{
      const x=v.x+s.x*v.scale,y=v.y+s.y*v.scale;
      return x>-155*v.scale&&x<v.width+155*v.scale&&y>-35*v.scale&&y<v.height+115*v.scale;
    };
    for(const [id,motion] of this.stations){
      const s=this.scene.stations.get(id)!;
      const button=this.buttonMap.get(id)!;
      const bx=v.x+s.x*v.scale,by=v.y+(s.y+37)*v.scale;
      const visible=bx>=-4&&bx<v.width+4&&by>=21&&by<v.height-5;
      button.dataset.visible=String(visible);
      button.dataset.state=motion.node.state;
      button.setAttribute('aria-label',s.node.name+' · '+motion.node.state);
      button.style.transform='translate('+bx.toFixed(1)+'px,'+by.toFixed(1)+'px) translateX(-50%)';
      if(!isVisible(s))continue;
      c.save();c.translate(s.x,s.y);
      mechanism(c,s,motion.node,motion.phase,this.engine.config.mechanics.slope);
      c.restore();
      this.signal(c,s,motion.node,tick);
    }
    for(const piece of this.pieces){
      const location=this.locations.get(piece.id);
      if(location&&isVisible(location.station))this.drawToy(c,piece,location.station,this.position(location,tick),this.engine.config.product);
    }
    const chute=this.scene.stations.get('chute')!;
    const latest=this.pieces.filter(p=>p.status==='complete').toSorted((a,b)=>(b.finished??0)-(a.finished??0))[0];
    if(latest&&isVisible(chute)){
      const f=this.reduce.matches?1:Math.max(0,Math.min(1,(tick-(latest.finished??0))/54));
      this.drawToy(c,latest,chute,{x:chute.x+36+26*f,y:chute.y-10},this.engine.config.product,.86);
    }
    const foreground=this.objects.get('foreground');
    if(foreground&&!this.camera.portrait){
      c.globalAlpha=.85;c.drawImage(foreground,22,588,295,49);c.globalAlpha=1;
    }
    this.overlayPaint(c);
    this.frameCount++;
    this.viewport.dataset.frame=String(this.frameCount);
    this.viewport.dataset.scale=v.scale.toFixed(3);
    this.viewport.dataset.pan=v.x.toFixed(1)+'/'+v.y.toFixed(1);
    const length=performance.now()-started;
    this.timings.push(length);
    if(this.timings.length>180)this.timings.shift();
    this.viewport.dataset.drawMs=(this.timings.reduce((a,b)=>a+b,0)/this.timings.length).toFixed(2);
    this.longFrames=length>21?this.longFrames+1:Math.max(0,this.longFrames-1);
    if(this.longFrames>=18&&!this.adaptive){this.adaptive=true;this.resizeCanvas();}
    if(this.camera.needsFrame)this.invalidate();
  };
}

export const workshopAsset=assetURL;
