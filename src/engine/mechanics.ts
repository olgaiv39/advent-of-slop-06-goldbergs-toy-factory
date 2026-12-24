export const HZ=120;
export const DT=1/HZ;
export const ticks=(seconds:number)=>Math.round(seconds*HZ);
export const clamp=(n:number,lo:number,hi:number)=>Math.max(lo,Math.min(hi,n));
export type MechanicalSettings = {gravity:number;slope:number;rolling:number;restitution:number;spring:number;beltSpeed:number};
export const nominalMechanics:MechanicalSettings={gravity:9.81,slope:.34,rolling:.018,restitution:.28,spring:1.75,beltSpeed:.56};
export type Profile = MechanicalSettings & {weight:number; obstruction:number; springFactor:number};
export type Pose={travel:number;speed:number;spin:number;angle:number;omega:number};
export type Motion={kind:'marble'|'spring';ticks:number;collision:number|null;trigger:boolean;inputJ:number;poses:Pose[]};
export const rig={length:.82,mass:.062,radius:.022,leverArm:.091,inertia:.00042,travelLimit:.62,triggerAngle:.18} as const;

// Constrained, single normal impulse, between one translating mass and one rotating hinge.
export function impact(speed:number,omega:number,restitution:number){
  const {mass:m,leverArm:r,inertia:I}=rig;
  const closing=speed-r*omega;
  const impulse=closing>0?(1+restitution)*closing/(1/m+r*r/I):0;
  return {speed:speed-impulse/m,omega:omega+impulse*r/I,impulse};
}
function integrate(kind:Motion['kind'],p:Profile):Motion {
  const {length,mass,radius,inertia,travelLimit,triggerAngle}=rig;
  let travel=0,speed=0,spin=0,angle=0,omega=0,collision:number|null=null,trigger=false;
  const poses:Pose[]=[{travel,speed,spin,angle,omega}];
  const springK=p.spring*p.springFactor;
  // Spring charging is explicit external work. Gravity supplies ramp potential.
  const inputJ=kind==='marble'?mass*p.gravity*length*Math.sin(p.slope):.5*springK*.37**2;
  for(let i=1;i<=ticks(kind==='marble'?5:2);i++){
    if(kind==='marble'&&collision===null){
      const a=p.gravity*(Math.sin(p.slope)-p.rolling*Math.cos(p.slope))/1.4;
      speed=Math.max(0,speed+a*DT);
      const next=travel+speed*DT;
      const stop=length*clamp(p.obstruction,0,1);
      const moved=Math.max(0,Math.min(stop,next)-travel);
      travel+=moved;spin+=moved/radius;
      if(next>=stop&&speed>0){
        if(p.obstruction<1){speed=0;poses.push({travel,speed,spin,angle,omega});break;}
        const transferred=impact(speed,omega,p.restitution);collision=i;
        // The marble enters a catch tray following recoil. The latch keeps the angular energy.
        speed=transferred.speed;omega=transferred.omega;
      }
    } else {
      const restoring=kind==='marble'?.031+(.8-p.weight)*.051+.16*angle:springK*(angle-.37)+.19;
      const damping=kind==='marble'?.00195:.014;
      // Use a rational implicit damping term so very large damping cannot reverse velocity.
      omega=(omega-restoring/inertia*DT)/(1+damping/inertia*DT);
      angle+=omega*DT;
      if(angle<0||angle>travelLimit){angle=clamp(angle,0,travelLimit);omega=0;}
      if(angle>=triggerAngle)trigger=true;
    }
    poses.push({travel,speed,spin,angle,omega});
    if(trigger)break;
  }
  return {kind,ticks:poses.length-1,collision,trigger,inputJ,poses};
}
const cache=new Map<string,Motion>();
export function solveMechanism(kind:Motion['kind'],p:Profile) {
  const key=[kind,p.gravity,p.slope,p.rolling,p.restitution,p.spring,p.weight,p.obstruction,p.springFactor].join('/');
  let value=cache.get(key);
  if(!value){value=integrate(kind,p);if(cache.size>=80)cache.delete(cache.keys().next().value!);cache.set(key,value);}
  return value;
}
