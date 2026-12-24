import { actions, actionCost, canAct, initialConfig } from './config.js';
import type { Action, ActionKind, Configuration } from './config.js';
import { topology } from './factory.js';
import { FactoryEngine } from './production.js';
import type { Metrics, Observation } from './production.js';
import { diagnose, keyFor } from './diagnostics.js';
import type { Candidate, Hypothesis } from './diagnostics.js';
import { sample } from './reliability.js';
import type { FaultKind } from './reliability.js';

export type PlanningContext=Pick<Configuration,'topology'|'product'|'seed'|'mechanics'|'quantity'|'horizon'|'budget'|'stochastic'>;
export function publicContext(config:PlanningContext,budget=config.budget):PlanningContext{
  const {topology,product,seed,mechanics,quantity,horizon,stochastic}=config;
  return {topology,product,seed,mechanics:{...mechanics},quantity,horizon,budget,stochastic};
}
export function trialSeed(base:number,index:number,split:'optimise'|'evaluate'|'diagnose') {
  const key=(Math.floor(sample(base,index,split)*2**30))>>>0;
  return (key|(split==='optimise'?0:split==='evaluate'?0x40000000:0x80000000))>>>0;
}
const targeted:Partial<Record<FaultKind,ActionKind>>={friction:'adjust',weight:'balance',spring:'tension',late:'calibrate',silent:'calibrate',reading:'calibrate',quality:'calibrate'};
export type Forecast={success:number;runs:number;correct:number;elapsed:number;downtime:number;defect:number;score:number};
export type Plan={actions:Action[];cost:number;duration:number;current:Forecast;expected:Forecast;searchCount:number;worlds:number;
  status:'bounded feasible'|'partial recovery'|'inspection recommended'|'unresolved'|'no intervention needed';assumptions:string};
const actionKey=(a:Action)=>a.node+':'+a.kind;
const planKey=(a:readonly Action[])=>a.map(actionKey).join('|');

function prediction(rows:Metrics[],cost:number,duration:number,quantity:number):Forecast{
  const n=rows.length;
  const mean=(fn:(m:Metrics)=>number)=>rows.reduce((sum,m)=>sum+fn(m),0)/n;
  const success=rows.filter(m=>m.success).length;
  const correct=mean(m=>m.correct),elapsed=mean(m=>m.elapsed),downtime=mean(m=>m.downtime),defect=mean(m=>m.defectRate);
  return {success,runs:n,correct,elapsed,downtime,defect,score:success/n*110+correct/quantity*30+mean(m=>m.throughput)*1.25-
    cost*.048-duration*.30-elapsed*.06-downtime*.38-defect*50};
}

export function planRecovery(ctx:PlanningContext,observations:readonly Observation[]):Plan {
  const top=topology(ctx.topology),nodes=new Map(top.nodes.map(n=>[n.id,n]));
  const inference=diagnose(top,observations);
  const lead=inference.ranked[0];
  const credible=inference.ranked.filter(h=>lead&&lead.score-h.score<=3.3).slice(0,3);
  const hypotheses:Hypothesis[]=credible.length?credible:[{causes:[],score:0,supports:[],contradicts:[]}];
  const kinds=(candidate:Candidate)=>{
    const node=nodes.get(candidate.node)!;
    const stage=top.stages[top.stageOf[node.id]!]!;
    const actionsFor:Action[]=[{node:node.id,kind:targeted[candidate.kind]??'repair'},{node:node.id,kind:'replace'}];
    for(const alt of stage.nodes.slice(1))if(alt!==node)actionsFor.push({node:alt.id,kind:'reroute'});
    if(stage.optional)actionsFor.push({node:node.id,kind:'bypass'});
    return actionsFor;
  };
  const relevant=[...new Map(hypotheses.flatMap(h=>h.causes).map(a=>[keyFor([a]),a])).values()];
  const atoms=(relevant.length?relevant.flatMap(kinds):[
    {node:'assembly',kind:'service' as const},{node:'inspect',kind:'service' as const},
    {node:'hopper',kind:'slow' as const},
  ]).filter(a=>canAct(a,top));
  const distinct=[...new Map(atoms.map(a=>[actionKey(a),a])).values()].slice(0,9);
  const plans:Action[][]=[[],...distinct.map(a=>[a])];
  for(let i=0;i<distinct.length;i++)for(let j=i+1;j<distinct.length;j++){
    const a=distinct[i]!,b=distinct[j]!;
    if(a.node!==b.node)plans.push([a,b]);
  }
  const costOf=(plan:Action[])=>plan.reduce((sum,a)=>sum+actionCost(a,nodes.get(a.node)!),0);
  const durationOf=(plan:Action[])=>plan.reduce((sum,a)=>sum+actions[a.kind].seconds,0);
  const feasible=plans.filter(p=>costOf(p)<=ctx.budget).sort((a,b)=>costOf(a)-costOf(b)||planKey(a).localeCompare(planKey(b))).slice(0,36);
  const forecast=(plan:Action[])=>{
    const rows=hypotheses.flatMap(h=>Array.from({length:ctx.stochastic?4:2},(_,i)=>{
      const seed=trialSeed(ctx.seed,i,'optimise');
      const config:Configuration={...initialConfig(),...ctx,seed,stochastic:ctx.stochastic,
        faults:h.causes.map(c=>({...c,at:0,duration:null,severity:.88})),
        interventions:plan.map(a=>({...a,at:0}))};
      // A fresh counterfactual order shares the same random draws in each competing plan.
      return new FactoryEngine(config,false).run();
    }));
    return prediction(rows,costOf(plan),durationOf(plan),ctx.quantity);
  };
  const current=forecast([]);
  let best:{actions:Action[];outcome:Forecast}={actions:[],outcome:current};
  for(const plan of feasible)if(plan.length){
    const outcome=forecast(plan);
    if(outcome.score>best.outcome.score+1e-8)best={actions:plan,outcome};
  }
  let status:Plan['status']=best.actions.length?(best.outcome.success===best.outcome.runs?'bounded feasible':'partial recovery'):
    current.success===current.runs?'no intervention needed':'unresolved';
  if(status==='unresolved'&&inference.ambiguous&&lead){
    const a:Action={node:lead.causes[0]!.node,kind:'inspect'};
    if(actionCost(a,nodes.get(a.node)!)<=ctx.budget){
      status='inspection recommended';best={actions:[a],outcome:current};
    }
  }
  return {actions:best.actions,cost:costOf(best.actions),duration:durationOf(best.actions),expected:best.outcome,current,
    searchCount:feasible.length,worlds:hypotheses.length,status,
    assumptions:'Fresh-order simulations under ranked fault hypotheses. Costs, quality, elapsed time and downtime enter the score. The live order may respond differently.'};
}

export function interventionsAt(plan:readonly Action[],at:number){return plan.map(a=>({...a,at}));}
