import { TAU, STEP, MIN_COUNT, MAX_COUNT, advance, createSystem, readOptions, setGravity } from "./model.js";
import { createFieldGrid, stepFieldGrid } from "./field-grid.js";
import { buildSpiralDisk } from "./halo.js";

const DEFAULT_PLAYBACK_RATE = 0.35;
const DEFAULT_MAX_BRIGHTNESS = 1;
const DEFAULT_SPARKLE_CHANCE = 0.15;
const params = new URLSearchParams(location.search);
const options = readOptions(params);
const equilibrium = buildSpiralDisk();
const initialize = settings =>
  createSystem(equilibrium.particles(settings), settings.gravity, equilibrium.mesh.softening, equilibrium);
let steps = 0;
let playbackRate = DEFAULT_PLAYBACK_RATE;
let maxBrightness = DEFAULT_MAX_BRIGHTNESS;
let sparkleChance = DEFAULT_SPARKLE_CHANCE;
let sparkleTime = 0;
const TILT = 0.68;
const GLYPHS = ".:+*oxOX#@%=&";
const styles = getComputedStyle(document.documentElement);
const color = role => styles.getPropertyValue(`--${role}`).trim();
const backdrop = color("background");
const dot = color("dot");
const STAR_PALETTE = [
  { id: "star", ink: color("star"), weight: 5 },
  { id: "star-cool", ink: color("star-cool"), weight: 2 },
  { id: "star-warm", ink: color("star-warm"), weight: 1 },
  { id: "star-gold", ink: color("star-gold"), weight: 1 },
  { id: "star-violet", ink: color("star-violet"), weight: 1 },
];
let activePalette = STAR_PALETTE.slice(0, 3);

function pickInk(roll, palette) {
  let total = 0;
  for (const entry of palette) total += entry.weight;
  let target = roll * total;
  for (const entry of palette) {
    target -= entry.weight;
    if (target < 0) return entry.ink;
  }
  return palette[palette.length - 1].ink;
}

function appearance(count, seed) {
  let state = seed ^ 0x1a9d3f67;
  const next = () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 4294967296;
  };
  return Array.from({ length: count }, () => ({
    glyph: GLYPHS[Math.floor(next() * GLYPHS.length)],
    colorRoll: next(),
    sparkleSeed: next(),
    sparklePhase: next() * TAU,
    sparkleRate: 1.6 + next() * 3.4,
  }));
}

const canvas = document.getElementById("sky");
const ctx = canvas.getContext("2d", { alpha: false });
let W = 0, H = 0, dpr = 1, scale = 0, cx = 0, cy = 0;
let field;
let haloMist;
const MIST_EDGE = 3.2;
const haloColumn = equilibrium.halo.column(0);
const mistStops = Array.from({ length: 25 }, (_, i) => {
  const fraction = i / 24;
  const column = equilibrium.halo.column(MIST_EDGE * fraction) / haloColumn;
  const fade = 1 - fraction ** 6;
  return [fraction, 0.24 * column ** 0.65 * fade];
});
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
  scale = (W > H ? 0.40 * Math.min(W, H * 1.45) : 0.56 * W) / 2;
  cx = W > H ? W * 0.56 : W * 0.5;
  cy = W > H ? H * 0.52 : H * 0.44;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  const radius = MIST_EDGE * scale;
  haloMist = radius > 0 ? ctx.createRadialGradient(cx, cy, 0, cx, cy, radius) : undefined;
  for (const [fraction, opacity] of mistStops) {
    haloMist?.addColorStop(fraction, `rgba(164, 200, 226, ${opacity})`);
  }
}

const RINGS = 28, SECTORS = 48, RMAX = 2.2;
const density = new Float32Array(RINGS * SECTORS);
const smoothed = new Float32Array(RINGS * SECTORS);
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
    const base = k * SECTORS;
    let sum = 0;
    for (let q = 0; q < SECTORS; q++) {
      const left = density[base + ((q + SECTORS - 1) % SECTORS)];
      const center = density[base + q];
      const right = density[base + ((q + 1) % SECTORS)];
      const val = 0.25 * left + 0.5 * center + 0.25 * right;
      smoothed[base + q] = val;
      sum += val;
    }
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

function drawHalo() {
  if (!showHalo.checked || !haloMist || system.gravity === 0) return;
  ctx.fillStyle = haloMist;
  ctx.fillRect(0, 0, W, H);
}

function draw() {
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.fillStyle = backdrop;
  ctx.fillRect(0, 0, W, H);
  drawHalo();
  drawField();
  const base = Math.max(7.5, Math.min(13.5, W / 112));
  const minAlpha = Math.min(0.42, maxBrightness);
  const buckets = new Map();
  for (let i = 0; i < stars.length; i++) {
    const s = stars[i];
    const id = identities[i];
    const ink = pickInk(id.colorRoll, activePalette);
    const K = 1.6;
    const mean = s.cell >= 0 ? ringMean[Math.floor(s.cell / SECTORS)] : 0;
    const contrast = s.cell >= 0 ? (smoothed[s.cell] + K) / (mean + K) : 0;
    const d = Math.max(0, Math.min(1, 0.72 * (contrast - 0.72) + 0.55 * Math.exp(-s.r / 0.22)));
    const sizeStep = Math.min(4, Math.floor(d * 5));
    const baseAlpha = minAlpha + (maxBrightness - minAlpha) * (sizeStep / 4);
    let alpha = baseAlpha;
    if (sparkleChance > 0 && id.sparkleSeed < sparkleChance) {
      const wave = Math.sin(sparkleTime * id.sparkleRate + id.sparklePhase);
      if (wave > 0) {
        const twinkle = wave * wave * wave;
        if (twinkle > 0.15) {
          const boosted = baseAlpha + (maxBrightness - baseAlpha) * twinkle;
          alpha = Math.min(maxBrightness, Math.round(boosted * 20) / 20);
        }
      }
    }
    const alphaKey = Math.round(alpha * 20);
    const key = `${sizeStep}|${alphaKey}|${ink}`;
    let b = buckets.get(key);
    if (!b) buckets.set(key, (b = { sizeStep, alpha: Math.min(maxBrightness, alpha), ink, items: [] }));
    b.items.push(s, id.glyph);
  }
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  for (const b of buckets.values()) {
    ctx.font = `600 ${(base * (0.72 + 0.14 * b.sizeStep)).toFixed(1)}px ui-monospace, "SF Mono", Consolas, monospace`;
    ctx.fillStyle = b.ink;
    ctx.globalAlpha = b.alpha;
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
const showHalo = document.getElementById("show-halo");
const haloStatus = document.getElementById("halo-status");
const count = document.getElementById("count");
const countValue = document.getElementById("count-value");
const speed = document.getElementById("speed");
const speedValue = document.getElementById("speed-value");
const maxBrightnessInput = document.getElementById("max-brightness");
const maxBrightnessValue = document.getElementById("max-brightness-value");
const sparkleChanceInput = document.getElementById("sparkle-chance");
const sparkleChanceValue = document.getElementById("sparkle-chance-value");
const starColorInputs = Array.from(document.querySelectorAll('input[name="star-color"]'));
const playback = document.getElementById("playback-toggle");
const playbackStatus = document.getElementById("playback-status");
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
  syncHaloStatus();
  schedule();
});

function syncHaloStatus() {
  const atZeroGravity = system.gravity === 0;
  haloStatus.hidden = !showHalo.checked;
  haloStatus.toggleAttribute("data-inactive", atZeroGravity);
  const status = !showHalo.checked ? "" : atZeroGravity
    ? "Halo hidden at Gravity 0. Raise Gravity to show it."
    : "Halo visible.";
  if (haloStatus.textContent !== status) haloStatus.textContent = status;
}

showHalo.addEventListener("change", () => {
  syncHaloStatus();
  schedule();
});
syncHaloStatus();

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

speed.value = String(playbackRate);
speedValue.value = `${playbackRate.toFixed(2)}×`;
speed.addEventListener("input", () => {
  playbackRate = speed.valueAsNumber;
  speedValue.value = `${playbackRate.toFixed(2)}×`;
  schedule();
});

maxBrightnessInput.value = String(maxBrightness);
maxBrightnessValue.value = `${Math.round(maxBrightness * 100)}%`;
maxBrightnessInput.addEventListener("input", () => {
  maxBrightness = maxBrightnessInput.valueAsNumber;
  maxBrightnessValue.value = `${Math.round(maxBrightness * 100)}%`;
  schedule();
});

sparkleChanceInput.value = String(sparkleChance);
sparkleChanceValue.value = `${Math.round(sparkleChance * 100)}%`;
sparkleChanceInput.addEventListener("input", () => {
  sparkleChance = sparkleChanceInput.valueAsNumber;
  sparkleChanceValue.value = `${Math.round(sparkleChance * 100)}%`;
  schedule();
});

function syncStarColors() {
  const checked = starColorInputs.filter(input => input.checked).map(input => input.value);
  activePalette = STAR_PALETTE.filter(entry => checked.includes(entry.id));
}
for (const input of starColorInputs) {
  input.addEventListener("change", () => {
    if (!starColorInputs.some(box => box.checked)) {
      input.checked = true;
      return;
    }
    syncStarColors();
    schedule();
  });
}
syncStarColors();

document.getElementById("reset").addEventListener("click", resetDisk);

function syncPause() {
  const reduced = reducedMotion.matches;
  const stopped = paused || reduced;
  playback.disabled = reduced;
  playback.dataset.state = stopped ? "paused" : "playing";
  playbackStatus.textContent = stopped ? "Paused" : "Playing";
  playback.setAttribute("aria-label", reduced ? "Paused by reduced-motion preference" : paused ? "Paused. Play simulation" : "Playing. Pause simulation");
}

playback.addEventListener("click", () => {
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
    return {
      steps,
      time: steps * STEP,
      r90: radii[Math.ceil(0.9 * radii.length) - 1],
      r95: radii[Math.ceil(0.95 * radii.length) - 1],
      radii,
    };
  };
  window.simulationState = () => ({
    gravity: system.gravity,
    count: stars.length,
    firstStar: [stars[0].x, stars[0].y],
    playbackRate,
    maxBrightness,
    sparkleChance,
    starColors: activePalette.map(entry => entry.id),
  });
}

let pending;
function schedule() {
  if (!document.hidden && pending === undefined) pending = requestAnimationFrame(frame);
}

function frame(now) {
  pending = undefined;
  const animate = !paused && !reducedMotion.matches;
  const elapsed = animate && previous !== undefined ? Math.min(0.05, (now - previous) / 1000) : 0;
  accumulator += elapsed * playbackRate;
  if (animate) sparkleTime += elapsed;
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
