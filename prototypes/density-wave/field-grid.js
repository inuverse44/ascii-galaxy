const kernel = [0.011, 0.08, 0.325, 0.755, 1, 0.755, 0.325, 0.08, 0.011];
const radius = (kernel.length - 1) / 2;

export function createFieldGrid(width, height) {
  const pitch = width < 600 ? 20 : 26;
  const cols = Math.ceil(width / pitch) + 2 * (radius + 2);
  const rows = Math.ceil(height / pitch) + 2 * (radius + 2);
  const storage = () => new Float32Array(cols * rows);
  return {
    pitch, cols, rows,
    left: (width - (cols - 1) * pitch) / 2,
    top: (height - (rows - 1) * pitch) / 2,
    mass: storage(),
    work: storage(),
    smooth: storage(),
    dx: storage(),
    dy: storage(),
  };
}

export function stepFieldGrid(grid, stars, blend = 1) {
  const { pitch, cols, rows, left, top, mass, work, smooth, dx, dy } = grid;
  mass.fill(0);
  for (const { px, py, mass: weight } of stars) {
    const gx = (px - left) / pitch;
    const gy = (py - top) / pitch;
    const col = Math.floor(gx);
    const row = Math.floor(gy);
    const x = gx - col, y = gy - row;
    for (let v = 0; v < 2; v++) {
      if (row + v < 0 || row + v >= rows) continue;
      for (let u = 0; u < 2; u++) {
        if (col + u < 0 || col + u >= cols) continue;
        mass[(row + v) * cols + col + u] += weight * (u ? x : 1 - x) * (v ? y : 1 - y);
      }
    }
  }
  for (let row = 0; row < rows; row++) {
    const start = row * cols;
    for (let col = 0; col < cols; col++) {
      let sum = 0;
      for (let k = Math.max(-radius, -col); k <= Math.min(radius, cols - 1 - col); k++) {
        sum += mass[start + col + k] * kernel[k + radius];
      }
      work[start + col] = sum;
    }
  }
  for (let row = 0; row < rows; row++) {
    const start = row * cols;
    for (let col = 0; col < cols; col++) {
      let sum = 0;
      for (let k = Math.max(-radius, -row); k <= Math.min(radius, rows - 1 - row); k++) {
        sum += work[start + col + k * cols] * kernel[k + radius];
      }
      smooth[start + col] = sum;
    }
  }
  for (let row = 0; row < rows; row++) {
    for (let col = 0; col < cols; col++) {
      const i = row * cols + col;
      const gx = smooth[i + (col + 1 < cols ? 1 : 0)] - smooth[i - (col > 0 ? 1 : 0)];
      const gy = smooth[i + (row + 1 < rows ? cols : 0)] - smooth[i - (row > 0 ? cols : 0)];
      const gain = 3.8 * pitch / Math.sqrt(1 + 100 * (gx * gx + gy * gy));
      dx[i] += (gain * gx - dx[i]) * blend;
      dy[i] += (gain * gy - dy[i]) * blend;
    }
  }
}
