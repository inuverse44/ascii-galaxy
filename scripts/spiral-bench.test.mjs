import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const benchmark = fileURLToPath(new URL("./spiral-bench.mjs", import.meta.url));
const run = (...args) => JSON.parse(execFileSync(process.execPath, [benchmark, ...args], { encoding: "utf8" }));

describe("one-minute disk diagnostics", () => {
  it("compares live and frozen gravity with identical initial particles and measures both on the same clock", () => {
    const r = run("64", "0.5", "7", "--steps-per-unit=240", "--modes=0");
    expect(r.dt).toBe(1 / 240);
    expect(r.modes).toEqual([0]);
    expect(r.live.initial).toEqual(r.frozen.initial);
    for (const result of [r.live, r.frozen]) {
      expect(result.retention.energySamples).toBe(3);
      expect(result.retention.maxRelativeAngularMomentumDrift).toBeLessThan(1e-12);
      expect(result.retention.maxRmsAngularMomentumExchange).toBeLessThan(1e-12);
      expect(result.retention.maxR90Excursion).toBeGreaterThan(0);
      expect(result.retention.firstSampledMeshExit).toBeNull();
    }
  });

  it("accepts a larger force mesh without changing the default physics settings", () => {
    const r = run("64", "0.25", "7", "--mesh-nr=128", "--mesh-radius=7.257142857142857", "--live-only");
    expect(r.meshNr).toBe(128);
    expect(r.meshRadius).toBeCloseTo(7.257142857142857, 12);
    expect(r.haloMassAtEdge).toBe(0.8);
    expect(r.frozen).toBeNull();
  });

  it("rejects an invalid harmonic selection", () => {
    expect(() => execFileSync(process.execPath, [benchmark, "64", "0.25", "7", "--modes=2"], { stdio: "pipe" })).toThrow();
  });
});
