import { buildEquilibrium } from "../prototypes/density-wave/equilibrium.js";
import { createDisk, createSystem, advance, STEP, SOFTENING } from "../prototypes/density-wave/model.js";
const mode=process.argv[2];
const finer=process.argv[3]==="fine";
const equi=mode==="published"?null:buildEquilibrium({liveFraction:Number(mode),...(finer?{radialNodes:384,angleNodes:256,gridStep:.002}:{})});
const external = equi && Array.from({length:3000},(_,i)=>equi.background(i*.004)[1]);
if(external && external.some(x=>x>1e-7))throw Error("non-inward fixed field");
function metrics(s, external, live, r0){
  let e=0,j=0,a2x=0,a2y=0,sigma=0,max=0;
  const radii=[];
  for(let i=0;i<s.length;i++){
    const a=s[i],r=Math.hypot(a.x,a.y);
    radii.push(r);max=Math.max(max,r);
    const vRad=r?(a.x*a.vx+a.y*a.vy)/r:0;
    sigma+=a.mass*vRad*vRad;
    j+=a.mass*(a.x*a.vy-a.y*a.vx);
    e+=a.mass*(.5*(a.vx*a.vx+a.vy*a.vy)+(external?.(r)[0]??0));
    const theta=Math.atan2(a.y,a.x);
    a2x+=a.mass*Math.cos(2*theta);a2y+=a.mass*Math.sin(2*theta);
    if(live)for(let k=i+1;k<s.length;k++){
      const b=s[k];
      e-=live*a.mass*b.mass/Math.sqrt((a.x-b.x)**2+(a.y-b.y)**2+SOFTENING**2);
    }
  }
  radii.sort((a,b)=>a-b);
  const rad = p=>radii[Math.ceil(p*s.length)-1];
  return {r50:rad(.5),r90:rad(.9),r95:rad(.95),r99:rad(.99),max,out:radii.filter(x=>x>1.5*r0).length/s.length,e,j,a2:Math.hypot(a2x,a2y),radialRms:Math.sqrt(sigma)};
}
const cases=finer?[[1,480]]:[[1,480],[2,480],[3,480],[1,768],[1,128]];
for(const [seed,count] of cases){
  const live=equi?.liveFraction??1;
  const state=equi?createSystem(equi.particles({seed,count,gravity:1}),1,undefined,equi):createDisk({seed,count,gravity:1});
  const field=equi?.background;
  const tMax=21;
  const dt=finer?STEP/2:STEP;
  const n=Math.round(tMax/dt);
  const sample=Math.round(.25/dt);
  const r0=metrics(state.stars,field,live,1).r90;
  for(let i=0;i<=n;i++){
    if(i%sample===0)console.log(JSON.stringify({mode,seed,count,dt,t:i*dt,...metrics(state.stars,field,live,r0)}));
    if(i===n)break;
    advance(state,dt);
  }
}
