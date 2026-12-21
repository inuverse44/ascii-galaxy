import { describe, expect, it } from "vitest";
import { buildSpiralDisk, buildBurkertHalo } from "../prototypes/density-wave/halo.js";
import { forceConsistentPotential, phaseMix, sampleGroove } from "./orbit-phase.mjs";

describe("sampling a phase of an existing axisymmetric orbit", () => {
  const disk = buildSpiralDisk({ halo: buildBurkertHalo({core: 0.75, massAtEdge: 1.5}), modes: [0,2] });
  const potential = forceConsistentPotential(disk);
  const invariants = p => [
    (p.vx * p.vx + p.vy * p.vy) / 2 + potential(Math.hypot(p.x, p.y)),
    p.x * p.vy - p.y * p.vx,
  ];

  it("reproducibly changes radial phase without changing energy, angular momentum or mass", () => {
    const stars = disk.particles({ count: 64, seed: 7, gravity: 1 });
    const result = phaseMix(stars, disk, 17);
    expect(result.unbound).toBe(0);
    expect(result.mixed).toEqual(phaseMix(stars, disk, 17).mixed);
    expect(result.mixed).not.toEqual(stars);
    for (const [i, star] of stars.entries()) {
      const [energy, angularMomentum] = invariants(star);
      const [nextEnergy, nextAngularMomentum] = invariants(result.mixed[i]);
      expect(nextEnergy).toBeCloseTo(energy, 12);
      expect(nextAngularMomentum).toBeCloseTo(angularMomentum, 12);
      expect(result.mixed[i].mass).toBe(star.mass);
    }
  });

  it("accounts for unbound orbits instead of reporting them as phase mixed", () => {
    const star = { x: 1, y: 0, vx: 10, vy: 1, mass: 1 };
    const result = phaseMix([star], disk, 7);
    expect(result.unbound).toBe(1);
    expect(result.mixed).toEqual([star]);
  });

  it("samples a finite, energy-bounded groove start with equal total stellar mass", () => {
    const opts = { count: 256, seed: 19, depth: .65, center: 1, width: .1, orbitCap: 3.3 };
    const original = sampleGroove(disk, opts);
    const result = phaseMix(original, disk, 19);
    expect(original).toEqual(sampleGroove(disk, opts));
    expect(result.mixed).toHaveLength(256);
    expect(result.mixed.reduce((total, p) => total + p.mass, 0)).toBeCloseTo(1, 12);
    expect(result.unbound).toBe(0);
    expect(result.maxApocenter).toBeLessThan(3.3);
  });
});
