import { expect, test } from "vitest";
import { MAX_COUNT, STEP, advance, createDisk, createSystem, readOptions, setGravity } from "./model.js";

const binary = [
  { x: -0.5, y: 0, vx: 0, vy: -0.5, mass: 0.5 },
  { x: 0.5, y: 0, vx: 0, vy: 0.5, mass: 0.5 },
];

function evolve(system, time, dt = STEP) {
  for (let n = 0; n < Math.round(time / dt); n++) advance(system, dt);
  return system;
}

function invariants({ stars, gravity, softening }) {
  const [a, b] = stars;
  return {
    momentum: [a.mass * a.vx + b.mass * b.vx, a.mass * a.vy + b.mass * b.vy],
    angularMomentum: stars.reduce((sum, { mass, x, y, vx, vy }) => sum + mass * (x * vy - y * vx), 0),
    energy: stars.reduce((sum, { mass, vx, vy }) => sum + mass * (vx * vx + vy * vy) / 2, 0)
      - gravity * a.mass * b.mass / Math.hypot(b.x - a.x, b.y - a.y, softening),
  };
}

test("softened two-body forces are attractive and equal and opposite", () => {
  const s = createSystem([{ ...binary[0], mass: 1 }, { ...binary[1], mass: 2 }]);
  const [a, b] = s.stars;
  expect(a.ax).toBeGreaterThan(0);
  expect(b.ax).toBeLessThan(0);
  expect(a.mass * a.ax + b.mass * b.ax).toBeCloseTo(0, 14);
  expect(a.ay).toBe(0);
});

test("leapfrog keeps binary momentum, angular momentum and energy within tolerance", () => {
  const s = createSystem(binary);
  const before = invariants(s);
  for (let i = 0; i < 2400; i++) {
    advance(s);
    const after = invariants(s);
    expect(after.momentum[0]).toBeCloseTo(0, 12);
    expect(after.momentum[1]).toBeCloseTo(0, 12);
    expect(after.angularMomentum).toBeCloseTo(before.angularMomentum, 12);
    expect(after.energy).toBeCloseTo(before.energy, 6);
  }
});

test("halving the timestep improves the binary trajectory approximately quadratically", () => {
  const reference = evolve(createSystem(binary), 2, 1 / 3840).stars[0];
  const error = dt => {
    const star = evolve(createSystem(binary), 2, dt).stars[0];
    return Math.hypot(star.x - reference.x, star.y - reference.y);
  };
  expect(error(1 / 24) / error(1 / 48)).toBeGreaterThan(3.8);
  expect(error(1 / 24) / error(1 / 48)).toBeLessThan(4.2);
});

test("a third moving star changes the force and live zero gravity coasts", () => {
  const pair = createSystem(binary);
  const group = createSystem([...binary, { x: 0, y: 0.7, vx: 0.2, vy: -0.1, mass: 0.5 }]);
  expect(pair.stars[0].ay).toBe(0);
  expect(group.stars[0].ay).toBeGreaterThan(0);
  const before = { ...group.stars[2] };
  advance(group);
  expect(group.stars[2].vy).not.toBe(before.vy);
  const moving = { ...group.stars[2] };
  setGravity(group, 0);
  advance(group, 0.01);
  const coast = group.stars[2];
  expect(coast.vx).toBe(moving.vx);
  expect(coast.x).toBeCloseTo(moving.x + 0.01 * moving.vx, 14);
});

test("count changes particle mass, not total disk mass", () => {
  const create = count => createDisk({ count, seed: 1, gravity: 1 }).stars;
  for (const count of [32, 480, 768]) {
    const stars = create(count);
    expect(stars).toHaveLength(count);
    expect(stars.reduce((sum, star) => sum + star.mass, 0)).toBeCloseTo(1, 12);
  }
  expect(readOptions(new URLSearchParams("n=1e10&gravity=Infinity"))).toMatchObject({ count: MAX_COUNT, gravity: 1 });
});
