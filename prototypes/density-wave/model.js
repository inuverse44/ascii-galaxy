export const TAU = Math.PI * 2;
export const OMEGA_PATTERN = TAU / 480;
const CORE_R = 0.12;
const V_FLAT = (TAU / 180) / -Math.expm1(-1 / CORE_R);

function seededRandom(initialSeed) {
  let seed = initialSeed;
  return () => {
    seed = (seed + 0x6d2b79f5) >>> 0;
    let t = seed;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function orbitalSpeed(radius) {
  const r = Math.max(radius, 1e-3);
  return V_FLAT * -Math.expm1(-r / CORE_R) / r;
}

export function relativePhase(star, time, patternSpeed = OMEGA_PATTERN) {
  return star.phase + (star.omega - patternSpeed) * time;
}

export function orbitPosition(star, time, patternSpeed = OMEGA_PATTERN, out = [0, 0]) {
  const theta = relativePhase(star, time, patternSpeed);
  const ex = star.a * Math.cos(theta);
  const ey = star.a * star.axis * Math.sin(theta);
  const orientation = star.orient + patternSpeed * time;
  const cos = Math.cos(orientation);
  const sin = Math.sin(orientation);
  const radiusScale = 1 + star.jitter;
  out[0] = (ex * cos - ey * sin) * radiusScale;
  out[1] = (ex * sin + ey * cos) * radiusScale;
  return out;
}

function numberParam(params, name, fallback, min, max) {
  const raw = params.get(name)?.trim();
  if (!raw) return fallback;
  const value = Number(raw);
  return Number.isFinite(value) ? Math.min(max, Math.max(min, value)) : fallback;
}

export function readOptions(params) {
  return {
    axis: numberParam(params, "axis", 0.7, 0.1, 1),
    twist: numberParam(params, "twist", 1.1, -6, 6),
    seed: numberParam(params, "seed", 1, 1, 0xffffffff) >>> 0,
    speed: numberParam(params, "speed", 1, -60, 60),
    startTime: numberParam(params, "t", 0, -1e6, 1e6),
    count: numberParam(params, "n", undefined, 1, 12000),
    still: params.has("still"),
    measure: params.has("measure"),
  };
}

export function makeStars(count, { seed, axis, twist }) {
  const rand = seededRandom(seed);
  const span = 1 - Math.exp(-1.1 / 0.35);
  const out = [];
  for (let i = 0; i < count; i++) {
    const bulge = rand() < 0.1;
    const a = bulge ? Math.min(0.3, 0.08 * Math.sqrt(-2 * Math.log(1 - rand()))) : 0.05 - 0.35 * Math.log(1 - rand() * span);
    out.push({
      a,
      axis: bulge ? 1 : axis,
      orient: bulge ? rand() * TAU : twist * Math.log(a / 0.05),
      omega: orbitalSpeed(a),
      phase: rand() * TAU,
      jitter: (rand() - 0.5) * 0.04,
      twinklePhase: rand() * TAU,
      twinkleRate: TAU / (5 + 3 * rand()),
      glint: rand() < 0.015 ? (a < 0.15 ? "#c98a1a" : rand() < 0.5 ? "#4a7bd0" : "#d0608a") : null,
      x: 0,
      y: 0,
    });
  }
  return out;
}
