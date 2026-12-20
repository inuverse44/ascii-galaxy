import { beforeAll, describe, expect, it } from "vitest";
import { buildBurkertHalo, buildHaloDisk, DISK_EDGE, HALO_MASS_AT_EDGE } from "./halo.js";
import { createSystem, setGravity, SOFTENING } from "./model.js";

const halo = buildBurkertHalo();
let disk;
beforeAll(() => { disk = buildHaloDisk({ halo }); }, 60_000);

describe("a spherical dark matter halo with a live stellar disk", () => {
  it("gets its field and enclosed mass from the same density law", () => {
    expect(halo.mass(0)).toBe(0);
    expect(halo.field(0)[1]).toBe(0);
    expect(halo.mass(DISK_EDGE)).toBeCloseTo(HALO_MASS_AT_EDGE, 12);
    for (const r of [.0001, .01, .25, .9, 1.8, 3, 10]) {
      const h = 1e-6;
      const [_, a] = halo.field(r);
      expect(a).toBeLessThan(0);
      expect(a).toBeCloseTo(-(halo.field(r+h)[0]-halo.field(r-h)[0])/(2*h), 7);
      expect((halo.mass(r+h)-halo.mass(r-h))/(2*h)).toBeCloseTo(4*Math.PI*r*r*halo.density(r), 7);
    }
    expect(halo.column(0)).toBeGreaterThan(halo.column(.9));
    expect(halo.column(.9)).toBeGreaterThan(halo.column(3));
    expect(halo.column(3)).toBeGreaterThan(0);
  });

  it("uses one unit of disk mass and initializes a reproducible bound prograde distribution", () => {
    const options = { count:480, seed:19, gravity:1 };
    const stars = disk.particles(options);
    expect(disk.particles(options)).toEqual(stars);
    expect(stars.reduce((sum, star) => sum + star.mass, 0)).toBeCloseTo(1, 12);
    expect(stars.every(({x,y,vx,vy}) => x*vy-y*vx >= 0 &&
      disk.totalPotential(Math.hypot(x,y)) + .5*(vx*vx+vy*vy) <= disk.totalPotential(DISK_EDGE))).toBe(true);
    const phi = Array.from({length:360}, (_, i) => disk.totalPotential(i*.005));
    expect(phi.every((value, i) => i === 0 || value > phi[i-1])).toBe(true);
  });

  it("adds halo acceleration to unscaled pairwise gravity and turns both off with gravity zero", () => {
    const r = 1;
    const stars = [{ x:r, y:0, vx:0, vy:1, mass:.5 }, { x:-r, y:0, vx:0, vy:-1, mass:.5 }];
    const simulation = createSystem(stars, 1, undefined, disk);
    const pair = -r/(4*r*r+SOFTENING**2)**1.5;
    expect(simulation.liveFraction).toBe(1);
    expect(simulation.stars[0].ax).toBeCloseTo(pair+halo.field(r)[1], 12);
    setGravity(simulation, 0);
    expect(simulation.stars[0]).toMatchObject({ ax:0, ay:0, vy:1 });
  });
});
