import { describe, expect, it } from "vitest";
import { createPolarMesh } from "./polar-mesh.js";

const TAU = 2 * Math.PI;

describe("polar Fourier-mesh self-gravity solver", () => {
  it("builds symmetric potential kernels and radial derivatives consistent with finite differences", () => {
    const mesh = createPolarMesh({ nr: 48, rMax: 3.0, modes: [0, 2, 3, 4], softening: 0.08, nt: 192 });
    const { K, D, nr, dr } = mesh;
    for (const m of [0, 2, 3, 4]) {
      const km = K.get(m);
      const dm = D.get(m);
      for (const [i, j] of [[4, 12], [10, 22], [18, 30]]) {
        expect(km[i * nr + j]).toBeCloseTo(km[j * nr + i], 12);
        // a_r = d(K)/dr_i (since Phi = -K, a_r = -dPhi/dr_i = +dK/dr_i)
        const fd = (km[(i + 1) * nr + j] - km[(i - 1) * nr + j]) / (2 * dr);
        expect(Math.abs(dm[i * nr + j] - fd)).toBeLessThan(0.01);
      }
    }
  });

  it("matches direct pairwise softened gravity for an axisymmetric ring", () => {
    const softening = 0.08;
    const mesh = createPolarMesh({ nr: 64, rMax: 3.2, modes: [0, 2, 3, 4], softening, nt: 256 });
    const n = 256;
    const ringR = 16 * mesh.dr;
    const stars = Array.from({ length: n }, (_, k) => {
      const phi = (TAU * k) / n;
      return { x: ringR * Math.cos(phi), y: ringR * Math.sin(phi), vx: 0, vy: 0, ax: 0, ay: 0, mass: 1 / n };
    });
    const probeR = 26 * mesh.dr;
    const probe = { x: probeR, y: 0, vx: 0, vy: 0, ax: 0, ay: 0, mass: 0 };
    const all = [...stars, probe];
    mesh.computeForces(all, { gravity: 1 });

    // Direct sum onto probe
    let directAx = 0;
    const eps2 = softening * softening;
    for (const s of stars) {
      const dx = s.x - probe.x;
      const dy = s.y - probe.y;
      const d2 = dx * dx + dy * dy + eps2;
      directAx += (s.mass * dx) / (d2 * Math.sqrt(d2));
    }
    expect(probe.ax).toBeCloseTo(directAx, 10);
    expect(Math.abs(probe.ay)).toBeLessThan(1e-10);
  });

  it("conserves total angular momentum under leapfrog integration and coasts at zero gravity", () => {
    const mesh = createPolarMesh({ nr: 48, rMax: 3.2, modes: [0, 2, 3, 4], softening: 0.08, nt: 128 });
    const stars = [];
    for (let k = 0; k < 240; k++) {
      const r = 0.35 + 1.1 * ((k + 0.5) / 240);
      const phi = (TAU * k * 0.61803398875) % TAU + 0.15 * Math.sin(2 * k);
      const vt = 0.9;
      stars.push({
        x: r * Math.cos(phi),
        y: r * Math.sin(phi),
        vx: -vt * Math.sin(phi),
        vy: vt * Math.cos(phi),
        ax: 0,
        ay: 0,
        mass: 1 / 240,
      });
    }
    const background = r => [-1 / Math.hypot(r, 0.5), -r / Math.hypot(r, 0.5) ** 3];
    const angularMomentum = () => stars.reduce((s, p) => s + p.mass * (p.x * p.vy - p.y * p.vx), 0);

    mesh.computeForces(stars, { gravity: 1, background });
    const L0 = angularMomentum();
    const dt = 1 / 120;
    for (let step = 0; step < 120; step++) {
      for (const p of stars) { p.vx += 0.5 * dt * p.ax; p.vy += 0.5 * dt * p.ay; p.x += dt * p.vx; p.y += dt * p.vy; }
      mesh.computeForces(stars, { gravity: 1, background });
      for (const p of stars) { p.vx += 0.5 * dt * p.ax; p.vy += 0.5 * dt * p.ay; }
    }
    expect(Math.abs(angularMomentum() - L0) / Math.abs(L0)).toBeLessThan(1e-3);

    mesh.computeForces(stars, { gravity: 0, background });
    expect(stars.every(p => p.ax === 0 && p.ay === 0)).toBe(true);
  });
});
