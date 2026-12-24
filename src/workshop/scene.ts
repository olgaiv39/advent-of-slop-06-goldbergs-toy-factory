import type { Complexity, Node, Topology } from '../engine/factory.js';

export const WORLD = {width:1600,height:642};
export const LEVELS = [
  {name:'Intake loft', short:'Intake', y:185},
  {name:'Clockwork gallery', short:'Clockwork', y:365},
  {name:'Finishing floor', short:'Finishing', y:546},
] as const;
const lines:Record<Complexity,readonly (readonly string[])[]> = {
  simple:[['hopper','ramp'],['gate'],['assembly','paint','inspect','pack','chute']],
  goldberg:[['hopper','ramp','domino','pendulum'],['gear','belt','hoist','gate'],['assembly','paint','handpaint','inspect','pack','chute']],
  absurd:[['hopper','ramp','domino','seesaw','pendulum'],['gear','belt','reserve','flywheel','hoist','stair','spring','gate'],
    ['assembly','sander','paint','handpaint','dryer','inspect','audit','pack','chute']],
};

export type Point={x:number;y:number};
export type Station=Point & {node:Node; tier:number; width:number; direction:number};
export type Scene={stations:Map<string,Station>; links:{from:Station;to:Station;points:Point[];kind:string}[]};

export function sceneFor(topology:Topology):Scene {
  const stations=new Map<string,Station>();
  lines[topology.id].forEach((row,tier)=>{
    const y=LEVELS[tier]!.y;
    const spacing=row.length>=7?160:Math.min(266,1170/Math.max(1,row.length-1));
    const first=row.length===1?850:(WORLD.width-spacing*(row.length-1))/2;
    const offset=tier===0 && row.length===2?-125:0;
    for(const [index,id] of row.entries()){
      const node=topology.nodes.find(item=>item.id===id);
      if(!node)throw new Error('Station missing from factory topology: '+id);
      const x=first+(tier===1?row.length-1-index:index)*spacing+offset;
      stations.set(id,{node,tier,x,y,width:Math.min(154,spacing-16),direction:tier===1?-1:1});
    }
  });
  const links=topology.edges.filter(edge=>edge.kind!=='resource'&&edge.kind!=='rework').map(edge=>{
    const from=stations.get(edge.from)!,to=stations.get(edge.to)!;
    return {from,to,kind:edge.kind,points:track(from,to)};
  });
  return {stations,links};
}

export function track(from:Station,to:Station):Point[] {
  const fromX=from.x+40*from.direction,toX=to.x-40*to.direction;
  if(from.tier===to.tier){
    if(Math.abs(to.x-from.x)<290)return [{x:fromX,y:from.y},{x:toX,y:to.y}];
    const y=from.y+23;
    return [{x:fromX,y:from.y},{x:fromX,y},{x:toX,y},{x:toX,y:to.y}];
  }
  const side=from.tier===0 || from.tier===2 ? Math.max(from.x,to.x)+64 : Math.min(from.x,to.x)-64;
  const x=Math.max(50,Math.min(WORLD.width-50,side));
  return [{x:fromX,y:from.y},{x,y:from.y},{x,y:to.y},{x:toX,y:to.y}];
}

export function along(points:readonly Point[],value:number):Point {
  const lengths=points.slice(1).map((b,i)=>Math.hypot(b.x-points[i]!.x,b.y-points[i]!.y));
  let distance=Math.max(0,Math.min(1,value))*lengths.reduce((sum,n)=>sum+n,0);
  for(const [i,length] of lengths.entries()){
    if(distance<=length&&length>0){
      const a=points[i]!,b=points[i+1]!,fraction=distance/length;
      return {x:a.x+(b.x-a.x)*fraction,y:a.y+(b.y-a.y)*fraction};
    }
    distance-=length;
  }
  return points.at(-1)!;
}
