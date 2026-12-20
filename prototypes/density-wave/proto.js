import { TAU, STEP, MIN_COUNT, MAX_COUNT, advance, createSystem, readOptions, setGravity } from "./model.js";
import { createFieldGrid, stepFieldGrid } from "./field-grid.js";

import { buildEquilibrium, PLAYBACK_RATE } from "./equilibrium.js";

const params = new URLSearchParams(location.search);
const options = readOptions(params);
const equilibrium = buildEquilibrium();
const initialize = settings => createSystem(equilibrium.particles(settings), settings.gravity, undefined, equilibrium);
let steps = 0;
const TILT = 0.55;
const GLYPHS = ".:+*oxOX#@%=&";
const styles = getComputedStyle(document.documentElement);
const color = role => styles.getPropertyValue(`--${role}`).trim();
const backdrop = color("background");
const dot = color("dot");
const starsInk = [color("star"), color("star-cool"), color("star-warm")];
const inks = [0, 0, 0, 0, 0, 1, 1, 2];

function appearance(count, seed) {
  let state = seed ^ 0x1a9d3f67;
  const sample = length => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return Math.floor(state / 4294967296 * length);
  };
  return Array.from({ length: count }, () => ({
    glyph: GLYPHS[sample(GLYPHS.length)],
    ink: starsInk[inks[sample(inks.length)]],
  }));
}

const canvas = document.getElementById("sky");
const ctx = canvas.getContext("2d", { alpha: false });
let W = 0, H = 0, dpr = 1, scale = 0, cx = 0, cy = 0;
let field;
let fixedContours;
let fieldFresh = true;
let system = initialize(options);
let stars = system.stars;
let identities = appearance(stars.length, options.seed);

function resize() {
  dpr = Math.min(window.devicePixelRatio || 1, 2);
  ({ width: W, height: H } = canvas.getBoundingClientRect());
  canvas.width = Math.round(W * dpr);
  canvas.height = Math.round(H * dpr);
  field = createFieldGrid(W, H);
  fieldFresh = true;
  scale = (W > H ? 0.55 * Math.min(W, H * 1.6) : 0.9 * W) / 2;
  cx = W > H ? W * 0.62 : W * 0.5;
  cy = W > H ? H * 0.5 : H * 0.4;
}

const RINGS = 24, SECTORS = 48, RMAX = 1.2;
const density = new Float32Array(RINGS * SECTORS);
const ringMean = new Float32Array(RINGS);

function updateDensity() {
  density.fill(0);
  for (const s of stars) {
    const { x: gx, y: gy } = s;
    s.px = cx + gx * scale;
    s.py = cy + gy * scale * TILT;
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

function drawField() {
  const { pitch, cols, rows, left, top, dx, dy } = field;
  const radius = pitch < 25 ? 0.85 : 1;
  ctx.fillStyle = dot;
  ctx.beginPath();
  for (let row = 0; row < rows; row++) {
    for (let col = 0; col < cols; col++) {
      const i = row * cols + col;
      const x = left + col * pitch + dx[i];
      const y = top + row * pitch + dy[i];
      if (x < -radius || x > W + radius || y < -radius || y > H + radius) continue;
      ctx.moveTo(x + radius, y);
      ctx.arc(x, y, radius, 0, TAU);
    }
  }
  ctx.fill();
}

function fixedContourRadii() {
  const inner = 0.22, outer = 1.48;
  const minimum = equilibrium.background(inner)[0];
  const maximum = equilibrium.background(outer)[0];
  return Array.from({ length: 6 }, (_, i) => {
    const level = minimum + (maximum - minimum) * i / 5;
    let low = inner, high = outer;
    for (let j = 0; j < 24; j++) {
      const middle = (low + high) / 2;
      if (equilibrium.background(middle)[0] < level) low = middle;
      else high = middle;
    }
    return (low + high) / 2;
  });
}

function drawFixedField() {
  if (!fixedField.checked || system.gravity === 0 || !(scale > 0)) return;
  fixedContours ??= fixedContourRadii();
  ctx.save();
  ctx.strokeStyle = starsInk[2];
  ctx.globalAlpha = 0.37;
  ctx.lineWidth = 1;
  ctx.beginPath();
  for (const radius of fixedContours) {
    const rx = radius * scale;
    ctx.moveTo(cx + rx, cy);
    ctx.ellipse(cx, cy, rx, rx * TILT, 0, 0, TAU);
  }
  ctx.stroke();
  ctx.restore();
}

function draw() {
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.fillStyle = backdrop;
  ctx.fillRect(0, 0, W, H);
  drawField();
  drawFixedField();
  const base = Math.max(10, Math.min(17, W / 88));
  const buckets = new Map();
  for (let i = 0; i < stars.length; i++) {
    const s = stars[i];
    const { glyph, ink } = identities[i];
    const K = 1.5;
    const mean = s.cell >= 0 ? ringMean[Math.floor(s.cell / SECTORS)] : 0;
    const contrast = s.cell >= 0 ? (density[s.cell] + K) / (mean + K) : 0;
    const d = Math.max(0, Math.min(1, 0.6 * (contrast - 0.8) + 0.8 * Math.exp(-s.r / 0.15)));
    const sizeStep = Math.min(4, Math.floor(d * 5));
    const key = `${sizeStep}|${ink}`;
    let b = buckets.get(key);
    if (!b) buckets.set(key, (b = { sizeStep, ink, items: [] }));
    b.items.push(s, glyph);
  }
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  for (const b of buckets.values()) {
    ctx.font = `600 ${(base * (0.76 + 0.12 * b.sizeStep)).toFixed(1)}px ui-monospace, "SF Mono", Consolas, monospace`;
    ctx.fillStyle = b.ink;
    ctx.globalAlpha = 0.68 + 0.08 * b.sizeStep;
    const it = b.items;
    for (let k = 0; k < it.length; k += 2) ctx.fillText(it[k + 1], it[k].px, it[k].py);
  }
  ctx.globalAlpha = 1;
}

const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");
const controls = document.getElementById("settings");
const settingsBackdrop = document.getElementById("settings-backdrop");
const toggle = document.getElementById("settings-toggle");
const gravity = document.getElementById("gravity");
const gravityValue = document.getElementById("gravity-value");
const fixedField = document.getElementById("fixed-field");
const count = document.getElementById("count");
const countValue = document.getElementById("count-value");
const pause = document.getElementById("pause");
let paused = options.still;
let previous;
let accumulator = 0;

function showSettings(open) {
  toggle.setAttribute("aria-expanded", String(open));
  controls.hidden = !open;
  settingsBackdrop.hidden = !open;
}

function dismissSettings() {
  showSettings(false);
  toggle.focus();
}

toggle.addEventListener("click", () => showSettings(controls.hidden));
settingsBackdrop.addEventListener("click", dismissSettings);
document.addEventListener("keydown", event => {
  if (event.key === "Escape" && !controls.hidden) {
    dismissSettings();
  }
});

gravity.value = String(options.gravity);
gravityValue.value = gravity.value;
gravity.addEventListener("input", () => {
  gravityValue.value = gravity.value;
  setGravity(system, gravity.valueAsNumber);
  schedule();
});

fixedField.addEventListener("change", schedule);

count.min = String(MIN_COUNT);
count.max = String(MAX_COUNT);
count.value = String(options.count);
countValue.value = count.value;
count.addEventListener("input", () => {
  countValue.value = count.value;
});
function resetDisk() {
  system = initialize({ ...options, count: count.valueAsNumber, gravity: gravity.valueAsNumber });
  stars = system.stars;
  identities = appearance(stars.length, options.seed);
  fieldFresh = true;
  previous = undefined;
  accumulator = 0;
  steps = 0;
  schedule();
}
count.addEventListener("change", () => {
  if (count.valueAsNumber !== stars.length) resetDisk();
});
document.getElementById("reset").addEventListener("click", resetDisk);

function syncPause() {
  pause.textContent = paused ? "Resume" : "Pause";
  pause.disabled = reducedMotion.matches;
}

pause.addEventListener("click", () => {
  paused = !paused;
  previous = undefined;
  syncPause();
  schedule();
});
syncPause();
const frameTimes = options.measure ? [] : undefined;
if (frameTimes) {
  window.frameTimes = frameTimes;
  window.starCount = () => stars.length;
  window.equilibriumMeasurement = () => {
    const radii = stars.map(star => Math.hypot(star.x, star.y)).sort((a, b) => a - b);
    return { steps, time: steps * STEP, r90: radii[Math.ceil(.9 * radii.length) - 1],
      r95: radii[Math.ceil(.95 * radii.length) - 1], radii };
  };
  window.simulationState = () => ({ gravity: system.gravity, count: stars.length, firstStar: [stars[0].x, stars[0].y] });
}

let pending;
function schedule() {
  if (!document.hidden && pending === undefined) pending = requestAnimationFrame(frame);
}

function frame(now) {
  pending = undefined;
  const animate = !paused && !reducedMotion.matches;
  const elapsed = animate && previous !== undefined ? Math.min(0.05, (now - previous) / 1000) : 0;
  accumulator += elapsed * PLAYBACK_RATE;
  previous = animate ? now : undefined;
  const before = frameTimes ? performance.now() : 0;
  while (animate && accumulator >= STEP) {
    advance(system);
    steps++;
    accumulator -= STEP;
  }
  updateDensity();
  if (fieldFresh || elapsed > 0) {
    stepFieldGrid(field, stars, fieldFresh ? 1 : -Math.expm1(-elapsed * 10));
    fieldFresh = false;
  }
  draw();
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
  previous = undefined;
  if (document.hidden && pending !== undefined) {
    cancelAnimationFrame(pending);
    pending = undefined;
  } else {
    schedule();
  }
});
reducedMotion.addEventListener("change", () => {
  previous = undefined;
  syncPause();
  schedule();
});
resize();
schedule();
