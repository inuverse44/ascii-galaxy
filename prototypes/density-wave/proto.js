import { TAU, OMEGA_PATTERN, makeStars, orbitPosition, readOptions } from "./model.js";

const options = readOptions(new URLSearchParams(location.search));
const TILT = 0.55;
const RAMP = " .:;t%SX8#@";

const canvas = document.getElementById("sky");
const ctx = canvas.getContext("2d", { alpha: false });
let W = 0, H = 0, dpr = 1, scale = 0, cx = 0, cy = 0;
let stars = [];

function resize() {
  dpr = Math.min(window.devicePixelRatio || 1, 2);
  W = window.innerWidth;
  H = window.innerHeight;
  canvas.width = Math.round(W * dpr);
  canvas.height = Math.round(H * dpr);
  scale = (W > H ? 0.55 * Math.min(W, H * 1.6) : 0.9 * W) / 2;
  cx = W > H ? W * 0.62 : W * 0.5;
  cy = W > H ? H * 0.5 : H * 0.4;
  const count = Math.round(options.count ?? Math.min(6000, Math.max(2500, 0.035 * scale * scale)));
  stars = makeStars(count, options);
}

const RINGS = 24, SECTORS = 48, RMAX = 1.2;
const density = new Float32Array(RINGS * SECTORS);
const ringMean = new Float32Array(RINGS);
const position = [0, 0];

function step(t) {
  density.fill(0);
  for (const s of stars) {
    const [gx, gy] = orbitPosition(s, t, OMEGA_PATTERN, position);
    s.x = cx + gx * scale;
    s.y = cy + gy * scale * TILT;
    s.r = Math.hypot(gx, gy);
    const ring = Math.floor((s.r / RMAX) * RINGS);
    const sector = Math.floor(((Math.atan2(gy, gx) + Math.PI) / TAU) * SECTORS) % SECTORS;
    s.cell = ring < RINGS ? ring * SECTORS + sector : -1;
    if (s.cell >= 0) density[s.cell]++;
  }
  for (let k = 0; k < RINGS; k++) {
    let sum = 0;
    for (let q = 0; q < SECTORS; q++) sum += density[k * SECTORS + q];
    ringMean[k] = sum / SECTORS;
  }
}

function draw(t) {
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.fillStyle = "#fff";
  ctx.fillRect(0, 0, W, H);
  const base = Math.max(8, Math.min(15, W / 100));
  const buckets = new Map();
  for (const s of stars) {
    const K = 1.5;
    const mean = s.cell >= 0 ? ringMean[Math.floor(s.cell / SECTORS)] : 0;
    const contrast = s.cell >= 0 ? (density[s.cell] + K) / (mean + K) : 0;
    const d = Math.max(0, Math.min(1, 0.6 * (contrast - 0.8) + 0.8 * Math.exp(-s.r / 0.15)));
    const tw = 0.75 + 0.25 * Math.sin(s.twinklePhase + s.twinkleRate * t);
    const level = Math.max(1, Math.min(RAMP.length - 1, Math.round(d * tw * (RAMP.length - 1))));
    const sizeStep = Math.min(4, Math.floor(d * 5));
    const glintOn = s.glint && Math.sin(s.twinklePhase * 3 + t * 2.4) > 0.2;
    const ink = glintOn ? s.glint : `rgba(20,20,20,${(0.3 + 0.45 * d * tw).toFixed(1)})`;
    const key = `${sizeStep}|${ink}`;
    let b = buckets.get(key);
    if (!b) buckets.set(key, (b = { sizeStep, ink, items: [] }));
    b.items.push(s, RAMP[level]);
  }
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  for (const b of buckets.values()) {
    ctx.font = `600 ${(base * (0.6 + 0.12 * b.sizeStep)).toFixed(1)}px ui-monospace, Menlo, monospace`;
    ctx.fillStyle = b.ink;
    const it = b.items;
    for (let k = 0; k < it.length; k += 2) ctx.fillText(it[k + 1], it[k].x, it[k].y);
  }
}

const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");
const start = performance.now();
const frameTimes = options.measure ? [] : undefined;
if (frameTimes) {
  window.frameTimes = frameTimes;
  window.starCount = () => stars.length;
}

let pending;
function schedule() {
  if (!document.hidden && pending === undefined) pending = requestAnimationFrame(frame);
}

function frame(now) {
  pending = undefined;
  const animate = !options.still && !reducedMotion.matches && options.speed !== 0;
  const t = options.startTime + (animate ? ((now - start) / 1000) * options.speed : 0);
  const before = frameTimes ? performance.now() : 0;
  step(t);
  draw(t);
  if (frameTimes) {
    frameTimes.push(performance.now() - before);
    if (frameTimes.length > 600) frameTimes.shift();
  }
  if (animate) schedule();
}

window.addEventListener("resize", () => {
  resize();
  schedule();
});
document.addEventListener("visibilitychange", () => {
  if (document.hidden && pending !== undefined) {
    cancelAnimationFrame(pending);
    pending = undefined;
  } else {
    schedule();
  }
});
reducedMotion.addEventListener("change", schedule);
resize();
schedule();
