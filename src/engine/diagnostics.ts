import { compatible, faults } from './reliability.js';
import type { FaultKind } from './reliability.js';
import type { Topology } from './factory.js';
import type { Observation } from './production.js';

export type Candidate={node:string;kind:FaultKind};
export type Hypothesis={causes:Candidate[];score:number;supports:string[];contradicts:string[]};
export type Diagnosis={ranked:Hypothesis[];baseline:Candidate[];ambiguous:boolean};
export const keyFor=(items:readonly Candidate[])=>items.map(a=>a.node+':'+a.kind).sort().join('|');

function expected(c:Candidate,o:Observation):number {
  const sign=faults[c.kind].signal;
  if(o.probe&&o.probe!=='normal')return o.probe===sign?8:-6;
  if(o.signal===sign)return 5;
  if(o.signal==='normal'&&o.speed===null&&(c.kind==='silent'||c.kind==='late'))return 2;
  if(o.signal==='normal'&&o.speed!==null&&o.speed<.86&&(c.kind==='slow'||c.kind==='friction'))return 1.8;
  if(o.signal==='stopped'&&['jam','obstruction','power'].includes(c.kind))return 1;
  if(o.signal!=='normal')return -3.2;
  return -2.7;
}

export function diagnose(top:Topology,input:readonly Observation[]):Diagnosis {
  const observations=new Map(input.map(o=>[o.id,o]));
  const implicated=new Set(input.flatMap(o=>o.blockedBy?[o.blockedBy]:[]));
  const unusual=input.filter(o=>o.state!=='bypassed'&&(o.signal!=='normal'||o.probe&&o.probe!=='normal'||
    o.speed===null||o.speed<.52||o.state==='failed'));
  const suspects=top.nodes.filter(n=>unusual.some(o=>o.id===n.id)||implicated.has(n.id));
  const pool=suspects.flatMap(n=>compatible(n).map(kind=>{
    const cause={kind,node:n.id};
    const o=observations.get(n.id);
    return {cause,weight:o?expected(cause,o):0};
  })).sort((a,b)=>b.weight-a.weight||keyFor([a.cause]).localeCompare(keyFor([b.cause]))).slice(0,18);
  const guesses:Candidate[][]=pool.map(a=>[a.cause]);
  for(let i=0;i<pool.length;i++)for(let j=i+1;j<pool.length;j++){
    if(pool[i]!.cause.node!==pool[j]!.cause.node)guesses.push([pool[i]!.cause,pool[j]!.cause]);
  }
  const triples=unusual.filter(o=>o.signal!=='normal'&&o.signal!=='power loss').length>=3?pool.slice(0,11):[];
  for(let i=0;i<triples.length;i++)for(let j=i+1;j<triples.length;j++)for(let k=j+1;k<triples.length;k++) {
    const causes=[triples[i]!.cause,triples[j]!.cause,triples[k]!.cause];
    if(new Set(causes.map(c=>c.node)).size===3)guesses.push(causes);
  }
  const scores=guesses.map((causes):Hypothesis=>{
    let score=-causes.length*1.35;
    const supports:string[]=[],contradicts:string[]=[];
    const predicted=new Set(causes.map(c=>c.node));
    if(causes.some(c=>c.kind==='power'))for(const n of top.nodes)if(n.resource==='drive')predicted.add(n.id);
    for(const c of causes){
      const o=observations.get(c.node),weight=o?expected(c,o):0;
      score+=weight;
      const label=top.nodes.find(n=>n.id===c.node)!.name;
      if(weight>0)supports.push(label+' reports '+(o?.probe??o?.signal??'an incomplete reading')+'.');
      else if(o)contradicts.push(label+' does not show the expected '+faults[c.kind].signal+'.');
      const downstream=input.filter(a=>a.blockedBy===c.node).length;
      if(downstream){score+=Math.min(2,downstream*.42);supports.push(downstream+' queue or starvation symptom(s) link to this station.');}
    }
    for(const o of unusual){
      if(predicted.has(o.id))continue;
      score-=1.75;
      contradicts.push(o.id+' has an unexplained local anomaly.');
    }
    if(predicted.size>causes.length) {
      const witnesses=input.filter(o=>predicted.has(o.id)&&o.signal==='power loss').length;
      if(witnesses>1){score+=Math.min(5,witnesses*.55);supports.push('Multiple shared-drive stations report loss of power.');}
    }
    return {causes,score,supports,contradicts};
  }).sort((a,b)=>b.score-a.score||a.causes.length-b.causes.length||keyFor(a.causes).localeCompare(keyFor(b.causes)));
  const ranked=scores.slice(0,8);
  const first=unusual.sort((a,b)=>(top.stageOf[a.id]??0)-(top.stageOf[b.id]??0))[0];
  const baseline=first?[{node:first.id,kind:compatible(top.nodes.find(n=>n.id===first.id)!)[0]!}].filter(c=>c.kind):[];
  return {ranked,baseline,ambiguous:ranked.length>1&&ranked[0]!.score-ranked[1]!.score<1.6};
}
