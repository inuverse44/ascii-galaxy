// Polar Fourier-mesh 2D self-gravity solver with Plummer-softened ring kernels.
// Evolves multiple azimuthal harmonics (default m = 0, 2, 3, 4; m = 1 omitted to avoid
// artificial dipole sloshing against a fixed halo center) in O(N + M * Nr^2) per step.
const TAU = 2 * Math.PI;

export const MESH_MODES = [0, 2, 3, 4];
export const MESH_SOFTENING = 0.08;

export function createPolarMesh({
  nr = 64,
  rMax = 3.6,
  modes = MESH_MODES,
  softening = MESH_SOFTENING,
  nt = 256,
} = {}) {
  const modeList = [...modes].sort((a, b) => a - b);
  const maxM = modeList.length > 0 ? modeList[modeList.length - 1] : 0;
  const dr = rMax / (nr - 1);
  const eps2 = softening * softening;

  const cos1 = new Float64Array(nt);
  const cosM = new Map();
  for (const m of modeList) cosM.set(m, new Float64Array(nt));
  for (let k = 0; k < nt; k++) {
    const theta = (TAU * (k + 0.5)) / nt;
    cos1[k] = Math.cos(theta);
    for (const m of modeList) cosM.get(m)[k] = Math.cos(m * theta);
  }

  // K_m(r_i, r_j) = <cos(m*theta) / d>  (potential contribution: Phi = -sum K_m M_m)
  // D_m(r_i, r_j) = <cos(m*theta) * (r_j cos(theta) - r_i) / d^3>  (radial acceleration kernel)
  const K = new Map();
  const D = new Map();
  for (const m of modeList) {
    K.set(m, new Float64Array(nr * nr));
    D.set(m, new Float64Array(nr * nr));
  }

  for (let i = 0; i < nr; i++) {
    const r = i * dr;
    for (let j = 0; j < nr; j++) {
      const s = j * dr;
      const r2s2 = (r - s) * (r - s) + eps2;
      const twoRS = 2 * r * s;
      for (const m of modeList) {
        let ks = 0;
        let ds = 0;
        const cm = cosM.get(m);
        for (let k = 0; k < nt; k++) {
          const c1 = cos1[k];
          const d2 = r2s2 + twoRS * (1 - c1);
          const invD = 1 / Math.sqrt(d2);
          const c = cm[k];
          ks += c * invD;
          ds += c * (s * c1 - r) * (invD / d2);
        }
        K.get(m)[i * nr + j] = ks / nt;
        D.get(m)[i * nr + j] = ds / nt;
      }
    }
  }

  const mr = new Map();
  const mi = new Map();
  const pr = new Map();
  const pi = new Map();
  const arR = new Map();
  const arI = new Map();
  for (const m of modeList) {
    mr.set(m, new Float64Array(nr));
    mi.set(m, new Float64Array(nr));
    pr.set(m, new Float64Array(nr));
    pi.set(m, new Float64Array(nr));
    arR.set(m, new Float64Array(nr));
    arI.set(m, new Float64Array(nr));
  }

  const modeEnabled = new Uint8Array(maxM + 1);

  function computeForces(stars, { gravity = 1, liveFraction = 1, background, liveModes = modeList } = {}) {
    const n = stars.length;
    if (gravity === 0) {
      for (let p = 0; p < n; p++) {
        stars[p].ax = 0;
        stars[p].ay = 0;
      }
      return;
    }

    const active = liveFraction !== 0 ? liveModes : [];
    modeEnabled.fill(0);
    for (const m of active) {
      modeEnabled[m] = 1;
      mr.get(m).fill(0);
      mi.get(m).fill(0);
    }

    let totalMass = 0;
    if (active.length > 0) {
      for (let p = 0; p < n; p++) {
        const s = stars[p];
        totalMass += s.mass;
        const r = Math.hypot(s.x, s.y);
        const z = r / dr;
        if (z >= nr - 1) continue;
        const idx = Math.floor(z);
        const t = z - idx;
        const w0 = s.mass * (1 - t);
        const w1 = s.mass * t;

        if (modeEnabled[0]) {
          const m0 = mr.get(0);
          m0[idx] += w0;
          m0[idx + 1] += w1;
        }
        const invR = r > 1e-12 ? 1 / r : 0;
        const c1 = r > 1e-12 ? s.x * invR : 1;
        const s1 = r > 1e-12 ? s.y * invR : 0;
        let cm = 1;
        let sm = 0;
        for (let m = 1; m <= maxM; m++) {
          const nc = cm * c1 - sm * s1;
          const ns = sm * c1 + cm * s1;
          cm = nc;
          sm = ns;
          if (!modeEnabled[m]) continue;
          const mrm = mr.get(m);
          const mim = mi.get(m);
          mrm[idx] += w0 * cm;
          mim[idx] -= w0 * sm;
          mrm[idx + 1] += w1 * cm;
          mim[idx + 1] -= w1 * sm;
        }
      }

      for (const m of active) {
        const km = K.get(m);
        const dm = D.get(m);
        const mrm = mr.get(m);
        const mim = mi.get(m);
        const prm = pr.get(m);
        const pim = pi.get(m);
        const arm = arR.get(m);
        const aim = arI.get(m);
        const factor = m === 0 ? 1 : 2;
        for (let i = 0; i < nr; i++) {
          const row = i * nr;
          let pR = 0;
          let pI = 0;
          let aR = 0;
          let aI = 0;
          for (let j = 0; j < nr; j++) {
            const kv = km[row + j];
            const dv = dm[row + j];
            const re = mrm[j];
            pR += kv * re;
            aR += dv * re;
            if (m > 0) {
              const im = mim[j];
              pI += kv * im;
              aI += dv * im;
            }
          }
          prm[i] = factor * pR;
          pim[i] = factor * pI;
          arm[i] = factor * aR;
          aim[i] = factor * aI;
        }
      }
    }

    for (let p = 0; p < n; p++) {
      const s = stars[p];
      const r = Math.hypot(s.x, s.y);
      if (r < 1e-12) {
        s.ax = 0;
        s.ay = 0;
        continue;
      }
      const invR = 1 / r;
      const c1 = s.x * invR;
      const s1 = s.y * invR;
      let ar = 0;
      let at = 0;

      if (active.length > 0) {
        const z = r / dr;
        if (z < nr - 1) {
          const idx = Math.floor(z);
          const t = z - idx;
          const u = 1 - t;
          if (modeEnabled[0]) {
            const a0 = arR.get(0);
            ar += u * a0[idx] + t * a0[idx + 1];
          }
          let cm = 1;
          let sm = 0;
          for (let m = 1; m <= maxM; m++) {
            const nc = cm * c1 - sm * s1;
            const ns = sm * c1 + cm * s1;
            cm = nc;
            sm = ns;
            if (!modeEnabled[m]) continue;
            const aR = u * arR.get(m)[idx] + t * arR.get(m)[idx + 1];
            const aI = u * arI.get(m)[idx] + t * arI.get(m)[idx + 1];
            const pR = u * pr.get(m)[idx] + t * pr.get(m)[idx + 1];
            const pI = u * pi.get(m)[idx] + t * pi.get(m)[idx + 1];
            ar += cm * aR - sm * aI;
            at += -(m * invR) * (sm * pR + cm * pI);
          }
        } else {
          ar = -totalMass / (r * r + eps2);
        }
        ar *= liveFraction;
        at *= liveFraction;
      }

      if (background) ar += background(r)[1];
      ar *= gravity;
      at *= gravity;
      s.ax = ar * c1 - at * s1;
      s.ay = ar * s1 + at * c1;
    }
  }

  return { computeForces, K, D, nr, dr, rMax, modes: modeList, softening };
}
