export const configurations=['simple','goldberg','absurd'] as const;
export type Complexity=typeof configurations[number];
export const toys={
  locomotive:{name:'Wooden steam locomotive',assembly:1.16,paint:1.36,inspection:1.0,package:1.18,fragility:.82},
  horse:{name:'Rocking horse',assembly:1.34,paint:.88,inspection:1.32,package:1.0,fragility:1.10},
  musicBox:{name:'Wind-up toy box',assembly:1.26,paint:1.04,inspection:1.62,package:.98,fragility:1.22},
} as const;
export type Product=keyof typeof toys;
export type Family='feed'|'ramp'|'relay'|'belt'|'gears'|'counterweight'|'spring'|'route'|'assembly'|'paint'|'sensor'|'package'|'dispatch';
export type Node = {id:string; name:string; family:Family; seconds:number; resource:string; watts:number; cost:number; dormant?:boolean};
const n=(id:string,name:string,family:Family,seconds:number,resource:string,watts:number,cost:number,dormant=false):Node=>
  ({id,name,family,seconds,resource,watts,cost,dormant});
const hopper=n('hopper','Marble dispenser','feed',.58,'feed',6,36);
const ramp=n('ramp','Gravity ramp & latch','ramp',0,'ramps',0,70);
const domino=n('domino','Domino relay','relay',.52,'timing',2,27);
const pendulum=n('pendulum','Pendulum escapement','relay',.70,'timing',2,48);
const seesaw=n('seesaw','Seesaw relay','relay',.64,'timing',2,32);
const gear=n('gear','Gear train','gears',1.06,'drive',27,94);
const belt=n('belt','Return conveyor','belt',1.95,'drive',19,65);
const reserve=n('reserve','Reserve gear train','gears',1.40,'drive',23,68,true);
const wheel=n('flywheel','Flywheel governor','gears',.78,'drive',20,73);
const hoist=n('hoist','Counterweight elevator','counterweight',1.22,'hoist',23,105);
const stair=n('stair','Spare incline belt','belt',1.8,'drive',26,82,false);
const spring=n('spring','Spring release','spring',0,'timing',3,55);
const gate=n('gate','Routing gate','route',.56,'drive',9,66);
const assembly=n('assembly','Toy assembly','assembly',2.30,'bench',39,144);
const sand=n('sander','Finish sander','assembly',.80,'bench',16,47);
const paint=n('paint','Paint booth','paint',1.60,'finish',34,105);
const spare=n('handpaint','Spare paint bench','paint',2.15,'finish',17,79);
const dryer=n('dryer','Drying carousel','relay',1.0,'finish',22,69);
const inspect=n('inspect','Inspection gauge','sensor',1.05,'gauge',9,95);
const audit=n('audit','Reserve inspection gauge','sensor',1.34,'gauge',11,88,true);
const packageNode=n('pack','Packaging press','package',1.02,'bench',18,78);
const chute=n('chute','Dispatch chute','dispatch',.45,'feed',0,42);
export type Stage = {nodes:Node[]; optional?:boolean};
const one=(node:Node,optional=false):Stage=>({nodes:[node],optional});
const layouts:Record<Complexity,Stage[]>={
  simple:[one(hopper),one(ramp),one(gate),one(assembly),one(paint),one(inspect),one(packageNode),one(chute)],
  goldberg:[one(hopper),one(ramp),one(domino),one(pendulum),{nodes:[gear,belt]},one(hoist),one(gate),one(assembly),{nodes:[paint,spare]},one(inspect),one(packageNode),one(chute)],
  absurd:[one(hopper),one(ramp),one(domino),one(seesaw,true),one(pendulum),{nodes:[gear,belt,reserve]},one(wheel,true),
    {nodes:[hoist,stair]},one(spring),one(gate),one(assembly),one(sand,true),{nodes:[paint,spare]},one(dryer,true),
    {nodes:[inspect,audit]},one(packageNode),one(chute)],
};
export type Edge = {from:string;to:string;kind:'mechanical'|'material'|'control'|'resource'|'redundant'|'rework'};
export type Topology = {id:Complexity; stages:Stage[]; nodes:Node[]; edges:Edge[]; stageOf:Record<string,number>};
export function topology(id:Complexity):Topology {
  const stages=layouts[id], nodes=stages.flatMap(s=>s.nodes),edges:Edge[]=[];
  const stageOf=Object.fromEntries(stages.flatMap((s,i)=>s.nodes.map(v=>[v.id,i])));
  stages.forEach((s,i)=>{
    const next=stages[i+1];
    if(next) for(const a of s.nodes)for(const b of next.nodes)edges.push({from:a.id,to:b.id,
      kind:b.family==='route'?'control':i<stageOf.gate!?'mechanical':'material'});
    if(s.nodes.length>1)for(const other of s.nodes.slice(1))edges.push({from:s.nodes[0]!.id,to:other.id,kind:'redundant'});
  });
  const first=new Map<string,string>();
  for(const a of nodes){
    const owner=first.get(a.resource);
    if(owner)edges.push({from:owner,to:a.id,kind:'resource'});
    else first.set(a.resource,a.id);
    if(a.family==='sensor')edges.push({from:a.id,to:'paint',kind:'rework'});
  }
  return {id,stages,nodes,edges,stageOf};
}
