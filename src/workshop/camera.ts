import { LEVELS, WORLD } from './scene.js';
import type { Point } from './scene.js';

type TouchPoint=Point & {startX:number;startY:number};
const clamp=(n:number,a:number,b:number)=>Math.max(a,Math.min(b,n));
const portion=(a:Point,b:Point):Point=>({x:(a.x+b.x)/2,y:(a.y+b.y)/2});

export class Camera {
  private width=1;
  private height=1;
  private center:Point={x:WORLD.width/2,y:WORLD.height/2};
  private target={...this.center};
  private scale=1;
  private targetScale=1;
  private pointers=new Map<number,TouchPoint>();
  private lastTap:{at:number;point:Point}|null=null;
  private moved=false;
  private pinchDistance=0;
  private motion=matchMedia('(prefers-reduced-motion: reduce)');
  follow='';
  private zoomed=false;
  private dirty=true;

  constructor(private surface:HTMLElement,private invalidate:()=>void,private onGesture:()=>void,private onTap:(point:Point)=>void){
    surface.addEventListener('pointerdown',this.pointerDown);
    surface.addEventListener('pointermove',this.pointerMove);
    surface.addEventListener('pointerup',this.pointerUp);
    surface.addEventListener('pointercancel',e=>this.pointers.delete(e.pointerId));
    const area=surface.parentElement!;
    area.addEventListener('touchstart',this.pinchStart,{passive:false});
    area.addEventListener('touchmove',this.pinchMove,{passive:false});
    const endPinch=(e:TouchEvent)=>{if(e.touches.length<2)this.pinchDistance=0;};
    area.addEventListener('touchend',endPinch);
    area.addEventListener('touchcancel',endPinch);
    surface.addEventListener('wheel',e=>{
      e.preventDefault();
      this.manual();
      const p=this.local(e);
      this.zoomAt(Math.exp(-clamp(e.deltaY,-150,150)*.0027),p);
    },{passive:false});
    surface.addEventListener('dblclick',e=>this.double(this.local(e)));
    surface.addEventListener('keydown',e=>{
      const delta:Record<string,Point>={ArrowLeft:{x:-56,y:0},ArrowRight:{x:56,y:0},ArrowUp:{x:0,y:-56},ArrowDown:{x:0,y:56}};
      const shift=delta[e.key];
      if(shift){e.preventDefault();this.manual();this.pan(shift.x,shift.y);}
      else if(['+','=','-','0'].includes(e.key)){e.preventDefault();this.manual();if(e.key==='0')this.overview();else this.zoom(e.key==='-'?.77:1.3);}
    });
  }

  get portrait(){return this.width<560&&this.height>this.width*.68;}
  get fit(){return Math.min(this.width/WORLD.width,this.height/WORLD.height);}
  get view(){return {scale:this.scale,x:this.width/2-this.center.x*this.scale,y:this.height/2-this.center.y*this.scale,width:this.width,height:this.height};}
  get following(){return this.follow.length>0;}
  get needsFrame(){return this.dirty;}
  resize(width:number,height:number){
    const wasPortrait=this.portrait;
    this.width=Math.max(1,width);
    this.height=Math.max(1,height);
    if(!this.zoomed || wasPortrait!==this.portrait)this.overview();
    else {this.targetScale=clamp(this.targetScale,this.fit,2.4);this.constrain();this.changed();}
  }
  move(point:Point,scale:number,immediate=false){
    this.target={...point};
    this.targetScale=clamp(scale,this.fit,2.4);
    this.constrain();
    if(immediate||this.motion.matches){this.center={...this.target};this.scale=this.targetScale;}
    this.changed();
  }
  overview(){
    this.zoomed=false;
    this.move({x:WORLD.width/2,y:WORLD.height/2},this.fit,true);
  }
  level(index:number,point?:Point){
    const level=LEVELS[index];
    if(!level)return;
    this.zoomed=true;
    const visibleWidth=this.portrait?440:1180;
    this.move(point??{x:WORLD.width/2,y:level.y-39},Math.max(this.fit,this.width/visibleWidth));
  }
  focus(point:Point){
    this.zoomed=true;
    this.move({x:point.x,y:point.y-21},Math.max(this.fit,this.width/(this.portrait?345:862)));
  }
  track(point:Point){
    if(this.motion.matches)return;
    this.zoomed=true;
    const scale=Math.max(this.fit,this.width/(this.portrait?435:1040));
    const distance=Math.hypot(this.target.x-point.x,this.target.y-(point.y-36))*this.scale;
    if(distance>5)this.move({x:point.x,y:point.y-36},scale);
  }
  zoom(multiplier:number){this.zoomAt(multiplier,{x:this.width/2,y:this.height/2});}
  private zoomAt(multiplier:number,origin:Point){
    this.zoomed=true;
    const point=this.screenToWorld(origin),scale=clamp(this.scale*multiplier,this.fit,2.4);
    this.move({x:point.x-(origin.x-this.width/2)/scale,y:point.y-(origin.y-this.height/2)/scale},scale,true);
  }
  private constrain(){
    const xMargin=this.width/(2*this.targetScale),yMargin=this.height/(2*this.targetScale);
    this.target.x=xMargin>=WORLD.width/2?WORLD.width/2:clamp(this.target.x,xMargin-28,WORLD.width-xMargin+28);
    this.target.y=yMargin>=WORLD.height/2?WORLD.height/2:clamp(this.target.y,yMargin-18,WORLD.height-yMargin+18);
  }
  pan(dx:number,dy:number){
    this.zoomed=true;
    this.move({x:this.center.x+dx/this.scale,y:this.center.y+dy/this.scale},this.scale,true);
  }
  manual(){this.follow='';this.onGesture();}
  private local(e:Pick<MouseEvent,'clientX'|'clientY'>):Point {
    const rect=this.surface.getBoundingClientRect();
    return {x:e.clientX-rect.x,y:e.clientY-rect.y};
  }
  screenToWorld(p:Point):Point{const v=this.view;return {x:(p.x-v.x)/v.scale,y:(p.y-v.y)/v.scale};}
  private pointerDown=(e:PointerEvent)=>{
    if(e.button!==0)return;
    this.surface.setPointerCapture(e.pointerId);
    if(!this.pointers.size)this.moved=false;
    const p=this.local(e);
    this.pointers.set(e.pointerId,{...p,startX:p.x,startY:p.y});
    if(this.pointers.size>1)this.moved=true;
  };
  private pointerMove=(e:PointerEvent)=>{
    const last=this.pointers.get(e.pointerId);
    if(!last||e.pointerType==='touch'&&this.pinchDistance>0)return;
    const p=this.local(e),other=[...this.pointers.entries()].find(([id])=>id!==e.pointerId)?.[1];
    if(other){
      this.manual();
      const distance=Math.hypot(last.x-other.x,last.y-other.y);
      if(distance>10)this.zoomAt(Math.hypot(p.x-other.x,p.y-other.y)/distance,portion(p,other));
    }else if(this.moved||Math.hypot(p.x-last.startX,p.y-last.startY)>5){
      this.moved=true;
      this.manual();
      this.pan(last.x-p.x,last.y-p.y);
    }
    this.pointers.set(e.pointerId,{...p,startX:last.startX,startY:last.startY});
  };
  private pinchStart=(e:TouchEvent)=>{
    if(e.touches.length<2)return;
    const a=this.local(e.touches[0]!),b=this.local(e.touches[1]!);
    this.pinchDistance=Math.max(1,Math.hypot(a.x-b.x,a.y-b.y));
    this.moved=true;
    if(e.cancelable)e.preventDefault();
  };
  private pinchMove=(e:TouchEvent)=>{
    if(e.touches.length<2||!this.pinchDistance)return;
    if(e.cancelable)e.preventDefault();
    const a=this.local(e.touches[0]!),b=this.local(e.touches[1]!);
    const distance=Math.max(1,Math.hypot(a.x-b.x,a.y-b.y));
    this.manual();
    this.zoomAt(distance/this.pinchDistance,portion(a,b));
    this.pinchDistance=distance;
  };
  private pointerUp=(e:PointerEvent)=>{
    const pointer=this.pointers.get(e.pointerId);
    this.pointers.delete(e.pointerId);
    if(!pointer||this.moved||this.pointers.size)return;
    const point=this.local(e);
    const now=performance.now();
    if(e.pointerType==='touch'&&this.lastTap && now-this.lastTap.at<290&&Math.hypot(point.x-this.lastTap.point.x,point.y-this.lastTap.point.y)<25){
      this.double(point);
      this.lastTap=null;
    }else{
      this.lastTap={at:now,point};
      this.onTap(this.screenToWorld(point));
    }
  };
  private double(p:Point){this.manual();this.focus(this.screenToWorld(p));}
  private changed(){this.dirty=true;this.invalidate();}
  update(){
    if(!this.dirty)return;
    const remainder=Math.abs(this.center.x-this.target.x)+Math.abs(this.center.y-this.target.y)+80*Math.abs(this.scale-this.targetScale);
    const rate=remainder<.2?1:.19;
    this.center.x+=(this.target.x-this.center.x)*rate;
    this.center.y+=(this.target.y-this.center.y)*rate;
    this.scale+=(this.targetScale-this.scale)*rate;
    this.dirty=rate!==1;
  }
}
