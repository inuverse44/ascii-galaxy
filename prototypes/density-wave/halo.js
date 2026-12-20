import { TAU } from "./model.js";
import { buildSmoothDisk, generator } from "./equilibrium.js";

export const HALO_CORE = .90;
export const DISK_EDGE = 1.80;
export const HALO_MASS_AT_EDGE = 2.5;
const SURFACE_POWER = 4;

function burkertMass(x) {
  return x < .001
    ? (2/3)*x**3*(1-.75*x)
    : Math.log1p(x) + .5*Math.log1p(x*x) - Math.atan(x);
}

export function buildBurkertHalo({ core = HALO_CORE, massAtEdge = HALO_MASS_AT_EDGE } = {}) {
  const massScale = massAtEdge / burkertMass(DISK_EDGE/core);
  const shape = x => 1 / ((1+x)*(1+x*x));
  const density = r => massScale / (2*Math.PI*core**3) * shape(r/core);
  const mass = r => massScale * burkertMass(r/core);
  function field(r) {
    const x = r/core;
    const tail = Math.atan2(1,x) + Math.log1p(x) - .5*Math.log1p(x*x);
    const m = mass(r);
    return [-(r > 0 ? m/r : 0) - massScale/core*tail, r > 0 ? -m/r**2 : 0];
  }
  function column(r) {
    const intervals = 64;
    let integral = 0;
    for (let i = 0; i < intervals; i++) {
      const t = (Math.PI/2)*i/intervals;
      const z = core*Math.tan(t);
      integral += (i === 0 ? 1 : i % 2 ? 4 : 2) * density(Math.hypot(r,z))/Math.cos(t)**2;
    }
    return 2*core*(Math.PI/2)/intervals/3*integral;
  }
  return { core, massAtEdge, density, mass, field, column };
}

export function buildHaloDisk({ halo = buildBurkertHalo() } = {}) {
  const inv = u => DISK_EDGE*Math.sqrt(-Math.expm1(Math.log1p(-u)/(SURFACE_POWER+1)));
  const smoothDisk = buildSmoothDisk(inv, { radialNodes: 512 });
  const totalPotential = r => smoothDisk(r)[0] + halo.field(r)[0];

  function particles({ count, seed, gravity = 1 }) {
    const rand = generator(seed);
    return Array.from({ length: count }, (_, i) => {
      const r = inv((i+rand())/count), phi = rand()*TAU;
      const escapeRadius = DISK_EDGE*Math.sqrt(1-(1-(r/DISK_EDGE)**2)*rand()**(1/SURFACE_POWER));
      const speed = Math.sqrt(2*(gravity || 1)*Math.max(0,totalPotential(escapeRadius)-totalPotential(r)));
      const theta = Math.PI*rand();
      const x = Math.cos(phi), y = Math.sin(phi);
      const vr = speed*Math.cos(theta), vt = speed*Math.sin(theta);
      return { x:r*x, y:r*y, vx:vr*x-vt*y, vy:vr*y+vt*x, mass:1/count, glint:null };
    });
  }
  return { background: halo.field, liveFraction: 1, particles, inv, halo, smoothDisk, totalPotential };
}
