// Reproduces two-arm spiral emergence measurements (live polar-mesh self-gravity vs frozen
// axisymmetric control) for the published browser disk.
// Usage: node scripts/spiral-bench.mjs [count=2400] [duration=28] [seeds=1,7,19]
import { buildSpiralDisk } from "../prototypes/density-wave/halo.js";
import { advance, createSystem } from "../prototypes/density-wave/model.js";

const count = Number(process.argv[2] ?? 2400);
const duration = Number(process.argv[3] ?? 28);
const seeds = (process.argv[4] ?? "1,7,19").split(",").map(Number);

const disk = buildSpiralDisk();
const dt = 1 / 60;
const sampleEvery = 30; // 0.5 simulation time units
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
  const winLen = 9; // 4.0 simulation time units at 0.5 spacing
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
  let peakA2 = 0;
  let peakA3 = 0;
  const totalSteps = Math.round(duration / dt);
  for (let step = 0; step <= totalSteps; step++) {
    if (step > 0) advance(state, dt);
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
  return { peakA2, peakA3, passingWindows: windows.length, best };
}

for (const seed of seeds) {
  const stars = disk.particles({ count, seed, gravity: 1 });
  const live = runOne(stars, true);
  const frozen = runOne(stars, false);
  console.log(JSON.stringify({ seed, count, duration, live, frozen }));
}
