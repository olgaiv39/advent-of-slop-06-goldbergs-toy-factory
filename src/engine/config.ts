import { configurations, topology, toys } from './factory.js';
import type { Complexity, Node, Product, Topology } from './factory.js';
import { nominalMechanics, ticks } from './mechanics.js';
import type { MechanicalSettings } from './mechanics.js';
import { faults, supports } from './reliability.js';
import type { Fault, FaultKind } from './reliability.js';

export const modelVersion='factory-phase-1.0';
export const actions={
  repair:{label:'Repair',base:48,multiplier:.46,seconds:5.2,effect:'Clear mechanical or process faults on the component.'},
  replace:{label:'Replace',base:90,multiplier:.82,seconds:7.5,effect:'Clear installed faults and reduce future synthetic failure opportunities.'},
  adjust:{label:'Adjust friction',base:39,multiplier:0,seconds:2,effect:'Clear excess friction and tune a rolling or driven mechanism.'},
  tension:{label:'Retension spring',base:34,multiplier:0,seconds:2.5,effect:'Restore the spring preload and stiffness factor.'},
  balance:{label:'Rebalance counterweight',base:49,multiplier:0,seconds:3,effect:'Restore counterweight support.'},
  slow:{label:'Reduce line speed',base:20,multiplier:0,seconds:1.2,effect:'Reduce speed-dependent process defects at the cost of longer processing.'},
  reroute:{label:'Activate alternate route',base:37,multiplier:0,seconds:2.3,effect:'Enable and prefer the named alternate station.'},
  bypass:{label:'Bypass optional stage',base:22,multiplier:0,seconds:1.5,effect:'Skip a nonessential stage. Finish bypasses can raise quality risk.'},
  calibrate:{label:'Recalibrate sensor',base:51,multiplier:0,seconds:3.1,effect:'Restore sensor timing, availability and measurement consistency.'},
  inspect:{label:'Inspect component',base:16,multiplier:0,seconds:1.7,effect:'Measure a local diagnostic signal with the hand probe.'},
  service:{label:'Preventive service',base:54,multiplier:.28,seconds:2.2,effect:'Reduce future synthetic failure opportunities without clearing active faults.'},
} as const;
export type ActionKind=keyof typeof actions;
export type Action={kind:ActionKind;node:string};
export type Intervention=Action & {at:number};
export type Configuration={
  schemaVersion:1;modelVersion:typeof modelVersion;topology:Complexity;product:Product;seed:number;
  mechanics:MechanicalSettings;quantity:number;horizon:number;budget:number;stochastic:boolean;
  faults:Fault[];interventions:Intervention[];
};
export const initialConfig=():Configuration=>({schemaVersion:1,modelVersion,topology:'goldberg',product:'locomotive',seed:6062026,
  mechanics:{...nominalMechanics},quantity:5,horizon:ticks(68),budget:500,stochastic:false,faults:[],interventions:[]});
export function actionCost(a:Action,node:Node) {return Math.round(actions[a.kind].base+node.cost*actions[a.kind].multiplier);}
export function canAct(a:Action,top:Topology) {
  const node=top.nodes.find(n=>n.id===a.node);
  if(!node||!Object.hasOwn(actions,a.kind))return false;
  const stage=top.stages[top.stageOf[a.node]!]!;
  switch(a.kind){
    case 'adjust': return supports(node,'friction');
    case 'tension': return node.family==='spring';
    case 'balance': return supports(node,'weight');
    case 'calibrate': return node.family==='sensor';
    case 'slow': return node.id==='hopper';
    case 'reroute': return stage.nodes.indexOf(node)>0;
    case 'bypass': return stage.optional===true;
    default: return true;
  }
}
function obj(value:unknown){
  if(typeof value!=='object'||!value||Array.isArray(value))throw new Error('Expected a factory configuration object.');
  return value as Record<string,unknown>;
}
function bounded(x:unknown,min:number,max:number,integer=false):x is number {
  return typeof x==='number'&&Number.isFinite(x)&&x>=min&&x<=max&&(!integer||Number.isInteger(x));
}
function rule(x:unknown,message:string):asserts x {if(!x)throw new Error(message);}
export function validateConfig(raw:unknown):Configuration {
  const d=obj(raw);
  rule(d.schemaVersion===1&&d.modelVersion===modelVersion,'Unsupported configuration or model version.');
  rule(configurations.includes(d.topology as Complexity)&&typeof d.product==='string'&&Object.hasOwn(toys,d.product),'Unknown topology or product.');
  rule(bounded(d.seed,0,0xffffffff,true)&&bounded(d.quantity,1,16,true)&&bounded(d.horizon,ticks(15),ticks(180),true)&&
    bounded(d.budget,0,1500,true)&&typeof d.stochastic==='boolean','Invalid seed, order size, horizon, stochastic flag or budget.');
  const m=obj(d.mechanics),top=topology(d.topology as Complexity);
  rule(bounded(m.gravity,8,11)&&bounded(m.slope,.18,.48)&&bounded(m.rolling,0,.14)&&bounded(m.restitution,0,.7)&&
    bounded(m.spring,.7,2.4)&&bounded(m.beltSpeed,.25,1.2),'Mechanical parameters are outside the supported ranges.');
  rule(Array.isArray(d.faults)&&d.faults.length<=24&&Array.isArray(d.interventions)&&d.interventions.length<=24,'Configuration exceeds event limits.');
  const nodes=new Map(top.nodes.map(n=>[n.id,n]));
  const failures=d.faults.map(item=>{
    const f=obj(item),node=nodes.get(String(f.node));
    rule(node&&typeof f.kind==='string'&&Object.hasOwn(faults,f.kind)&&supports(node,f.kind as FaultKind)&&
      bounded(f.at,0,d.horizon as number,true)&&(f.duration===null||bounded(f.duration,1,ticks(180),true))&&
      bounded(f.severity,.05,1),'Invalid or incompatible fault.');
    return {node:node.id,kind:f.kind as FaultKind,at:f.at,duration:f.duration,severity:f.severity};
  });
  const interventions=d.interventions.map(item=>{
    const a=obj(item);
    const action={kind:a.kind as ActionKind,node:a.node as string};
    rule(typeof a.kind==='string'&&typeof a.node==='string'&&canAct(action,top)&&bounded(a.at,0,d.horizon as number,true),'Invalid intervention.');
    return {...action,at:a.at};
  });
  rule(interventions.reduce((total,a)=>total+actionCost(a,nodes.get(a.node)!),0)<=d.budget,'Interventions exceed the configured budget.');
  return {schemaVersion:1,modelVersion,topology:d.topology as Complexity,product:d.product as Product,
    seed:d.seed,mechanics:{gravity:m.gravity,slope:m.slope,rolling:m.rolling,restitution:m.restitution,spring:m.spring,beltSpeed:m.beltSpeed},
    quantity:d.quantity,horizon:d.horizon,budget:d.budget,stochastic:d.stochastic,
    faults:failures.sort((a,b)=>a.at-b.at),interventions:interventions.sort((a,b)=>a.at-b.at)};
}

export const scenarios=['perfect','small','sensor','cascade','complexity'] as const;
export type Scenario=typeof scenarios[number];
export const scenarioInfo:Record<Scenario,{name:string;description:string}> = {
  perfect:{name:'The Perfect Machine',description:'The nominal order demonstrates the physical latch and the shared production line.'},
  small:{name:'One Small Mistake',description:'A modest rise in ramp resistance changes the trigger time. Follow the downstream queues.'},
  sensor:{name:'The Silent Sensor',description:'A gauge stops reporting. Diagnose the missing signal and compare alternative explanations.'},
  cascade:{name:'The Cascading Failure',description:'A blocked elevator and an intermittent gauge interact with busy queues. Test redundancy and repair.'},
  complexity:{name:'The Unnecessarily Complicated Factory',description:'Compare all three layouts with the same product, order size, deadline and evaluation seeds.'},
};
export function preset(which:Scenario):Configuration {
  const base=initialConfig();
  if(which==='small')base.faults=[{node:'ramp',kind:'friction',at:ticks(.41),duration:null,severity:.25}];
  if(which==='sensor'){base.product='musicBox';base.faults=[{node:'inspect',kind:'silent',at:ticks(6),duration:null,severity:1}];}
  if(which==='cascade'){
    base.topology='absurd';base.product='horse';base.horizon=ticks(81);
    base.faults=[{node:'hoist',kind:'weight',at:ticks(5),duration:null,severity:1},
      {node:'stair',kind:'belt',at:ticks(5),duration:null,severity:1},
      {node:'inspect',kind:'late',at:ticks(9),duration:ticks(19),severity:.85}];
  }
  if(which==='complexity'){base.topology='absurd';base.stochastic=true;}
  return base;
}
