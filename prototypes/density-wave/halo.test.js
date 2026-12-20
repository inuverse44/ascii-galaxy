import { beforeAll, describe, expect, it } from "vitest";
import { buildBurkertHalo, buildHaloDisk, buildSpiralDisk, DISK_EDGE, HALO_MASS_AT_EDGE } from "./halo.js";
import { advance, createSystem, setGravity, SOFTENING } from "./model.js";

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

describe("the cold spiral-forming disk with a polar Fourier mesh", () => {
  const spiral = buildSpiralDisk();

  it("initializes a reproducible, cold, prograde disk in the swing-amplification window", () => {
    const options = { count: 1024, seed: 7, gravity: 1 };
    const stars = spiral.particles(options);
    expect(spiral.particles(options)).toEqual(stars);
    expect(stars.reduce((sum, star) => sum + star.mass, 0)).toBeCloseTo(1, 12);
    expect(stars.every(({ x, y, vx, vy }) => x * vy - y * vx > 0)).toBe(true);
    // Mid-disk Toomre Q should sit in the cold spiral regime (1.1–1.6) rather than hot (> 2.5)
    for (const r of [0.7, 0.95, 1.2]) {
      const k = spiral.kinematics(r);
      const Q = (k.sigR * k.kappa) / (3.36 * k.sigma);
      const X2 = (k.kappa * k.kappa * r) / (4 * Math.PI * k.sigma);
      expect(Q).toBeGreaterThan(1.0);
      expect(Q).toBeLessThan(1.7);
      expect(X2).toBeGreaterThan(1.3);
      expect(X2).toBeLessThan(3.2);
    }
  });

  it("grows a much stronger two-arm amplitude under live self-gravity than in the matched frozen control", () => {
    const stars = spiral.particles({ count: 2400, seed: 1, gravity: 1 });
    const live = createSystem(stars, 1, spiral.mesh.softening, spiral);
    const frozen = createSystem(stars, 1, spiral.mesh.softening, {
      liveFraction: 0,
      background: r => [spiral.totalPotential(r), spiral.totalAccel(r)],
      forceSolver: spiral.forceSolver,
    });
    const m2RingMean = state => {
      const edges = [0.45, 0.72, 0.99, 1.26, 1.53];
      let sum = 0;
      for (let b = 0; b < 4; b++) {
        let c = 0;
        let s = 0;
        let n = 0;
        for (const p of state.stars) {
          const r = Math.hypot(p.x, p.y);
          if (r < edges[b] || r >= edges[b + 1]) continue;
          const th = Math.atan2(p.y, p.x);
          c += Math.cos(2 * th);
          s += Math.sin(2 * th);
          n++;
        }
        sum += n ? Math.hypot(c, s) / n : 0;
      }
      return sum / 4;
    };
    let livePeak = 0;
    let frozenPeak = 0;
    let liveSum = 0;
    let frozenSum = 0;
    let samples = 0;
    const dt = 1 / 60;
    for (let step = 0; step <= 1080; step++) {
      if (step > 0) {
        advance(live, dt);
        advance(frozen, dt);
      }
      if (step >= 360 && step % 30 === 0) {
        const l = m2RingMean(live);
        const f = m2RingMean(frozen);
        livePeak = Math.max(livePeak, l);
        frozenPeak = Math.max(frozenPeak, f);
        liveSum += l;
        frozenSum += f;
        samples++;
      }
    }
    expect(livePeak).toBeGreaterThan(0.22);
    expect(livePeak).toBeGreaterThan(frozenPeak * 3);
    expect(liveSum / samples).toBeGreaterThan((frozenSum / samples) * 3);
  }, 30_000);
});
