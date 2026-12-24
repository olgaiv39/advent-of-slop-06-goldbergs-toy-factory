import { actions, actionCost, canAct, validateConfig } from './config.js';
import type { Action, Configuration, Intervention } from './config.js';
import { topology, toys } from './factory.js';
import type { Node, Topology } from './factory.js';
import { clamp, HZ, solveMechanism, ticks } from './mechanics.js';
import type { Motion, Pose, Profile } from './mechanics.js';
import { faults, sample, stochasticFaults } from './reliability.js';
import type { Fault, FaultKind, ScheduledFault } from './reliability.js';

export const QUEUE_LIMIT=2;
export const EVENT_LIMIT=4096;
export type State='idle'|'active'|'waiting'|'blocked'|'starved'|'degraded'|'failed'|'under repair'|'bypassed';
export type Signal='normal'|'drag'|'stopped'|'no travel'|'load imbalance'|'weak return'|'low drive speed'|
  'routing drift'|'delayed signal'|'missing signal'|'inconsistent signal'|'power loss';
export type Observation={id:string;state:State;signal:Signal;speed:number|null;age:number|null;probe:Signal|null;
  queued:number;job:number|null;blockedBy:string|null};
export type Display = Observation & {progress:number;pose:Pose|null;mechanism:Motion['kind']|null};
export type Trace = {id:number;tick:number;type:string;node:string|null;job:number|null;cause:number|null;detail:string};
export type Status='pending'|'queued'|'processing'|'complete'|'defective'|'scrap';
export type Piece={id:number;stage:number;status:Status;reworks:number;built:boolean;painted:boolean;passed:boolean;packed:boolean;
  defects:('route'|'assembly'|'paint')[];visited:string[];visits:Record<string,number>;finished:number|null};
export type Metrics={correct:number;defective:number;scrap:number;unfinished:number;success:boolean;censored:boolean;deadlocked:boolean;
  elapsed:number;completion:number|null;throughput:number;downtime:number;availability:number;energyJ:number;cost:number;
  repairs:number;repairSeconds:number;meanRepairTime:number|null;defectRate:number;faultEvents:number;incompleteOrders:number};
type Operation={piece:Piece;start:number;end:number;motion:Motion|null;collisionSent:boolean;stalled:boolean;retry:boolean;reported:boolean};
type Modifiers={hard:boolean;ratio:number;rolling:number;weight:number;obstruction:number;spring:number;
  drift:number;missing:number;delay:number;wrong:number;inspection:number;signal:Signal;event:number|null};
type LiveFault=ScheduledFault & {event:number|null};
type Service={action:Action;start:number;end:number;event:number|null;cost:number};

export class FactoryEngine {
  readonly config:Configuration;
  readonly topology:Topology;
  private now=0;
  private readonly queues:Piece[][];
  private readonly pieces:Piece[];
  private readonly operations=new Map<string,Operation>();
  private readonly slots=new Map<string,Node>();
  private readonly activeFaults=new Map<string,LiveFault[]>();
  private readonly faultCalendar:ScheduledFault[];
  private interventionCalendar:Intervention[];
  private waiting:Action[]=[];
  private service:Service|null=null;
  private readonly enabled=new Set<string>();
  private readonly preferred=new Map<number,string>();
  private readonly bypassed=new Set<number>();
  private readonly maintained=new Map<string,number>();
  private readonly probes=new Map<string,Signal>();
  private readonly visualBlocks=new Map<string,string>();
  private readonly lastStatus=new Map<string,State>();
  private readonly log:Trace[]=[];
  private traceId=0;
  private lastFeed=0;
  private faultCursor=0;
  private actionCursor=0;
  private flaggedDeadlock=false;
  private seenDeadlock=false;
  private maintenanceCost=0;
  private maintenanceRuns=0;
  private maintenanceSeconds=0;
  private energy=0;
  private downtimeTicks=0;
  private completionTick:number|null=null;
  private speed=1;
  private faultsObserved=0;
  private progressCache:Observation[]|null=null;

  constructor(config:Configuration,private readonly record=true) {
    this.config=validateConfig(config);
    this.topology=topology(this.config.topology);
    this.queues=this.topology.stages.map(()=>[]);
    for(const node of this.topology.nodes){this.slots.set(node.id,node);if(!node.dormant)this.enabled.add(node.id);}
    this.pieces=Array.from({length:this.config.quantity},(_,i)=>({id:i+1,stage:-1,status:'pending',reworks:0,built:false,painted:false,
      passed:false,packed:false,defects:[],visited:[],visits:{},finished:null}));
    const injected=this.config.faults.map((f,i)=>({...f,source:'injected' as const,chance:1,order:i}));
    this.faultCalendar=[...injected,...(this.config.stochastic?stochasticFaults(this.topology,this.config.seed,this.config.horizon):[])].sort((a,b)=>a.at-b.at||Number(a.source==='stochastic')-Number(b.source==='stochastic')||a.order-b.order);
    this.interventionCalendar=[...this.config.interventions];
    this.settle();
  }

  get tick(){return this.now;}
  get stopped(){return this.now>=this.config.horizon||this.completionTick!==null;}
  get cash(){return this.config.budget-this.maintenanceCost;}
  get isDeadlocked(){return this.flaggedDeadlock;}
  get awaitingIntervention(){return this.flaggedDeadlock&&this.nextEvent()===Infinity;}
  history(){return this.log.map(e=>({...e}));}
  workpieces(){return this.pieces.map(p=>({...p,defects:[...p.defects],visited:[...p.visited],visits:{...p.visits}}));}
  replayConfig():Configuration{return validateConfig(this.config);}
  private event(type:string,detail:string,node:string|null=null,job:number|null=null,cause:number|null=null):number|null{
    if(!this.record)return null;
    const id=++this.traceId;
    if(this.log.length>=EVENT_LIMIT)this.log.shift();
    this.log.push({id,tick:this.now,type,node,job,cause,detail});
    return id;
  }

  inject(fault:Fault) {
    if(this.stopped)throw new Error('Reset or replay to inject into a finished order.');
    if(fault.at<=this.now)throw new Error('Schedule live faults at the next tick or later for deterministic replay.');
    validateConfig({...this.config,faults:[...this.config.faults,fault]});
    this.config.faults.push({...fault});this.config.faults.sort((a,b)=>a.at-b.at);
    const scheduled:ScheduledFault={...fault,source:'injected',order:this.config.faults.length-1,chance:1};
    const future=this.faultCalendar.splice(this.faultCursor);
    this.faultCalendar.push(...[...future,scheduled].sort((a,b)=>a.at-b.at||Number(a.source==='stochastic')-Number(b.source==='stochastic')||a.order-b.order));
  }
  schedule(plan:readonly Action[],at=this.now+1) {
    if(this.stopped)throw new Error('Reset or replay to intervene in a finished order.');
    if(at<=this.now||!Number.isInteger(at))throw new Error('Schedule live interventions at the next tick or later for deterministic replay.');
    const total=plan.reduce((sum,a)=>{
      if(!canAct(a,this.topology))throw new Error('Action is incompatible with the selected station.');
      return sum+actionCost(a,this.slots.get(a.node)!);
    },0);
    const reserved=this.waiting.reduce((sum,a)=>sum+actionCost(a,this.slots.get(a.node)!),0)+
      this.interventionCalendar.slice(this.actionCursor).reduce((sum,a)=>sum+actionCost(a,this.slots.get(a.node)!),0);
    if(!plan.length||total+reserved>this.cash)throw new Error('The remaining budget cannot reserve that intervention plan.');
    const entries=plan.map(a=>({...a,at}));
    validateConfig({...this.config,interventions:[...this.config.interventions,...entries]});
    this.config.interventions.push(...entries);this.config.interventions.sort((a,b)=>a.at-b.at);
    const future=this.interventionCalendar.splice(this.actionCursor);
    this.interventionCalendar.push(...[...future,...entries].sort((a,b)=>a.at-b.at));
  }

  private mods(node:Node):Modifiers {
    let v:Modifiers={hard:false,ratio:1,rolling:this.config.mechanics.rolling,weight:.8,obstruction:1,spring:1,
      drift:0,missing:0,delay:0,wrong:0,inspection:0,signal:'normal',event:null};
    const local=this.activeFaults.get(node.id)??[];
    const shared=node.resource==='drive'?[...this.activeFaults.values()].flatMap(list=>list.filter(f=>f.kind==='power'&&f.node!==node.id)):[];
    for(const f of [...local,...shared]){
      const s=f.severity;v.event=f.event;
      switch(f.kind){
        case 'jam': v.hard=true;v.ratio=0;v.signal='stopped';break;
        case 'friction':v.rolling+=s*.42;v.ratio*=1-s*.55;v.signal='drag';break;
        case 'belt':v.hard=true;v.ratio=0;v.signal='no travel';break;
        case 'weight':v.weight-=s;v.ratio*=1-s*.70;v.hard ||= node.family==='counterweight'&&s>=.55;v.signal='load imbalance';break;
        case 'spring':v.spring*=1-s*.92;v.signal='weak return';break;
        case 'slow':v.ratio*=1-s*.74;v.signal='low drive speed';break;
        case 'obstruction':v.obstruction=Math.min(v.obstruction,1-s*.91);v.hard ||= node.family!=='ramp'&&s>=.5;v.ratio*=1-s*.6;v.signal='stopped';break;
        case 'gate':v.drift=Math.max(v.drift,s);v.signal='routing drift';break;
        case 'late':v.delay+=s*7.5;v.signal='delayed signal';break;
        case 'silent':v.missing=Math.max(v.missing,s);v.hard ||= s>=.35;v.signal='missing signal';break;
        case 'reading':v.wrong=Math.max(v.wrong,s);v.signal='inconsistent signal';break;
        case 'quality':v.inspection=Math.max(v.inspection,s);v.signal='inconsistent signal';break;
        case 'power':v.hard=true;v.ratio=0;v.signal='power loss';break;
      }
    }
    if(this.service?.action.node===node.id&&this.service.action.kind!=='inspect')v={...v,hard:true};
    return v;
  }
  private profile(node:Node,m:Modifiers):Profile {
    return {...this.config.mechanics,rolling:m.rolling,weight:m.weight,obstruction:node.family==='ramp'?m.obstruction:1,springFactor:m.spring};
  }
  private completion(node:Node,op:Operation,mods:Modifiers) {
    const p=op.piece,n=p.visits[node.id]??1,t=toys[this.config.product];
    const draw=(name:string)=>sample(this.config.seed,p.id,node.id,n,name);
    if(node.family==='route'&&draw('route')<mods.drift*.56&&!p.defects.includes('route')) p.defects.push('route');
    if(node.family==='assembly'&&node.id==='assembly'){
      p.built=true;p.defects=p.defects.filter(d=>d!=='assembly');
      if(draw('assembly')<(.007*t.fragility+(this.speed>.9?.003:0)))p.defects.push('assembly');
    }
    if(node.family==='paint'){
      p.painted=true;p.defects=p.defects.filter(d=>d!=='paint');
      const hot=node.id==='handpaint'?.014:.006;
      const drying=this.topology.stageOf.dryer;
      const varnish=drying!==undefined&&this.bypassed.has(drying)?.035:0;
      if(draw('finish')<(hot+(this.speed>.9?.004:0)+varnish)*t.fragility)p.defects.push('paint');
    }
    if(node.family==='sensor'){
      const falsePass=draw('missed-defect')<mods.inspection*.96+mods.wrong*.42;
      const falseReject=draw('false-reject')<mods.wrong*.50;
      if((p.defects.length&&!falsePass)||falseReject){
        if(p.reworks===0){
          p.reworks++;
          p.defects=p.defects.filter(d=>d!=='route');
          const stage=this.topology.stageOf[p.defects.includes('assembly')?'assembly':'paint']!;
          p.passed=false;
          this.event('rework','Gauge rejected this piece and sent it back for one rework pass.',node.id,p.id);
          return stage;
        }
        this.finishPiece(p,'scrap',node.id,'Gauge rejected the second inspection.');
        return null;
      }
      p.passed=true;
    }
    if(node.family==='package')p.packed=p.built&&p.painted&&p.passed;
    if(node.family==='dispatch'){
      const accepted=p.built&&p.painted&&p.passed&&p.packed&&p.defects.length===0;
      this.finishPiece(p,accepted?'complete':'defective',node.id,accepted?'Correct toy dispatched.':'Dispatch audit counted a nonconforming toy.');
      return null;
    }
    return this.nextStage(p.stage);
  }

  private finishPiece(p:Piece,status:Status,node:string,description:string) {
    p.status=status;p.finished=this.now;p.stage=-1;
    this.event(status,description,node,p.id);
    if(this.pieces.every(n=>n.finished!==null))this.completionTick=this.now;
  }
  private nextStage(i:number) {
    let next=i+1;
    while(this.bypassed.has(next))next++;
    return next;
  }
  private transfer(node:Node,op:Operation,m:Modifiers) {
    if(op.motion&&!op.motion.trigger){
      op.stalled=true;op.retry=false;
      this.event('trigger missed','Mechanical threshold was not reached. The workpiece remains at the station.',node.id,op.piece.id,m.event);
      return false;
    }
    // Inspection can send a rejected piece upstream. Compute that destination before changing flags.
    const p=op.piece,k=p.visits[node.id]??1;
    let destination=this.nextStage(p.stage);
    if(node.family==='sensor'){
      const falsePass=sample(this.config.seed,p.id,node.id,k,'missed-defect')<m.inspection*.96+m.wrong*.42;
      const falseReject=sample(this.config.seed,p.id,node.id,k,'false-reject')<m.wrong*.50;
      if((p.defects.length&&!falsePass)||falseReject)destination=p.reworks===0?this.topology.stageOf[p.defects.includes('assembly')?'assembly':'paint']!:-1;
    }
    if(destination>=0&&this.queues[destination]?.length===QUEUE_LIMIT)return false;
    const next=this.completion(node,op,m);
    this.operations.delete(node.id);
    if(next!==null){p.stage=next;p.status='queued';this.queues[next]!.push(p);}
    return true;
  }
  private interrupt(id:string,description:string,cause:number|null){
    const op=this.operations.get(id);
    if(!op)return;
    const queue=this.queues[op.piece.stage]!;
    if(queue.length>=QUEUE_LIMIT) {
      // Hold the piece inside the occupied, interrupted station until intake has space.
      op.stalled=true;op.retry=true;
      return;
    }
    this.operations.delete(id);
    queue.unshift(op.piece);op.piece.status='queued';
    this.event('interrupted',description,id,op.piece.id,cause);
  }
  private wakeStall(node:string){
    this.interrupt(node,'The held piece is available for a new attempt.',null);
  }
  private beginService(){
    if(this.service||!this.waiting.length)return false;
    const a=this.waiting.shift()!,node=this.slots.get(a.node);
    if(!node||!canAct(a,this.topology))return true;
    const cost=actionCost(a,node);
    if(cost>this.cash){this.event('rejected','Intervention exceeded the remaining budget.',node.id);return true;}
    this.maintenanceCost+=cost;
    const event=this.event('intervention',actions[a.kind].label+' started.',a.node);
    this.service={action:a,start:this.now,end:this.now+ticks(actions[a.kind].seconds),event,cost};
    if(a.kind!=='inspect')this.interrupt(a.node,'Work stopped for maintenance.',event);
    return true;
  }
  private completeService(s:Service){
    const a=s.action,stage=this.topology.stageOf[a.node]!;
    const node=this.slots.get(a.node)!;
    const unchanged=this.activeFaults.get(a.node)??[];
    const remove=(k:FaultKind)=>a.kind==='replace'||(a.kind==='repair'&&!['late','silent','reading'].includes(k))||
      (a.kind==='adjust'&&k==='friction')||(a.kind==='tension'&&k==='spring')||(a.kind==='balance'&&k==='weight')||
      (a.kind==='calibrate'&&['late','silent','reading','quality'].includes(k));
    this.activeFaults.set(a.node,unchanged.filter(f=>!remove(f.kind)));
    if(a.kind==='slow')this.speed=.73;
    if(a.kind==='reroute'){this.enabled.add(a.node);this.preferred.set(stage,a.node);}
    if(a.kind==='bypass')this.bypassed.add(stage);
    if(a.kind==='adjust')this.maintained.set(a.node,.62);
    if(a.kind==='service'||a.kind==='replace')this.maintained.set(a.node,a.kind==='replace'?.18:.30);
    if(a.kind==='inspect')this.probes.set(a.node,this.mods(node).signal);
    else this.probes.delete(a.node);
    if(['repair','replace','adjust','tension','balance','calibrate'].includes(a.kind)){
      this.maintenanceRuns++;this.maintenanceSeconds+=(s.end-s.start)/HZ;
    }
    this.event('intervention complete',actions[a.kind].label+' completed.',a.node,null,s.event);
    if(a.kind!=='inspect')this.wakeStall(a.node);
  }
  private feed() {
    if(this.now<this.lastFeed||this.queues[0]!.length===QUEUE_LIMIT)return false;
    const p=this.pieces.find(v=>v.status==='pending');
    if(!p)return false;
    p.status='queued';p.stage=0;this.queues[0]!.push(p);
    this.lastFeed=this.now+ticks(.61);
    this.event('order intake','Workpiece entered the finite input queue.','hopper',p.id);
    return true;
  }
  private start(node:Node,stage:number,used:Set<string>,m:Modifiers) {
    if(this.operations.has(node.id)||used.has(node.resource)||m.hard||!this.enabled.has(node.id))return false;
    const queue=this.queues[stage]!;
    if(!queue.length)return false;
    this.beginWork(node,queue.shift()!,used,m);
    return true;
  }
  private beginWork(node:Node,p:Piece,used:Set<string>,m:Modifiers) {
    p.status='processing';p.visited.push(node.id);
    const count=(p.visits[node.id]??0)+1;p.visits[node.id]=count;
    const t=toys[this.config.product];
    const recipe=node.family==='assembly'&&node.id==='assembly'?t.assembly:node.family==='paint'?t.paint:
      node.family==='sensor'?t.inspection:node.family==='package'?t.package:1;
    const durationNoise=.94+.12*sample(this.config.seed,p.id,node.id,count,'service');
    const motion=node.family==='ramp'||node.family==='spring'?solveMechanism(node.family==='ramp'?'marble':'spring',this.profile(node,m)):null;
    const seconds=node.family==='belt'?node.seconds*.56/this.config.mechanics.beltSpeed:node.seconds;
    const duration=motion?.ticks??Math.max(1,ticks(seconds*recipe*durationNoise/Math.max(.09,m.ratio*this.speed)+m.delay));
    this.operations.set(node.id,{piece:p,start:this.now,end:this.now+duration,motion,collisionSent:false,stalled:false,retry:false,reported:false});
    used.add(node.resource);
    if(motion)this.energy+=motion.inputJ;
    this.event('started',node.name+' took the workpiece.',node.id,p.id,m.event);
  }

  private settle(){
    this.progressCache=null;
    for(const [id,list] of this.activeFaults){
      const ended=list.filter(f=>f.duration!==null&&this.now>=f.at+f.duration);
      if(!ended.length)continue;
      this.activeFaults.set(id,list.filter(f=>!ended.includes(f)));
      for(const f of ended)this.event('fault ended','Temporary impairment expired.',id,null,f.event);
      this.wakeStall(id);
    }
    while(this.faultCalendar[this.faultCursor]?.at===this.now){
      const f=this.faultCalendar[this.faultCursor++]!;
      if(f.source==='stochastic'&&f.chance>(this.maintained.get(f.node)??1))continue;
      this.faultsObserved++;
      const event=this.event('fault injected',faults[f.kind].label+' introduced.',f.node);
      const old=this.activeFaults.get(f.node)??[];old.push({...f,event});this.activeFaults.set(f.node,old);
      this.probes.delete(f.node);
      // A hard or changing physical condition interrupts in-flight motion rather than allowing a stale trigger.
      for(const n of this.topology.nodes){
        if(n.id===f.node||this.mods(n).hard)this.interrupt(n.id,'Work interrupted by the changed operating condition.',event);
      }
    }
    while(this.interventionCalendar[this.actionCursor]?.at===this.now)this.waiting.push(this.interventionCalendar[this.actionCursor++]!);
    if(this.service?.end===this.now){const s=this.service;this.service=null;this.completeService(s);}
    this.beginService();
    let progress=true,passes=0;
    while(progress&&passes++<64){
      progress=this.feed();
      for(const [id,op] of this.operations){
        const m=this.mods(this.slots.get(id)!);
        if(m.hard||op.stalled)continue;
        if(!op.collisionSent&&op.motion?.collision&&this.now>=op.start+op.motion.collision){
          op.collisionSent=true;this.event('collision','Marble transferred momentum to the lever.',id,op.piece.id);
        }
        if(op.end<=this.now){
          if(op.motion?.trigger&&!op.reported){
            op.reported=true;this.event('physical trigger','The latch crossed its release angle.',id,op.piece.id);
          }
          if(this.transfer(this.slots.get(id)!,op,m))progress=true;
          else if(!op.reported&&!op.stalled){op.reported=true;this.event('blocked','The next queue has no space.',id,op.piece.id);}
        }
      }
      const used=new Set([...this.operations.entries()].filter(([,op])=>op.end>this.now&&!op.stalled).map(([id])=>this.slots.get(id)!.resource));
      for(const [id,op] of this.operations){
        if(!op.stalled||!op.retry)continue;
        const node=this.slots.get(id)!,m=this.mods(node);
        if(this.bypassed.has(op.piece.stage)||this.queues[op.piece.stage]!.length<QUEUE_LIMIT){
          this.interrupt(id,'The interrupted piece moved back to the queue.',null);
          if(!this.operations.has(id))progress=true;
        }else if(!m.hard&&!used.has(node.resource)){
          this.beginWork(node,op.piece,used,m);
          progress=true;
        }
      }
      for(let stage=this.topology.stages.length-1;stage>=0;stage--){
        const lane=this.topology.stages[stage]!,queue=this.queues[stage]!;
        if(!queue.length)continue;
        if(this.bypassed.has(stage)){
          const next=this.nextStage(stage);
          const target=this.queues[next]!;
          if(target.length<QUEUE_LIMIT){const p=queue.shift()!;p.stage=next;target.push(p);progress=true;}
          continue;
        }
        const preferred=this.preferred.get(stage);
        const candidates=preferred?[...lane.nodes].sort((a,b)=>Number(b.id===preferred)-Number(a.id===preferred)):lane.nodes;
        for(const node of candidates)if(this.start(node,stage,used,this.mods(node))) {
          if(node!==lane.nodes[0])this.event('rerouted','Alternate station took the workpiece.',node.id,this.operations.get(node.id)!.piece.id,this.mods(lane.nodes[0]!).event);
          progress=true;break;
        }
      }

    }
    const deadlocked=this.completionTick===null&&this.nextEvent(false)===Infinity;
    if(deadlocked&&!this.flaggedDeadlock){
      this.seenDeadlock=true;
      this.event('deadlock','The unfinished order has no future event. An intervention can still release it.');
    }
    this.flaggedDeadlock=deadlocked;
    this.recordPropagation();
  }
  private nextEvent(external=true){
    let next=this.service?.end??Infinity;
    if(external)next=Math.min(next,this.faultCalendar[this.faultCursor]?.at??Infinity,this.interventionCalendar[this.actionCursor]?.at??Infinity);
    for(const list of this.activeFaults.values())for(const f of list)if(f.duration!==null&&f.at+f.duration>this.now)next=Math.min(next,f.at+f.duration);
    for(const op of this.operations.values()){
      if(!op.stalled&&op.end>this.now)next=Math.min(next,op.end);
      if(!op.collisionSent&&op.motion?.collision&&op.start+op.motion.collision>this.now)next=Math.min(next,op.start+op.motion.collision);
    }
    if(this.lastFeed>this.now&&this.queues[0]!.length<QUEUE_LIMIT&&this.pieces.some(p=>p.status==='pending'))next=Math.min(next,this.lastFeed);
    return next;
  }
  private account(end:number){
    const span=end-this.now;
    if(!span)return;
    if(this.flaggedDeadlock||this.topology.stages.some((s,i)=>!s.optional&&!this.bypassed.has(i)&&s.nodes.every(n=>!this.enabled.has(n.id)||this.mods(n).hard))||
      [...this.operations.values()].some(op=>op.stalled))this.downtimeTicks+=span;
    for(const [id,op] of this.operations)if(!op.stalled&&op.end>this.now)this.energy+=this.slots.get(id)!.watts*Math.min(span,op.end-this.now)/HZ;
  }
  advance(count:number){
    if(!Number.isInteger(count)||count<0)throw new RangeError('Advance takes non-negative whole ticks.');
    const target=Math.min(this.config.horizon,this.now+count);
    let transitions=0;
    while(this.now<target&&this.completionTick===null){
      const next=Math.min(this.nextEvent(),target);
      if(next<=this.now||++transitions>16000)throw new Error('Simulation event bound exceeded.');
      this.account(next);this.now=next;this.settle();
    }
    return this.now;
  }
  run(){this.advance(this.config.horizon-this.now);return this.metrics();}
  metrics():Metrics {
    const correct=this.pieces.filter(p=>p.status==='complete').length;
    const defective=this.pieces.filter(p=>p.status==='defective').length;
    const scrap=this.pieces.filter(p=>p.status==='scrap').length;
    const unfinished=this.config.quantity-correct-defective-scrap,elapsed=this.now/HZ;
    const success=correct===this.config.quantity;
    return {correct,defective,scrap,unfinished,success,censored:unfinished>0&&this.now>=this.config.horizon,
      deadlocked:this.seenDeadlock,elapsed,completion:success?this.now/HZ:null,throughput:elapsed?correct*60/elapsed:0,
      downtime:this.downtimeTicks/HZ,availability:this.now?1-this.downtimeTicks/this.now:1,energyJ:this.energy,
      cost:this.maintenanceCost,repairs:this.maintenanceRuns,repairSeconds:this.maintenanceSeconds,
      meanRepairTime:this.maintenanceRuns?this.maintenanceSeconds/this.maintenanceRuns:null,
      defectRate:correct+defective+scrap?(defective+scrap)/(correct+defective+scrap):0,
      faultEvents:this.faultsObserved,incompleteOrders:unfinished>0?1:0};
  }

  observations():Observation[] {
    if(this.progressCache)return this.progressCache.map(o=>({...o}));
    const obstruction=new Map<number,string>();
    for(const [i,lane] of this.topology.stages.entries()){
      if(this.bypassed.has(i))continue;
      const usable=lane.nodes.filter(n=>this.enabled.has(n.id));
      if(usable.length&&usable.every(n=>this.mods(n).hard||this.operations.get(n.id)?.stalled))
        obstruction.set(i,usable[0]!.id);
    }
    const result=this.topology.nodes.map((node):Observation=>{
      const i=this.topology.stageOf[node.id]!,op=this.operations.get(node.id),m=this.mods(node);
      const queued=this.queues[i]!.length;
      const downstream=[...obstruction].find(([k])=>k>i)?.[1]??null;
      const upstream=[...obstruction].reverse().find(([k])=>k<i)?.[1]??null;
      let state:State,blockedBy:string|null=null;
      if(this.bypassed.has(i)||!this.enabled.has(node.id))state='bypassed';
      else if(this.service?.action.node===node.id&&this.service.action.kind!=='inspect')state='under repair';
      else if(m.hard||op?.stalled)state='failed';
      else if(op&&op.end<=this.now){state='blocked';blockedBy=downstream??this.topology.stages[this.nextStage(i)]?.nodes[0]?.id??null;}
      else if(m.signal!=='normal')state='degraded';
      else if(op)state='active';
      else if(queued)state='waiting';
      else if(i>0&&this.completionTick===null){state='starved';blockedBy=upstream;}
      else state='idle';
      const noise=(sample(this.config.seed,node.id,Math.floor(this.now/HZ),'tachometer')-.5)*.045;
      return {id:node.id,state,signal:m.signal,speed:m.missing>=.35?null:clamp((state==='failed'?0:m.ratio*this.speed)+noise,0,1.3),
        age:m.missing>=.35?null:m.delay,probe:this.probes.get(node.id)??null,queued,job:op?.piece.id??null,blockedBy};
    });
    this.progressCache=result;
    return result.map(o=>({...o}));
  }
  private recordPropagation(){
    if(!this.record)return;
    for(const o of this.observations()){
      const changed=this.lastStatus.get(o.id)!==o.state||(this.visualBlocks.get(o.id)??null)!==o.blockedBy;
      if(changed&&(o.state==='failed'||o.state==='blocked'||o.state==='starved'&&o.blockedBy)){
        const root=this.slots.get(o.blockedBy??o.id);
        const alternatives=this.topology.stages[this.topology.stageOf[o.id]!]!.nodes.filter(n=>n.id!==o.id&&this.enabled.has(n.id)&&!this.mods(n).hard);
        this.event('propagation',o.state+(o.blockedBy?' · dependency '+o.blockedBy:'')+
          (alternatives.length?' · available alternative '+alternatives.map(n=>n.id).join(', '):''),o.id,o.job,root?this.mods(root).event:null);
      }
      this.lastStatus.set(o.id,o.state);
      if(o.blockedBy)this.visualBlocks.set(o.id,o.blockedBy);
      else this.visualBlocks.delete(o.id);
    }
  }
  display():Display[]{
    return this.observations().map(o=>{
      const op=this.operations.get(o.id);
      if(!op)return {...o,progress:0,pose:null,mechanism:null};
      const relative=clamp(this.now-op.start,0,op.end-op.start);
      return {...o,progress:relative/(op.end-op.start),
        pose:op.motion?.poses[relative]??null,mechanism:op.motion?.kind??null};
    });
  }
}
