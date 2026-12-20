import { TAU, SOFTENING } from "./model.js";

const CORE = .60;
const EDGE = 1.80;
const POWER = 1;
export const LIVE_FRACTION = .25;
export const PLAYBACK_RATE = .35;
const cutoff = target(EDGE)[0];

function target(r) {
  const d = Math.hypot(r, CORE);
  return [-1 / d, -r / d ** 3];
}

function energyWidth(r) {
  return Math.max(0, cutoff - target(r)[0]);
}

export function generator(seed) {
  return () => {
    seed = (seed + 0x6d2b79f5) >>> 0;
    let t = seed;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function buildEquilibrium({ radialNodes = 192, angleNodes = 128, gridStep = .004, liveFraction = LIVE_FRACTION } = {}) {
  const cdf = [0];
  const step = EDGE / 4096;
  for (let i = 0; i < 4096; i++) {
    const r = (i + .5) * step;
    cdf.push(cdf.at(-1) + r * energyWidth(r) ** (POWER + 1));
  }
  const norm = cdf.at(-1);
  function inv(u) {
    const target = norm * u;
    let lo = 0, hi = cdf.length - 1;
    while (hi - lo > 1) {
      const mid = (lo + hi) >>> 1;
      if (cdf[mid] <= target) lo = mid;
      else hi = mid;
    }
    return step * (lo + (target - cdf[lo]) / (cdf[hi] - cdf[lo]));
  }
  const smoothDisk = buildSmoothDisk(inv, { radialNodes, angleNodes, gridStep });
  function background(r) {
    const [phi, a] = target(r);
    const [selfPhi, selfA] = smoothDisk(r);
    return [phi - liveFraction * selfPhi, a - liveFraction * selfA];
  }

  function particles({ count, seed, gravity = 1 }) {
    const rand = generator(seed);
    return Array.from({ length: count }, (_, i) => {
      const r = inv((i + rand()) / count), phi = rand() * TAU;
      const x = Math.cos(phi), y = Math.sin(phi);
      const speed = Math.sqrt(2 * (gravity || 1) * energyWidth(r) * (1 - rand() ** (1 / (POWER + 1))));
      const theta = Math.PI * rand();
      const vr = speed * Math.cos(theta), vt = speed * Math.sin(theta);
      return { x: r*x, y: r*y, vx: vr*x-vt*y, vy: vr*y+vt*x, mass: 1/count, glint: null };
    });
  }
  return { background, particles, liveFraction, target, smoothDisk, inv };
}

export function buildSmoothDisk(inv, { radialNodes = 192, angleNodes = 128, gridStep = .004 } = {}) {
  const rings = Array.from({ length: radialNodes }, (_, i) => inv((i + .5) / radialNodes));
  const cos = Array.from({ length: angleNodes }, (_, j) => Math.cos(TAU * j / angleNodes));
  const eps2 = SOFTENING ** 2;
  function exactDisk(r) {
    let potential = 0, acceleration = 0;
    for (const q of rings) {
      const rminq2 = (r - q) ** 2 + eps2;
      const twiceRQ = 2 * r * q;
      for (const c of cos) {
        const d2 = rminq2 + twiceRQ * (1 - c);
        const d = Math.sqrt(d2);
        potential -= 1 / d;
        if (r !== 0) acceleration += (q * c - r) / (d2 * d);
      }
    }
    const norm = radialNodes * angleNodes;
    return [potential / norm, acceleration / norm];
  }
  const bins = Math.round(5 / gridStep);
  const table = Array.from({ length: bins + 1 }, (_, i) => exactDisk(i * gridStep));
  function smoothDisk(r) {
    const j = Math.floor(r / gridStep);
    if (j >= bins) return exactDisk(r);
    const [p, pa] = table[j], [q, qa] = table[j + 1];
    const f = r / gridStep - j, f2 = f * f, f3 = f2 * f;
    const m = -pa * gridStep, n = -qa * gridStep;
    return [
      (2*f3-3*f2+1)*p+(-2*f3+3*f2)*q+(f3-2*f2+f)*m+(f3-f2)*n,
      -((6*f2-6*f)*(p-q)+(3*f2-4*f+1)*m+(3*f2-2*f)*n)/gridStep
    ];
  }
  return smoothDisk;
}
