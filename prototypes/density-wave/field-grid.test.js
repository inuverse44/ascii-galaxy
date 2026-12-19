import { describe, expect, it } from "vitest";
import { createFieldGrid, stepFieldGrid } from "./field-grid.js";

describe("the projected density grid", () => {
  it("rests on a uniform lattice without particles", () => {
    const field = createFieldGrid(320, 720);
    stepFieldGrid(field, []);
    expect(field.pitch).toBe(20);
    expect(field.left * 2 + (field.cols - 1) * field.pitch).toBe(320);
    expect(field.top * 2 + (field.rows - 1) * field.pitch).toBe(720);
    expect(field.dx.every(value => value === 0)).toBe(true);
    expect(field.dy.every(value => value === 0)).toBe(true);
  });

  it("follows moving mass and limits even a concentrated displacement", () => {
    const f = createFieldGrid(430, 700);
    const col = Math.floor(f.cols / 2), row = Math.floor(f.rows / 2);
    const index = row * f.cols + col;
    const y = f.top + row * f.pitch;
    const x = f.left + col * f.pitch;
    const mass = 1;
    stepFieldGrid(f, [{ px: x + f.pitch, py: y, mass }]);
    const dx = f.dx[index];
    expect(dx).toBeGreaterThan(4);
    expect(f.dy[index]).toBeCloseTo(0);
    stepFieldGrid(f, [{ px: x - f.pitch, py: y, mass }], 0.25);
    expect(f.dx[index]).toBeCloseTo(dx / 2);
    stepFieldGrid(f, [{ px: x - f.pitch, py: y, mass }]);
    expect(f.dx[index]).toBeCloseTo(-dx);
    for (let i = 0; i < f.dx.length; i++) {
      expect(Math.hypot(f.dx[i], f.dy[i])).toBeLessThan(f.pitch * 0.38);
    }
  });
});
