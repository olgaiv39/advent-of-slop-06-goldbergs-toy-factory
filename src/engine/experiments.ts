import { initialConfig, preset } from './config.js';
import type { Action, Configuration } from './config.js';
import { diagnose, keyFor } from './diagnostics.js';
import { configurations, topology } from './factory.js';
import { clamp, ticks } from './mechanics.js';
import { interventionsAt, planRecovery, publicContext, trialSeed } from './planner.js';
import { FactoryEngine } from './production.js';
import type { Metrics } from './production.js';
import { compatible, sample } from './reliability.js';
import type { FaultKind } from './reliability.js';

export function wilson(success:number,total:number,z=1.959963984540054):[number,number] {
  if(!Number.isInteger(total)||!Number.isInteger(success)||total<1||success<0||success>total||!Number.isFinite(z)||z<=0)
    throw new RangeError('Invalid binomial trial count or interval multiplier.');
  const p=success/total,k=z*z/total,half=z*Math.sqrt((p*(1-p)+k/4)/total)/(1+k);
  const middle=(p+k/2)/(1+k);
  return [success===0?0:clamp(middle-half,0,1),success===total?1:clamp(middle+half,0,1)];
}
const mean=(a:number[])=>a.length?a.reduce((sum,n)=>sum+n,0)/a.length:null;
function quantile(a:number[],q:number){
  if(!a.length)return null;
  const p=(a.length-1)*q,i=Math.floor(p);
  return a[i]!+(a[Math.min(a.length-1,i+1)]!-a[i]!)*(p-i);
}
export function summary(rows:Metrics[]) {
  if(!rows.length)throw new RangeError('At least one trial is required.');
  const success=rows.filter(r=>r.success).length,complete=rows.flatMap(r=>r.completion===null?[]:[r.completion]).sort((a,b)=>a-b);
  const terminal=rows.reduce((sum,r)=>sum+r.correct+r.defective+r.scrap,0),bad=rows.reduce((sum,r)=>sum+r.defective+r.scrap,0);
  const repairs=rows.reduce((sum,r)=>sum+r.repairs,0);
  return {trials:rows.length,success,reliability:success/rows.length,interval:wilson(success,rows.length),
    throughput:mean(rows.map(r=>r.throughput))!,meanCompletion:mean(complete),medianCompletion:quantile(complete,.5),p90:quantile(complete,.9),p95:quantile(complete,.95),
    censored:rows.filter(r=>r.censored).length,failedOrders:rows.length-success,deadlocks:rows.filter(r=>r.deadlocked).length,
    downtime:mean(rows.map(r=>r.downtime))!,availability:mean(rows.map(r=>r.availability))!,
    repairCost:mean(rows.map(r=>r.cost))!,meanRepairTime:repairs?rows.reduce((sum,r)=>sum+r.repairSeconds,0)/repairs:null,
    defectRate:terminal?bad/terminal:null,meanFaultEvents:mean(rows.map(r=>r.faultEvents))!,finishedTrials:complete.length};
}
export type Summary=ReturnType<typeof summary>;
export type Comparison={order:Configuration;arms:{label:string;plan:Action[];metrics:Summary}[];
  paired:{bothSucceeded:number;onlyFirst:number;onlySecond:number;bothFailed:number}|null;seedSplit:'evaluate';horizonSeconds:number;interventionSeconds:number};
export function compare(config:Configuration,trials:number,arms:readonly {label:string;plan:Action[]}[],progress:(k:number,n:number)=>void=()=>{},at=0):Comparison {
  if(!Number.isInteger(trials)||trials<1||trials>10000||!arms.length||arms.length>3)throw new RangeError('Invalid experiment size.');
  const data=arms.map(()=>[] as Metrics[]);
  for(let i=0;i<trials;i++){
    const seed=trialSeed(config.seed,i,'evaluate');
    arms.forEach((arm,k)=>data[k]!.push(new FactoryEngine({...config,seed,interventions:interventionsAt(arm.plan,at)},false).run()));
    if(i===trials-1||i%50===49)progress(i+1,trials);
  }
  const paired=arms.length===2?{bothSucceeded:0,onlyFirst:0,onlySecond:0,bothFailed:0}:null;
  if(paired)for(let i=0;i<trials;i++){
    const a=data[0]![i]!.success,b=data[1]![i]!.success;
    paired[a?(b?'bothSucceeded':'onlyFirst'):(b?'onlySecond':'bothFailed')]++;
  }
  return {order:config,arms:arms.map((a,i)=>({...a,metrics:summary(data[i]!)})),paired,seedSplit:'evaluate',horizonSeconds:config.horizon/120,interventionSeconds:at/120};
}
export function challenge(config:Configuration,trials:number,user:Action[],progress?:(k:number,n:number)=>void){
  const scenario={...config,budget:500,stochastic:true,interventions:[]};
  const reference=new FactoryEngine({...scenario,stochastic:false},false);
  const at=config.faults.length?ticks(12):0;
  reference.advance(at);
  const plan=planRecovery(publicContext(scenario),reference.observations());
  return {plan,evaluation:compare(scenario,trials,[{label:'Your plan',plan:user},{label:'Automated plan',plan:plan.actions}],progress,at)};
}
export function complexityStudy(config:Configuration,trials:number,progress?:(k:number,n:number)=>void){
  return configurations.map((layout,index)=>({layout,summary:compare({...config,topology:layout,stochastic:true,faults:[],interventions:[]},trials,
    [{label:layout,plan:[]}],(n)=>progress?.(trials*index+n,trials*configurations.length)).arms[0]!.metrics}));
}

export function diagnosticBenchmark(){
  let top1=0,top3=0,baseline=0,ambiguous=0,rootTop1=0;
  const total=72;
  for(let i=0;i<total;i++){
    const base=initialConfig();base.topology=i%2?'absurd':'goldberg';
    base.seed=trialSeed(6062026,i,'diagnose');
    const top=topology(base.topology);
    const pool=top.nodes.filter(n=>!n.dormant&&compatible(n).length);
    const chosen=new Set<string>();
    for(let j=0;j<1+Number(i%3===0);j++){
      const remaining=pool.filter(n=>!chosen.has(n.id));
      const node=remaining[Math.floor(sample(base.seed,j,'case-node')*remaining.length)]!;
      const kinds=compatible(node);
      const kind=kinds[Math.floor(sample(base.seed,j,'case-fault')*kinds.length)] as FaultKind;
      chosen.add(node.id);
      base.faults.push({node:node.id,kind,at:ticks(1+j),duration:null,severity:.7+.28*sample(base.seed,j,'case-severity')});
    }
    const engine=new FactoryEngine(base,false);engine.advance(ticks(14));
    const input=engine.observations().map((o,j)=>i%5===0&&sample(base.seed,j,'lost-telemetry')<.18?
      {...o,signal:'normal' as const,speed:null,probe:null}:o);
    const found=diagnose(top,input),truth=keyFor(base.faults);
    top1+=Number(found.ranked[0]&&keyFor(found.ranked[0].causes)===truth)||0;
    top3+=Number(found.ranked.slice(0,3).some(h=>keyFor(h.causes)===truth));
    baseline+=Number(keyFor(found.baseline)===truth);
    ambiguous+=Number(found.ambiguous);
    rootTop1+=Number(found.ranked[0]&&[...new Set(found.ranked[0].causes.map(a=>a.node))].sort().join()===Array.from(chosen).sort().join())||0;
  }
  return {total,singles:48,multiples:24,top1,top3,baseline,ambiguous,rootTop1};
}
export function demonstrationCase(which:'nominal'|'impossible') {
  const d=which==='nominal'?preset('perfect'):preset('cascade');
  if(which==='impossible'){
    d.horizon=ticks(18);
    d.quantity=10;
  }
  return d;
}
