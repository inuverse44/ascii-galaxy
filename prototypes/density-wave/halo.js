import { TAU } from "./model.js";
import { buildSmoothDisk, generator } from "./equilibrium.js";
import { createPolarMesh, MESH_MODES, MESH_SOFTENING } from "./polar-mesh.js";

export const HALO_CORE = .90;
export const DISK_EDGE = 1.80;
export const HALO_MASS_AT_EDGE = 2.5;
export const SPIRAL_DISK_EDGE = 2.0;
export const SPIRAL_HALO_CORE = 0.75;
export const SPIRAL_HALO_MASS = 0.80;
export const SPIRAL_BULGE_MASS = 0.50;
export const SPIRAL_BULGE_SCALE = 0.16;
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

function gaussian(rand) {
  const u = Math.max(1e-12, 1 - rand());
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(TAU * rand());
}

/**
 * Cold, rotation-supported self-gravitating stellar disk in a rigid Burkert dark matter halo
 * plus compact central bulge, evolved with a multi-harmonic polar Fourier mesh (m = 0, 2, 3, 4).
 * Uses a Zang-like 4th-power inner cutout and Jeans asymmetric-drift equilibrium so Toomre Q ~ 1.22
 * and X_2 ~ 1.7-2.3 across the active disk, enabling grand-design two-arm spirals to emerge from
 * self-gravity without imposing any spiral potential or bar collapse.
 */
export function buildSpiralDisk({
  rIn = 0.46,
  rEdge = SPIRAL_DISK_EDGE,
  halo = buildBurkertHalo({ core: SPIRAL_HALO_CORE, massAtEdge: SPIRAL_HALO_MASS }),
  bulgeMass = SPIRAL_BULGE_MASS,
  bulgeScale = SPIRAL_BULGE_SCALE,
  bulgeStarFraction = 0.08,
  targetQ = 1.22,
  qInnerBoost = 2.0,
  qInnerScale = 0.44,
  softening = MESH_SOFTENING,
  modes = MESH_MODES,
  meshNr = 64,
  meshRadius = 3.6,
} = {}) {
  const bulgeField = r => {
    if (bulgeMass <= 0) return [0, 0];
    const d = Math.hypot(r, bulgeScale);
    return [-bulgeMass / d, (-bulgeMass * r) / (d * d * d)];
  };
  const background = r => {
    const [hp, ha] = halo.field(r);
    const [bp, ba] = bulgeField(r);
    return [hp + bp, ha + ba];
  };

  const rawDisk = r => {
    if (r >= rEdge) return 0;
    const u = r / rIn;
    const u4 = u * u * u * u;
    const inner = u4 / (1 + u4);
    const outer = (1 - (r / rEdge) ** 2) ** 2;
    return (inner * outer) / Math.hypot(r, 0.12);
  };
  const rawBulge = r => (r >= rEdge ? 0 : Math.exp(-((r / 0.24) ** 2)));

  const bins = 4096;
  const drTab = rEdge / bins;
  const cdfDisk = new Float64Array(bins + 1);
  const cdfBulge = new Float64Array(bins + 1);
  for (let i = 0; i < bins; i++) {
    const r = (i + 0.5) * drTab;
    cdfDisk[i + 1] = cdfDisk[i] + r * rawDisk(r) * drTab;
    cdfBulge[i + 1] = cdfBulge[i] + r * rawBulge(r) * drTab;
  }
  const normDisk = cdfDisk[bins];
  const normBulge = cdfBulge[bins];
  const diskFraction = 1 - bulgeStarFraction;
  const surfaceDensity = r => (diskFraction * rawDisk(r)) / (TAU * normDisk);

  const makeInverse = (cdf, norm) => u => {
    const target = norm * u;
    let lo = 0;
    let hi = bins;
    while (hi - lo > 1) {
      const mid = (lo + hi) >>> 1;
      if (cdf[mid] <= target) lo = mid;
      else hi = mid;
    }
    return drTab * (lo + (target - cdf[lo]) / Math.max(1e-18, cdf[hi] - cdf[lo]));
  };
  const invDisk = makeInverse(cdfDisk, normDisk);
  const invBulge = makeInverse(cdfBulge, normBulge);

  const mesh = createPolarMesh({ nr: meshNr, rMax: meshRadius, modes, softening });
  const ringMass = new Float64Array(mesh.nr);
  const smoothSamples = 2048;
  const depositSmooth = (invFn, fraction) => {
    for (let i = 0; i < smoothSamples; i++) {
      const r = invFn((i + 0.5) / smoothSamples);
      const z = r / mesh.dr;
      const idx = Math.min(mesh.nr - 2, Math.floor(z));
      const t = z - idx;
      ringMass[idx] += (fraction * (1 - t)) / smoothSamples;
      ringMass[idx + 1] += (fraction * t) / smoothSamples;
    }
  };
  depositSmooth(invDisk, diskFraction);
  if (bulgeStarFraction > 0) depositSmooth(invBulge, bulgeStarFraction);

  const smoothAr = new Float64Array(mesh.nr);
  const smoothPhi = new Float64Array(mesh.nr);
  const K0 = mesh.K.get(0);
  const D0 = mesh.D.get(0);
  for (let i = 0; i < mesh.nr; i++) {
    let a = 0;
    let p = 0;
    for (let j = 0; j < mesh.nr; j++) {
      a += D0[i * mesh.nr + j] * ringMass[j];
      p -= K0[i * mesh.nr + j] * ringMass[j];
    }
    smoothAr[i] = a;
    smoothPhi[i] = p;
  }

  const smoothDisk = r => {
    const z = r / mesh.dr;
    if (z >= mesh.nr - 1) {
      const d = Math.hypot(r, softening);
      return [-1 / d, -r / (d * d * d)];
    }
    const idx = Math.floor(z);
    const t = z - idx;
    return [
      (1 - t) * smoothPhi[idx] + t * smoothPhi[idx + 1],
      (1 - t) * smoothAr[idx] + t * smoothAr[idx + 1],
    ];
  };
  const totalAccel = r => smoothDisk(r)[1] + background(r)[1];
  const totalPotential = r => smoothDisk(r)[0] + background(r)[0];

  const drDiff = 0.002;
  function kinematics(r) {
    const rc = Math.max(r, 0.01);
    const a = Math.max(0, -totalAccel(rc));
    const vc = Math.sqrt(rc * a);
    const omega = vc / rc;
    const rHi = rc + drDiff;
    const rLo = Math.max(0.004, rc - drDiff);
    const dadr = (-totalAccel(rHi) - (-totalAccel(rLo))) / (rHi - rLo);
    const kappa = Math.sqrt(Math.max(1e-4, dadr + (3 * a) / rc));
    const sigma = surfaceDensity(rc);
    const Q = targetQ + qInnerBoost * Math.exp(-((rc / qInnerScale) ** 2));
    const sigR = Math.min((Q * 3.36 * sigma) / kappa, 0.30 * vc);
    const sigPhi = sigR * Math.min(1.0, kappa / (2 * Math.max(omega, 1e-4)));
    return { vc, omega, kappa, sigma, Q, sigR, sigPhi };
  }

  function meanVt(r) {
    const k0 = kinematics(r);
    const rc = Math.max(r, 0.02);
    const rHi = Math.min(rEdge * 0.96, rc + 0.01);
    const rLo = Math.max(0.01, rc - 0.01);
    const kHi = kinematics(rHi);
    const kLo = kinematics(rLo);
    const pHi = Math.max(1e-12, kHi.sigma * kHi.sigR * kHi.sigR);
    const pLo = Math.max(1e-12, kLo.sigma * kLo.sigR * kLo.sigR);
    const dlnP_dlnr = Math.max(-4, Math.min(4, (rc / (rHi - rLo)) * Math.log(pHi / pLo)));
    const drift = k0.sigR * k0.sigR * (1 - (k0.sigPhi / Math.max(1e-6, k0.sigR)) ** 2 + dlnP_dlnr);
    return Math.sqrt(Math.max(0.35 * k0.vc * k0.vc, k0.vc * k0.vc + drift));
  }

  function particles({ count, seed, gravity = 1 }) {
    const rand = generator(seed);
    const speedScale = Math.sqrt(gravity || 1);
    const nBulge = Math.min(count - 1, Math.round(count * bulgeStarFraction));
    const nDisk = count - nBulge;
    const stars = [];

    for (let i = 0; i < nDisk; i++) {
      const r = invDisk((i + rand()) / nDisk);
      const phi = rand() * TAU;
      const k = kinematics(r);
      const vtMean = meanVt(r);
      const vr = speedScale * k.sigR * gaussian(rand);
      const vt = speedScale * Math.max(0.15 * k.vc, vtMean + k.sigPhi * gaussian(rand));
      const c = Math.cos(phi);
      const s = Math.sin(phi);
      stars.push({ x: r * c, y: r * s, vx: vr * c - vt * s, vy: vr * s + vt * c, mass: 1 / count, glint: null });
    }
    for (let i = 0; i < nBulge; i++) {
      const r = invBulge((i + rand()) / nBulge);
      const phi = rand() * TAU;
      const k = kinematics(r);
      const sigB = 0.55 * k.vc + 0.12;
      const vr = speedScale * sigB * gaussian(rand);
      const vt = speedScale * Math.max(0.05 * k.vc, 0.45 * k.vc + sigB * gaussian(rand));
      const c = Math.cos(phi);
      const s = Math.sin(phi);
      stars.push({ x: r * c, y: r * s, vx: vr * c - vt * s, vy: vr * s + vt * c, mass: 1 / count, glint: null });
    }
    return stars;
  }

  const forceSolver = state => {
    mesh.computeForces(state.stars, {
      gravity: state.gravity,
      liveFraction: state.liveFraction,
      background: state.background,
    });
  };

  return {
    background,
    liveFraction: 1,
    forceSolver,
    mesh,
    particles,
    halo,
    smoothDisk,
    totalAccel,
    totalPotential,
    kinematics,
    surfaceDensity,
    rEdge,
  };
}
