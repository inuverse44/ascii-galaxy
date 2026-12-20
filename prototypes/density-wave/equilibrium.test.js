import { beforeAll, describe, expect, it } from "vitest";
import { buildEquilibrium } from "./equilibrium.js";
import { advance, createDisk, createSystem, setGravity, STEP } from "./model.js";

let eq;
beforeAll(() => { eq = buildEquilibrium(); });

describe("an equilibrium starting disk", () => {
  it("samples reproducible prograde bound stars within the distribution edge", () => {
    const options = { count: 480, seed: 1, gravity: 1 };
    const particles = eq.particles(options);
    expect(eq.particles(options)).toEqual(particles);
    expect(particles).toHaveLength(480);
    expect(particles.every(({x,y,vx,vy}) => {
      const r = Math.hypot(x,y);
      return r < 1.8 && x*vy-y*vx >= 0 && eq.target(r)[0]+.5*(vx*vx+vy*vy) <= eq.target(1.8)[0];
    })).toBe(true);
  });
  it("makes the fixed residual plus the mean live field reconstruct the target acceleration", () => {
    for (const r of [.025, .1, .4, .8, 1.4, 1.8, 3, 6]) {
      const fixed = eq.background(r)[1];
      expect(fixed).toBeLessThan(0);
      expect(fixed + eq.liveFraction*eq.smoothDisk(r)[1]).toBeCloseTo(eq.target(r)[1], 12);
    }
  });
  it("removes both forces at zero gravity without erasing existing velocity", () => {
    const state = createSystem(eq.particles({ count: 128, seed: 3, gravity: 1 }), 1, undefined, eq);
    const { x, y, vx, vy } = state.stars[0];
    setGravity(state, 0);
    advance(state);
    expect(state.stars[0]).toMatchObject({x:x+vx*STEP,y:y+vy*STEP,vx,vy,ax:0,ay:0});
  });
  it("keeps a zero-gravity start ballistic", () => {
    const options = { count: 32, seed: 1, gravity: 0 };
    const state = createSystem(eq.particles(options), 0, undefined, eq);
    const first = { ...state.stars[0] };
    advance(state);
    expect([state.stars[0].x, state.stars[0].y]).not.toEqual([first.x, first.y]);
    expect(state.stars[0]).toMatchObject({ vx: first.vx, vy: first.vy, ax: 0, ay: 0 });
  });
  it("leaves the old initializer at full pair gravity", () => {
    const state = createDisk({ count: 480, seed: 1, gravity: 1 });
    expect(state.liveFraction).toBe(1);
    expect(state.background).toBeUndefined();
  });
});
