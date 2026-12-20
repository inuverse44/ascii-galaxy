export const TAU = 2 * Math.PI;
export const STEP = 1 / 240;
export const SOFTENING = 0.045;
export const MIN_COUNT = 32;
export const MAX_COUNT = 4096;
export const DEFAULT_COUNT = 2400;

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

function numberParam(params, name, fallback, min, max) {
  const raw = params.get(name)?.trim();
  const value = raw ? Number(raw) : NaN;
  return Number.isFinite(value) ? Math.min(max, Math.max(min, value)) : fallback;
}

export function readOptions(params) {
  return {
    seed: numberParam(params, "seed", 1, 1, 0xffffffff) >>> 0,
    count: Math.round(numberParam(params, "n", DEFAULT_COUNT, MIN_COUNT, MAX_COUNT)),
    gravity: Math.round(numberParam(params, "gravity", 1, 0, 2) * 20) / 20,
    still: params.has("still"),
    measure: params.has("measure"),
  };
}

export function updateForces(state) {
  const { stars, gravity, softening, background, liveFraction, forceSolver } = state;
  if (forceSolver) {
    forceSolver(state);
    return;
  }
  const pairGravity = gravity * liveFraction;
  const eps2 = softening * softening;
  for (const star of stars) star.ax = star.ay = 0;
  if (gravity === 0) return;
  if (pairGravity !== 0) for (let i = 0; i < stars.length; i++) {
    const a = stars[i];
    for (let j = i + 1; j < stars.length; j++) {
      const b = stars[j];
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const r2 = dx * dx + dy * dy + eps2;
      const factor = pairGravity / (r2 * Math.sqrt(r2));
      const fx = dx * factor;
      const fy = dy * factor;
      a.ax += b.mass * fx;
      a.ay += b.mass * fy;
      b.ax -= a.mass * fx;
      b.ay -= a.mass * fy;
    }
  }
  if (background) {
    for (const star of stars) {
      const r = Math.hypot(star.x, star.y);
      if (r === 0) continue;
      const scale = gravity * background(r)[1] / r;
      star.ax += scale * star.x;
      star.ay += scale * star.y;
    }
  }
}

export function createSystem(stars, gravity = 1, softening = SOFTENING, { background, liveFraction = 1, forceSolver } = {}) {
  const state = { stars: stars.map(star => ({ ...star })), gravity, softening, background, liveFraction, forceSolver };
  updateForces(state);
  return state;
}

export function setGravity(state, gravity) {
  state.gravity = gravity;
  updateForces(state);
}

export function advance(state, dt = STEP) {
  const half = dt / 2;
  for (const star of state.stars) {
    star.vx += half * star.ax;
    star.vy += half * star.ay;
    star.x += dt * star.vx;
    star.y += dt * star.vy;
  }
  updateForces(state);
  for (const star of state.stars) {
    star.vx += half * star.ax;
    star.vy += half * star.ay;
  }
}

export function createDisk({ count, seed, gravity }) {
  const random = seededRandom(seed);
  const stars = Array.from({ length: count }, () => {
    const radius = 0.07 + 0.99 * Math.sqrt(random());
    const angle = TAU * random();
    return {
      x: radius * Math.cos(angle),
      y: radius * Math.sin(angle),
      vx: 0,
      vy: 0,
      mass: 1 / count,
      glint: random() < 0.02 ? "#4a7bd0" : null,
    };
  });
  const state = createSystem(stars, 1);
  let netVX = 0;
  let netVY = 0;
  for (const star of state.stars) {
    const r = Math.hypot(star.x, star.y);
    const speed = 0.93 * Math.sqrt(Math.max(0, -(star.x * star.ax + star.y * star.ay)));
    star.vx = -speed * star.y / r;
    star.vy = speed * star.x / r;
    netVX += star.vx / count;
    netVY += star.vy / count;
  }
  for (const star of state.stars) {
    star.vx -= netVX;
    star.vy -= netVY;
  }
  setGravity(state, gravity);
  return state;
}
