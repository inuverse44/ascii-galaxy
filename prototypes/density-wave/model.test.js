import { expect, test } from "vitest";
import { OMEGA_PATTERN, TAU, orbitalSpeed, orbitPosition, readOptions, relativePhase } from "./model.js";

test("a disk star reaches the next arm while the independent pattern rotates", () => {
  const omega = orbitalSpeed(1);
  const star = { a: 1, axis: 0.7, orient: 0, jitter: 0, phase: 0, omega };
  const nextArm = Math.PI / (omega - OMEGA_PATTERN);
  expect(orbitalSpeed(0.25)).toBeGreaterThan(omega);
  expect(relativePhase(star, nextArm)).toBeCloseTo(Math.PI);
  const [x, y] = orbitPosition(star, nextArm);
  const orientation = OMEGA_PATTERN * nextArm;
  expect(x).toBeCloseTo(-Math.cos(orientation));
  expect(y).toBeCloseTo(-Math.sin(orientation));
  expect(OMEGA_PATTERN * 480).toBeCloseTo(TAU);
});

test("relative drift is signed and vanishes at corotation", () => {
  const period = 100;
  const options = { a: 1, axis: 0.7, orient: 0, jitter: 0, phase: 0 };
  expect(relativePhase({ ...options, omega: OMEGA_PATTERN - 0.01 }, period)).toBeCloseTo(-1);
  expect(relativePhase({ ...options, omega: OMEGA_PATTERN }, period)).toBe(0);
  expect(relativePhase({ ...options, omega: OMEGA_PATTERN + 0.01 }, period)).toBeCloseTo(1);
});

test("query input cannot create non-finite or unbounded workloads", () => {
  const options = readOptions(new URLSearchParams("n=1e10&axis=-3&twist=NaN&speed=Infinity&t=&seed=-1"));
  expect(options).toMatchObject({ count: 12000, axis: 0.1, twist: 1.1, speed: 1, startTime: 0, seed: 1 });
});
