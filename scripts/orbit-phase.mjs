export function forceConsistentPotential(disk) {
  const { nr, dr, rMax, softening } = disk.mesh;
  const acceleration = Array.from({ length: nr }, (_, i) => disk.smoothDisk(i * dr)[1]);
  const phi = new Float64Array(nr);
  phi[nr - 1] = -1 / Math.hypot(rMax, softening);
  for (let i = nr - 2; i >= 0; i--) {
    phi[i] = phi[i + 1] + 0.5 * (acceleration[i] + acceleration[i + 1]) * dr;
  }

  return r => {
    if (r >= rMax) return -1 / Math.hypot(r, softening) + disk.background(r)[0];
    const i = Math.floor(r / dr);
    const h = r - i * dr;
    return phi[i] - acceleration[i] * h -
      0.5 * (acceleration[i + 1] - acceleration[i]) * h * h / dr + disk.background(r)[0];
  };
}

function seededRandom(seed) {
  let state = seed >>> 0;
  return () => ((state = (Math.imul(state, 1664525) + 1013904223) >>> 0) / 2 ** 32);
}

function turningPoint(f, lo, hi, inner) {
  for (let i = 0; i < 55; i++) {
    const mid = 0.5 * (lo + hi);
    if ((f(mid) > 0) === inner) lo = mid;
    else hi = mid;
  }
  return 0.5 * (lo + hi);
}

export function phaseMix(stars, disk, seed) {
  const potential = forceConsistentPotential(disk);
  const random = seededRandom(seed);
  let unbound = 0;
  let maxDE = 0;
  let maxDL = 0;
  let maxApocenter = 0;
  const mixed = stars.map(p => {
    const r = Math.hypot(p.x, p.y);
    if (!(r > 0) || !Number.isFinite(r)) throw new Error("Orbit sampling requires a finite positive radius");
    const L = p.x * p.vy - p.y * p.vx;
    const E = 0.5 * (p.vx * p.vx + p.vy * p.vy) + potential(r);
    if (!Number.isFinite(E) || !Number.isFinite(L)) throw new Error("Nonfinite orbit integrals");
    if (E >= 0) {
      unbound++;
      return { ...p };
    }
    const f = x => potential(x) + 0.5 * (L / x) ** 2 - E;
    let lo = r;
    let hi = r;
    for (let i = 0; i < 100 && f(lo) <= 0; i++) lo *= 0.5;
    for (let i = 0; i < 100 && f(hi) <= 0; i++) hi *= 1.5;
    if (!(f(lo) >= 0 && f(hi) >= 0 && f(r) <= 1e-12)) throw new Error("Could not bracket radial turning points");
    const rp = turningPoint(f, lo, r, true);
    const ra = turningPoint(f, r, hi, false);
    maxApocenter = Math.max(maxApocenter, ra);
    if (ra - rp < 1e-10) return { ...p };

    const mid = 0.5 * (rp + ra);
    const amp = 0.5 * (ra - rp);
    const n = 512;
    const cdf = new Float64Array(n + 1);
    for (let j = 0; j < n; j++) {
      const theta = Math.PI * (j + 0.5) / n;
      const rr = mid - amp * Math.cos(theta);
      cdf[j + 1] = cdf[j] + amp * Math.sin(theta) / Math.sqrt(Math.max(1e-30, -2 * f(rr)));
    }
    const u = random() * cdf[n];
    let j = 0;
    let k = n;
    while (k - j > 1) {
      const m = (j + k) >> 1;
      if (cdf[m] <= u) j = m;
      else k = m;
    }
    const theta = Math.PI / n * (j + (u - cdf[j]) / (cdf[j + 1] - cdf[j]));
    const rr = mid - amp * Math.cos(theta);
    const vr = (random() < 0.5 ? -1 : 1) * Math.sqrt(Math.max(0, -2 * f(rr)));
    const vt = L / rr;
    const c = p.x / r;
    const s = p.y / r;
    const q = { ...p, x: rr * c, y: rr * s, vx: vr * c - vt * s, vy: vr * s + vt * c };
    maxDE = Math.max(maxDE, Math.abs(0.5 * (q.vx * q.vx + q.vy * q.vy) + potential(rr) - E));
    maxDL = Math.max(maxDL, Math.abs(q.x * q.vy - q.y * q.vx - L));
    return q;
  });
  return { mixed, unbound, maxDE, maxDL, maxApocenter };
}

export function sampleGroove(disk, { count, seed, depth, center = 1, width = 0.1, orbitCap = Infinity }) {
  if (!Number.isInteger(count) || count < 2 || !Number.isFinite(depth) || depth < 0 || depth > 1 ||
      !Number.isFinite(center) || !Number.isFinite(width) || width <= 0 || !(orbitCap > 0)) {
    throw new Error("Invalid angular momentum sampling parameters");
  }
  const pool = disk.particles({ count: count * 4, seed, gravity: 1 });
  const bulgeN = Math.round(0.08 * count);
  const split = pool.length - Math.round(0.08 * pool.length);
  const rnd = seededRandom(seed + 443321);
  const potential = forceConsistentPotential(disk);
  const allowed = p => {
    if (!Number.isFinite(orbitCap)) return true;
    const r = Math.hypot(p.x, p.y);
    const l = p.x * p.vy - p.y * p.vx;
    const e = 0.5 * (p.vx * p.vx + p.vy * p.vy) + potential(r);
    return e < Math.min(0, potential(orbitCap) + 0.5 * (l / orbitCap) ** 2);
  };
  const ranked = pool.slice(0, split).map(p => ({ p, accept: rnd(), rank: rnd() }))
    .filter(({ p, accept }) => accept >= depth * Math.exp(-0.5 * ((p.x * p.vy - p.y * p.vx - center) / width) ** 2) && allowed(p))
    .sort((a, b) => a.rank - b.rank).slice(0, count - bulgeN).map(({ p }) => ({ ...p, mass: 1 / count }));
  const bulge = pool.slice(split).map(p => ({ p, rank: rnd() })).filter(({ p }) => allowed(p))
    .sort((a, b) => a.rank - b.rank).slice(0, bulgeN).map(({ p }) => ({ ...p, mass: 1 / count }));
  const stars = [...ranked, ...bulge];
  if (stars.length !== count) throw new Error("Insufficient eligible particles");
  return stars;
}
