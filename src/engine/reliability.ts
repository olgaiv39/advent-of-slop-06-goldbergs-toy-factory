import { ticks } from './mechanics.js';
import type { Family, Node, Topology } from './factory.js';
export const faults={
  jam:{label:'Jammed gear',families:['gears'],signal:'stopped'},
  friction:{label:'Increased friction',families:['ramp','belt','gears','relay'],signal:'drag'},
  belt:{label:'Broken conveyor',families:['belt'],signal:'no travel'},
  weight:{label:'Missing counterweight',families:['counterweight','ramp'],signal:'load imbalance'},
  spring:{label:'Weak spring',families:['spring'],signal:'weak return'},
  slow:{label:'Reduced motor speed',families:['feed','belt','gears','counterweight','assembly','paint','package'],signal:'low drive speed'},
  obstruction:{label:'Mechanical obstruction',families:['ramp','route','dispatch','package'],signal:'stopped'},
  gate:{label:'Misaligned routing gate',families:['route'],signal:'routing drift'},
  late:{label:'Delayed sensor',families:['sensor'],signal:'delayed signal'},
  silent:{label:'Missing sensor signal',families:['sensor'],signal:'missing signal'},
  reading:{label:'Incorrect sensor reading',families:['sensor'],signal:'inconsistent signal'},
  power:{label:'Power interruption',families:['feed','belt','gears','counterweight','assembly','paint','package'],signal:'power loss'},
  quality:{label:'Quality inspection failure',families:['sensor'],signal:'inconsistent signal'},
} as const satisfies Record<string,{label:string;families:readonly Family[];signal:string}>;
export type FaultKind=keyof typeof faults;
export type Fault={node:string;kind:FaultKind;at:number;duration:number|null;severity:number};
export type ScheduledFault=Fault & {source:'injected'|'stochastic';order:number;chance:number};
export const supports=(node:Node,kind:FaultKind)=>(faults[kind].families as readonly Family[]).includes(node.family);
export const compatible=(node:Node)=>(Object.keys(faults) as FaultKind[]).filter(f=>supports(node,f));

export function sample(seed:number,...parts:(string|number)[]) {
  let n=seed|0;
  for(const part of parts){
    const text=String(part);
    for(let i=0;i<text.length;i++)n=Math.imul(n^text.charCodeAt(i),0x45d9f3b);
    n=Math.imul(n^255,0x27d4eb2d);
  }
  n=Math.imul(n^(n>>>16),0x7feb352d);n=Math.imul(n^(n>>>15),0x846ca68b);
  return ((n^(n>>>16))>>>0)/4294967296;
}

export function stochasticFaults(top:Topology,seed:number,horizon:number) {
  const result:ScheduledFault[]=[];
  for(const node of top.nodes) {
    const choices=compatible(node).filter(f=>f!=='weight'&&f!=='power');
    if(!choices.length)continue;
    const rate=(node.family==='sensor'? .0027:.00135)*(1+node.watts/55);
    const at=Math.max(1,Math.ceil(-Math.log(1-sample(seed,node.id,'arrival'))/rate*120));
    if(at>=horizon)continue;
    const kind=choices[Math.floor(sample(seed,node.id,'fault')*choices.length)]!;
    const permanent=sample(seed,node.id,'persistence')<.19;
    const duration=permanent?null:ticks(3+sample(seed,node.id,'duration')*12);
    result.push({node:node.id,kind,at,duration,severity:.38+.60*sample(seed,node.id,'severity'),
      source:'stochastic',order:result.length,chance:sample(seed,node.id,'service')});
  }
  return result;
}
