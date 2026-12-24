import { challenge, complexityStudy } from './engine/experiments.js';
import type { Action, Configuration } from './engine/config.js';
import { planRecovery } from './engine/planner.js';
import type { PlanningContext } from './engine/planner.js';
import type { Observation } from './engine/production.js';

export type Job={kind:'plan';context:PlanningContext;observations:Observation[]}|
  {kind:'challenge';config:Configuration;trials:number;user:Action[]}|
  {kind:'complexity';config:Configuration;trials:number};
const worker=self as unknown as {onmessage:(e:MessageEvent<Job>)=>void;postMessage:(data:unknown)=>void};
worker.onmessage=({data})=>{
  try {
    const progress=(done:number,total:number)=>worker.postMessage({type:'progress',done,total});
    const result=data.kind==='plan'?planRecovery(data.context,data.observations):
      data.kind==='challenge'?challenge(data.config,data.trials,data.user,progress):complexityStudy(data.config,data.trials,progress);
    worker.postMessage({type:'result',kind:data.kind,result});
  } catch(error){worker.postMessage({type:'error',message:error instanceof Error?error.message:'Simulation could not complete.'});}
};
