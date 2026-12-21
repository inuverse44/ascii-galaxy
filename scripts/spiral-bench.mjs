import { phaseMix, sampleGroove } from "./orbit-phase.mjs";
import { parseArgs } from "node:util";
import { buildSpiralDisk, buildBurkertHalo, SPIRAL_HALO_CORE } from "../prototypes/density-wave/halo.js";
import { advance, createSystem } from "../prototypes/density-wave/model.js";

const { values, positionals } = parseArgs({
  allowPositionals: true,
  options: {
    "steps-per-unit": { type: "string", default: "60" },
    modes: { type: "string" },
    "halo-mass": { type: "string" },
    q: { type: "string" },
    softening: { type: "string" },
    "live-only": { type: "boolean" },
    "mesh-nr": { type: "string" },
    "mesh-radius": { type: "string" },
    "phase-mix": { type: "boolean" },
    "phase-seed": { type: "string" },
    "groove-depth": { type: "string" },
    "groove-center": { type: "string" },
    "groove-width": { type: "string" },
    "orbit-cap": { type: "string" },
  },
});

function positive(value, name, integer = false) {
  const n = Number(value);
  if (!Number.isFinite(n) || n <= 0 || (integer && !Number.isInteger(n))) {
    throw new Error(`Invalid ${name}: ${value}`);
  }
  return n;
}

const count = positive(positionals[0] ?? 2400, "count", true);
const duration = positive(positionals[1] ?? 28, "duration");
const seeds = (positionals[2] ?? "1,7,19").split(",").map(s => positive(s, "seed", true));
const stepsPerUnit = positive(values["steps-per-unit"], "steps-per-unit", true);
if (stepsPerUnit % 4 !== 0 || duration * stepsPerUnit % 1 !== 0) {
  throw new Error("steps-per-unit must be divisible by four and duration must end on a step");
}
const modes = values.modes?.split(",").map(Number);
if (modes && (!modes.includes(0) || new Set(modes).size !== modes.length ||
    modes.some(m => !Number.isInteger(m) || m < 0 || m > 4))) {
  throw new Error("modes must be distinct integers between 0 and 4, including 0");
}
const config = {
  ...(modes && { modes }),
  ...(values["halo-mass"] && { halo: buildBurkertHalo({
    core: SPIRAL_HALO_CORE,
    massAtEdge: positive(values["halo-mass"], "halo-mass"),
  }) }),
  ...(values.q && { targetQ: positive(values.q, "q") }),
  ...(values.softening && { softening: positive(values.softening, "softening") }),
  ...(values["mesh-nr"] && { meshNr: positive(values["mesh-nr"], "mesh-nr", true) }),
  ...(values["mesh-radius"] && { meshRadius: positive(values["mesh-radius"], "mesh-radius") }),
};
if ((config.meshNr ?? 64) < 2 || (config.meshRadius ?? 3.6) <= 2) {
  throw new Error("Mesh must have at least two radial nodes and cover the initial disk");
}
const disk = buildSpiralDisk(config);
const dt = 1 / stepsPerUnit;
const sampleEvery = stepsPerUnit / 2;
const retentionEvery = stepsPerUnit / 4;
const edges = [0.45, 0.72, 0.99, 1.26, 1.53];

function wrapHalfPi(d) {
  while (d > Math.PI / 2) d -= Math.PI;
  while (d < -Math.PI / 2) d += Math.PI;
  return d;
}

function measureRings(stars) {
  return [0, 1, 2, 3].map(b => {
    const r0 = edges[b];
    const r1 = edges[b + 1];
    let n = 0;
    let c2 = 0;
    let s2 = 0;
    let c3 = 0;
    let s3 = 0;
    for (const p of stars) {
      const r = Math.hypot(p.x, p.y);
      if (r < r0 || r >= r1) continue;
      n++;
      const th = Math.atan2(p.y, p.x);
      c2 += Math.cos(2 * th);
      s2 += Math.sin(2 * th);
      c3 += Math.cos(3 * th);
      s3 += Math.sin(3 * th);
    }
    return {
      a2: n ? Math.hypot(c2, s2) / n : 0,
      p2: 0.5 * Math.atan2(s2, c2),
      a3: n ? Math.hypot(c3, s3) / n : 0,
    };
  });
}

function findCoherenceWindows(history) {
  const winLen = 9;
  const passing = [];
  for (let start = 0; start <= history.length - winLen; start++) {
    const slice = history.slice(start, start + winLen);
    let minA2 = Infinity;
    let sumA2 = 0;
    let sumA3 = 0;
    let trailingCount = 0;
    for (const snap of slice) {
      for (const r of snap.rings) {
        if (r.a2 < minA2) minA2 = r.a2;
        sumA2 += r.a2;
        sumA3 += r.a3;
      }
      const d01 = wrapHalfPi(snap.rings[1].p2 - snap.rings[0].p2);
      const d12 = wrapHalfPi(snap.rings[2].p2 - snap.rings[1].p2);
      const d23 = wrapHalfPi(snap.rings[3].p2 - snap.rings[2].p2);
      if (d01 < -0.04 && d12 < -0.04 && d23 < -0.04 && d01 + d12 + d23 < -0.35) trailingCount++;
    }
    const meanA2 = sumA2 / (winLen * 4);
    const meanA3 = sumA3 / (winLen * 4);
    if (minA2 < 0.08 || meanA2 < 0.14 || meanA2 <= meanA3 * 1.3 || trailingCount < 6) continue;

    const omegas = [];
    for (let ring = 0; ring < 4; ring++) {
      const unwrapped = [slice[0].rings[ring].p2];
      for (let k = 1; k < winLen; k++) {
        unwrapped.push(unwrapped[k - 1] + wrapHalfPi(slice[k].rings[ring].p2 - slice[k - 1].rings[ring].p2));
      }
      omegas.push((unwrapped[winLen - 1] - unwrapped[0]) / (slice[winLen - 1].t - slice[0].t));
    }
    const avgOm = omegas.reduce((a, b) => a + b, 0) / 4;
    const spread = Math.max(...omegas) - Math.min(...omegas);
    if (avgOm > 0.1 && spread < 0.35 * avgOm) {
      passing.push({ t0: slice[0].t, t1: slice[winLen - 1].t, meanA2, meanA3, avgOm, spread });
    }
  }
  return passing;
}

function radialMetrics(stars, originalAngularMomenta, initialR90 = Infinity) {
  const radii = stars.map(p => Math.hypot(p.x, p.y)).sort((a, b) => a - b);
  const quantile = q => radii[Math.ceil(q * stars.length) - 1];
  let angularMomentum = 0;
  let angularMomentumExchange = 0;
  let radialVelocitySquared = 0;
  for (const [i, p] of stars.entries()) {
    const r = Math.hypot(p.x, p.y);
    const l = p.x * p.vy - p.y * p.vx;
    angularMomentum += p.mass * l;
    angularMomentumExchange += p.mass * (l - originalAngularMomenta[i]) ** 2;
    if (r > 0) radialVelocitySquared += p.mass * ((p.x * p.vx + p.y * p.vy) / r) ** 2;
  }
  return {
    r90: quantile(0.9),
    r95: quantile(0.95),
    outerFraction: radii.filter(r => r > 1.5 * initialR90).length / stars.length,
    outsideMesh: radii.filter(r => r >= disk.mesh.rMax).length,
    angularMomentum,
    rmsAngularMomentumExchange: Math.sqrt(angularMomentumExchange),
    radialRms: Math.sqrt(radialVelocitySquared),
  };
}

function meshEnergy(stars, live) {
  const { nr, dr, K, modes } = disk.mesh;
  const coefficients = modes.map(() => [new Float64Array(nr), new Float64Array(nr)]);
  let energy = 0;
  for (const p of stars) {
    const r = Math.hypot(p.x, p.y);
    const z = r / dr;
    const i = Math.floor(z);
    const t = z - i;
    if (i >= nr - 1) return null;
    energy += p.mass * ((p.vx * p.vx + p.vy * p.vy) / 2 +
      (live ? disk.background(r)[0] : disk.totalPotential(r)));
    if (!live) continue;
    const phi = Math.atan2(p.y, p.x);
    for (const [k, m] of modes.entries()) {
      const [re, im] = coefficients[k];
      const c = p.mass * Math.cos(m * phi);
      const s = p.mass * Math.sin(m * phi);
      re[i] += (1 - t) * c;
      re[i + 1] += t * c;
      im[i] += (1 - t) * s;
      im[i + 1] += t * s;
    }
  }
  if (live) for (const [k, m] of modes.entries()) {
    const [re, im] = coefficients[k];
    const kernel = K.get(m);
    const factor = m === 0 ? 1 : 2;
    for (let i = 0; i < nr; i++) for (let j = 0; j < nr; j++) {
      energy -= 0.5 * factor * kernel[i * nr + j] * (re[i] * re[j] + im[i] * im[j]);
    }
  }
  return energy;
}

function runOne(stars, live) {
  const state = createSystem(
    stars,
    1,
    disk.mesh.softening,
    live
      ? disk
      : {
          liveFraction: 0,
          background: r => [disk.totalPotential(r), disk.totalAccel(r)],
          forceSolver: disk.forceSolver,
        },
  );
  const history = [];
  const originalAngularMomenta = state.stars.map(p => p.x * p.vy - p.y * p.vx);
  const initial = radialMetrics(state.stars, originalAngularMomenta);
  const initialEnergy = meshEnergy(state.stars, live);
  const retention = {
    maxR90Excursion: 0,
    maxR95Growth: 0,
    maxOuterFraction: 0,
    maxOutsideMesh: 0,
    maxRelativeAngularMomentumDrift: 0,
    maxRmsAngularMomentumExchange: 0,
    maxRadialRms: 0,
    maxRelativeMeshEnergyDriftBeforeSampledExit: null,
    energySamples: 0,
    firstSampledMeshExit: null,
  };
  let peakA2 = 0;
  let peakA3 = 0;
  const totalSteps = Math.round(duration / dt);
  for (let step = 0; step <= totalSteps; step++) {
    if (step > 0) advance(state, dt);
    if (step % retentionEvery === 0 || step === totalSteps) {
      const m = radialMetrics(state.stars, originalAngularMomenta, initial.r90);
      retention.maxR90Excursion = Math.max(retention.maxR90Excursion, Math.abs(m.r90 / initial.r90 - 1));
      retention.maxR95Growth = Math.max(retention.maxR95Growth, m.r95 / initial.r95 - 1);
      retention.maxOuterFraction = Math.max(retention.maxOuterFraction, m.outerFraction);
      retention.maxOutsideMesh = Math.max(retention.maxOutsideMesh, m.outsideMesh);
      retention.maxRelativeAngularMomentumDrift = Math.max(retention.maxRelativeAngularMomentumDrift,
        Math.abs(m.angularMomentum / initial.angularMomentum - 1));
      retention.maxRmsAngularMomentumExchange = Math.max(retention.maxRmsAngularMomentumExchange, m.rmsAngularMomentumExchange);
      retention.maxRadialRms = Math.max(retention.maxRadialRms, m.radialRms);
      if (m.outsideMesh && retention.firstSampledMeshExit === null) {
        retention.firstSampledMeshExit = step * dt;
      }
      if (retention.firstSampledMeshExit === null && initialEnergy) {
        const energy = meshEnergy(state.stars, live);
        if (energy !== null) {
          retention.maxRelativeMeshEnergyDriftBeforeSampledExit = Math.max(
            retention.maxRelativeMeshEnergyDriftBeforeSampledExit ?? 0,
            Math.abs(energy / initialEnergy - 1));
          retention.energySamples++;
        }
      }
    }
    if (step % sampleEvery === 0) {
      const rings = measureRings(state.stars);
      history.push({ t: step * dt, rings });
      const mA2 = rings.reduce((a, b) => a + b.a2, 0) / 4;
      const mA3 = rings.reduce((a, b) => a + b.a3, 0) / 4;
      peakA2 = Math.max(peakA2, mA2);
      peakA3 = Math.max(peakA3, mA3);
    }
  }
  const windows = findCoherenceWindows(history);
  const best = [...windows].sort((a, b) => b.meanA2 - a.meanA2)[0] ?? null;
  return { peakA2, peakA3, passingWindows: windows.length, best, initial, retention };
}

for (const seed of seeds) {
  const phaseSeed = positive(values["phase-seed"] ?? seed + 312847, "phase-seed", true);
  const groove = values["groove-depth"] === undefined ? null : {
    depth: Number(values["groove-depth"]),
    center: positive(values["groove-center"] ?? 1, "groove-center"),
    width: positive(values["groove-width"] ?? .1, "groove-width"),
    orbitCap: values["orbit-cap"] === undefined ? Infinity : positive(values["orbit-cap"], "orbit-cap"),
  };
  if (!groove && (values["groove-center"] || values["groove-width"] || values["orbit-cap"])) {
    throw new Error("Groove parameters require --groove-depth");
  }
  if (groove?.orbitCap <= disk.rEdge) throw new Error("orbit-cap must be outside the initial disk");
  const original = groove ? sampleGroove(disk, {count, seed, ...groove}) : disk.particles({ count, seed, gravity: 1 });
  const phase = values["phase-mix"] ? phaseMix(original, disk, phaseSeed) : null;
  const stars = phase?.mixed ?? original;
  const live = runOne(stars, true);
  const frozen = values["live-only"] ? null : runOne(stars, false);
  const initialUnbound = stars.filter(p => (p.vx * p.vx + p.vy * p.vy) / 2 +
    disk.totalPotential(Math.hypot(p.x, p.y)) >= 0).length;
  console.log(JSON.stringify({
    seed, count, duration, dt, modes: disk.mesh.modes,
    ...(phase && {phase: {seed:phaseSeed, unbound:phase.unbound, maxDE:phase.maxDE, maxDL:phase.maxDL, maxApocenter:phase.maxApocenter}}),
    ...(groove && {groove: {...groove, orbitCap:Number.isFinite(groove.orbitCap) ? groove.orbitCap : null}}),
    haloMassAtEdge: disk.halo.massAtEdge, targetQ: config.targetQ ?? 1.22,
    softening: disk.mesh.softening, meshNr: disk.mesh.nr, meshRadius: disk.mesh.rMax,
    initialUnbound, live, frozen,
  }));
}
