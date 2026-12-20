import { buildHaloDisk, DISK_EDGE } from "../prototypes/density-wave/halo.js";
import { advance, createSystem, STEP } from "../prototypes/density-wave/model.js";

const seed = Number(process.argv[2] ?? 1);
const count = Number(process.argv[3] ?? 480);
const duration = Number(process.argv[4] ?? 21);
const disk = buildHaloDisk();
const stars = disk.particles({ count, seed });
const live = createSystem(stars, 1, undefined, disk);
const frozen = createSystem(stars, 1, undefined, {
  liveFraction: 0,
  background: r => {
    const [p, a] = disk.halo.field(r), [q, b] = disk.smoothDisk(r);
    return [p+q,a+b];
  },
});

function radii(state) {
  return state.stars.map(s => Math.hypot(s.x,s.y)).sort((a,b) => a-b);
}

function mode(state) {
  const edges = [.25,.45,.65,.85,1.05];
  const sums = edges.slice(1).map(() => [0,0,0]);
  for (const { x,y } of state.stars) {
    const r = Math.hypot(x,y), theta = Math.atan2(y,x);
    const index = sums.findIndex((_,i) => r>=edges[i] && r<edges[i+1]);
    if (index < 0) continue;
    sums[index][0] += Math.cos(2*theta);
    sums[index][1] += Math.sin(2*theta);
    sums[index][2]++;
  }
  return sums.map(([x,y,n]) => ({ amplitude:n ? Math.hypot(x,y)/n : 0, phase:.5*Math.atan2(y,x), n }));
}

const start = radii(live);
const quantile = (rs,p) => rs[Math.ceil(p*count)-1];
const r90 = quantile(start,.9), r95 = quantile(start,.95);
const summarize = state => {
  const rs = radii(state);
  return { d90:Math.abs(quantile(rs,.9)/r90-1), rise95:Math.max(0,quantile(rs,.95)/r95-1),
    outer:rs.filter(r=>r>1.5*r90).length/count, mode:mode(state) };
};
const stats = { d90:0, rise95:0, outer:0 };
for (let i=0; i<=Math.round(duration/STEP); i++) {
  if (i>0) { advance(live); advance(frozen); }
  if (i%60) continue;
  const current = summarize(live);
  for (const key of Object.keys(stats)) stats[key] = Math.max(stats[key],current[key]);
  console.log(JSON.stringify({ seed,count,t:i*STEP,live:current,frozen:summarize(frozen) }));
}
console.error(JSON.stringify({seed,count,duration,diskEdge:DISK_EDGE,...stats}));
